import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseResumeMarkdown } from '@agentcv/core';
import { startDevServer, type DevServerHandle, type ExporterAdapter } from '../src/index.js';

const tempDirs: string[] = [];
const handles: DevServerHandle[] = [];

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

const SAMPLE_PDF = Buffer.from('%PDF-1.4\n%internal-test\n%%EOF\n', 'latin1');
const SAMPLE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2XkAAAAASUVORK5CYII=',
  'base64',
);

function makeTempWorkspace(): { dir: string; filePath: string } {
  const dir = mkdtempSync(join(tmpdir(), 'agentcv-internal-routes-'));
  tempDirs.push(dir);
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, 'resume.md');
  writeFileSync(filePath, SAMPLE_MD, 'utf8');
  return { dir, filePath };
}

function makeFakeExporter(): ExporterAdapter {
  return {
    fitResumeOnePage: vi.fn(async (rawMarkdown) => ({
      fitted: true,
      targetPages: 1,
      targetHeightMm: 297,
      finalHeightMm: 272,
      overflowMm: 0,
      suggestedTrimLines: 0,
      appliedStyle: parseResumeMarkdown(rawMarkdown).frontmatter.style,
      stepsTried: 1,
      updatedMarkdown: rawMarkdown,
    })),
    exportResumePdf: vi.fn(async () => ({
      buffer: SAMPLE_PDF,
      pageCount: 1,
      byteLength: SAMPLE_PDF.length,
    })),
    exportResumePng: vi.fn(async () => ({
      buffer: SAMPLE_PNG,
      width: 1588,
      height: 2246,
    })),
  };
}

afterEach(async () => {
  for (const handle of handles.splice(0)) {
    await handle.close();
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('/api/internal/* loopback endpoints', () => {
  it('returns 404 when internalToken is unset', async () => {
    const { filePath } = makeTempWorkspace();
    const handle = await startDevServer({
      filePath,
      port: 0,
      host: '127.0.0.1',
      exporter: makeFakeExporter(),
    });
    handles.push(handle);

    const health = await fetch(`${handle.url}/api/internal/health`);
    expect(health.status).toBe(404);
    expect(health.headers.get('access-control-allow-origin')).toBeNull();

    const fit = await fetch(`${handle.url}/api/internal/fit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(fit.status).toBe(404);
    expect(fit.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejects missing/wrong token (including OPTIONS) with 403 and omits Access-Control-Allow-Origin', async () => {
    const { filePath } = makeTempWorkspace();
    const token = 'a'.repeat(64);
    const handle = await startDevServer({
      filePath,
      port: 0,
      host: '127.0.0.1',
      internalToken: token,
      exporter: makeFakeExporter(),
    });
    handles.push(handle);

    const missing = await fetch(`${handle.url}/api/internal/health`);
    expect(missing.status).toBe(403);
    expect(missing.headers.get('access-control-allow-origin')).toBeNull();

    const wrong = await fetch(`${handle.url}/api/internal/health`, {
      headers: { 'X-AgentCV-Internal-Token': 'b'.repeat(64) },
    });
    expect(wrong.status).toBe(403);
    expect(wrong.headers.get('access-control-allow-origin')).toBeNull();

    const preflight = await fetch(`${handle.url}/api/internal/health`, {
      method: 'OPTIONS',
    });
    expect(preflight.status).toBe(403);
    expect(preflight.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('serves health, fit, and pdf/png export with 200 on valid token and omits Access-Control-Allow-Origin', async () => {
    const { dir, filePath } = makeTempWorkspace();
    const token = 'c'.repeat(64);
    const exporter = makeFakeExporter();
    const handle = await startDevServer({
      filePath,
      port: 0,
      host: '127.0.0.1',
      internalToken: token,
      exporter,
    });
    handles.push(handle);

    const authHeaders = {
      'X-AgentCV-Internal-Token': token,
      'Content-Type': 'application/json',
    };

    const health = await fetch(`${handle.url}/api/internal/health`, {
      headers: { 'X-AgentCV-Internal-Token': token },
    });
    expect(health.status).toBe(200);
    expect(health.headers.get('access-control-allow-origin')).toBeNull();
    expect(await health.json()).toMatchObject({
      ok: true,
      workspaceRoot: dir,
      filePath,
    });

    const fit = await fetch(`${handle.url}/api/internal/fit`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ rawMarkdown: SAMPLE_MD, targetPages: 1 }),
    });
    expect(fit.status).toBe(200);
    expect(fit.headers.get('access-control-allow-origin')).toBeNull();
    expect(await fit.json()).toMatchObject({
      ok: true,
      result: { fitted: true, targetPages: 1, finalHeightMm: 272 },
    });

    const pdf = await fetch(`${handle.url}/api/internal/export`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ format: 'pdf', rawMarkdown: SAMPLE_MD }),
    });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('access-control-allow-origin')).toBeNull();
    const pdfPayload = (await pdf.json()) as {
      ok: boolean;
      result: { pageCount: number; byteLength: number; bufferBase64: string };
    };
    expect(pdfPayload.ok).toBe(true);
    expect(pdfPayload.result.pageCount).toBe(1);
    expect(Buffer.from(pdfPayload.result.bufferBase64, 'base64').equals(SAMPLE_PDF)).toBe(true);

    const png = await fetch(`${handle.url}/api/internal/export`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ format: 'png', rawMarkdown: SAMPLE_MD }),
    });
    expect(png.status).toBe(200);
    expect(png.headers.get('access-control-allow-origin')).toBeNull();
    const pngPayload = (await png.json()) as {
      ok: boolean;
      result: { width: number; height: number; bufferBase64: string };
    };
    expect(pngPayload.ok).toBe(true);
    expect(pngPayload.result.width).toBe(1588);
    expect(pngPayload.result.height).toBe(2246);
    expect(Buffer.from(pngPayload.result.bufferBase64, 'base64').equals(SAMPLE_PNG)).toBe(true);
  });
});
