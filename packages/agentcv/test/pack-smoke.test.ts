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

describe('agentcv npm package smoke test', () => {
  it(
    'packs all runtime assets and runs cleanly outside the repository',
    async () => {
      const packDir = createTempDir('agentcv-pack-');
      const extractDir = createTempDir('agentcv-extract-');
      const unrelatedCwd = createTempDir('agentcv-unrelated-cwd-');
      const fakeHome = createTempDir('agentcv-fake-home-');

      const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const packResult = spawnSync(
        npmCmd,
        ['pack', '--pack-destination', packDir, '--json'],
        { cwd: packageRoot, encoding: 'utf8' },
      );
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

      const pkgDir = join(extractDir, 'package');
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
});
