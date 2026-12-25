import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { serializeResumeMarkdown, type ResumeDocument } from '@agentcv/core';
import type {
  ExportResumePdfOptions,
  ExportResumePdfResult,
  ExportResumePngOptions,
  ExportResumePngResult,
  FitResumeOnePageOptions,
  FitResumeOnePageResult,
} from '@agentcv/exporter';
import {
  defaultExporterAdapter,
  isProcessAlive,
  readDesktopRuntime,
  type DesktopRuntimeInfo,
  type ExporterAdapter,
} from '@agentcv/cli';

export interface DesktopAwareExporterOptions {
  homeDir?: string;
  electronExecPath?: string;
  electronAppPath?: string;
  fallbackExporter?: Partial<ExporterAdapter>;
}

const HEALTH_TIMEOUT_MS = 1_500;
const REQUEST_TIMEOUT_MS = 60_000;
const WORKER_TIMEOUT_MS = 60_000;

function isStrictlyValidLoopbackRuntime(
  runtime: DesktopRuntimeInfo | null,
): runtime is DesktopRuntimeInfo {
  if (!runtime) return false;
  if (!isProcessAlive(runtime.pid)) return false;
  if (
    typeof runtime.internalToken !== 'string' ||
    runtime.internalToken.trim().length === 0
  ) {
    return false;
  }
  if (
    !Number.isInteger(runtime.port) ||
    runtime.port <= 0 ||
    runtime.port > 65535
  ) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(runtime.baseUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:') return false;
  if (parsed.hostname !== '127.0.0.1') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port !== String(runtime.port)) return false;
  if (parsed.pathname !== '/') return false;
  if (parsed.search !== '') return false;
  if (parsed.hash !== '') return false;
  return true;
}

function getValidatedLiveRuntime(homeDir?: string): DesktopRuntimeInfo | null {
  const runtime = readDesktopRuntime(homeDir);
  return isStrictlyValidLoopbackRuntime(runtime) ? runtime : null;
}

function resolveElectronExecPath(explicit?: string): string | undefined {
  const candidate = (
    explicit ??
    process.env.AGENTCV_ELECTRON_EXEC_PATH ??
    process.env.AGENTCV_DESKTOP_ELECTRON_PATH ??
    ''
  ).trim();
  if (!candidate) return undefined;
  return existsSync(candidate) ? candidate : undefined;
}

function resolveElectronAppPath(explicit?: string): string | undefined {
  const candidate = (
    explicit ??
    process.env.AGENTCV_ELECTRON_APP_PATH ??
    process.env.AGENTCV_DESKTOP_APP_PATH ??
    ''
  ).trim();
  if (!candidate) return undefined;
  return existsSync(candidate) ? candidate : undefined;
}

function writeOutputBuffer(outputPath: string, buffer: Buffer): void {
  const absPath = resolve(outputPath);
  mkdirSync(dirname(absPath), { recursive: true });
  writeFileSync(absPath, buffer);
}

class InternalAuthError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Desktop internal endpoint rejected token (${status})`);
    this.name = 'InternalAuthError';
    this.status = status;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function probeLiveDesktop(runtime: DesktopRuntimeInfo): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `http://127.0.0.1:${runtime.port}/api/internal/health`,
      {
        method: 'GET',
        headers: {
          'X-AgentCV-Internal-Token': runtime.internalToken,
        },
      },
      HEALTH_TIMEOUT_MS,
    );
    if (!res.ok) return false;
    const payload = (await res.json()) as { ok?: boolean };
    return payload?.ok === true;
  } catch {
    return false;
  }
}

async function postLiveInternal<T>(
  runtime: DesktopRuntimeInfo,
  pathname: '/api/internal/fit' | '/api/internal/export',
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetchWithTimeout(
    `http://127.0.0.1:${runtime.port}${pathname}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AgentCV-Internal-Token': runtime.internalToken,
      },
      body: JSON.stringify(body),
    },
    REQUEST_TIMEOUT_MS,
  );
  if (res.status === 401 || res.status === 403) {
    throw new InternalAuthError(res.status);
  }
  const text = await res.text();
  let parsed: { ok?: boolean; result?: T; error?: string } = {};
  try {
    parsed = JSON.parse(text) as { ok?: boolean; result?: T; error?: string };
  } catch {
    throw new Error(`Invalid JSON from desktop internal API (${res.status})`);
  }
  if (!res.ok || parsed.ok !== true || parsed.result === undefined) {
    throw new Error(
      parsed.error ?? `Desktop internal API failed (${res.status})`,
    );
  }
  return parsed.result;
}

function runOfflineExportWorker<T>(
  electronExecPath: string,
  command: Record<string, unknown>,
  electronAppPath?: string,
): Promise<T> {
  return new Promise((resolvePromise, rejectPromise) => {
    const args = electronAppPath
      ? [electronAppPath, '--export-worker']
      : ['--export-worker'];
    const childEnv: NodeJS.ProcessEnv = { ...process.env };
    // MCP itself may be launched via ELECTRON_RUN_AS_NODE=1; the export worker
    // must boot Electron's Chromium runtime instead of plain Node mode.
    delete childEnv.ELECTRON_RUN_AS_NODE;

    const child = spawn(electronExecPath, args, {
      env: childEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      rejectPromise(
        new Error(`AgentCV export worker timed out after ${WORKER_TIMEOUT_MS}ms`),
      );
    }, WORKER_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      rejectPromise(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(stdoutChunks).toString('utf8').trim();
      const stderr = Buffer.concat(stderrChunks).toString('utf8').trim();
      const lastLine = stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .pop();

      if (!lastLine) {
        rejectPromise(
          new Error(
            `AgentCV export worker exited with code ${code ?? 'unknown'} without output${stderr ? `: ${stderr}` : ''}`,
          ),
        );
        return;
      }

      let payload: { ok?: boolean; result?: T; error?: string };
      try {
        payload = JSON.parse(lastLine) as { ok?: boolean; result?: T; error?: string };
      } catch {
        rejectPromise(
          new Error(
            `AgentCV export worker returned invalid JSON${stderr ? `: ${stderr}` : ''}`,
          ),
        );
        return;
      }

      if (code !== 0 || payload.ok !== true || payload.result === undefined) {
        rejectPromise(
          new Error(
            payload.error ??
              `AgentCV export worker failed (code=${code ?? 'unknown'})${stderr ? `: ${stderr}` : ''}`,
          ),
        );
        return;
      }
      resolvePromise(payload.result);
    });

    child.stdin.write(JSON.stringify(command));
    child.stdin.end();
  });
}

function serializeDocumentForTransport(doc: ResumeDocument): string {
  return typeof doc.rawSource === 'string' && doc.rawSource.length > 0
    ? doc.rawSource
    : serializeResumeMarkdown(doc);
}

interface PdfTransportResult {
  pageCount: number;
  byteLength: number;
  bufferBase64: string;
}

interface PngTransportResult {
  width: number;
  height: number;
  bufferBase64: string;
}

export function createDesktopAwareExporter(
  options: DesktopAwareExporterOptions = {},
): Partial<ExporterAdapter> {
  const fallbackFit =
    options.fallbackExporter?.fitResumeOnePage ??
    defaultExporterAdapter.fitResumeOnePage;
  const fallbackPdf =
    options.fallbackExporter?.exportResumePdf ??
    defaultExporterAdapter.exportResumePdf;
  const fallbackPng =
    options.fallbackExporter?.exportResumePng ??
    defaultExporterAdapter.exportResumePng;

  const tryLive = async <T>(
    run: (runtime: DesktopRuntimeInfo) => Promise<T>,
  ): Promise<{ handled: true; value: T } | { handled: false }> => {
    const runtime = getValidatedLiveRuntime(options.homeDir);
    if (!runtime) return { handled: false };

    const healthy = await probeLiveDesktop(runtime);
    if (!healthy) return { handled: false };

    try {
      const value = await run(runtime);
      return { handled: true, value };
    } catch (error) {
      if (error instanceof InternalAuthError) {
        return { handled: false };
      }
      throw error;
    }
  };

  return {
    async fitResumeOnePage(
      rawMarkdown: string,
      opts: FitResumeOnePageOptions = {},
    ): Promise<FitResumeOnePageResult> {
      const live = await tryLive((runtime) =>
        postLiveInternal<FitResumeOnePageResult>(runtime, '/api/internal/fit', {
          rawMarkdown,
          ...(opts.baseDir ? { baseDir: opts.baseDir } : {}),
          ...(typeof opts.targetPages === 'number'
            ? { targetPages: opts.targetPages }
            : {}),
          ...(opts.iconColorMode ? { iconColorMode: opts.iconColorMode } : {}),
        }),
      );
      if (live.handled) {
        return live.value;
      }

      const electronExecPath = resolveElectronExecPath(options.electronExecPath);
      if (electronExecPath) {
        return runOfflineExportWorker<FitResumeOnePageResult>(
          electronExecPath,
          {
            op: 'fit',
            rawMarkdown,
            options: {
              ...(opts.baseDir ? { baseDir: opts.baseDir } : {}),
              ...(typeof opts.targetPages === 'number'
                ? { targetPages: opts.targetPages }
                : {}),
              ...(opts.iconColorMode ? { iconColorMode: opts.iconColorMode } : {}),
            },
          },
          resolveElectronAppPath(options.electronAppPath),
        );
      }

      return fallbackFit(rawMarkdown, opts);
    },

    async exportResumePdf(
      doc: ResumeDocument,
      opts: ExportResumePdfOptions = {},
    ): Promise<ExportResumePdfResult> {
      const rawMarkdown = serializeDocumentForTransport(doc);
      const live = await tryLive((runtime) =>
        postLiveInternal<PdfTransportResult>(runtime, '/api/internal/export', {
          format: 'pdf',
          rawMarkdown,
          ...(opts.baseDir ? { baseDir: opts.baseDir } : {}),
          ...(opts.iconColorMode ? { iconColorMode: opts.iconColorMode } : {}),
        }),
      );
      if (live.handled) {
        const buffer = Buffer.from(live.value.bufferBase64, 'base64');
        if (opts.outputPath) {
          writeOutputBuffer(opts.outputPath, buffer);
        }
        return {
          buffer,
          pageCount: live.value.pageCount,
          byteLength: live.value.byteLength ?? buffer.length,
          ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
        };
      }

      const electronExecPath = resolveElectronExecPath(options.electronExecPath);
      if (electronExecPath) {
        const workerResult = await runOfflineExportWorker<PdfTransportResult>(
          electronExecPath,
          {
            op: 'pdf',
            rawMarkdown,
            options: {
              ...(opts.baseDir ? { baseDir: opts.baseDir } : {}),
              ...(opts.iconColorMode ? { iconColorMode: opts.iconColorMode } : {}),
            },
          },
          resolveElectronAppPath(options.electronAppPath),
        );
        const buffer = Buffer.from(workerResult.bufferBase64, 'base64');
        if (opts.outputPath) {
          writeOutputBuffer(opts.outputPath, buffer);
        }
        return {
          buffer,
          pageCount: workerResult.pageCount,
          byteLength: workerResult.byteLength ?? buffer.length,
          ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
        };
      }

      return fallbackPdf(doc, opts);
    },

    async exportResumePng(
      doc: ResumeDocument,
      opts: ExportResumePngOptions = {},
    ): Promise<ExportResumePngResult> {
      const rawMarkdown = serializeDocumentForTransport(doc);
      const live = await tryLive((runtime) =>
        postLiveInternal<PngTransportResult>(runtime, '/api/internal/export', {
          format: 'png',
          rawMarkdown,
          ...(opts.baseDir ? { baseDir: opts.baseDir } : {}),
          ...(opts.iconColorMode ? { iconColorMode: opts.iconColorMode } : {}),
          ...(typeof opts.deviceScaleFactor === 'number'
            ? { deviceScaleFactor: opts.deviceScaleFactor }
            : {}),
        }),
      );
      if (live.handled) {
        const buffer = Buffer.from(live.value.bufferBase64, 'base64');
        if (opts.outputPath) {
          writeOutputBuffer(opts.outputPath, buffer);
        }
        return {
          buffer,
          width: live.value.width,
          height: live.value.height,
          ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
        };
      }

      const electronExecPath = resolveElectronExecPath(options.electronExecPath);
      if (electronExecPath) {
        const workerResult = await runOfflineExportWorker<PngTransportResult>(
          electronExecPath,
          {
            op: 'png',
            rawMarkdown,
            options: {
              ...(opts.baseDir ? { baseDir: opts.baseDir } : {}),
              ...(opts.iconColorMode ? { iconColorMode: opts.iconColorMode } : {}),
              ...(typeof opts.deviceScaleFactor === 'number'
                ? { deviceScaleFactor: opts.deviceScaleFactor }
                : {}),
            },
          },
          resolveElectronAppPath(options.electronAppPath),
        );
        const buffer = Buffer.from(workerResult.bufferBase64, 'base64');
        if (opts.outputPath) {
          writeOutputBuffer(opts.outputPath, buffer);
        }
        return {
          buffer,
          width: workerResult.width,
          height: workerResult.height,
          ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
        };
      }

      return fallbackPng(doc, opts);
    },
  };
}
