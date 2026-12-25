import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import {
  startDevServer,
  writeActiveWorkspacePointer,
  type DevServerHandle,
  type ExporterAdapter,
} from '@agentcv/cli';
import { createElectronExporter } from './electron-exporter.js';
import {
  RuntimeRegistry,
  generateInternalToken,
} from './runtime-registry.js';
import {
  isValidActiveFileName,
  type StateStore,
} from './state-store.js';

export interface DesktopServerHostOptions {
  staticWebDir: string;
  stateStore: StateStore;
  runtimeRegistry: RuntimeRegistry;
  appVersion: string;
  electronExecPath: string;
  homeDir?: string;
  exporter?: ExporterAdapter;
}

export interface DesktopServerStatus {
  workspaceDir: string;
  activeFileName: string;
  activeFilePath: string;
  serverUrl: string;
  port: number;
  appVersion: string;
  recentWorkspaces: string[];
}

function resolveInitialResumeFile(
  workspaceDir: string,
  preferredFileName?: string,
): string {
  const dir = resolve(workspaceDir);
  if (preferredFileName && isValidActiveFileName(preferredFileName)) {
    const preferredPath = join(dir, preferredFileName);
    try {
      if (existsSync(preferredPath) && statSync(preferredPath).isFile()) {
        return preferredPath;
      }
    } catch {
      // Fall through to default discovery
    }
  }

  const defaultResume = join(dir, 'resume.md');
  if (existsSync(defaultResume)) {
    return defaultResume;
  }

  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    const firstMd = entries
      .filter(
        (entry) =>
          entry.isFile() &&
          !entry.name.startsWith('.') &&
          entry.name.toLowerCase().endsWith('.md'),
      )
      .map((entry) => entry.name)
      .sort((left, right) => left.localeCompare(right))[0];
    if (firstMd) {
      return join(dir, firstMd);
    }
  } catch {
    // Fall through to creating default resume.md
  }

  return defaultResume;
}

export class DesktopServerHost {
  private readonly staticWebDir: string;
  private readonly stateStore: StateStore;
  private readonly runtimeRegistry: RuntimeRegistry;
  private readonly appVersion: string;
  private readonly electronExecPath: string;
  private readonly homeDir?: string;
  private readonly exporter: ExporterAdapter;

  private activeHandle: DevServerHandle | null = null;
  private activeStatus: DesktopServerStatus | null = null;
  private activeGeneration = 0;
  private transitionQueue: Promise<void> = Promise.resolve();

  constructor(options: DesktopServerHostOptions) {
    this.staticWebDir = resolve(options.staticWebDir);
    this.stateStore = options.stateStore;
    this.runtimeRegistry = options.runtimeRegistry;
    this.appVersion = options.appVersion;
    this.electronExecPath = options.electronExecPath;
    this.homeDir = options.homeDir;
    this.exporter = options.exporter ?? createElectronExporter();
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.transitionQueue.then(fn, fn);
    this.transitionQueue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  private async stopActiveHandle(): Promise<void> {
    this.activeGeneration += 1;
    const handle = this.activeHandle;
    this.activeHandle = null;
    this.activeStatus = null;
    if (handle) {
      await handle.close();
    }
  }

  async start(
    workspaceDir: string,
    activeFileName?: string,
  ): Promise<DesktopServerStatus> {
    return this.runSerialized(async () => {
      await this.stopActiveHandle();
      return this.startUnlocked(workspaceDir, activeFileName);
    });
  }

  async switchWorkspace(
    dir: string,
    fileName?: string,
  ): Promise<DesktopServerStatus> {
    return this.runSerialized(async () => {
      await this.stopActiveHandle();
      return this.startUnlocked(dir, fileName);
    });
  }

  private async startUnlocked(
    workspaceDir: string,
    activeFileName?: string,
  ): Promise<DesktopServerStatus> {
    const resolvedDir = resolve(workspaceDir);
    mkdirSync(resolvedDir, { recursive: true });
    const activeFilePath = resolveInitialResumeFile(
      resolvedDir,
      activeFileName,
    );
    const resolvedFileName = basename(activeFilePath);
    const generation = this.activeGeneration + 1;
    this.activeGeneration = generation;
    const internalToken = generateInternalToken();

    const handle = await startDevServer({
      filePath: activeFilePath,
      staticWebDir: this.staticWebDir,
      exporter: this.exporter,
      internalToken,
      port: 0,
      host: '127.0.0.1',
      onActiveFileChange: (nextPath) => {
        if (this.activeGeneration !== generation) return;
        const resolvedNextPath = resolve(nextPath);
        const nextFileName = basename(resolvedNextPath);
        if (this.activeStatus) {
          this.activeStatus = {
            ...this.activeStatus,
            activeFileName: nextFileName,
            activeFilePath: resolvedNextPath,
          };
        }
        try {
          this.runtimeRegistry.updateWorkspace(resolvedDir, resolvedNextPath);
        } catch {
          // Keep workspace switch responsive even if runtime pointer write fails transiently
        }
        try {
          const saved = this.stateStore.setWorkspace(resolvedDir, nextFileName);
          if (this.activeStatus) {
            this.activeStatus = {
              ...this.activeStatus,
              recentWorkspaces: saved.recentWorkspaces,
            };
          }
        } catch {
          // Ignore non-fatal state write error on active resume switch
        }
        try {
          writeActiveWorkspacePointer({
            workspaceDir: resolvedDir,
            activeFilePath: resolvedNextPath,
            updatedBy: 'desktop',
            homeDir: this.homeDir,
          });
        } catch {
          // Ignore non-fatal pointer write error on active resume switch
        }
      },
    });

    let savedState;
    let runtimeWritten = false;
    try {
      this.runtimeRegistry.write({
        pid: process.pid,
        port: handle.port,
        baseUrl: `http://127.0.0.1:${handle.port}`,
        workspaceDir: resolvedDir,
        activeFilePath,
        internalToken,
        electronExecPath: this.electronExecPath,
        appVersion: this.appVersion,
        startedAt: new Date().toISOString(),
      });
      runtimeWritten = true;

      savedState = this.stateStore.setWorkspace(
        resolvedDir,
        resolvedFileName,
      );
      writeActiveWorkspacePointer({
        workspaceDir: resolvedDir,
        activeFilePath,
        updatedBy: 'desktop',
        homeDir: this.homeDir,
      });
    } catch (error) {
      if (runtimeWritten) {
        try {
          this.runtimeRegistry.clear();
        } catch {
          // Ensure handle.close() always runs even if clearing runtime.json throws
        }
      }
      await handle.close().catch(() => undefined);
      throw error;
    }

    this.activeHandle = handle;
    this.activeStatus = {
      workspaceDir: resolvedDir,
      activeFileName: resolvedFileName,
      activeFilePath,
      serverUrl: handle.url,
      port: handle.port,
      appVersion: this.appVersion,
      recentWorkspaces: savedState.recentWorkspaces,
    };

    return this.activeStatus;
  }

  getStatus(): DesktopServerStatus {
    if (!this.activeStatus) {
      throw new Error('DesktopServerHost has not been started');
    }
    return {
      ...this.activeStatus,
      recentWorkspaces: [...this.activeStatus.recentWorkspaces],
    };
  }

  async close(): Promise<void> {
    await this.runSerialized(async () => {
      this.activeGeneration += 1;
      const handle = this.activeHandle;
      this.activeHandle = null;
      this.activeStatus = null;
      try {
        if (handle) {
          await handle.close();
        }
      } finally {
        this.runtimeRegistry.clear();
      }
    });
  }
}
