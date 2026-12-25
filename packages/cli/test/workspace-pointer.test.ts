import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getActiveWorkspacePointerPath,
  isProcessAlive,
  isTopLevelMarkdownInDir,
  readActiveWorkspacePointer,
  readDesktopRuntime,
  writeActiveWorkspacePointer,
  type DesktopRuntimeInfo,
} from '../src/workspace-pointer.js';

const tempDirs: string[] = [];

function createTempDir(prefix = 'agentcv-ws-ptr-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('workspace-pointer', () => {
  it('atomically writes and reads ~/.agentcv/active-workspace.json including CJK and space paths', () => {
    const homeDir = createTempDir('agentcv-home-');
    const workspaceDir = join(homeDir, 'Documents', '我的 简历 工作区');
    const activeFilePath = join(workspaceDir, '张三 简历.md');

    const written = writeActiveWorkspacePointer({
      workspaceDir,
      activeFilePath,
      updatedBy: 'desktop',
      homeDir,
    });

    expect(written.schemaVersion).toBe(1);
    expect(written.workspaceDir).toBe(workspaceDir);
    expect(written.activeFilePath).toBe(activeFilePath);
    expect(written.updatedBy).toBe('desktop');
    expect(Number.isNaN(Date.parse(written.updatedAt))).toBe(false);

    const pointerPath = getActiveWorkspacePointerPath(homeDir);
    expect(pointerPath).toBe(join(homeDir, '.agentcv', 'active-workspace.json'));
    expect(readdirSync(join(homeDir, '.agentcv'))).toEqual(['active-workspace.json']);

    const raw = JSON.parse(readFileSync(pointerPath, 'utf8'));
    expect(raw).toEqual(written);

    expect(readActiveWorkspacePointer(homeDir)).toEqual(written);
  });

  it('rejects activeFilePath outside workspaceDir, nested paths, non-markdown, and relative paths', () => {
    const homeDir = createTempDir('agentcv-home-');
    const workspaceDir = join(homeDir, 'ws');
    const otherDir = join(homeDir, 'other');

    expect(() =>
      writeActiveWorkspacePointer({
        workspaceDir,
        activeFilePath: join(otherDir, 'resume.md'),
        updatedBy: 'cli',
        homeDir,
      }),
    ).toThrow(/workspaceDir|top-level/i);

    expect(() =>
      writeActiveWorkspacePointer({
        workspaceDir,
        activeFilePath: join(workspaceDir, 'nested', 'resume.md'),
        updatedBy: 'cli',
        homeDir,
      }),
    ).toThrow(/workspaceDir|top-level/i);

    expect(() =>
      writeActiveWorkspacePointer({
        workspaceDir,
        activeFilePath: join(workspaceDir, 'resume.txt'),
        updatedBy: 'cli',
        homeDir,
      }),
    ).toThrow(/\.md/i);

    expect(() =>
      writeActiveWorkspacePointer({
        workspaceDir: 'relative/ws',
        activeFilePath: 'relative/ws/resume.md',
        updatedBy: 'cli',
        homeDir,
      }),
    ).toThrow(/absolute/i);
  });

  it('returns null when active-workspace.json is missing, corrupt, or violates constraints', () => {
    const homeDir = createTempDir('agentcv-home-');
    expect(readActiveWorkspacePointer(homeDir)).toBeNull();

    const metaDir = join(homeDir, '.agentcv');
    mkdirSync(metaDir, { recursive: true });
    const pointerPath = join(metaDir, 'active-workspace.json');

    writeFileSync(pointerPath, '{broken json', 'utf8');
    expect(readActiveWorkspacePointer(homeDir)).toBeNull();

    writeFileSync(
      pointerPath,
      JSON.stringify({
        schemaVersion: 2,
        workspaceDir: join(homeDir, 'ws'),
        activeFilePath: join(homeDir, 'ws', 'resume.md'),
        updatedAt: new Date().toISOString(),
        updatedBy: 'cli',
      }),
      'utf8',
    );
    expect(readActiveWorkspacePointer(homeDir)).toBeNull();

    writeFileSync(
      pointerPath,
      JSON.stringify({
        schemaVersion: 1,
        workspaceDir: join(homeDir, 'ws'),
        activeFilePath: join(homeDir, 'escape', 'resume.md'),
        updatedAt: new Date().toISOString(),
        updatedBy: 'desktop',
      }),
      'utf8',
    );
    expect(readActiveWorkspacePointer(homeDir)).toBeNull();

    writeFileSync(
      pointerPath,
      JSON.stringify({
        schemaVersion: 1,
        workspaceDir: join(homeDir, 'ws'),
        activeFilePath: join(homeDir, 'ws', 'resume.pdf'),
        updatedAt: new Date().toISOString(),
        updatedBy: 'desktop',
      }),
      'utf8',
    );
    expect(readActiveWorkspacePointer(homeDir)).toBeNull();

    writeFileSync(
      pointerPath,
      JSON.stringify({
        schemaVersion: 1,
        workspaceDir: join(homeDir, 'ws'),
        activeFilePath: join(homeDir, 'ws', 'resume.md'),
        updatedAt: new Date().toISOString(),
        updatedBy: 'unknown',
      }),
      'utf8',
    );
    expect(readActiveWorkspacePointer(homeDir)).toBeNull();
  });

  it('checks process liveness treating EPERM as alive and ESRCH as dead', () => {
    const killSpy = vi.spyOn(process, 'kill');

    killSpy.mockImplementationOnce(() => true);
    expect(isProcessAlive(12345)).toBe(true);

    killSpy.mockImplementationOnce(() => {
      const err = new Error('operation not permitted') as NodeJS.ErrnoException;
      err.code = 'EPERM';
      throw err;
    });
    expect(isProcessAlive(12345)).toBe(true);

    killSpy.mockImplementationOnce(() => {
      const err = new Error('no such process') as NodeJS.ErrnoException;
      err.code = 'ESRCH';
      throw err;
    });
    expect(isProcessAlive(12345)).toBe(false);

    expect(isProcessAlive(0)).toBe(false);
    expect(isProcessAlive(-1)).toBe(false);
    expect(isProcessAlive(1.5)).toBe(false);
  });

  it('reads valid desktop runtime.json and rejects stale PID or non-loopback baseUrl', () => {
    const homeDir = createTempDir('agentcv-home-');
    const metaDir = join(homeDir, '.agentcv');
    mkdirSync(metaDir, { recursive: true });
    const runtimePath = join(metaDir, 'runtime.json');
    const workspaceDir = join(homeDir, '我的 简历');
    const info: DesktopRuntimeInfo = {
      pid: process.pid,
      port: 4390,
      baseUrl: 'http://127.0.0.1:4390',
      workspaceDir,
      activeFilePath: join(workspaceDir, 'resume.md'),
      internalToken: 'deadbeef',
      electronExecPath: '/Applications/AgentCV.app/Contents/MacOS/AgentCV',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    };

    writeFileSync(runtimePath, JSON.stringify(info), 'utf8');
    expect(readDesktopRuntime(homeDir)).toEqual(info);

    writeFileSync(
      runtimePath,
      JSON.stringify({ ...info, baseUrl: 'http://example.com:4390' }),
      'utf8',
    );
    expect(readDesktopRuntime(homeDir)).toBeNull();

    writeFileSync(
      runtimePath,
      JSON.stringify({ ...info, activeFilePath: join(homeDir, 'other', 'resume.md') }),
      'utf8',
    );
    expect(readDesktopRuntime(homeDir)).toBeNull();

    const killSpy = vi.spyOn(process, 'kill').mockImplementation(() => {
      const err = new Error('ESRCH') as NodeJS.ErrnoException;
      err.code = 'ESRCH';
      throw err;
    });
    writeFileSync(runtimePath, JSON.stringify(info), 'utf8');
    expect(readDesktopRuntime(homeDir)).toBeNull();
    expect(killSpy).toHaveBeenCalledWith(process.pid, 0);
  });

  it('compares workspace paths case-insensitively on win32 and case-sensitively on POSIX', () => {
    expect(
      isTopLevelMarkdownInDir(
        'C:\\Users\\Alice\\Resumes',
        'c:\\users\\alice\\resumes\\resume.md',
        'win32',
      ),
    ).toBe(true);
    expect(
      isTopLevelMarkdownInDir(
        'C:\\Users\\Alice\\Resumes',
        'c:/USERS/alice/RESUMES/cv.MD',
        'win32',
      ),
    ).toBe(true);
    expect(
      isTopLevelMarkdownInDir(
        'C:\\Users\\Alice\\Resumes',
        'c:\\users\\alice\\resumes\\nested\\resume.md',
        'win32',
      ),
    ).toBe(false);
    expect(
      isTopLevelMarkdownInDir(
        'C:\\Users\\Alice\\Resumes',
        'c:\\users\\alice\\other\\resume.md',
        'win32',
      ),
    ).toBe(false);
    expect(
      isTopLevelMarkdownInDir(
        '/Users/Alice/Resumes',
        '/Users/alice/Resumes/resume.md',
        'darwin',
      ),
    ).toBe(false);
    expect(
      isTopLevelMarkdownInDir(
        '/Users/Alice/Resumes',
        '/Users/Alice/Resumes/resume.md',
        'linux',
      ),
    ).toBe(true);
  });
});
