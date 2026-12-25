import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExporterAdapter } from '@agentcv/cli';
import { RuntimeRegistry } from '../src/main/runtime-registry.js';
import { DesktopServerHost } from '../src/main/server-host.js';
import { StateStore } from '../src/main/state-store.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

const noopExporter: ExporterAdapter = {
  fitResumeOnePage: vi.fn(),
  exportResumePdf: vi.fn(),
  exportResumePng: vi.fn(),
};

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('DesktopServerHost', () => {
  it('ignores invalid preferredFileName values containing traversal, separators, or non-.md extensions', async () => {
    const homeDir = makeTempDir('agentcv-host-invalid-name-');
    const workspaceDir = join(homeDir, 'workspace');
    const staticWebDir = join(homeDir, 'web-dist');
    mkdirSync(workspaceDir, { recursive: true });
    mkdirSync(join(workspaceDir, 'sub'), { recursive: true });
    mkdirSync(staticWebDir, { recursive: true });

    writeFileSync(join(homeDir, 'outside.md'), '# Outside\n', 'utf8');
    writeFileSync(join(workspaceDir, 'sub', 'cv.md'), '# Nested\n', 'utf8');
    writeFileSync(join(workspaceDir, 'notes.txt'), 'not markdown\n', 'utf8');
    writeFileSync(join(workspaceDir, 'resume.md'), '# Valid\n', 'utf8');
    writeFileSync(join(staticWebDir, 'index.html'), '<html></html>', 'utf8');

    const stateStore = new StateStore({
      stateFilePath: join(homeDir, 'userData', 'desktop-state.json'),
      homeDir,
    });
    const runtimeRegistry = new RuntimeRegistry({ homeDir });
    const host = new DesktopServerHost({
      staticWebDir,
      stateStore,
      runtimeRegistry,
      appVersion: '0.1.0',
      electronExecPath: process.execPath,
      homeDir,
      exporter: noopExporter,
    });

    try {
      for (const badName of ['../outside.md', 'sub/cv.md', 'sub\\cv.md', 'notes.txt']) {
        const status = await host.start(workspaceDir, badName);
        expect(status.activeFileName).toBe('resume.md');
        expect(status.activeFilePath).toBe(join(workspaceDir, 'resume.md'));
      }
    } finally {
      await host.close();
    }
  });

  it('closes DevServerHandle and clears activeStatus when runtimeRegistry.write fails after server start', async () => {
    const homeDir = makeTempDir('agentcv-host-post-start-fail-');
    const workspaceDir = join(homeDir, 'workspace');
    const staticWebDir = join(homeDir, 'web-dist');
    mkdirSync(workspaceDir, { recursive: true });
    mkdirSync(staticWebDir, { recursive: true });
    writeFileSync(join(workspaceDir, 'resume.md'), '# Hello\n', 'utf8');
    writeFileSync(join(staticWebDir, 'index.html'), '<html></html>', 'utf8');

    const stateStore = new StateStore({
      stateFilePath: join(homeDir, 'userData', 'desktop-state.json'),
      homeDir,
    });
    const runtimeRegistry = new RuntimeRegistry({ homeDir });
    let capturedPort = 0;
    const writeSpy = vi
      .spyOn(runtimeRegistry, 'write')
      .mockImplementation((info) => {
        capturedPort = info.port;
        throw new Error('disk full');
      });

    const host = new DesktopServerHost({
      staticWebDir,
      stateStore,
      runtimeRegistry,
      appVersion: '0.1.0',
      electronExecPath: process.execPath,
      homeDir,
      exporter: noopExporter,
    });

    await expect(host.start(workspaceDir)).rejects.toThrow('disk full');
    expect(writeSpy).toHaveBeenCalledTimes(1);
    expect(capturedPort).toBeGreaterThan(0);
    expect(() => host.getStatus()).toThrow(/has not been started/i);
    await expect(fetch(`http://127.0.0.1:${capturedPort}/api/health`)).rejects.toThrow();
  });

  it('closes DevServerHandle and removes runtime.json when stateStore.setWorkspace fails', async () => {
    const homeDir = makeTempDir('agentcv-host-state-fail-');
    const workspaceDir = join(homeDir, 'workspace');
    const staticWebDir = join(homeDir, 'web-dist');
    mkdirSync(workspaceDir, { recursive: true });
    mkdirSync(staticWebDir, { recursive: true });
    writeFileSync(join(workspaceDir, 'resume.md'), '# Hello\n', 'utf8');
    writeFileSync(join(staticWebDir, 'index.html'), '<html></html>', 'utf8');

    const stateStore = new StateStore({
      stateFilePath: join(homeDir, 'userData', 'desktop-state.json'),
      homeDir,
    });
    const runtimeRegistry = new RuntimeRegistry({ homeDir });
    vi.spyOn(stateStore, 'setWorkspace').mockImplementation(() => {
      throw new Error('state write failed');
    });

    const host = new DesktopServerHost({
      staticWebDir,
      stateStore,
      runtimeRegistry,
      appVersion: '0.1.0',
      electronExecPath: process.execPath,
      homeDir,
      exporter: noopExporter,
    });

    await expect(host.start(workspaceDir)).rejects.toThrow('state write failed');
    expect(existsSync(runtimeRegistry.filePath)).toBe(false);
    expect(() => host.getStatus()).toThrow(/has not been started/i);
  });

  it('clears previous activeStatus when switchWorkspace fails after closing the prior server', async () => {
    const homeDir = makeTempDir('agentcv-host-switch-fail-');
    const ws1 = join(homeDir, 'ws1');
    const ws2 = join(homeDir, 'ws2');
    const staticWebDir = join(homeDir, 'web-dist');
    mkdirSync(ws1, { recursive: true });
    mkdirSync(ws2, { recursive: true });
    mkdirSync(staticWebDir, { recursive: true });
    writeFileSync(join(ws1, 'resume.md'), '# One\n', 'utf8');
    writeFileSync(join(ws2, 'resume.md'), '# Two\n', 'utf8');
    writeFileSync(join(staticWebDir, 'index.html'), '<html></html>', 'utf8');

    const stateStore = new StateStore({
      stateFilePath: join(homeDir, 'userData', 'desktop-state.json'),
      homeDir,
    });
    const runtimeRegistry = new RuntimeRegistry({ homeDir });
    const host = new DesktopServerHost({
      staticWebDir,
      stateStore,
      runtimeRegistry,
      appVersion: '0.1.0',
      electronExecPath: process.execPath,
      homeDir,
      exporter: noopExporter,
    });

    const initial = await host.start(ws1);
    expect(initial.workspaceDir).toBe(ws1);

    vi.spyOn(runtimeRegistry, 'write').mockImplementationOnce(() => {
      throw new Error('switch failed');
    });

    await expect(host.switchWorkspace(ws2)).rejects.toThrow('switch failed');
    expect(() => host.getStatus()).toThrow(/has not been started/i);
    await expect(fetch(`${initial.serverUrl}/api/health`)).rejects.toThrow();
  });

  it('still closes DevServerHandle when runtimeRegistry.clear throws during rollback', async () => {
    const homeDir = makeTempDir('agentcv-host-clear-fail-');
    const workspaceDir = join(homeDir, 'workspace');
    const staticWebDir = join(homeDir, 'web-dist');
    mkdirSync(workspaceDir, { recursive: true });
    mkdirSync(staticWebDir, { recursive: true });
    writeFileSync(join(workspaceDir, 'resume.md'), '# Hello\n', 'utf8');
    writeFileSync(join(staticWebDir, 'index.html'), '<html></html>', 'utf8');

    const stateStore = new StateStore({
      stateFilePath: join(homeDir, 'userData', 'desktop-state.json'),
      homeDir,
    });
    const runtimeRegistry = new RuntimeRegistry({ homeDir });
    let capturedPort = 0;
    vi.spyOn(runtimeRegistry, 'write').mockImplementation((info) => {
      capturedPort = info.port;
      return info;
    });
    vi.spyOn(runtimeRegistry, 'clear').mockImplementation(() => {
      throw new Error('clear failed');
    });
    vi.spyOn(stateStore, 'setWorkspace').mockImplementation(() => {
      throw new Error('state write failed');
    });

    const host = new DesktopServerHost({
      staticWebDir,
      stateStore,
      runtimeRegistry,
      appVersion: '0.1.0',
      electronExecPath: process.execPath,
      homeDir,
      exporter: noopExporter,
    });

    await expect(host.start(workspaceDir)).rejects.toThrow('state write failed');
    expect(capturedPort).toBeGreaterThan(0);
    await expect(fetch(`http://127.0.0.1:${capturedPort}/api/health`)).rejects.toThrow();
  });
});
