import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BrowserWindow,
  app,
  ipcMain,
  nativeTheme,
  screen,
  shell,
} from 'electron';
import { runExportWorkerFromStdio } from './export-worker.js';
import { RuntimeRegistry } from './runtime-registry.js';
import { DesktopServerHost } from './server-host.js';
import { StateStore } from './state-store.js';

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const currentDir = dirname(fileURLToPath(import.meta.url));

function resolveStaticWebDir(): string {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'web-dist')]
    : [
        join(app.getAppPath(), '.stage', 'web-dist'),
        join(currentDir, '../../.stage/web-dist'),
        join(app.getAppPath(), '../web/dist'),
      ];

  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return candidates[0];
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
): BrowserWindow {
  const loaded = stateStore.load();
  const displays = screen.getAllDisplays();
  const bounds = stateStore.clampWindowBounds(loaded.state.windowBounds, displays);
  const allowedOrigin = new URL(serverUrl).origin;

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
            color: dark ? '#18181b' : '#f5f5f7',
            symbolColor: dark ? '#f4f4f5' : '#18181b',
            height: 48,
          },
        }
      : {}),
    webPreferences: {
      preload: join(currentDir, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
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
    if (!isSameOrigin(targetUrl, allowedOrigin)) {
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

  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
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
    if (!serverHost || !stateStore) return;
    mainWindow = createMainWindow(serverHost.getStatus().serverUrl, stateStore);
  });

  const handleSignal = () => {
    app.quit();
  };
  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);

  void app.whenReady().then(async () => {
    stateStore = new StateStore({
      stateFilePath: join(app.getPath('userData'), 'desktop-state.json'),
    });
    const runtimeRegistry = new RuntimeRegistry();
    serverHost = new DesktopServerHost({
      staticWebDir: resolveStaticWebDir(),
      stateStore,
      runtimeRegistry,
      appVersion: app.getVersion(),
      electronExecPath: process.execPath,
    });

    const loaded = stateStore.load();
    const status = await serverHost.start(
      loaded.state.workspaceDir,
      loaded.state.activeFileName,
    );

    ipcMain.handle('agentcv:get-status', () => {
      const current = serverHost!.getStatus();
      return {
        workspaceDir: current.workspaceDir,
        activeFileName: current.activeFileName,
        serverUrl: current.serverUrl,
        appVersion: current.appVersion,
        recentWorkspaces: current.recentWorkspaces,
      };
    });

    mainWindow = createMainWindow(status.serverUrl, stateStore);
  }).catch((error: unknown) => {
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
