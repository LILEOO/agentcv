import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { DetectedMcpHost, SetupMcpResult } from '@agentcv/cli';
import type { DesktopMenuCommand } from '../main/ipc.js';
import type { UpdateCheckState } from '../main/updater.js';

export interface DesktopStatusPayload {
  workspaceDir: string;
  activeFileName: string;
  serverUrl: string;
  appVersion: string;
  recentWorkspaces: string[];
}

export interface AgentCvDesktopBridge {
  readonly isDesktop: true;
  readonly platform: 'darwin' | 'win32' | 'linux';
  readonly appVersion: string;
  getStatus(): Promise<DesktopStatusPayload>;
  getWorkspaceInfo(): Promise<{
    workspaceDir: string;
    activeFileName: string;
    recentWorkspaces: string[];
  }>;
  pickWorkspaceFolder(): Promise<{ switched: boolean; workspaceDir?: string }>;
  switchWorkspace(dir: string): Promise<{ switched: boolean; workspaceDir?: string }>;
  openMarkdownFileDialog(): Promise<{ opened: boolean }>;
  openExternalMarkdownPath(filePath: string): Promise<{ opened: boolean }>;
  getPathForFile(file: File): string;
  revealInFolder(targetPath?: string): Promise<void>;
  saveExportedFile(input: {
    defaultFileName: string;
    format: 'pdf' | 'png' | 'md';
    dataBase64: string;
  }): Promise<{ saved: boolean; filePath?: string }>;
  syncTitleBarTheme(theme: 'light' | 'dark'): Promise<void>;
  getMcpStatus(): Promise<{
    hosts: DetectedMcpHost[];
    workspaceDir: string;
    snippetJson: string;
  }>;
  setupMcp(input: {
    host: 'claude' | 'cursor' | 'codex' | 'agy';
    installSkills: boolean;
  }): Promise<SetupMcpResult>;
  checkForUpdates(): Promise<UpdateCheckState>;
  installOrOpenUpdate(): Promise<void>;
  onMenuCommand(listener: (cmd: DesktopMenuCommand) => void): () => void;
  onUpdateState(listener: (state: UpdateCheckState) => void): () => void;
}

const platformArg =
  process.platform === 'darwin' || process.platform === 'win32'
    ? process.platform
    : 'linux';
const appVersionArg =
  process.argv
    .find((arg) => arg.startsWith('--agentcv-app-version='))
    ?.slice('--agentcv-app-version='.length) || '0.1.0';

const bridge: AgentCvDesktopBridge = {
  isDesktop: true,
  platform: platformArg,
  appVersion: appVersionArg,
  getStatus: () => ipcRenderer.invoke('agentcv:get-status'),
  getWorkspaceInfo: () => ipcRenderer.invoke('agentcv:get-workspace-info'),
  pickWorkspaceFolder: () => ipcRenderer.invoke('agentcv:pick-workspace-folder'),
  switchWorkspace: (dir) => ipcRenderer.invoke('agentcv:switch-workspace', dir),
  openMarkdownFileDialog: () =>
    ipcRenderer.invoke('agentcv:open-markdown-file-dialog'),
  openExternalMarkdownPath: (filePath) =>
    ipcRenderer.invoke('agentcv:open-external-markdown-path', filePath),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  revealInFolder: (targetPath) =>
    ipcRenderer.invoke('agentcv:reveal-in-folder', targetPath),
  saveExportedFile: (input) =>
    ipcRenderer.invoke('agentcv:save-exported-file', input),
  syncTitleBarTheme: (theme) =>
    ipcRenderer.invoke('agentcv:sync-title-bar-theme', theme),
  getMcpStatus: () => ipcRenderer.invoke('agentcv:get-mcp-status'),
  setupMcp: (input) => ipcRenderer.invoke('agentcv:setup-mcp', input),
  checkForUpdates: () => ipcRenderer.invoke('agentcv:check-for-updates'),
  installOrOpenUpdate: () => ipcRenderer.invoke('agentcv:install-or-open-update'),
  onMenuCommand(listener) {
    const handler = (_event: Electron.IpcRendererEvent, cmd: DesktopMenuCommand) => {
      listener(cmd);
    };
    ipcRenderer.on('agentcv:menu-command', handler);
    return () => {
      ipcRenderer.removeListener('agentcv:menu-command', handler);
    };
  },
  onUpdateState(listener) {
    const handler = (_event: Electron.IpcRendererEvent, state: UpdateCheckState) => {
      listener(state);
    };
    ipcRenderer.on('agentcv:update-state', handler);
    return () => {
      ipcRenderer.removeListener('agentcv:update-state', handler);
    };
  },
};

contextBridge.exposeInMainWorld('agentcvDesktop', bridge);
