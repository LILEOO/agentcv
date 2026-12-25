import { randomBytes } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  readFileSync,
  unlinkSync,
} from 'node:fs';
import { resolve } from 'node:path';
import {
  getDesktopRuntimePath,
  isTopLevelMarkdownInDir,
  writeFileAtomic,
  type DesktopRuntimeInfo,
} from '@agentcv/cli';

export interface RuntimeRegistryOptions {
  runtimeFilePath?: string;
  homeDir?: string;
}

export function generateInternalToken(): string {
  return randomBytes(32).toString('hex');
}

function assertLoopbackBaseUrl(baseUrl: string, expectedPort: number): void {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid runtime baseUrl: ${baseUrl}`);
  }
  if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1') {
    throw new Error(
      `Runtime baseUrl must use http://127.0.0.1, received ${baseUrl}`,
    );
  }
  if (parsed.port !== String(expectedPort)) {
    throw new Error(
      `Runtime baseUrl port (${parsed.port}) does not match port (${expectedPort})`,
    );
  }
}

function validateRuntimeInfo(info: DesktopRuntimeInfo): DesktopRuntimeInfo {
  if (!Number.isInteger(info.pid) || info.pid <= 0) {
    throw new Error(`Invalid runtime pid: ${info.pid}`);
  }
  if (!Number.isInteger(info.port) || info.port <= 0 || info.port > 65535) {
    throw new Error(`Invalid runtime port: ${info.port}`);
  }
  assertLoopbackBaseUrl(info.baseUrl, info.port);
  if (
    typeof info.internalToken !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(info.internalToken)
  ) {
    throw new Error('Runtime internalToken must be a 32-byte hex string');
  }
  if (!isTopLevelMarkdownInDir(info.workspaceDir, info.activeFilePath)) {
    throw new Error(
      'Runtime activeFilePath must be a top-level .md file inside workspaceDir',
    );
  }

  return {
    pid: info.pid,
    port: info.port,
    baseUrl: info.baseUrl,
    workspaceDir: resolve(info.workspaceDir),
    activeFilePath: resolve(info.activeFilePath),
    internalToken: info.internalToken,
    electronExecPath: info.electronExecPath,
    appVersion: info.appVersion,
    startedAt: info.startedAt,
  };
}

export class RuntimeRegistry {
  readonly filePath: string;
  private ownedInfo: DesktopRuntimeInfo | null = null;

  constructor(options: RuntimeRegistryOptions = {}) {
    this.filePath = resolve(
      options.runtimeFilePath ?? getDesktopRuntimePath(options.homeDir),
    );
  }

  write(info: DesktopRuntimeInfo): DesktopRuntimeInfo {
    const validated = validateRuntimeInfo(info);
    writeFileAtomic(
      this.filePath,
      `${JSON.stringify(validated, null, 2)}\n`,
      0o600,
    );
    if (process.platform !== 'win32') {
      chmodSync(this.filePath, 0o600);
    }
    this.ownedInfo = validated;
    return validated;
  }

  read(): DesktopRuntimeInfo | null {
    if (!existsSync(this.filePath)) {
      return null;
    }
    try {
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8'));
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return null;
      }
      return validateRuntimeInfo(raw as DesktopRuntimeInfo);
    } catch {
      return null;
    }
  }

  updateWorkspace(
    workspaceDir: string,
    activeFilePath: string,
  ): DesktopRuntimeInfo | null {
    const current = this.ownedInfo ?? this.read();
    if (!current) {
      return null;
    }
    return this.write({
      ...current,
      workspaceDir,
      activeFilePath,
    });
  }

  clear(): void {
    if (!existsSync(this.filePath)) {
      this.ownedInfo = null;
      return;
    }

    if (this.ownedInfo !== null) {
      const existing = this.read();
      if (existing && existing.pid !== this.ownedInfo.pid) {
        this.ownedInfo = null;
        return;
      }
    }

    try {
      unlinkSync(this.filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException | null)?.code !== 'ENOENT') {
        throw error;
      }
    } finally {
      this.ownedInfo = null;
    }
  }
}
