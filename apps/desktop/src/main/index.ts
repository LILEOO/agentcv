import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BrowserWindow,
  Menu,
  app,
  dialog,
  nativeTheme,
  screen,
  shell,
} from 'electron';
import { syncInstalledMcpHosts } from '@agentcv/cli';
import { runExportWorkerFromStdio } from './export-worker.js';
import {
  openExternalMarkdownWithPrompt,
  openMarkdownFileDialog,
  pickWorkspaceFolderDialog,
  registerDesktopIpcHandlers,
  revealTargetInFolder,
  type DesktopMenuCommand,
} from './ipc.js';
import { buildDesktopMenu } from './menu.js';
import { RuntimeRegistry } from './runtime-registry.js';
import { DesktopServerHost } from './server-host.js';
import { StateStore } from './state-store.js';
import { createDesktopUpdater } from './updater.js';

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const currentDir = dirname(fileURLToPath(import.meta.url));

function resolveStagedResource(relativePath: string): string {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, relativePath)]
    : [
        join(app.getAppPath(), '.stage', relativePath),
        join(currentDir, '../../.stage', relativePath),
      ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0]!;
}

function resolveStaticWebDir(): string {
  const staged = resolveStagedResource('web-dist');
  if (existsSync(join(staged, 'index.html'))) {
    return staged;
  }
  const fallback = join(app.getAppPath(), '../web/dist');
  return existsSync(join(fallback, 'index.html')) ? fallback : staged;
}

function openExternalIfAllowed(rawUrl: string): void {
  try {
    const parsed = new URL(rawUrl);
    if (EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      void shell.openExternal(parsed.href);
    }
  } catch {
    // Ignore malformed URLs
  }
}

function isSameOrigin(targetUrl: string, allowedOrigin: string): boolean {
  try {
    return new URL(targetUrl).origin === allowedOrigin;
  } catch {
    return false;
  }
}

function extractMarkdownArgFromArgv(argv: readonly string[]): string | null {
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (!arg || arg.startsWith('-')) continue;
    if (!arg.toLowerCase().endsWith('.md')) continue;
    const candidate = resolve(arg);
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function persistWindowBounds(
  win: BrowserWindow | null,
  stateStore: StateStore | null,
): void {
  if (!win || win.isDestroyed() || !stateStore) return;
  const isMaximized = win.isMaximized();
  const currentBounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  stateStore.setWindowBounds({
    x: currentBounds.x,
    y: currentBounds.y,
    width: currentBounds.width,
    height: currentBounds.height,
    isMaximized,
  });
}

function getWindowBackgroundColor(): string {
  return nativeTheme.shouldUseDarkColors ? '#111113' : '#f5f5f7';
}

function createMainWindow(
  serverUrl: string,
  stateStore: StateStore,
  getAllowedOrigin: () => string,
): BrowserWindow {
  const loaded = stateStore.load();
  const displays = screen.getAllDisplays();
  const bounds = stateStore.clampWindowBounds(loaded.state.windowBounds, displays);

  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  const dark = nativeTheme.shouldUseDarkColors;

  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: getWindowBackgroundColor(),
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 14, y: 18 },
        }
      : {}),
    ...(isWin
      ? {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: dark ? '#1c1c1e' : '#f5f5f7',
            symbolColor: dark ? '#f5f5f7' : '#1d1d1f',
            height: 52,
          },
        }
      : {}),
    webPreferences: {
      preload: join(currentDir, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--agentcv-app-version=${app.getVersion()}`],
    },
  });

  if (bounds.isMaximized) {
    win.maximize();
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalIfAllowed(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isSameOrigin(targetUrl, getAllowedOrigin())) {
      event.preventDefault();
      openExternalIfAllowed(targetUrl);
    }
  });

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show();
    }
  });

  win.on('close', () => {
    persistWindowBounds(win, stateStore);
  });

  void win.loadURL(serverUrl);
  return win;
}

function bootstrapDesktopApp(): void {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  let mainWindow: BrowserWindow | null = null;
  let serverHost: DesktopServerHost | null = null;
  let stateStore: StateStore | null = null;
  let isQuitting = false;
  let shutdownComplete = false;
  let pendingOpenFilePath: string | null = extractMarkdownArgFromArgv(process.argv);
  let pendingWorkspaceFallbackDir: string | null = null;

  const showWorkspaceFallbackNoticeIfNeeded = (win: BrowserWindow) => {
    if (!pendingWorkspaceFallbackDir) return;
    const fallbackDir = pendingWorkspaceFallbackDir;
    pendingWorkspaceFallbackDir = null;
    if (process.env.AGENTCV_E2E === '1') {
      process.stderr.write(
        `[agentcv-desktop] Previous workspace directory unavailable; switched to default: ${fallbackDir}\n`,
      );
      return;
    }
    void dialog.showMessageBox(win, {
      type: 'info',
      title: '已切换至默认简历目录',
      message: '上次使用的简历目录不可访问',
      detail: `已自动切换至默认目录：${fallbackDir}\n可通过顶部工作区菜单重新选择目录。`,
      buttons: ['知道了'],
      defaultId: 0,
      noLink: true,
    });
  };

  const flushPendingOpenFile = () => {
    if (!pendingOpenFilePath || !serverHost || !mainWindow) return;
    const target = pendingOpenFilePath;
    pendingOpenFilePath = null;
    void openExternalMarkdownWithPrompt(serverHost, mainWindow, target);
  };

  const ensureMainWindow = (): BrowserWindow | null => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
      return mainWindow;
    }
    if (!serverHost || !stateStore) return null;
    const win = createMainWindow(
      serverHost.getStatus().serverUrl,
      stateStore,
      () => new URL(serverHost!.getStatus().serverUrl).origin,
    );
    mainWindow = win;
    win.once('show', () => {
      if (!win.isDestroyed()) {
        showWorkspaceFallbackNoticeIfNeeded(win);
      }
    });
    win.webContents.once('did-finish-load', () => {
      flushPendingOpenFile();
    });
    return win;
  };

  // Must be registered synchronously before app 'ready' for macOS Finder double-clicks.
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (!filePath || !filePath.toLowerCase().endsWith('.md')) return;
    if (serverHost && mainWindow && !mainWindow.isDestroyed()) {
      void openExternalMarkdownWithPrompt(serverHost, mainWindow, filePath);
      return;
    }
    pendingOpenFilePath = filePath;
    if (app.isReady() && serverHost && stateStore) {
      ensureMainWindow();
    }
  });

  app.on('second-instance', (_event, argv) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
    const mdPath = extractMarkdownArgFromArgv(argv);
    if (mdPath && serverHost && mainWindow && !mainWindow.isDestroyed()) {
      void openExternalMarkdownWithPrompt(serverHost, mainWindow, mdPath);
    }
  });

  const performShutdown = async (): Promise<void> => {
    if (shutdownComplete) return;
    shutdownComplete = true;
    try {
      persistWindowBounds(mainWindow, stateStore);
    } catch {
      // Do not block server shutdown if persisting bounds fails
    }
    try {
      await serverHost?.close();
    } catch {
      // Ensure app exits cleanly even if shutdown encounters an error
    }
  };

  app.on('before-quit', (event) => {
    if (shutdownComplete) return;
    if (isQuitting) {
      event.preventDefault();
      return;
    }
    isQuitting = true;
    event.preventDefault();
    void performShutdown().finally(() => {
      app.exit(0);
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length > 0) return;
    ensureMainWindow();
  });

  const handleSignal = () => {
    app.quit();
  };
  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);

  void app
    .whenReady()
    .then(async () => {
      const desktopMcpEntryPath = resolveStagedResource(
        join('mcp-server', 'mcp.mjs'),
      );
      const skillsSourceDir = resolveStagedResource('skills');
      const desktopElectronExecPath = process.execPath;

      stateStore = new StateStore({
        stateFilePath: join(app.getPath('userData'), 'desktop-state.json'),
      });
      const runtimeRegistry = new RuntimeRegistry();
      serverHost = new DesktopServerHost({
        staticWebDir: resolveStaticWebDir(),
        stateStore,
        runtimeRegistry,
        appVersion: app.getVersion(),
        electronExecPath: desktopElectronExecPath,
      });

      const loaded = stateStore.load();
      if (loaded.workspaceFallback) {
        pendingWorkspaceFallbackDir = loaded.state.workspaceDir;
      }
      await serverHost.start(
        loaded.state.workspaceDir,
        loaded.state.activeFileName,
      );

      const updater = createDesktopUpdater({
        currentVersion: app.getVersion(),
        isPackaged: app.isPackaged,
        openExternal: (url) => {
          openExternalIfAllowed(url);
        },
        onStateChange: (nextState) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('agentcv:update-state', nextState);
          }
        },
      });

      registerDesktopIpcHandlers({
        getMainWindow: () => mainWindow,
        serverHost,
        updater,
        desktopMcpEntryPath,
        desktopElectronExecPath,
        skillsSourceDir,
      });

      const sendMenuCommand = (cmd: DesktopMenuCommand) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('agentcv:menu-command', cmd);
        }
      };

      const menu = buildDesktopMenu({
        isMac: process.platform === 'darwin',
        sendCommand: sendMenuCommand,
        onSwitchWorkspace: () => {
          void pickWorkspaceFolderDialog(serverHost!, mainWindow);
        },
        onOpenMarkdown: () => {
          void openMarkdownFileDialog(serverHost!, mainWindow);
        },
        onRevealInFolder: () => {
          revealTargetInFolder(serverHost!);
        },
        onCheckForUpdates: () => {
          void updater.checkForUpdates();
        },
      });
      Menu.setApplicationMenu(menu);

      ensureMainWindow();

      // Non-blocking self-heal of registered MCP host launchers after upgrade/move.
      void syncInstalledMcpHosts({
        desktopMcpEntryPath,
        desktopElectronExecPath,
      }).catch(() => undefined);
    })
    .catch((error: unknown) => {
      process.stderr.write(
        `[agentcv-desktop] Failed to start: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
      );
      void performShutdown().finally(() => {
        app.exit(1);
      });
    });
}

if (process.argv.includes('--export-worker')) {
  // Prevent Electron's default window-all-closed -> app.quit() from terminating
  // the worker after destroying the hidden export BrowserWindow while stdout is flushing.
  app.on('window-all-closed', () => {});
  app.dock?.hide();
  void app.whenReady().then(async () => {
    const exitCode = await runExportWorkerFromStdio();
    app.exit(exitCode);
  });
} else {
  bootstrapDesktopApp();
}
