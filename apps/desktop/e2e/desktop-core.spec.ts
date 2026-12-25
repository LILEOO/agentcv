import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import {
  _electron as electron,
  expect,
  test,
  type ConsoleMessage,
  type Response,
} from '@playwright/test';

const require = createRequire(import.meta.url);
const desktopRoot = resolve(import.meta.dirname, '..');
const mcpBundlePath = join(desktopRoot, '.stage', 'mcp-server', 'mcp.mjs');
const electronExecutablePath = require('electron') as string;

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const EXPECTED_MCP_TOOLS = [
  'read_resume',
  'patch_section',
  'add_section',
  'delete_section',
  'reorder_sections',
  'update_style',
  'search_icons',
  'fit_one_page',
  'export_resume',
  'list_templates',
  'list_resumes',
  'create_resume_from_template',
  'duplicate_resume',
];

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

/**
 * Generates a valid decodable RGB PNG whose base64 encoding exceeds 2 MB,
 * verifying Review Focus #4 (loopback HTML delivery instead of data: URLs).
 */
function generateLargeValidPng(width = 880, height = 880): Buffer {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  // Random incompressible bytes ensure PNG stays well over 2 MB after deflate.
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type: None
    randomBytes(width * 3).copy(raw, rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(2, 9); // color type: RGB
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);

  const idat = deflateSync(raw, { level: 1 });
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function countPdfPages(buffer: Buffer): number {
  const source = buffer.toString('latin1');
  const matches = source.match(/\/Type\s*\/Page(?!s)\b/g);
  return matches ? matches.length : 1;
}

function runProcessWithStdio(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  stdinPayload: string,
  timeoutMs = 30_000,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      rejectPromise(new Error(`Process timed out after ${timeoutMs}ms: ${command}`));
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      rejectPromise(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise({
        code,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
      });
    });

    child.stdin.write(stdinPayload);
    child.stdin.end();
  });
}

function runMcpHandshake(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let buffer = '';
    let stderr = '';
    let initialized = false;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      rejectPromise(new Error(`MCP handshake timed out. stderr=${stderr}`));
    }, 20_000);

    const finish = (err?: Error, tools?: string[]) => {
      clearTimeout(timer);
      child.kill('SIGTERM');
      if (err) rejectPromise(err);
      else resolvePromise(tools ?? []);
    };

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => finish(err));
    child.on('close', (code) => {
      if (!initialized) {
        finish(new Error(`MCP process exited early (code=${code}): ${stderr}`));
      }
    });
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let msg: {
          id?: number;
          error?: { message?: string };
          result?: { tools?: Array<{ name: string }> };
        };
        try {
          msg = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (msg.error) {
          finish(new Error(`MCP RPC error: ${msg.error.message ?? JSON.stringify(msg.error)}`));
          return;
        }
        if (msg.id === 1 && !initialized) {
          initialized = true;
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
        } else if (msg.id === 2) {
          const toolNames = (msg.result?.tools ?? []).map((t) => t.name);
          finish(undefined, toolNames);
          return;
        }
      }
    });

    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'agentcv-desktop-e2e', version: '0.1.0' },
        },
      })}\n`,
    );
  });
}

test('Desktop shell launches with zero external Chrome, handles concurrent >2MB export + fit, runs --export-worker, and serves 13 MCP tools via ELECTRON_RUN_AS_NODE', async () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'agentcv-desktop-home-'));
  const tempUserData = mkdtempSync(join(tmpdir(), 'agentcv-desktop-userdata-'));
  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RUN_AS_NODE') {
      cleanEnv[key] = value;
    }
  }
  cleanEnv.HOME = tempHome;
  cleanEnv.USERPROFILE = tempHome;
  cleanEnv.AGENTCV_CHROME_PATH = '/definitely-missing-chrome';

  let electronApp: Awaited<ReturnType<typeof electron.launch>> | null = null;
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedResponses: string[] = [];

  try {
    electronApp = await electron.launch({
      args: [desktopRoot, `--user-data-dir=${tempUserData}`],
      env: cleanEnv,
    });

    const page = await electronApp.firstWindow();
    page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res: Response) => {
      if (res.status() >= 400) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.waitForSelector('.acv-page', { timeout: 30_000 });
    await page.waitForLoadState('networkidle');

    // Verify preload bridge & loopback origin
    const origin = new URL(page.url()).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

    const bridgeInfo = await page.evaluate(async () => {
      const bridge = (window as unknown as {
        agentcvDesktop?: {
          isDesktop: boolean;
          platform: string;
          getStatus: () => Promise<{
            workspaceDir: string;
            activeFileName: string;
            serverUrl: string;
          }>;
        };
      }).agentcvDesktop;
      if (!bridge) return null;
      return {
        isDesktop: bridge.isDesktop,
        platform: bridge.platform,
        status: await bridge.getStatus(),
      };
    });
    expect(bridgeInfo).not.toBeNull();
    expect(bridgeInfo!.isDesktop).toBe(true);
    expect(bridgeInfo!.platform).toBe(process.platform);
    expect(bridgeInfo!.status.serverUrl).toBe(origin);

    // Verify runtime.json exists with 0o600 permissions
    const runtimePath = join(tempHome, '.agentcv', 'runtime.json');
    expect(existsSync(runtimePath)).toBe(true);
    if (process.platform !== 'win32') {
      expect(statSync(runtimePath).mode & 0o777).toBe(0o600);
    }
    const runtimeJson = JSON.parse(readFileSync(runtimePath, 'utf8'));
    expect(runtimeJson.baseUrl).toBe(origin);
    expect(runtimeJson.internalToken).toMatch(/^[a-f0-9]{64}$/);

    // Verify all visible <img> elements loaded cleanly
    const brokenImages = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return imgs
        .filter((img) => {
          const rect = img.getBoundingClientRect();
          const style = window.getComputedStyle(img);
          const visible =
            rect.width > 0 &&
            rect.height > 0 &&
            style.visibility !== 'hidden' &&
            style.display !== 'none';
          return visible && (!img.complete || img.naturalWidth === 0);
        })
        .map((img) => img.src);
    });
    expect(brokenImages).toEqual([]);

    // Inject a > 2 MB base64 PNG photo into the active resume (Review Focus #4)
    const largePng = generateLargeValidPng(900, 900);
    expect(largePng.length).toBeGreaterThan(2 * 1024 * 1024);
    const largeDataUri = `data:image/png;base64,${largePng.toString('base64')}`;
    expect(largeDataUri.length).toBeGreaterThan(2 * 1024 * 1024);

    const docRes = await fetch(`${origin}/api/doc`);
    expect(docRes.ok).toBe(true);
    const currentDoc = (await docRes.json()) as {
      content: string;
      revision: string;
    };

    const frontmatterCloseIndex = currentDoc.content.indexOf('\n---', 3);
    expect(frontmatterCloseIndex).toBeGreaterThan(0);
    const avatarBlock = [
      'avatar:',
      `  src: "${largeDataUri}"`,
      '  shape: rect',
      '  x: 168',
      '  y: 10',
      '  width: 24',
      '  height: 24',
      '  visible: true',
    ].join('\n');
    const markdownWithPhoto = `${currentDoc.content.slice(0, frontmatterCloseIndex)}\n${avatarBlock}${currentDoc.content.slice(frontmatterCloseIndex)}`;
    const putRes = await fetch(`${origin}/api/doc`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: markdownWithPhoto,
        expectedRevision: currentDoc.revision,
        source: 'web',
        summary: 'Inject >2MB base64 avatar for Electron export E2E',
      }),
    });
    expect(putRes.ok).toBe(true);

    // Confirm the main window actually receives and decodes the >2MB avatar <img>
    await page.waitForSelector('.acv-overlay-avatar img', { timeout: 15_000 });
    const avatarLoaded = await page.evaluate(async () => {
      const img = document.querySelector<HTMLImageElement>('.acv-overlay-avatar img');
      if (!img) return null;
      await img.decode();
      return { complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight };
    });
    expect(avatarLoaded).toEqual({ complete: true, naturalWidth: 900, naturalHeight: 900 });

    // Concurrent POST /api/export/pdf + POST /api/fit (Review Focus #4)
    const [pdfResponse, fitResponse] = await Promise.all([
      fetch(`${origin}/api/export/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }),
      fetch(`${origin}/api/fit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apply: true }),
      }),
    ]);

    expect(pdfResponse.status).toBe(200);
    expect(fitResponse.status).toBe(200);

    const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer());
    expect(pdfBuffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdfBuffer.length).toBeGreaterThan(500_000);
    expect(pdfBuffer.toString('latin1')).toMatch(/\/Subtype\s*\/Image\b/);
    expect(countPdfPages(pdfBuffer)).toBeGreaterThanOrEqual(1);

    const fitJson = (await fitResponse.json()) as {
      finalHeightMm: number;
      applied: boolean;
      stepsTried: number;
    };
    expect(fitJson.applied).toBe(true);
    expect(fitJson.finalHeightMm).toBeGreaterThan(0);
    expect(fitJson.stepsTried).toBeGreaterThanOrEqual(1);

    // Export 2x Retina PNG and verify dimensions >= 1500
    const pngResponse = await fetch(`${origin}/api/export/png`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(pngResponse.status).toBe(200);
    const pngBuffer = Buffer.from(await pngResponse.arrayBuffer());
    expect(pngBuffer.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(pngBuffer.subarray(12, 16).toString('ascii')).toBe('IHDR');
    const pngWidth = pngBuffer.readUInt32BE(16);
    const pngHeight = pngBuffer.readUInt32BE(20);
    expect(pngWidth).toBeGreaterThanOrEqual(1500);
    expect(pngHeight).toBeGreaterThan(1000);

    // Zero leaked hidden BrowserWindow instances
    const openWindowCount = await electronApp.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
    );
    expect(openWindowCount).toBe(1);

    // Runtime assertions on main window
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);

    // Capture a screenshot for manual visual sanity inspection
    await page.screenshot({
      path: join(desktopRoot, 'test-results', 'desktop-core-window.png'),
    });

    // Move & resize main window so before-quit bounds persistence is exercised directly
    const resizedBounds = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.setBounds({ x: 80, y: 60, width: 1180, height: 760 });
      return win.getBounds();
    });

    await electronApp.close();
    electronApp = null;

    // windowBounds should be persisted during before-quit even when app.exit(0) skips win close
    const stateFilePath = join(tempUserData, 'desktop-state.json');
    expect(existsSync(stateFilePath)).toBe(true);
    const savedState = JSON.parse(readFileSync(stateFilePath, 'utf8')) as {
      windowBounds?: { x: number; y: number; width: number; height: number };
    };
    expect(savedState.windowBounds).toMatchObject({
      width: resizedBounds.width,
      height: resizedBounds.height,
    });

    // runtime.json should be cleaned up on graceful exit
    expect(existsSync(runtimePath)).toBe(false);

    // Verify --export-worker standalone stdio mode (no Chrome, no main window)
    const workerResult = await runProcessWithStdio(
      electronExecutablePath,
      [desktopRoot, '--export-worker'],
      cleanEnv,
      JSON.stringify({
        op: 'pdf',
        rawMarkdown: currentDoc.content,
      }),
    );
    expect(workerResult.code, `worker stderr: ${workerResult.stderr}`).toBe(0);
    const workerLines = workerResult.stdout
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    const workerPayload = JSON.parse(workerLines[workerLines.length - 1]) as {
      ok: boolean;
      result?: {
        pageCount: number;
        byteLength: number;
        bufferBase64: string;
      };
      error?: string;
    };
    expect(workerPayload.ok, workerPayload.error).toBe(true);
    const workerPdf = Buffer.from(workerPayload.result!.bufferBase64, 'base64');
    expect(workerPdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(workerPayload.result!.pageCount).toBeGreaterThanOrEqual(1);
    expect(workerPayload.result!.byteLength).toBe(workerPdf.length);

    // Verify ELECTRON_RUN_AS_NODE=1 executes staged .stage/mcp-server/mcp.mjs
    expect(existsSync(mcpBundlePath)).toBe(true);
    const toolNames = await runMcpHandshake(
      electronExecutablePath,
      [mcpBundlePath],
      {
        ...cleanEnv,
        ELECTRON_RUN_AS_NODE: '1',
      },
    );
    expect(toolNames).toHaveLength(13);
    expect([...toolNames].sort()).toEqual([...EXPECTED_MCP_TOOLS].sort());
  } finally {
    if (electronApp) {
      await electronApp.close().catch(() => undefined);
    }
    rmSync(tempHome, { recursive: true, force: true });
    rmSync(tempUserData, { recursive: true, force: true });
  }
});
