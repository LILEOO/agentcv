import { contextBridge, ipcRenderer } from 'electron';

export interface DesktopStatusPayload {
  workspaceDir: string;
  activeFileName: string;
  serverUrl: string;
  appVersion: string;
  recentWorkspaces: string[];
}

export interface AgentCvDesktopBridge {
  readonly isDesktop: true;
  readonly platform: NodeJS.Platform;
  getStatus(): Promise<DesktopStatusPayload>;
}

const bridge: AgentCvDesktopBridge = {
  isDesktop: true,
  platform: process.platform,
  getStatus: () => ipcRenderer.invoke('agentcv:get-status'),
};

contextBridge.exposeInMainWorld('agentcvDesktop', bridge);
