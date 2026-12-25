export type DesktopPlatform = 'darwin' | 'win32' | 'linux';
export type McpHostId = 'claude' | 'cursor' | 'codex' | 'agy';

export interface DetectedMcpHost {
  host: McpHostId;
  label: string;
  configPath: string;
  skillsDir: string;
  detected: boolean;
  configured: boolean;
  configExists: boolean;
}

export interface SetupMcpResult {
  dryRun: boolean;
  launcherPath: string;
  installStatePath: string;
  npxWarning: boolean;
  npxWarningMessage?: string;
  hosts: Array<{
    host: McpHostId;
    label: string;
    configPath: string;
    action: 'created' | 'updated' | 'unchanged' | 'planned';
  }>;
  skills: Array<{
    skill: string;
    targetDir: string;
    status: 'installed' | 'updated' | 'unchanged' | 'planned';
  }>;
}

export interface UpdateCheckState {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  mode: 'auto-install' | 'download-link';
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  progressPercent?: number;
  errorMessage?: string;
}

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

export interface AgentCvDesktopBridge {
  readonly isDesktop: true;
  readonly platform: DesktopPlatform;
  readonly appVersion: string;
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
    host: McpHostId;
    installSkills: boolean;
  }): Promise<SetupMcpResult>;
  checkForUpdates(): Promise<UpdateCheckState>;
  installOrOpenUpdate(): Promise<void>;
  onMenuCommand(listener: (cmd: DesktopMenuCommand) => void): () => void;
  onUpdateState(listener: (state: UpdateCheckState) => void): () => void;
}

declare global {
  interface Window {
    agentcvDesktop?: AgentCvDesktopBridge;
  }
}

export function getDesktopBridge(): AgentCvDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = window.agentcvDesktop;
  if (!candidate || candidate.isDesktop !== true) return null;
  return candidate;
}

export function getPathBasename(fullPath: string): string {
  const parts = fullPath.split(/[/\\]+/).filter(Boolean);
  return parts[parts.length - 1] ?? fullPath;
}
