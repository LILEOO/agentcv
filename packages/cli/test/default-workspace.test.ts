import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ResumeDocument } from '@agentcv/core';

vi.mock('@agentcv/exporter', () => {
  throw new Error('@agentcv/exporter must not be loaded eagerly');
});

import {
  getGlobalDefaultWorkspaceDir,
  resolveDefaultResumePath,
  resolveExporterAdapter,
  runCli,
} from '../src/index.js';

const tempDirs: string[] = [];

function createTempDir(prefix = 'agentcv-default-ws-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('resolveDefaultResumePath', () => {
  it('resolves an explicit path against cwd with isGlobalDefault false', () => {
    const cwd = createTempDir();
    const homeDir = createTempDir('agentcv-home-');

    const resolved = resolveDefaultResumePath(cwd, {
      explicitPath: './张三 简历.md',
      homeDir,
    });

    expect(resolved).toEqual({
      filePath: join(cwd, '张三 简历.md'),
      workspaceDir: cwd,
      isGlobalDefault: false,
    });
  });

  it('resolves bare invocation to cwd/resume.md when resume.md exists', () => {
    const cwd = createTempDir();
    const homeDir = createTempDir('agentcv-home-');
    writeFileSync(join(cwd, 'resume.md'), '# Test\n', 'utf8');

    const resolved = resolveDefaultResumePath(cwd, { homeDir });

    expect(resolved).toEqual({
      filePath: join(cwd, 'resume.md'),
      workspaceDir: cwd,
      isGlobalDefault: false,
    });
  });

  it('resolves bare invocation to cwd/resume.md when .agentcv directory exists', () => {
    const cwd = createTempDir();
    const homeDir = createTempDir('agentcv-home-');
    mkdirSync(join(cwd, '.agentcv'), { recursive: true });

    const resolved = resolveDefaultResumePath(cwd, { homeDir });

    expect(resolved).toEqual({
      filePath: join(cwd, 'resume.md'),
      workspaceDir: cwd,
      isGlobalDefault: false,
    });
  });

  it('resolves bare invocation to the most recently modified .md under resumes/', () => {
    const cwd = createTempDir();
    const homeDir = createTempDir('agentcv-home-');
    const resumesDir = join(cwd, 'resumes');
    mkdirSync(resumesDir, { recursive: true });

    const olderPath = join(resumesDir, 'a.md');
    const newerPath = join(resumesDir, 'b.md');
    writeFileSync(olderPath, '# Older\n', 'utf8');
    writeFileSync(newerPath, '# Newer\n', 'utf8');
    writeFileSync(join(resumesDir, 'notes.txt'), 'ignored', 'utf8');

    const olderTime = new Date('2026-01-01T00:00:00.000Z');
    const newerTime = new Date('2026-06-01T00:00:00.000Z');
    utimesSync(olderPath, olderTime, olderTime);
    utimesSync(newerPath, newerTime, newerTime);

    const resolved = resolveDefaultResumePath(cwd, { homeDir });

    expect(resolved).toEqual({
      filePath: newerPath,
      workspaceDir: resumesDir,
      isGlobalDefault: false,
    });
  });

  it('falls back to homeDir/Documents/AgentCV/resume.md without polluting cwd', () => {
    const cwd = createTempDir();
    const homeDir = createTempDir('agentcv-home-');

    const resolved = resolveDefaultResumePath(cwd, { homeDir });
    const expectedWorkspaceDir = join(homeDir, 'Documents', 'AgentCV');

    expect(getGlobalDefaultWorkspaceDir(homeDir)).toBe(expectedWorkspaceDir);
    expect(resolved).toEqual({
      filePath: join(expectedWorkspaceDir, 'resume.md'),
      workspaceDir: expectedWorkspaceDir,
      isGlobalDefault: true,
    });
    expect(readdirSync(cwd)).toEqual([]);
    expect(existsSync(join(cwd, '.agentcv'))).toBe(false);
  });
});

describe('resolveExporterAdapter lazy loading', () => {
  it('invokes custom exportResumePdf override without loading @agentcv/exporter', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4\n%%EOF\n');
    const customPdf = vi.fn(async () => ({
      buffer: pdfBuffer,
      pageCount: 1,
      byteLength: pdfBuffer.length,
    }));

    const adapter = resolveExporterAdapter({ exportResumePdf: customPdf });
    const result = await adapter.exportResumePdf({} as ResumeDocument);

    expect(customPdf).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      buffer: pdfBuffer,
      pageCount: 1,
      byteLength: pdfBuffer.length,
    });
  });

  it('throws an actionable error if default exporter is invoked when @agentcv/exporter cannot be loaded', async () => {
    const adapter = resolveExporterAdapter();
    await expect(adapter.exportResumePdf({} as ResumeDocument)).rejects.toThrow(
      /@agentcv\/exporter|playwright-core/i,
    );
  });
});

describe('dev command --no-open and openBrowser hook', () => {
  it('calls openBrowser by default and skips it for --no-open and --json', async () => {
    const cwd = createTempDir();
    writeFileSync(join(cwd, 'resume.md'), '# Test\n', 'utf8');

    const openBrowser = vi.fn(async () => true);
    const startDevServer = vi.fn(async (options: { filePath: string }) => ({
      url: 'http://127.0.0.1:4399',
      wsUrl: 'ws://127.0.0.1:4399/ws',
      port: 4399,
      close: async () => undefined,
      filePath: options.filePath,
    }));

    const stdout: string[] = [];
    const stderr: string[] = [];
    const baseDeps = {
      cwd,
      stdout: (text: string) => stdout.push(text),
      stderr: (text: string) => stderr.push(text),
      openBrowser,
      startDevServer,
    };

    expect(await runCli(['dev', '--port', '0'], baseDeps)).toBe(0);
    expect(openBrowser).toHaveBeenCalledTimes(1);
    expect(openBrowser).toHaveBeenCalledWith('http://127.0.0.1:4399');

    openBrowser.mockClear();
    expect(await runCli(['dev', '--no-open', '--port', '0'], baseDeps)).toBe(0);
    expect(openBrowser).not.toHaveBeenCalled();

    openBrowser.mockClear();
    expect(await runCli(['dev', '--json', '--port', '0'], baseDeps)).toBe(0);
    expect(openBrowser).not.toHaveBeenCalled();

    openBrowser.mockClear();
    expect(await runCli(['--no-open', '--port', '0', '--json'], baseDeps)).toBe(0);
    expect(openBrowser).not.toHaveBeenCalled();
    expect(startDevServer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filePath: join(cwd, 'resume.md'),
        port: 0,
      }),
    );

    openBrowser.mockClear();
    expect(await runCli(['./custom.md', '--no-open', '--port', '0'], baseDeps)).toBe(0);
    expect(startDevServer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filePath: join(cwd, 'custom.md'),
        port: 0,
      }),
    );

    expect(await runCli(['unknown-subcommand'], baseDeps)).toBe(1);
    expect(stderr.join('')).toMatch(/Unknown command: unknown-subcommand/);
  });
});
