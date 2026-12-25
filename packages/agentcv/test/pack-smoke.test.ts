import { afterEach, describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(testDir, '..');
const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function waitForJsonOutput(
  stream: NodeJS.ReadableStream,
  stderrChunks: string[],
  timeoutMs = 10_000,
): Promise<{ url: string; wsUrl: string; port: number; filePath: string }> {
  return new Promise((resolvePromise, rejectPromise) => {
    let buffer = '';
    const timer = setTimeout(() => {
      cleanup();
      rejectPromise(
        new Error(
          `Timed out waiting for server JSON output. stdout=${buffer} stderr=${stderrChunks.join('')}`,
        ),
      );
    }, timeoutMs);

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const trimmed = buffer.trim();
      if (!trimmed.endsWith('}')) return;
      try {
        const parsed = JSON.parse(trimmed) as {
          url: string;
          wsUrl: string;
          port: number;
          filePath: string;
        };
        cleanup();
        resolvePromise(parsed);
      } catch {
        // Keep buffering until the complete JSON object arrives.
      }
    };

    const onEnd = () => {
      cleanup();
      rejectPromise(
        new Error(
          `Process closed before emitting JSON output. stdout=${buffer} stderr=${stderrChunks.join('')}`,
        ),
      );
    };

    const cleanup = () => {
      clearTimeout(timer);
      stream.off('data', onData);
      stream.off('end', onEnd);
    };

    stream.on('data', onData);
    stream.on('end', onEnd);
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function runNpmPack(packDestination: string) {
  const args = ['pack', '--pack-destination', packDestination, '--json'];
  const npmExecPath = process.env.npm_execpath;
  if (npmExecPath && /\bnpm-cli\.js$/i.test(npmExecPath)) {
    return spawnSync(process.execPath, [npmExecPath, ...args], {
      cwd: packageRoot,
      encoding: 'utf8',
    });
  }

  if (process.platform === 'win32') {
    const npmCliBesideNode = join(
      dirname(process.execPath),
      'node_modules',
      'npm',
      'bin',
      'npm-cli.js',
    );
    if (existsSync(npmCliBesideNode)) {
      return spawnSync(process.execPath, [npmCliBesideNode, ...args], {
        cwd: packageRoot,
        encoding: 'utf8',
      });
    }
    const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
    return spawnSync(
      'cmd.exe',
      ['/d', '/s', '/c', ['npm', ...args].map(quote).join(' ')],
      {
        cwd: packageRoot,
        encoding: 'utf8',
        windowsVerbatimArguments: true,
      },
    );
  }

  return spawnSync('npm', args, {
    cwd: packageRoot,
    encoding: 'utf8',
  });
}

function createJsonRpcReader(stream: NodeJS.ReadableStream, stderrChunks: string[]) {
  let buffer = '';
  const queue: Array<Record<string, unknown>> = [];
  const waiters: Array<{
    resolve: (msg: Record<string, unknown>) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  stream.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    let newlineIndex = buffer.indexOf('\n');
    while (newlineIndex >= 0) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);
      if (line.length > 0) {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(line) as Record<string, unknown>;
        } catch (error) {
          const err = new Error(
            `Invalid MCP JSON-RPC line "${line}": ${error instanceof Error ? error.message : String(error)}`,
          );
          const waiter = waiters.shift();
          if (waiter) {
            clearTimeout(waiter.timer);
            waiter.reject(err);
          }
          newlineIndex = buffer.indexOf('\n');
          continue;
        }
        const waiter = waiters.shift();
        if (waiter) {
          clearTimeout(waiter.timer);
          waiter.resolve(parsed);
        } else {
          queue.push(parsed);
        }
      }
      newlineIndex = buffer.indexOf('\n');
    }
  });

  stream.on('end', () => {
    while (waiters.length > 0) {
      const waiter = waiters.shift()!;
      clearTimeout(waiter.timer);
      waiter.reject(
        new Error(
          `MCP stream closed early. remaining=${buffer} stderr=${stderrChunks.join('')}`,
        ),
      );
    }
  });

  return {
    next(timeoutMs = 10_000): Promise<Record<string, unknown>> {
      const queued = queue.shift();
      if (queued) return Promise.resolve(queued);
      return new Promise((resolvePromise, rejectPromise) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((item) => item.timer === timer);
          if (idx >= 0) waiters.splice(idx, 1);
          rejectPromise(
            new Error(
              `Timed out waiting for MCP response. buffer=${buffer} stderr=${stderrChunks.join('')}`,
            ),
          );
        }, timeoutMs);
        waiters.push({ resolve: resolvePromise, reject: rejectPromise, timer });
      });
    },
  };
}

function packAndExtractPackage(): string {
  const packDir = createTempDir('agentcv-pack-');
  const extractDir = createTempDir('agentcv-extract-');

  const packResult = runNpmPack(packDir);
  expect(packResult.status, packResult.stderr).toBe(0);

  const packedEntries = JSON.parse(packResult.stdout) as Array<{
    filename: string;
  }>;
  expect(packedEntries.length).toBeGreaterThan(0);
  const tarballPath = join(packDir, packedEntries[0]!.filename);
  expect(existsSync(tarballPath)).toBe(true);

  const tarResult = spawnSync(
    'tar',
    ['-xzf', tarballPath, '-C', extractDir],
    { encoding: 'utf8' },
  );
  expect(tarResult.status, tarResult.stderr).toBe(0);

  return join(extractDir, 'package');
}

describe('agentcv npm package smoke test', () => {
  it(
    'packs all runtime assets and runs cleanly outside the repository',
    async () => {
      const pkgDir = packAndExtractPackage();
      const unrelatedCwd = createTempDir('agentcv-unrelated-cwd-');
      const fakeHome = createTempDir('agentcv-fake-home-');
      for (const relPath of [
        'LICENSE',
        'README.md',
        'web-dist/index.html',
        'skills/agentcv/SKILL.md',
        'skills/agentcv-coach/SKILL.md',
        'dist/cli.mjs',
        'dist/mcp.mjs',
      ]) {
        expect(existsSync(join(pkgDir, ...relPath.split('/'))), relPath).toBe(
          true,
        );
      }

      for (const binFile of ['dist/cli.mjs', 'dist/mcp.mjs']) {
        const source = readFileSync(join(pkgDir, ...binFile.split('/')), 'utf8');
        expect(source.startsWith('#!/usr/bin/env node\n')).toBe(true);
        expect(source.slice('#!/usr/bin/env node\n'.length)).not.toMatch(
          /^#!/m,
        );
      }

      const stderrChunks: string[] = [];
      const child = spawn(
        process.execPath,
        [join(pkgDir, 'dist', 'cli.mjs'), '--no-open', '--port', '0', '--json'],
        {
          cwd: unrelatedCwd,
          env: {
            ...process.env,
            HOME: fakeHome,
            USERPROFILE: fakeHome,
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      child.stderr.on('data', (chunk: Buffer) => {
        stderrChunks.push(chunk.toString('utf8'));
      });

      try {
        const info = await waitForJsonOutput(child.stdout, stderrChunks);
        expect(info.port).toBeGreaterThan(0);
        expect(info.filePath).toBe(
          join(fakeHome, 'Documents', 'AgentCV', 'resume.md'),
        );
        expect(existsSync(info.filePath)).toBe(true);
        expect(readdirSync(unrelatedCwd)).toEqual([]);
        expect(existsSync(join(unrelatedCwd, '.agentcv'))).toBe(false);

        const htmlRes = await fetch(`${info.url}/`);
        expect(htmlRes.status).toBe(200);
        const html = await htmlRes.text();
        expect(html).toContain('agentcv-runtime');
        expect(html).toContain('root');

        const docRes = await fetch(`${info.url}/api/doc`);
        expect(docRes.status).toBe(200);
        const docPayload = (await docRes.json()) as {
          content: string;
          revision: string;
          path: string;
        };
        expect(docPayload.path).toBe(info.filePath);
        expect(docPayload.content.length).toBeGreaterThan(10);
        expect(docPayload.revision).toMatch(/^[0-9a-f]{64}$/);
      } finally {
        const exitPromise = new Promise<void>((resolveExit) => {
          if (child.exitCode !== null || child.signalCode !== null) {
            resolveExit();
            return;
          }
          child.once('exit', () => resolveExit());
        });
        child.kill('SIGTERM');
        await exitPromise;
      }
    },
    30_000,
  );

  it(
    'runs agentcv mcp subcommand handshake outside the repository without double-executing main',
    async () => {
      const pkgDir = packAndExtractPackage();
      const unrelatedCwd = createTempDir('agentcv-mcp-cwd-');
      const fakeHome = createTempDir('agentcv-mcp-home-');
      const stderrChunks: string[] = [];

      const child = spawn(
        process.execPath,
        [join(pkgDir, 'dist', 'cli.mjs'), 'mcp'],
        {
          cwd: unrelatedCwd,
          env: {
            ...process.env,
            HOME: fakeHome,
            USERPROFILE: fakeHome,
          },
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      child.stderr.on('data', (chunk: Buffer) => {
        stderrChunks.push(chunk.toString('utf8'));
      });
      const reader = createJsonRpcReader(child.stdout, stderrChunks);

      try {
        child.stdin.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
              protocolVersion: '2024-11-05',
              capabilities: {},
              clientInfo: { name: 'pack-smoke', version: '0.1.0' },
            },
          })}\n`,
        );
        const initResponse = await reader.next();
        expect(initResponse.id).toBe(1);
        expect(
          (initResponse.result as { serverInfo?: { name?: string } })?.serverInfo
            ?.name,
        ).toBe('agentcv');

        child.stdin.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            method: 'notifications/initialized',
          })}\n`,
        );
        child.stdin.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/list',
            params: {},
          })}\n`,
        );
        const listResponse = await reader.next();
        expect(listResponse.id).toBe(2);
        const tools = (
          listResponse.result as { tools?: Array<{ name: string }> }
        )?.tools;
        expect(tools?.length).toBe(13);
        expect(tools?.map((tool) => tool.name)).toContain('read_resume');
        expect(tools?.map((tool) => tool.name)).toContain('export_resume');
        expect(stderrChunks.join('')).toBe('');
      } finally {
        child.stdin.end();
        const exitPromise = new Promise<void>((resolveExit) => {
          if (child.exitCode !== null || child.signalCode !== null) {
            resolveExit();
            return;
          }
          child.once('exit', () => resolveExit());
        });
        child.kill('SIGTERM');
        await exitPromise;
      }
    },
    30_000,
  );
});
