import { afterEach, describe, expect, it, vi } from 'vitest';
import type http from 'node:http';
import { Readable } from 'node:stream';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  computeRevision,
  parseResumeMarkdown,
  updateFrontmatter,
} from '@agentcv/core';
import {
  createDevServerRuntime,
  type DevServerBroadcast,
  type DevServerRuntime,
} from '../src/server.js';
import { WorkspaceService } from '../src/workspace.js';

const tempDirs: string[] = [];

function createTempDir(prefix = 'agentcv-server-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeResume(dir: string, content?: string): string {
  const file = join(dir, 'resume.md');
  writeFileSync(
    file,
    content ??
      [
        '---',
        'schemaVersion: 1',
        'template: agent-engineer',
        'style:',
        '  themeColor: "#c8433d"',
        '---',
        '',
        '# 张启航',
        '',
        '## 教育背景',
        '',
        '- 原始教育内容',
        '',
        '## 实习经历',
        '',
        '- 原始实习内容',
        '',
      ].join('\n'),
    'utf8',
  );
  return file;
}

function createFakeExporter() {
  const pdfBuffer = Buffer.from('%PDF-1.4\n% fake chromium pdf\n%%EOF\n');
  const pngBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
  ]);

  const fitResumeOnePage = vi.fn(
    async (
      rawMarkdown: string,
      options: { targetPages?: number } = {},
    ) => {
      const parsed = parseResumeMarkdown(rawMarkdown);
      const appliedStyle = { ...parsed.frontmatter.style, marginY: 9 };
      return {
        fitted: true,
        targetPages: options.targetPages ?? 1,
        targetHeightMm: 297,
        finalHeightMm: 266,
        overflowMm: 0,
        suggestedTrimLines: 0,
        appliedStyle,
        stepsTried: 2,
        updatedMarkdown: updateFrontmatter(rawMarkdown, {
          style: appliedStyle,
        }),
      };
    },
  );

  const exportResumePdf = vi.fn(async () => ({
    buffer: pdfBuffer,
    pageCount: 1,
    byteLength: pdfBuffer.length,
  }));
  const exportResumePng = vi.fn(async () => ({
    buffer: pngBuffer,
    width: 794,
    height: 1123,
    byteLength: pngBuffer.length,
  }));

  return {
    fitResumeOnePage,
    exportResumePdf,
    exportResumePng,
    pdfBuffer,
    pngBuffer,
  };
}

interface TestResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: Buffer;
  json<T>(): T;
  text(): string;
}

function createResponseSink(): {
  res: http.ServerResponse;
  snapshot: () => TestResponse;
} {
  let statusCode = 200;
  let headersSent = false;
  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];

  const res = {
    get headersSent() {
      return headersSent;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      headers[name.toLowerCase()] = Array.isArray(value)
        ? value.join(', ')
        : String(value);
      return res;
    },
    writeHead(
      status: number,
      responseHeaders?: Record<string, string | number | readonly string[]>,
    ) {
      statusCode = status;
      if (responseHeaders) {
        for (const [name, value] of Object.entries(responseHeaders)) {
          headers[name.toLowerCase()] = Array.isArray(value)
            ? value.join(', ')
            : String(value);
        }
      }
      headersSent = true;
      return res;
    },
    end(chunk?: string | Buffer | Uint8Array) {
      if (typeof chunk === 'string') {
        chunks.push(Buffer.from(chunk));
      } else if (chunk !== undefined) {
        chunks.push(Buffer.from(chunk));
      }
      headersSent = true;
      return res;
    },
  } as unknown as http.ServerResponse;

  return {
    res,
    snapshot: () => {
      const body = Buffer.concat(chunks);
      return {
        statusCode,
        headers: { ...headers },
        body,
        json<T>() {
          return JSON.parse(body.toString('utf8')) as T;
        },
        text() {
          return body.toString('utf8');
        },
      };
    },
  };
}

async function request(
  runtime: DevServerRuntime,
  method: string,
  url: string,
  body?: unknown,
): Promise<TestResponse> {
  const stream = new Readable({ read() {} });
  if (body !== undefined) {
    const payload =
      Buffer.isBuffer(body)
        ? body
        : typeof body === 'string'
          ? Buffer.from(body, 'utf8')
          : Buffer.from(JSON.stringify(body), 'utf8');
    stream.push(payload);
  }
  stream.push(null);

  const req = Object.assign(stream, {
    method,
    url,
    headers: {},
  }) as unknown as http.IncomingMessage;
  const { res, snapshot } = createResponseSink();
  await runtime.handleRequest(req, res);
  return snapshot();
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('cli dev server tracer bullet', () => {
  it('serves GET /api/doc and persists PUT /api/doc to disk', async () => {
    const dir = createTempDir();
    const file = writeResume(dir);
    const runtime = await createDevServerRuntime({ filePath: file });
    const broadcasts: DevServerBroadcast[] = [];
    runtime.subscribe((event) => broadcasts.push(event));

    const health = await request(runtime, 'GET', '/api/health');
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ ok: true, filePath: file });

    const docRes = await request(runtime, 'GET', '/api/doc');
    expect(docRes.statusCode).toBe(200);
    const doc = docRes.json<{
      path: string;
      content: string;
      revision: string;
      parsed: { sections: unknown[] };
      historyCount: number;
    }>();
    expect(doc.path).toBe(file);
    expect(doc.content).toContain('# 张启航');
    expect(doc.parsed.sections.length).toBeGreaterThan(0);
    expect(doc.historyCount).toBe(0);

    const updated = '---\ntemplate: agent-engineer\n---\n# Updated\n';
    const putRes = await request(runtime, 'PUT', '/api/doc', {
      content: updated,
      expectedRevision: doc.revision,
      source: 'web',
      summary: '浏览器保存',
    });
    expect(putRes.statusCode).toBe(200);
    expect(readFileSync(file, 'utf8')).toBe(updated);
    expect(broadcasts).toHaveLength(1);
    expect(broadcasts[0]).toMatchObject({
      type: 'doc_updated',
      revision: computeRevision(updated),
      content: updated,
      source: 'web',
      summary: '浏览器保存',
    });
  });
});

describe('cli dev server HTTP API', () => {
  it('handles doc conflicts, history restore, icon and asset APIs, fit, and binary exports', async () => {
    const dir = createTempDir();
    const file = writeResume(dir);
    const initialContent = readFileSync(file, 'utf8');
    const fakeExporter = createFakeExporter();
    const runtime = await createDevServerRuntime({
      filePath: file,
      exporter: fakeExporter,
    });

    const docRes = await request(runtime, 'GET', '/api/doc');
    const doc = docRes.json<{
      path: string;
      content: string;
      revision: string;
      parsed: unknown;
      historyCount: number;
    }>();
    expect(docRes.statusCode).toBe(200);
    expect(doc.path).toBe(file);
    expect(doc.historyCount).toBe(0);

    const updatedContent = doc.content.replace(
      '- 原始教育内容',
      '- HTTP 更新教育内容',
    );
    const putRes = await request(runtime, 'PUT', '/api/doc', {
      content: updatedContent,
      expectedRevision: doc.revision,
      source: 'web',
      summary: '浏览器保存教育背景',
      sectionId: 'sec-教育背景',
    });
    const putBody = putRes.json<{ revision: string; snapshotId: string }>();
    expect(putRes.statusCode).toBe(200);
    expect(putBody.revision).toBe(computeRevision(updatedContent));

    const conflictRes = await request(runtime, 'PUT', '/api/doc', {
      content: doc.content,
      expectedRevision: doc.revision,
      summary: '过时写入',
    });
    const conflictBody = conflictRes.json<Record<string, unknown>>();
    expect(conflictRes.statusCode).toBe(409);
    expect(conflictBody).toMatchObject({
      error: 'Revision conflict',
      currentRevision: putBody.revision,
      currentContent: updatedContent,
      latestSummary: '浏览器保存教育背景',
    });
    expect(readFileSync(file, 'utf8')).toBe(updatedContent);

    const historyRes = await request(runtime, 'GET', '/api/history');
    const history = historyRes.json<
      Array<{
        id: string;
        revision: string;
        source: string;
        summary: string;
        sectionId?: string;
      }>
    >();
    expect(historyRes.statusCode).toBe(200);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      id: putBody.snapshotId,
      revision: doc.revision,
      source: 'web',
      summary: '浏览器保存教育背景',
      sectionId: 'sec-教育背景',
    });

    const restoreRes = await request(runtime, 'POST', '/api/history/restore', {
      snapshotId: history[0]!.id,
      expectedRevision: putBody.revision,
    });
    const restoreBody = restoreRes.json<{
      revision: string;
      content: string;
    }>();
    expect(restoreRes.statusCode).toBe(200);
    expect(readFileSync(file, 'utf8')).toBe(initialContent);
    expect(restoreBody.content).toBe(initialContent);
    expect(restoreBody.revision).toBe(computeRevision(initialContent));

    const iconsRes = await request(
      runtime,
      'GET',
      `/api/icons?q=${encodeURIComponent('字节')}&category=tech-brand`,
    );
    const iconsBody = iconsRes.json<{
      icons: Array<{ slug: string; usage: string }>;
    }>();
    expect(iconsRes.statusCode).toBe(200);
    expect(
      iconsBody.icons.some(
        (icon) => icon.slug === 'bytedance' && icon.usage === 'icon:bytedance',
      ),
    ).toBe(true);

    const safeSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
    const addIconRes = await request(runtime, 'POST', '/api/icons', {
      slug: 'zju',
      name: '浙江大学',
      aliases: ['浙大'],
      format: 'svg',
      filename: 'zju.svg',
      contentBase64: Buffer.from(safeSvg, 'utf8').toString('base64'),
    });
    const addedIcon = addIconRes.json<{ slug: string; usage: string }>();
    expect(addIconRes.statusCode).toBe(200);
    expect(addedIcon).toMatchObject({ slug: 'zju', usage: 'icon:zju' });

    const customSearchRes = await request(
      runtime,
      'GET',
      `/api/icons?q=${encodeURIComponent('浙大')}`,
    );
    const customSearch = customSearchRes.json<{
      icons: Array<{ slug: string }>;
    }>();
    expect(customSearch.icons.some((icon) => icon.slug === 'zju')).toBe(true);

    const unsafeIconRes = await request(runtime, 'POST', '/api/icons', {
      slug: 'unsafe',
      format: 'svg',
      filename: 'unsafe.svg',
      contentBase64: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
        'utf8',
      ).toString('base64'),
    });
    expect(unsafeIconRes.statusCode).toBe(400);

    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03,
    ]);
    const assetRes = await request(runtime, 'POST', '/api/assets', {
      filename: 'avatar.png',
      contentBase64: pngBytes.toString('base64'),
      mimeType: 'image/png',
    });
    const assetBody = assetRes.json<{
      relativePath: string;
      url: string;
    }>();
    expect(assetRes.statusCode).toBe(200);
    expect(assetBody).toEqual({
      relativePath: './.agentcv/assets/avatar.png',
      url: '/api/assets/avatar.png',
    });

    const serveAssetRes = await request(
      runtime,
      'GET',
      assetBody.url,
    );
    expect(serveAssetRes.statusCode).toBe(200);
    expect(serveAssetRes.headers['content-type']).toContain('image/png');
    expect(serveAssetRes.body.equals(pngBytes)).toBe(true);

    writeFileSync(join(dir, 'secret.txt'), 'TOP_SECRET', 'utf8');
    const traversalRes = await request(
      runtime,
      'GET',
      '/api/assets/..%2Fsecret.txt',
    );
    expect(traversalRes.statusCode).toBe(404);
    symlinkSync(
      join(dir, 'secret.txt'),
      join(dir, '.agentcv', 'assets', 'leak.png'),
    );
    const symlinkRes = await request(runtime, 'GET', '/api/assets/leak.png');
    expect(symlinkRes.statusCode).toBe(404);

    const beforeFit = readFileSync(file, 'utf8');
    const fitDryRes = await request(runtime, 'POST', '/api/fit', {
      targetPages: 1,
      apply: false,
    });
    const fitDry = fitDryRes.json<{
      applied: boolean;
      revision: string;
    }>();
    expect(fitDryRes.statusCode).toBe(200);
    expect(fitDry.applied).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe(beforeFit);

    const fitRes = await request(runtime, 'POST', '/api/fit', {
      targetPages: 1,
      apply: true,
    });
    const fitBody = fitRes.json<{
      applied: boolean;
      revision: string;
      fitted: boolean;
      overflowMm: number;
    }>();
    expect(fitRes.statusCode).toBe(200);
    expect(fitBody).toMatchObject({
      applied: true,
      fitted: true,
      overflowMm: 0,
    });
    expect(fitBody.revision).not.toBe(fitDry.revision);
    expect(
      parseResumeMarkdown(readFileSync(file, 'utf8')).frontmatter.style.marginY,
    ).toBe(9);
    expect(fakeExporter.fitResumeOnePage).toHaveBeenCalled();

    const pdfRes = await request(runtime, 'POST', '/api/export/pdf', {});
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['content-disposition']).toContain(
      'filename="resume.pdf"',
    );
    expect(pdfRes.body.equals(fakeExporter.pdfBuffer)).toBe(true);

    const pngRes = await request(runtime, 'POST', '/api/export/png', {});
    expect(pngRes.statusCode).toBe(200);
    expect(pngRes.headers['content-type']).toContain('image/png');
    expect(pngRes.headers['content-disposition']).toContain(
      'filename="resume.png"',
    );
    expect(pngRes.body.equals(fakeExporter.pngBuffer)).toBe(true);
  });
});

describe('cli dev server watcher synchronization', () => {
  it('deduplicates own HTTP writes and broadcasts external edits with journal metadata', async () => {
    const dir = createTempDir();
    const file = writeResume(dir);
    const runtime = await createDevServerRuntime({
      filePath: file,
      exporter: createFakeExporter(),
    });
    const broadcasts: DevServerBroadcast[] = [];
    const unsubscribe = runtime.subscribe((event) => broadcasts.push(event));

    const docRes = await request(runtime, 'GET', '/api/doc');
    const doc = docRes.json<{ content: string; revision: string }>();

    const httpContent = doc.content.replace(
      '- 原始教育内容',
      '- 浏览器写入内容',
    );
    const putRes = await request(runtime, 'PUT', '/api/doc', {
      content: httpContent,
      expectedRevision: doc.revision,
      source: 'web',
      summary: '浏览器保存',
    });
    const putBody = putRes.json<{ revision: string }>();
    expect(putRes.statusCode).toBe(200);
    expect(runtime.lastKnownRevision).toBe(putBody.revision);
    expect(
      broadcasts.filter(
        (message) =>
          message.type === 'doc_updated' &&
          message.revision === putBody.revision,
      ),
    ).toHaveLength(1);

    runtime.handleFileChange(file);
    runtime.handleFileChange(file);
    expect(
      broadcasts.filter(
        (message) =>
          message.type === 'doc_updated' &&
          message.revision === putBody.revision,
      ),
    ).toHaveLength(1);

    const externalWorkspace = new WorkspaceService(file);
    const externalContent = readFileSync(file, 'utf8').replace(
      '- 原始实习内容',
      '- MCP Agent 写入的实习内容',
    );
    const externalWrite = await externalWorkspace.writeAtomic({
      content: externalContent,
      expectedRevision: putBody.revision,
      source: 'agent',
      summary: 'Agent 更新实习经历',
      sectionId: 'sec-实习经历',
    });
    runtime.handleFileChange(file);
    runtime.handleFileChange(file);
    const externalMessages = broadcasts.filter(
      (message) => message.revision === externalWrite.revision,
    );
    expect(externalMessages).toHaveLength(1);
    expect(externalMessages[0]).toMatchObject({
      type: 'doc_updated',
      revision: externalWrite.revision,
      content: externalContent,
      source: 'agent',
      summary: 'Agent 更新实习经历',
      sectionId: 'sec-实习经历',
    });

    const directContent = externalContent.replace(
      '- MCP Agent 写入的实习内容',
      '- 直接编辑文件内容',
    );
    writeFileSync(file, directContent, 'utf8');
    const directRevision = computeRevision(directContent);
    runtime.handleFileChange(file);
    runtime.handleFileChange(file);
    const directMessages = broadcasts.filter(
      (message) => message.revision === directRevision,
    );
    expect(directMessages).toHaveLength(1);
    expect(directMessages[0]).toMatchObject({
      type: 'doc_updated',
      revision: directRevision,
      content: directContent,
      source: 'agent',
      summary: '检测到外部文件更新',
    });
    expect(directMessages[0]?.sectionId).toBeUndefined();

    unsubscribe();
  });
});

describe('cli dev server static web serving', () => {
  it('serves built web assets with SPA fallback and blocks traversal', async () => {
    const dir = createTempDir();
    const file = writeResume(dir);
    const staticDir = join(dir, 'web-dist');
    mkdirSync(join(staticDir, 'assets'), { recursive: true });
    writeFileSync(
      join(staticDir, 'index.html'),
      '<!doctype html><html><body><div id="root">AgentCV Web</div></body></html>',
      'utf8',
    );
    writeFileSync(
      join(staticDir, 'assets', 'app.js'),
      'console.log("agentcv web");',
      'utf8',
    );

    const runtime = await createDevServerRuntime({
      filePath: file,
      staticWebDir: staticDir,
    });

    const indexRes = await request(runtime, 'GET', '/');
    expect(indexRes.statusCode).toBe(200);
    expect(indexRes.headers['content-type']).toContain('text/html');
    expect(indexRes.text()).toContain('AgentCV Web');

    const jsRes = await request(runtime, 'GET', '/assets/app.js');
    expect(jsRes.statusCode).toBe(200);
    expect(jsRes.headers['content-type']).toContain('javascript');
    expect(jsRes.text()).toContain('agentcv web');

    const fallbackRes = await request(
      runtime,
      'GET',
      '/some/client/route',
    );
    expect(fallbackRes.statusCode).toBe(200);
    expect(fallbackRes.text()).toContain('AgentCV Web');

    const missingAssetRes = await request(
      runtime,
      'GET',
      '/assets/missing.js',
    );
    expect(missingAssetRes.statusCode).toBe(404);

    const traversalRes = await request(
      runtime,
      'GET',
      '/..%2Fresume.md',
    );
    expect(traversalRes.statusCode).toBe(404);
    expect(traversalRes.text()).not.toContain('# 张启航');
  });
});
