import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, posix, resolve, win32 } from 'node:path';

export interface ActiveWorkspacePointer {
  schemaVersion: 1;
  workspaceDir: string;
  activeFilePath: string;
  updatedAt: string;
  updatedBy: 'desktop' | 'cli';
}

export interface DesktopRuntimeInfo {
  pid: number;
  port: number;
  baseUrl: string;
  workspaceDir: string;
  activeFilePath: string;
  internalToken: string;
  electronExecPath: string;
  appVersion: string;
  startedAt: string;
}

export interface WriteActiveWorkspacePointerInput {
  workspaceDir: string;
  activeFilePath: string;
  updatedBy: 'desktop' | 'cli';
  homeDir?: string;
}

export function getAgentCvHomeDir(homeDir?: string): string {
  return join(homeDir ?? homedir(), '.agentcv');
}

export function getActiveWorkspacePointerPath(homeDir?: string): string {
  return join(getAgentCvHomeDir(homeDir), 'active-workspace.json');
}

export function getDesktopRuntimePath(homeDir?: string): string {
  return join(getAgentCvHomeDir(homeDir), 'runtime.json');
}

export function writeFileAtomic(
  targetPath: string,
  content: string,
  mode?: number,
): void {
  const parentDir = dirname(targetPath);
  mkdirSync(parentDir, { recursive: true });
  const tempPath = join(
    parentDir,
    `.tmp-${process.pid}-${Date.now()}-${randomUUID()}`,
  );
  try {
    writeFileSync(tempPath, content, {
      encoding: 'utf8',
      ...(mode !== undefined ? { mode } : {}),
    });
    renameSync(tempPath, targetPath);
  } catch (error) {
    try {
      unlinkSync(tempPath);
    } catch {
      // Ignore cleanup errors for temp file
    }
    throw error;
  }
}

export function isTopLevelMarkdownInDir(
  workspaceDir: string,
  activeFilePath: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  const pathImpl = platform === 'win32' ? win32 : posix;
  if (
    !pathImpl.isAbsolute(workspaceDir) ||
    !pathImpl.isAbsolute(activeFilePath)
  ) {
    return false;
  }
  if (!activeFilePath.toLowerCase().endsWith('.md')) {
    return false;
  }
  const fileDir = pathImpl.resolve(pathImpl.dirname(activeFilePath));
  const rootDir = pathImpl.resolve(workspaceDir);
  if (platform === 'win32') {
    return fileDir.toLowerCase() === rootDir.toLowerCase();
  }
  return fileDir === rootDir;
}

function assertValidPointerPaths(
  workspaceDir: string,
  activeFilePath: string,
  platform: NodeJS.Platform = process.platform,
): void {
  const pathImpl = platform === 'win32' ? win32 : posix;
  if (
    !pathImpl.isAbsolute(workspaceDir) ||
    !pathImpl.isAbsolute(activeFilePath)
  ) {
    throw new Error('workspaceDir and activeFilePath must be absolute paths');
  }
  if (!activeFilePath.toLowerCase().endsWith('.md')) {
    throw new Error('activeFilePath must end with .md');
  }
  if (!isTopLevelMarkdownInDir(workspaceDir, activeFilePath, platform)) {
    throw new Error(
      'activeFilePath must be a top-level .md file inside workspaceDir',
    );
  }
}

function isLoopbackBaseUrl(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl);
    return parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    return code === 'EPERM';
  }
}

export function writeActiveWorkspacePointer(
  input: WriteActiveWorkspacePointerInput,
): ActiveWorkspacePointer {
  const workspaceDir = input.workspaceDir.trim();
  const activeFilePath = input.activeFilePath.trim();
  assertValidPointerPaths(workspaceDir, activeFilePath);

  if (input.updatedBy !== 'desktop' && input.updatedBy !== 'cli') {
    throw new Error('updatedBy must be "desktop" or "cli"');
  }

  const pointer: ActiveWorkspacePointer = {
    schemaVersion: 1,
    workspaceDir: resolve(workspaceDir),
    activeFilePath: resolve(activeFilePath),
    updatedAt: new Date().toISOString(),
    updatedBy: input.updatedBy,
  };

  writeFileAtomic(
    getActiveWorkspacePointerPath(input.homeDir),
    `${JSON.stringify(pointer, null, 2)}\n`,
  );
  return pointer;
}

export function readActiveWorkspacePointer(
  homeDir?: string,
): ActiveWorkspacePointer | null {
  const pointerPath = getActiveWorkspacePointerPath(homeDir);
  if (!existsSync(pointerPath)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(pointerPath, 'utf8'));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const candidate = parsed as Record<string, unknown>;
  if (candidate.schemaVersion !== 1) return null;
  if (typeof candidate.workspaceDir !== 'string') return null;
  if (typeof candidate.activeFilePath !== 'string') return null;
  if (typeof candidate.updatedAt !== 'string' || !candidate.updatedAt.trim()) {
    return null;
  }
  if (candidate.updatedBy !== 'desktop' && candidate.updatedBy !== 'cli') {
    return null;
  }
  if (
    !isTopLevelMarkdownInDir(candidate.workspaceDir, candidate.activeFilePath)
  ) {
    return null;
  }

  return {
    schemaVersion: 1,
    workspaceDir: resolve(candidate.workspaceDir),
    activeFilePath: resolve(candidate.activeFilePath),
    updatedAt: candidate.updatedAt,
    updatedBy: candidate.updatedBy,
  };
}

export function readDesktopRuntime(
  homeDir?: string,
): DesktopRuntimeInfo | null {
  const runtimePath = getDesktopRuntimePath(homeDir);
  if (!existsSync(runtimePath)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(runtimePath, 'utf8'));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.pid !== 'number' ||
    !Number.isInteger(candidate.pid) ||
    candidate.pid <= 0
  ) {
    return null;
  }
  if (
    typeof candidate.port !== 'number' ||
    !Number.isInteger(candidate.port) ||
    candidate.port <= 0 ||
    candidate.port > 65535
  ) {
    return null;
  }
  if (
    typeof candidate.baseUrl !== 'string' ||
    !isLoopbackBaseUrl(candidate.baseUrl)
  ) {
    return null;
  }
  if (typeof candidate.workspaceDir !== 'string') return null;
  if (typeof candidate.activeFilePath !== 'string') return null;
  if (
    !isTopLevelMarkdownInDir(candidate.workspaceDir, candidate.activeFilePath)
  ) {
    return null;
  }
  if (
    typeof candidate.internalToken !== 'string' ||
    candidate.internalToken.length === 0
  ) {
    return null;
  }
  if (typeof candidate.electronExecPath !== 'string') return null;
  if (typeof candidate.appVersion !== 'string') return null;
  if (typeof candidate.startedAt !== 'string') return null;
  if (!isProcessAlive(candidate.pid)) return null;

  return {
    pid: candidate.pid,
    port: candidate.port,
    baseUrl: candidate.baseUrl,
    workspaceDir: resolve(candidate.workspaceDir),
    activeFilePath: resolve(candidate.activeFilePath),
    internalToken: candidate.internalToken,
    electronExecPath: candidate.electronExecPath,
    appVersion: candidate.appVersion,
    startedAt: candidate.startedAt,
  };
}
