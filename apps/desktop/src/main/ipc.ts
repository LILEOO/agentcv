import {
  copyFileSync,
  existsSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  resolve,
} from 'node:path';
import {
  BrowserWindow,
  app,
  dialog,
  ipcMain,
  shell,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  detectInstalledMcpHosts,
  getMcpLauncherPath,
  isTopLevelMarkdownInDir,
  resolveExternalNodeRuntime,
  setupMcpHost,
  type DetectedMcpHost,
  type McpHostId,
  type SetupMcpResult,
} from '@agentcv/cli';
import type { DesktopServerHost } from './server-host.js';
import type { DesktopUpdater, UpdateCheckState } from './updater.js';

export type DesktopMenuCommand =
  | 'new-resume'
  | 'switch-workspace'
  | 'open-md'
  | 'import-md'
  | 'export-pdf'
  | 'export-png'
  | 'toggle-editor-mode'
  | 'toggle-editor-collapsed'
  | 'toggle-theme'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'fit-one-page'
  | 'open-agent-connect';

export interface SaveExportedFileInput {
  defaultFileName: string;
  format: 'pdf' | 'png' | 'md';
  dataBase64: string;
}

export interface SetupMcpInput {
  host: McpHostId;
  installSkills: boolean;
}

export interface RegisterDesktopIpcOptions {
  getMainWindow: () => BrowserWindow | null;
  serverHost: DesktopServerHost;
  updater: DesktopUpdater;
  desktopMcpEntryPath: string;
  desktopElectronExecPath: string;
  skillsSourceDir: string;
  homeDir?: string;
}

const VALID_HOSTS = new Set<McpHostId>(['claude', 'cursor', 'codex', 'agy']);
const VALID_FORMATS = new Set<'pdf' | 'png' | 'md'>(['pdf', 'png', 'md']);
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

export function assertTrustedSender(
  event: Pick<IpcMainInvokeEvent, 'senderFrame'>,
  serverHostOrOrigin: DesktopServerHost | string,
): void {
  const frameUrl = event.senderFrame?.url;
  if (typeof frameUrl !== 'string' || frameUrl.length === 0) {
    throw new Error('Rejected IPC call from missing or empty senderFrame');
  }
  let senderOrigin: string;
  try {
    senderOrigin = new URL(frameUrl).origin;
  } catch {
    throw new Error('Rejected IPC call from invalid sender URL');
  }
  const allowedOrigin =
    typeof serverHostOrOrigin === 'string'
      ? serverHostOrOrigin
      : new URL(serverHostOrOrigin.getStatus().serverUrl).origin;
  if (senderOrigin !== allowedOrigin) {
    throw new Error(`Rejected IPC call from untrusted origin: ${senderOrigin}`);
  }
}

function sanitizeSaveFileName(rawName: string, format: 'pdf' | 'png' | 'md'): string {
  const base = basename(String(rawName || `resume.${format}`)).replace(
    CONTROL_CHAR_PATTERN,
    '',
  );
  const cleaned = base.replace(/[<>:"/\\|?*]+/g, '_').trim();
  const fallback = `resume.${format}`;
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned.toLowerCase().endsWith(`.${format}`)
    ? cleaned
    : `${cleaned}.${format}`;
}

function getUniqueCopyDestination(dir: string, sourceFileName: string): string {
  const ext = extname(sourceFileName) || '.md';
  const stem = basename(sourceFileName, ext) || 'resume';
  let candidate = join(dir, `${stem}${ext}`);
  let suffix = 1;
  while (existsSync(candidate)) {
    candidate = join(dir, `${stem}-${suffix}${ext}`);
    suffix += 1;
  }
  return candidate;
}

function buildFallbackMcpSnippet(
  homeDir: string | undefined,
  electronExecPath: string,
): string {
  const launcherPath = getMcpLauncherPath(homeDir);
  let command = 'node';
  let env: Record<string, string> | undefined;
  try {
    const runtime = resolveExternalNodeRuntime({
      electronExecPath,
    });
    command = runtime.command;
    env = runtime.env;
  } catch {
    command = electronExecPath;
    env = { ELECTRON_RUN_AS_NODE: '1' };
  }
  return JSON.stringify(
    {
      mcpServers: {
        agentcv: {
          command,
          args: [launcherPath],
          ...(env ? { env } : {}),
        },
      },
    },
    null,
    2,
  );
}

async function selectFileInCurrentServer(
  serverUrl: string,
  fileName: string,
): Promise<boolean> {
  const res = await fetch(`${serverUrl}/api/resumes/select`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName }),
  });
  return res.ok;
}

export async function switchWorkspaceAndReload(
  serverHost: DesktopServerHost,
  mainWindow: BrowserWindow | null,
  targetDir: string,
  preferredFileName?: string,
): Promise<{ switched: boolean; workspaceDir?: string }> {
  const resolvedDir = resolve(targetDir);
  if (!isAbsolute(resolvedDir) || !existsSync(resolvedDir)) {
    return { switched: false };
  }
  try {
    if (!statSync(resolvedDir).isDirectory()) {
      return { switched: false };
    }
  } catch {
    return { switched: false };
  }

  const nextStatus = await serverHost.switchWorkspace(
    resolvedDir,
    preferredFileName,
  );
  if (mainWindow && !mainWindow.isDestroyed()) {
    // Defer navigation to the next turn so the invoking renderer receives
    // its IPC response before its JS execution context is torn down.
    setImmediate(() => {
      if (!mainWindow.isDestroyed()) {
        void mainWindow.loadURL(nextStatus.serverUrl);
      }
    });
  }
  return {
    switched: true,
    workspaceDir: nextStatus.workspaceDir,
  };
}

export async function openExternalMarkdownWithPrompt(
  serverHost: DesktopServerHost,
  mainWindow: BrowserWindow | null,
  rawFilePath: string,
): Promise<{ opened: boolean }> {
  if (typeof rawFilePath !== 'string' || !rawFilePath.trim()) {
    return { opened: false };
  }
  const resolvedPath = resolve(rawFilePath.trim());
  if (
    !isAbsolute(resolvedPath) ||
    !resolvedPath.toLowerCase().endsWith('.md') ||
    !existsSync(resolvedPath)
  ) {
    return { opened: false };
  }
  try {
    if (!statSync(resolvedPath).isFile()) {
      return { opened: false };
    }
  } catch {
    return { opened: false };
  }

  const status = serverHost.getStatus();
  if (isTopLevelMarkdownInDir(status.workspaceDir, resolvedPath)) {
    const selected = await selectFileInCurrentServer(
      status.serverUrl,
      basename(resolvedPath),
    );
    return { opened: selected };
  }

  const dialogOptions: Electron.MessageBoxOptions = {
    type: 'question',
    title: '打开外部简历文件',
    message: `「${basename(resolvedPath)}」位于当前工作区之外`,
    detail: `文件路径：${resolvedPath}\n当前工作区：${status.workspaceDir}`,
    buttons: ['切换到该文件所在文件夹', '复制到当前工作区', '取消'],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  };
  const choice =
    mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showMessageBox(mainWindow, dialogOptions)
      : await dialog.showMessageBox(dialogOptions);

  if (choice.response === 0) {
    const switched = await switchWorkspaceAndReload(
      serverHost,
      mainWindow,
      dirname(resolvedPath),
      basename(resolvedPath),
    );
    return { opened: switched.switched };
  }

  if (choice.response === 1) {
    const destPath = getUniqueCopyDestination(
      status.workspaceDir,
      basename(resolvedPath),
    );
    copyFileSync(resolvedPath, destPath);
    const selected = await selectFileInCurrentServer(
      status.serverUrl,
      basename(destPath),
    );
    return { opened: selected };
  }

  return { opened: false };
}

export async function pickWorkspaceFolderDialog(
  serverHost: DesktopServerHost,
  mainWindow: BrowserWindow | null,
): Promise<{ switched: boolean; workspaceDir?: string }> {
  const status = serverHost.getStatus();
  const dialogOptions: Electron.OpenDialogOptions = {
    title: '选择简历工作区文件夹',
    defaultPath: status.workspaceDir,
    properties: ['openDirectory', 'createDirectory'],
  };
  const result =
    mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showOpenDialog(mainWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
  if (result.canceled || result.filePaths.length === 0) {
    return { switched: false };
  }
  return switchWorkspaceAndReload(serverHost, mainWindow, result.filePaths[0]!);
}

export async function openMarkdownFileDialog(
  serverHost: DesktopServerHost,
  mainWindow: BrowserWindow | null,
): Promise<{ opened: boolean }> {
  const status = serverHost.getStatus();
  const dialogOptions: Electron.OpenDialogOptions = {
    title: '打开本地 Markdown 简历',
    defaultPath: status.workspaceDir,
    properties: ['openFile'],
    filters: [{ name: 'Markdown 简历', extensions: ['md'] }],
  };
  const result =
    mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showOpenDialog(mainWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
  if (result.canceled || result.filePaths.length === 0) {
    return { opened: false };
  }
  return openExternalMarkdownWithPrompt(
    serverHost,
    mainWindow,
    result.filePaths[0]!,
  );
}

export function revealTargetInFolder(
  serverHost: DesktopServerHost,
  targetPath?: string,
): void {
  const status = serverHost.getStatus();
  if (typeof targetPath === 'string' && targetPath.trim()) {
    const resolvedTarget = resolve(targetPath.trim());
    if (isAbsolute(resolvedTarget) && existsSync(resolvedTarget)) {
      shell.showItemInFolder(resolvedTarget);
      return;
    }
  }
  const fallback = existsSync(status.activeFilePath)
    ? status.activeFilePath
    : status.workspaceDir;
  shell.showItemInFolder(fallback);
}

const IPC_CHANNELS = [
  'agentcv:get-status',
  'agentcv:get-workspace-info',
  'agentcv:pick-workspace-folder',
  'agentcv:switch-workspace',
  'agentcv:open-markdown-file-dialog',
  'agentcv:open-external-markdown-path',
  'agentcv:reveal-in-folder',
  'agentcv:save-exported-file',
  'agentcv:sync-title-bar-theme',
  'agentcv:get-mcp-status',
  'agentcv:setup-mcp',
  'agentcv:check-for-updates',
  'agentcv:install-or-open-update',
] as const;

export function registerDesktopIpcHandlers(
  options: RegisterDesktopIpcOptions,
): () => void {
  const { serverHost, getMainWindow, updater } = options;
  let lastExportDir = app.getPath('downloads');

  for (const channel of IPC_CHANNELS) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle('agentcv:get-status', (event) => {
    assertTrustedSender(event, serverHost);
    const current = serverHost.getStatus();
    return {
      workspaceDir: current.workspaceDir,
      activeFileName: current.activeFileName,
      serverUrl: current.serverUrl,
      appVersion: current.appVersion,
      recentWorkspaces: current.recentWorkspaces,
    };
  });

  ipcMain.handle('agentcv:get-workspace-info', (event) => {
    assertTrustedSender(event, serverHost);
    const current = serverHost.getStatus();
    return {
      workspaceDir: current.workspaceDir,
      activeFileName: current.activeFileName,
      recentWorkspaces: current.recentWorkspaces,
    };
  });

  ipcMain.handle('agentcv:pick-workspace-folder', async (event) => {
    assertTrustedSender(event, serverHost);
    return pickWorkspaceFolderDialog(serverHost, getMainWindow());
  });

  ipcMain.handle('agentcv:switch-workspace', async (event, dir: unknown) => {
    assertTrustedSender(event, serverHost);
    if (typeof dir !== 'string' || !dir.trim()) {
      return { switched: false };
    }
    return switchWorkspaceAndReload(serverHost, getMainWindow(), dir);
  });

  ipcMain.handle('agentcv:open-markdown-file-dialog', async (event) => {
    assertTrustedSender(event, serverHost);
    return openMarkdownFileDialog(serverHost, getMainWindow());
  });

  ipcMain.handle(
    'agentcv:open-external-markdown-path',
    async (event, filePath: unknown) => {
      assertTrustedSender(event, serverHost);
      if (typeof filePath !== 'string') {
        return { opened: false };
      }
      return openExternalMarkdownWithPrompt(
        serverHost,
        getMainWindow(),
        filePath,
      );
    },
  );

  ipcMain.handle('agentcv:reveal-in-folder', (event, targetPath?: unknown) => {
    assertTrustedSender(event, serverHost);
    revealTargetInFolder(
      serverHost,
      typeof targetPath === 'string' ? targetPath : undefined,
    );
  });

  ipcMain.handle(
    'agentcv:save-exported-file',
    async (event, rawInput: unknown) => {
      assertTrustedSender(event, serverHost);
      if (!rawInput || typeof rawInput !== 'object') {
        return { saved: false };
      }
      const input = rawInput as Partial<SaveExportedFileInput>;
      if (!input.format || !VALID_FORMATS.has(input.format)) {
        throw new Error(`Unsupported export format: ${String(input.format)}`);
      }
      if (typeof input.dataBase64 !== 'string' || !input.dataBase64) {
        throw new Error('dataBase64 must be a non-empty base64 string');
      }
      const defaultFileName = sanitizeSaveFileName(
        input.defaultFileName ?? `resume.${input.format}`,
        input.format,
      );
      const filters: Electron.FileFilter[] =
        input.format === 'pdf'
          ? [{ name: 'PDF 文档', extensions: ['pdf'] }]
          : input.format === 'png'
            ? [{ name: 'PNG 图片', extensions: ['png'] }]
            : [{ name: 'Markdown 文件', extensions: ['md'] }];
      const dialogOptions: Electron.SaveDialogOptions = {
        title: `导出 ${input.format.toUpperCase()}`,
        defaultPath: join(lastExportDir, defaultFileName),
        filters,
      };
      const mainWindow = getMainWindow();
      const result =
        mainWindow && !mainWindow.isDestroyed()
          ? await dialog.showSaveDialog(mainWindow, dialogOptions)
          : await dialog.showSaveDialog(dialogOptions);
      if (result.canceled || !result.filePath) {
        return { saved: false };
      }
      const buffer = Buffer.from(input.dataBase64, 'base64');
      writeFileSync(result.filePath, buffer);
      lastExportDir = dirname(result.filePath);
      return { saved: true, filePath: result.filePath };
    },
  );

  ipcMain.handle('agentcv:sync-title-bar-theme', (event, theme: unknown) => {
    assertTrustedSender(event, serverHost);
    if (theme !== 'light' && theme !== 'dark') return;
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    const dark = theme === 'dark';
    win.setBackgroundColor(dark ? '#111113' : '#f5f5f7');
    if (process.platform === 'win32') {
      win.setTitleBarOverlay({
        color: dark ? '#1c1c1e' : '#f5f5f7',
        symbolColor: dark ? '#f5f5f7' : '#1d1d1f',
        height: 52,
      });
    }
  });

  ipcMain.handle(
    'agentcv:get-mcp-status',
    (
      event,
    ): {
      hosts: DetectedMcpHost[];
      workspaceDir: string;
      snippetJson: string;
    } => {
      assertTrustedSender(event, serverHost);
      const hosts = detectInstalledMcpHosts(options.homeDir);
      return {
        hosts,
        workspaceDir: serverHost.getStatus().workspaceDir,
        snippetJson: buildFallbackMcpSnippet(
          options.homeDir,
          options.desktopElectronExecPath,
        ),
      };
    },
  );

  ipcMain.handle(
    'agentcv:setup-mcp',
    async (event, rawInput: unknown): Promise<SetupMcpResult> => {
      assertTrustedSender(event, serverHost);
      if (!rawInput || typeof rawInput !== 'object') {
        throw new Error('setup-mcp input must be an object');
      }
      const input = rawInput as Partial<SetupMcpInput>;
      if (!input.host || !VALID_HOSTS.has(input.host)) {
        throw new Error(`Unsupported MCP host: ${String(input.host)}`);
      }
      return setupMcpHost({
        hosts: [input.host],
        installSkills: input.installSkills !== false,
        homeDir: options.homeDir,
        desktopMcpEntryPath: options.desktopMcpEntryPath,
        desktopElectronExecPath: options.desktopElectronExecPath,
        skillsSourceDir: options.skillsSourceDir,
      });
    },
  );

  ipcMain.handle(
    'agentcv:check-for-updates',
    async (event): Promise<UpdateCheckState> => {
      assertTrustedSender(event, serverHost);
      return updater.checkForUpdates();
    },
  );

  ipcMain.handle('agentcv:install-or-open-update', async (event) => {
    assertTrustedSender(event, serverHost);
    await updater.installOrOpenUpdate();
  });

  return () => {
    for (const channel of IPC_CHANNELS) {
      ipcMain.removeHandler(channel);
    }
  };
}
