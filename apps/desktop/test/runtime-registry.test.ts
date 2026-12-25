import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DesktopRuntimeInfo } from '@agentcv/cli';
import {
  RuntimeRegistry,
  generateInternalToken,
} from '../src/main/runtime-registry.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('RuntimeRegistry', () => {
  it('writes runtime.json with 0o600 permissions, loopback baseUrl, and 32-byte hex token', () => {
    const homeDir = makeTempDir('agentcv-runtime-home-');
    const workspaceDir = join(homeDir, 'workspace');
    mkdirSync(workspaceDir, { recursive: true });
    const activeFilePath = join(workspaceDir, 'resume.md');
    const token = generateInternalToken();

    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const registry = new RuntimeRegistry({ homeDir });
    const info: DesktopRuntimeInfo = {
      pid: process.pid,
      port: 54321,
      baseUrl: 'http://127.0.0.1:54321',
      workspaceDir,
      activeFilePath,
      internalToken: token,
      electronExecPath: '/Applications/AgentCV.app/Contents/MacOS/AgentCV',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    };

    registry.write(info);

    expect(existsSync(registry.filePath)).toBe(true);
    if (process.platform !== 'win32') {
      const mode = statSync(registry.filePath).mode & 0o777;
      expect(mode).toBe(0o600);
    }

    const parsed = JSON.parse(readFileSync(registry.filePath, 'utf8'));
    expect(parsed).toEqual(info);
    expect(registry.read()).toEqual(info);
  });

  it('rejects non-loopback baseUrl or invalid workspace/file pair', () => {
    const homeDir = makeTempDir('agentcv-runtime-invalid-');
    const workspaceDir = join(homeDir, 'workspace');
    const registry = new RuntimeRegistry({ homeDir });

    expect(() =>
      registry.write({
        pid: process.pid,
        port: 4390,
        baseUrl: 'http://0.0.0.0:4390',
        workspaceDir,
        activeFilePath: join(workspaceDir, 'resume.md'),
        internalToken: generateInternalToken(),
        electronExecPath: process.execPath,
        appVersion: '0.1.0',
        startedAt: new Date().toISOString(),
      }),
    ).toThrow(/127\.0\.0\.1/);

    expect(() =>
      registry.write({
        pid: process.pid,
        port: 4390,
        baseUrl: 'http://127.0.0.1:4390',
        workspaceDir,
        activeFilePath: join(homeDir, 'outside.md'),
        internalToken: generateInternalToken(),
        electronExecPath: process.execPath,
        appVersion: '0.1.0',
        startedAt: new Date().toISOString(),
      }),
    ).toThrow(/top-level/i);
  });

  it('updates workspace and activeFilePath while preserving token and permissions', () => {
    const homeDir = makeTempDir('agentcv-runtime-update-');
    const ws1 = join(homeDir, 'ws1');
    const ws2 = join(homeDir, 'ws2');
    const token = generateInternalToken();
    const registry = new RuntimeRegistry({ homeDir });

    registry.write({
      pid: process.pid,
      port: 44444,
      baseUrl: 'http://127.0.0.1:44444',
      workspaceDir: ws1,
      activeFilePath: join(ws1, 'resume.md'),
      internalToken: token,
      electronExecPath: process.execPath,
      appVersion: '0.1.0',
      startedAt: '2026-12-25T10:00:00.000Z',
    });

    const updated = registry.updateWorkspace(ws2, join(ws2, 'targeted.md'));
    expect(updated?.workspaceDir).toBe(ws2);
    expect(updated?.activeFilePath).toBe(join(ws2, 'targeted.md'));
    expect(updated?.internalToken).toBe(token);
    expect(updated?.port).toBe(44444);

    if (process.platform !== 'win32') {
      expect(statSync(registry.filePath).mode & 0o777).toBe(0o600);
    }

    registry.clear();
    expect(existsSync(registry.filePath)).toBe(false);
    // Repeated clear is a safe no-op
    expect(() => registry.clear()).not.toThrow();
  });
});
