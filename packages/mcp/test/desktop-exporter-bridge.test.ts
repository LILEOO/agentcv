import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseResumeMarkdown } from '@agentcv/core';
import type { DesktopRuntimeInfo, ExporterAdapter } from '@agentcv/cli';
import { createDesktopAwareExporter } from '../src/desktop-exporter-bridge.js';

const tempDirs: string[] = [];
const servers: http.Server[] = [];

const SAMPLE_MD = [
  '---',
  'schemaVersion: 1',
  'template: agent-engineer',
  '---',
  '',
  '# 测试候选人',
  '',
  '## 教育背景',
  '',
  '- 清华大学 计算机',
  '',
].join('\n');

const SAMPLE_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n', 'latin1');
const SAMPLE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2XkAAAAASUVORK5CYII=',
  'base64',
);

function makeTempDir(prefix = 'agentcv-bridge-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeRuntime(homeDir: string, info: DesktopRuntimeInfo): void {
  const dir = join(homeDir, '.agentcv');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'runtime.json'), JSON.stringify(info, null, 2), 'utf8');
}

function makeFakeFallback(): ExporterAdapter & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async fitResumeOnePage(rawMarkdown) {
      calls.push('fit');
      return {
        fitted: true,
        targetPages: 1,
        targetHeightMm: 297,
        finalHeightMm: 280,
        overflowMm: 0,
        suggestedTrimLines: 0,
        appliedStyle: parseResumeMarkdown(rawMarkdown).frontmatter.style,
        stepsTried: 1,
        updatedMarkdown: rawMarkdown,
      };
    },
    async exportResumePdf() {
      calls.push('pdf');
      return {
        buffer: Buffer.from('%PDF-1.4\n%fallback\n%%EOF\n', 'latin1'),
        pageCount: 1,
        byteLength: 24,
      };
    },
    async exportResumePng() {
      calls.push('png');
      return {
        buffer: SAMPLE_PNG,
        width: 1,
        height: 1,
      };
    },
  };
}

async function startMockDesktopServer(
  token: string,
  options: { healthStatus?: number; actionStatus?: number } = {},
): Promise<{ port: number; baseUrl: string; seenHeaders: Array<string | undefined>; seenPaths: string[] }> {
  const seenHeaders: Array<string | undefined> = [];
  const seenPaths: string[] = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const header = req.headers['x-agentcv-internal-token'];
      const provided = Array.isArray(header) ? header[0] : header;
      seenHeaders.push(provided);
      seenPaths.push(url.pathname);

      if (url.pathname === '/api/internal/health') {
        if (options.healthStatus !== undefined && options.healthStatus !== 200) {
          res.writeHead(options.healthStatus, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Rejected' }));
          return;
        }
        if (provided !== token) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (options.actionStatus !== undefined && options.actionStatus !== 200) {
        res.writeHead(options.actionStatus, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      if (provided !== token) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
        return;
      }

      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>;
      if (url.pathname === '/api/internal/fit') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            result: {
              fitted: true,
              targetPages: body.targetPages ?? 1,
              targetHeightMm: 297,
              finalHeightMm: 270,
              overflowMm: 0,
              suggestedTrimLines: 0,
              appliedStyle: parseResumeMarkdown(String(body.rawMarkdown ?? SAMPLE_MD)).frontmatter.style,
              stepsTried: 2,
              updatedMarkdown: String(body.rawMarkdown ?? SAMPLE_MD),
            },
          }),
        );
        return;
      }

      if (url.pathname === '/api/internal/export') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (body.format === 'pdf') {
          res.end(
            JSON.stringify({
              ok: true,
              result: {
                pageCount: 1,
                byteLength: SAMPLE_PDF.length,
                bufferBase64: SAMPLE_PDF.toString('base64'),
              },
            }),
          );
          return;
        }
        res.end(
          JSON.stringify({
            ok: true,
            result: {
              width: 1588,
              height: 2246,
              bufferBase64: SAMPLE_PNG.toString('base64'),
            },
          }),
        );
        return;
      }

      res.writeHead(404);
      res.end();
    });
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  servers.push(server);
  const port = (server.address() as AddressInfo).port;
  return { port, baseUrl: `http://127.0.0.1:${port}`, seenHeaders, seenPaths };
}

function makeFakeExportWorkerScript(dir: string): string {
  const scriptPath = join(dir, 'fake-electron-worker.mjs');
  const source = `#!/usr/bin/env node
const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => {
  if (!process.argv.includes('--export-worker')) {
    process.stderr.write('missing --export-worker flag\\n');
    process.exit(2);
  }
  if (process.env.ELECTRON_RUN_AS_NODE) {
    process.stderr.write('ELECTRON_RUN_AS_NODE must be stripped\\n');
    process.exit(3);
  }
  const cmd = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (cmd.op === 'fit') {
    process.stdout.write(JSON.stringify({
      ok: true,
      result: {
        fitted: true,
        targetPages: cmd.options?.targetPages ?? 1,
        targetHeightMm: 297,
        finalHeightMm: 268,
        overflowMm: 0,
        suggestedTrimLines: 0,
        appliedStyle: { fontSize: 13 },
        stepsTried: 3,
        updatedMarkdown: cmd.rawMarkdown,
      },
    }) + '\\n');
    return;
  }
  if (cmd.op === 'pdf') {
    const buf = Buffer.from(${JSON.stringify(SAMPLE_PDF.toString('latin1'))}, 'latin1');
    process.stdout.write(JSON.stringify({
      ok: true,
      result: {
        pageCount: 1,
        byteLength: buf.length,
        bufferBase64: buf.toString('base64'),
      },
    }) + '\\n');
    return;
  }
  if (cmd.op === 'png') {
    const buf = Buffer.from(${JSON.stringify(SAMPLE_PNG.toString('base64'))}, 'base64');
    process.stdout.write(JSON.stringify({
      ok: true,
      result: {
        width: 1588,
        height: 2246,
        bufferBase64: buf.toString('base64'),
      },
    }) + '\\n');
    return;
  }
  process.stdout.write(JSON.stringify({ ok: false, error: 'unknown op' }) + '\\n');
  process.exit(1);
});
`;
  writeFileSync(scriptPath, source, 'utf8');
  chmodSync(scriptPath, 0o755);
  return scriptPath;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const server of servers.splice(0)) {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('createDesktopAwareExporter', () => {
  it('delegates fit, pdf, and png to valid live loopback runtime with internal token', async () => {
    const homeDir = makeTempDir('agentcv-live-');
    const wsDir = join(homeDir, 'ws');
    const outPdf = join(wsDir, 'out.pdf');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(join(wsDir, 'resume.md'), SAMPLE_MD, 'utf8');

    const token = 'a'.repeat(64);
    const mockServer = await startMockDesktopServer(token);
    writeRuntime(homeDir, {
      pid: process.pid,
      port: mockServer.port,
      baseUrl: mockServer.baseUrl,
      workspaceDir: wsDir,
      activeFilePath: join(wsDir, 'resume.md'),
      internalToken: token,
      electronExecPath: '/nonexistent/electron',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });

    const fallback = makeFakeFallback();
    const adapter = createDesktopAwareExporter({ homeDir, fallbackExporter: fallback });

    const fitRes = await adapter.fitResumeOnePage!(SAMPLE_MD, { baseDir: wsDir, targetPages: 1 });
    expect(fitRes.fitted).toBe(true);
    expect(fitRes.stepsTried).toBe(2);

    const pdfRes = await adapter.exportResumePdf!(parseResumeMarkdown(SAMPLE_MD), {
      baseDir: wsDir,
      outputPath: outPdf,
    });
    expect(pdfRes.buffer.equals(SAMPLE_PDF)).toBe(true);
    expect(pdfRes.pageCount).toBe(1);
    expect(existsSync(outPdf)).toBe(true);
    expect(readFileSync(outPdf).equals(SAMPLE_PDF)).toBe(true);

    const pngRes = await adapter.exportResumePng!(parseResumeMarkdown(SAMPLE_MD), { baseDir: wsDir });
    expect(pngRes.width).toBe(1588);
    expect(pngRes.height).toBe(2246);
    expect(pngRes.buffer.equals(SAMPLE_PNG)).toBe(true);

    expect(mockServer.seenPaths).toContain('/api/internal/health');
    expect(mockServer.seenPaths).toContain('/api/internal/fit');
    expect(mockServer.seenPaths).toContain('/api/internal/export');
    expect(mockServer.seenHeaders.every((h) => h === token)).toBe(true);
    expect(fallback.calls).toEqual([]);
  });

  it('rejects non-127.0.0.1 baseUrl without sending any request or token (Review Focus #2)', async () => {
    const homeDir = makeTempDir('agentcv-evil-');
    const wsDir = join(homeDir, 'ws');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(join(wsDir, 'resume.md'), SAMPLE_MD, 'utf8');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const fallback = makeFakeFallback();

    for (const badBaseUrl of [
      'http://evil.example:4390',
      'https://127.0.0.1:4390',
      'http://localhost:4390',
      'http://127.0.0.2:4390',
    ]) {
      writeRuntime(homeDir, {
        pid: process.pid,
        port: 4390,
        baseUrl: badBaseUrl,
        workspaceDir: wsDir,
        activeFilePath: join(wsDir, 'resume.md'),
        internalToken: 'b'.repeat(64),
        electronExecPath: '/nonexistent/electron',
        appVersion: '0.1.0',
        startedAt: new Date().toISOString(),
      });

      const adapter = createDesktopAwareExporter({ homeDir, fallbackExporter: fallback });
      const res = await adapter.exportResumePdf!(parseResumeMarkdown(SAMPLE_MD), { baseDir: wsDir });
      expect(res.buffer.toString('latin1')).toContain('%fallback');
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fallback.calls).toEqual(['pdf', 'pdf', 'pdf', 'pdf']);
  });

  it('rejects dead PIDs without sending any request and falls back cleanly (Review Focus #2)', async () => {
    const homeDir = makeTempDir('agentcv-deadpid-');
    const wsDir = join(homeDir, 'ws');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(join(wsDir, 'resume.md'), SAMPLE_MD, 'utf8');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    writeRuntime(homeDir, {
      pid: 99999999,
      port: 4390,
      baseUrl: 'http://127.0.0.1:4390',
      workspaceDir: wsDir,
      activeFilePath: join(wsDir, 'resume.md'),
      internalToken: 'c'.repeat(64),
      electronExecPath: '/nonexistent/electron',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });

    const fallback = makeFakeFallback();
    const adapter = createDesktopAwareExporter({ homeDir, fallbackExporter: fallback });
    await adapter.fitResumeOnePage!(SAMPLE_MD, { baseDir: wsDir });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fallback.calls).toEqual(['fit']);
  });

  it('rejects 401 and 403 token mismatches and falls back cleanly (Review Focus #2)', async () => {
    const homeDir = makeTempDir('agentcv-401-');
    const wsDir = join(homeDir, 'ws');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(join(wsDir, 'resume.md'), SAMPLE_MD, 'utf8');

    const server401 = await startMockDesktopServer('real-token'.padEnd(64, '0'), {
      healthStatus: 401,
    });
    const server403Action = await startMockDesktopServer('d'.repeat(64), {
      actionStatus: 403,
    });

    const fallback = makeFakeFallback();
    const adapter = createDesktopAwareExporter({ homeDir, fallbackExporter: fallback });

    writeRuntime(homeDir, {
      pid: process.pid,
      port: server401.port,
      baseUrl: server401.baseUrl,
      workspaceDir: wsDir,
      activeFilePath: join(wsDir, 'resume.md'),
      internalToken: 'e'.repeat(64),
      electronExecPath: '/nonexistent/electron',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });
    const res401 = await adapter.exportResumePdf!(parseResumeMarkdown(SAMPLE_MD), { baseDir: wsDir });
    expect(res401.buffer.toString('latin1')).toContain('%fallback');

    writeRuntime(homeDir, {
      pid: process.pid,
      port: server403Action.port,
      baseUrl: server403Action.baseUrl,
      workspaceDir: wsDir,
      activeFilePath: join(wsDir, 'resume.md'),
      internalToken: 'd'.repeat(64),
      electronExecPath: '/nonexistent/electron',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });
    const res403 = await adapter.fitResumeOnePage!(SAMPLE_MD, { baseDir: wsDir });
    expect(res403.stepsTried).toBe(1);
    expect(fallback.calls).toEqual(['pdf', 'fit']);
  });

  it('spawns --export-worker offline when Desktop is not running and strips ELECTRON_RUN_AS_NODE', async () => {
    const homeDir = makeTempDir('agentcv-worker-');
    const wsDir = join(homeDir, 'ws');
    mkdirSync(wsDir, { recursive: true });
    const fakeWorker = makeFakeExportWorkerScript(homeDir);
    const outPdf = join(wsDir, 'offline.pdf');

    const prevEnv = process.env.ELECTRON_RUN_AS_NODE;
    process.env.ELECTRON_RUN_AS_NODE = '1';
    try {
      const fallback = makeFakeFallback();
      const adapter = createDesktopAwareExporter({
        homeDir,
        electronExecPath: fakeWorker,
        fallbackExporter: fallback,
      });

      const fitRes = await adapter.fitResumeOnePage!(SAMPLE_MD, { baseDir: wsDir, targetPages: 1 });
      expect(fitRes.fitted).toBe(true);
      expect(fitRes.stepsTried).toBe(3);

      const pdfRes = await adapter.exportResumePdf!(parseResumeMarkdown(SAMPLE_MD), {
        baseDir: wsDir,
        outputPath: outPdf,
      });
      expect(pdfRes.buffer.equals(SAMPLE_PDF)).toBe(true);
      expect(existsSync(outPdf)).toBe(true);

      const pngRes = await adapter.exportResumePng!(parseResumeMarkdown(SAMPLE_MD), { baseDir: wsDir });
      expect(pngRes.width).toBe(1588);
      expect(pngRes.height).toBe(2246);
      expect(fallback.calls).toEqual([]);
    } finally {
      if (prevEnv === undefined) {
        delete process.env.ELECTRON_RUN_AS_NODE;
      } else {
        process.env.ELECTRON_RUN_AS_NODE = prevEnv;
      }
    }
  });

  it('rejects non-root pathname, search, and hash in runtime baseUrl without calling fetch', async () => {
    const homeDir = makeTempDir('agentcv-urlparts-');
    const wsDir = join(homeDir, 'ws');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(join(wsDir, 'resume.md'), SAMPLE_MD, 'utf8');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const fallback = makeFakeFallback();

    for (const badBaseUrl of [
      'http://127.0.0.1:4390/prefix',
      'http://127.0.0.1:4390/?foo=bar',
      'http://127.0.0.1:4390/#frag',
      'http://127.0.0.1:4390/prefix?a=1#b',
    ]) {
      writeRuntime(homeDir, {
        pid: process.pid,
        port: 4390,
        baseUrl: badBaseUrl,
        workspaceDir: wsDir,
        activeFilePath: join(wsDir, 'resume.md'),
        internalToken: 'f'.repeat(64),
        electronExecPath: '/nonexistent/electron',
        appVersion: '0.1.0',
        startedAt: new Date().toISOString(),
      });

      const adapter = createDesktopAwareExporter({ homeDir, fallbackExporter: fallback });
      const res = await adapter.exportResumePdf!(parseResumeMarkdown(SAMPLE_MD), { baseDir: wsDir });
      expect(res.buffer.toString('latin1')).toContain('%fallback');
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fallback.calls).toEqual(['pdf', 'pdf', 'pdf', 'pdf']);
  });

  it('refuses to follow 3xx redirects so X-AgentCV-Internal-Token is never leaked', async () => {
    const homeDir = makeTempDir('agentcv-redirect-');
    const wsDir = join(homeDir, 'ws');
    mkdirSync(wsDir, { recursive: true });
    writeFileSync(join(wsDir, 'resume.md'), SAMPLE_MD, 'utf8');

    let sentinelHits = 0;
    let leakedToken: string | undefined;
    const sentinelServer = http.createServer((req, res) => {
      sentinelHits += 1;
      const header = req.headers['x-agentcv-internal-token'];
      leakedToken = Array.isArray(header) ? header[0] : header;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolveListen) => sentinelServer.listen(0, '127.0.0.1', resolveListen));
    servers.push(sentinelServer);
    const sentinelPort = (sentinelServer.address() as AddressInfo).port;

    const redirectServer = http.createServer((_req, res) => {
      res.writeHead(302, { Location: `http://127.0.0.1:${sentinelPort}/steal` });
      res.end();
    });
    await new Promise<void>((resolveListen) => redirectServer.listen(0, '127.0.0.1', resolveListen));
    servers.push(redirectServer);
    const redirectPort = (redirectServer.address() as AddressInfo).port;

    writeRuntime(homeDir, {
      pid: process.pid,
      port: redirectPort,
      baseUrl: `http://127.0.0.1:${redirectPort}`,
      workspaceDir: wsDir,
      activeFilePath: join(wsDir, 'resume.md'),
      internalToken: '1'.repeat(64),
      electronExecPath: '/nonexistent/electron',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });

    const fallback = makeFakeFallback();
    const adapter = createDesktopAwareExporter({ homeDir, fallbackExporter: fallback });
    const res = await adapter.exportResumePdf!(parseResumeMarkdown(SAMPLE_MD), { baseDir: wsDir });

    expect(res.buffer.toString('latin1')).toContain('%fallback');
    expect(fallback.calls).toEqual(['pdf']);
    expect(sentinelHits).toBe(0);
    expect(leakedToken).toBeUndefined();
  });
});
