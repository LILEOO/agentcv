import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { AddressInfo } from 'node:net';
import chokidar from 'chokidar';
import { WebSocketServer, WebSocket } from 'ws';
import { computeRevision, parseResumeMarkdown } from '@agentcv/core';
import { AGENT_ENGINEER_STARTER } from '@agentcv/templates';
import {
  RevisionConflictError,
  WorkspaceService,
  WorkspaceValidationError,
  type RevisionSource,
  type WorkspaceReadResult,
} from './workspace.js';
import {
  createResumeFile,
  duplicateResumeFile,
  listWorkspaceResumes,
  renameResumeFile,
  resolveExistingResumeFile,
  trashResumeFile,
} from './resumes-manager.js';
import {
  resolveExporterAdapter,
  type ExporterAdapter,
  type ExporterAdapterOverrides,
} from './exporter-adapter.js';

export interface DevServerRuntimeOptions {
  filePath: string;
  staticWebDir?: string;
  exporter?: ExporterAdapterOverrides;
  fitResumeOnePage?: ExporterAdapter['fitResumeOnePage'];
  internalToken?: string;
  onActiveFileChange?: (filePath: string) => void | Promise<void>;
}

export interface DevServerOptions extends DevServerRuntimeOptions {
  port?: number;
  host?: string;
}

export interface DevServerBroadcast {
  type: 'doc_updated';
  revision: string;
  content: string;
  source: RevisionSource;
  summary: string;
  sectionId?: string;
  fileName?: string;
}

export interface DevServerRuntime {
  readonly workspaceRoot: string;
  readonly filePath: string;
  readonly lastKnownRevision: string;
  readonly exporter: ExporterAdapter;
  handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void>;
  handleFileChange(changedPath?: string): void;
  subscribe(listener: (event: DevServerBroadcast) => void): () => void;
  onActiveFileChange(
    listener: (filePath: string) => void | Promise<void>,
  ): () => void;
}

export interface DevServerHandle {
  url: string;
  wsUrl: string;
  port: number;
  close: () => Promise<void>;
}

const MAX_JSON_BODY_BYTES = 16 * 1024 * 1024;
const MAX_INTERNAL_JSON_BODY_BYTES = 64 * 1024 * 1024;
const ICON_CATEGORIES = new Set(['tech-brand', 'contact-ui', 'custom']);
const ASSET_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};
const STATIC_MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

function readJsonBody(
  req: http.IncomingMessage,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<unknown> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        rejectBody(new HttpError(413, 'Request body is too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) {
        resolveBody({});
        return;
      }
      try {
        resolveBody(JSON.parse(text) as unknown);
      } catch {
        rejectBody(new HttpError(400, 'Invalid JSON body'));
      }
    });
    req.on('error', rejectBody);
  });
}

function verifyInternalToken(
  req: http.IncomingMessage,
  expectedToken: string,
): boolean {
  const rawHeader = req.headers['x-agentcv-internal-token'];
  const provided = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof provided !== 'string' || provided.length === 0) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

function asRecord(value: unknown, label = 'Request body'): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, `${label} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

function requiredString(
  body: Record<string, unknown>,
  key: string,
): string {
  const value = body[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new HttpError(400, `${key} must be a non-empty string`);
  }
  return value;
}

function optionalString(
  body: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(400, `${key} must be a string`);
  }
  return value;
}

function optionalBoolean(
  body: Record<string, unknown>,
  key: string,
): boolean | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${key} must be a boolean`);
  }
  return value;
}

function optionalPositiveNumber(
  body: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new HttpError(400, `${key} must be a positive number`);
  }
  return value;
}

function decodeBase64(value: unknown, field: string): Buffer {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(400, `${field} must be a base64 string`);
  }

  let raw = value.trim();
  if (raw.startsWith('data:')) {
    const comma = raw.indexOf(',');
    if (comma < 0) {
      throw new HttpError(400, `${field} is not a valid data URI`);
    }
    raw = raw.slice(comma + 1);
  }
  raw = raw.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || raw.length % 4 === 1) {
    throw new HttpError(400, `${field} is not valid base64`);
  }
  return Buffer.from(raw, 'base64');
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    ...extraHeaders,
  });
  res.end(body);
}

function sendBinary(
  res: http.ServerResponse,
  statusCode: number,
  buffer: Buffer,
  headers: Record<string, string>,
): void {
  res.writeHead(statusCode, {
    'Content-Length': String(buffer.length),
    ...headers,
  });
  res.end(buffer);
}

function parseRevisionSource(
  value: unknown,
  fallback: RevisionSource,
): RevisionSource {
  if (value === undefined || value === null) return fallback;
  if (value === 'web' || value === 'agent' || value === 'cli') return value;
  throw new HttpError(400, 'source must be web, agent, or cli');
}

function isPathInside(rootPath: string, candidatePath: string): boolean {
  const rel = relative(rootPath, candidatePath);
  return (
    rel !== '' &&
    rel !== '..' &&
    !rel.startsWith(`..${sep}`) &&
    !isAbsolute(rel)
  );
}

function parseAssetName(rawName: string): string | null {
  if (!rawName || rawName.includes('/') || rawName.includes('\\')) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    return null;
  }
  if (
    !decoded ||
    decoded === '.' ||
    decoded === '..' ||
    decoded.startsWith('.') ||
    decoded.includes('/') ||
    decoded.includes('\\') ||
    decoded.includes('..') ||
    CONTROL_CHAR_PATTERN.test(decoded)
  ) {
    return null;
  }
  if (!Object.prototype.hasOwnProperty.call(ASSET_MIME_TYPES, extname(decoded).toLowerCase())) {
    return null;
  }
  return decoded;
}

function parseResumeRouteFileName(rawName: string): string | null {
  if (!rawName || rawName.includes('/') || rawName.includes('\\')) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    return null;
  }
  if (
    !decoded ||
    decoded === '.' ||
    decoded === '..' ||
    decoded.includes('/') ||
    decoded.includes('\\') ||
    CONTROL_CHAR_PATTERN.test(decoded)
  ) {
    return null;
  }
  return decoded;
}

function loadAssetFile(
  assetsDir: string,
  name: string,
): { buffer: Buffer; contentType: string } | null {
  if (!existsSync(assetsDir)) return null;

  let realRoot: string;
  try {
    if (!statSync(assetsDir).isDirectory()) return null;
    realRoot = realpathSync(assetsDir);
  } catch {
    return null;
  }

  const root = resolve(assetsDir);
  const candidate = resolve(root, name);
  if (dirname(candidate) !== root || basename(candidate) !== name) return null;
  if (!existsSync(candidate)) return null;

  try {
    const realCandidate = realpathSync(candidate);
    if (!isPathInside(realRoot, realCandidate)) return null;
    if (!statSync(realCandidate).isFile()) return null;
    const extension = extname(name).toLowerCase();
    const contentType = ASSET_MIME_TYPES[extension];
    if (!contentType) return null;
    return { buffer: readFileSync(realCandidate), contentType };
  } catch {
    return null;
  }
}

function resolveStaticFile(
  staticRoot: string,
  rawPathname: string,
): { buffer: Buffer; contentType: string } | null {
  if (!existsSync(staticRoot)) return null;

  let realRoot: string;
  try {
    if (!statSync(staticRoot).isDirectory()) return null;
    realRoot = realpathSync(staticRoot);
  } catch {
    return null;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  if (CONTROL_CHAR_PATTERN.test(decoded) || decoded.includes('\\')) {
    return null;
  }
  const segments = decoded.split('/');
  if (segments.some((segment) => segment === '..')) return null;

  const relativePath = decoded.replace(/^\/+/, '') || 'index.html';
  const tryFile = (relativeFile: string): { buffer: Buffer; contentType: string } | null => {
    const candidate = resolve(realRoot, relativeFile);
    if (!isPathInside(realRoot, candidate)) return null;
    if (!existsSync(candidate)) return null;
    try {
      const realCandidate = realpathSync(candidate);
      if (!isPathInside(realRoot, realCandidate)) return null;
      if (!statSync(realCandidate).isFile()) return null;
      const extension = extname(realCandidate).toLowerCase();
      let buffer = readFileSync(realCandidate);
      if (extension === '.html') {
        const html = buffer.toString('utf8');
        const injected = html.includes('</head>')
          ? html.replace('</head>', '  <meta name="agentcv-runtime" content="local" />\n  </head>')
          : `<meta name="agentcv-runtime" content="local" />${html}`;
        buffer = Buffer.from(injected, 'utf8');
      }
      return {
        buffer,
        contentType: STATIC_MIME_TYPES[extension] ?? 'application/octet-stream',
      };
    } catch {
      return null;
    }
  };

  const direct = tryFile(relativePath);
  if (direct) return direct;

  if (extname(relativePath).length === 0) {
    return tryFile('index.html');
  }
  return null;
}

function isMissingFileError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

export async function createDevServerRuntime(
  opts: DevServerRuntimeOptions,
): Promise<DevServerRuntime> {
  const absPath = resolve(opts.filePath);
  const workspaceRoot = dirname(absPath);
  let activePath = absPath;
  let workspace = new WorkspaceService(activePath);
  if (!existsSync(absPath)) {
    await workspace.writeAtomic({
      content: AGENT_ENGINEER_STARTER,
      source: 'cli',
      summary: '初始化简历文件',
    });
  }

  let lastKnownRevision = (await workspace.read()).revision;
  const exporter = resolveExporterAdapter(opts.exporter, opts.fitResumeOnePage);
  const staticWebRoot = opts.staticWebDir
    ? resolve(opts.staticWebDir)
    : undefined;
  const listeners = new Set<(event: DevServerBroadcast) => void>();
  const activeFileListeners = new Set<
    (filePath: string) => void | Promise<void>
  >();
  if (opts.onActiveFileChange) {
    activeFileListeners.add(opts.onActiveFileChange);
  }
  const internalToken =
    typeof opts.internalToken === 'string' && opts.internalToken.length > 0
      ? opts.internalToken
      : undefined;

  const publish = (event: DevServerBroadcast) => {
    for (const listener of [...listeners]) {
      try {
        listener(event);
      } catch {
        continue;
      }
    }
  };

  const commitChange = (
    revision: string,
    content: string,
    source: RevisionSource,
    summary: string,
    sectionId?: string,
  ) => {
    lastKnownRevision = revision;
    publish({
      type: 'doc_updated',
      revision,
      content,
      source,
      summary,
      fileName: basename(activePath),
      ...(sectionId !== undefined ? { sectionId } : {}),
    });
  };

  const toDocPayload = (doc: WorkspaceReadResult) => ({
    path: doc.path,
    content: doc.content,
    revision: doc.revision,
    parsed: doc.parsed,
    historyCount: doc.historyCount,
  });

  const toSelectedDocPayload = (doc: WorkspaceReadResult) => ({
    ...toDocPayload(doc),
    fileName: basename(doc.path),
  });

  const notifyActiveFileChange = async (nextPath: string) => {
    for (const listener of [...activeFileListeners]) {
      try {
        await listener(nextPath);
      } catch {
        continue;
      }
    }
  };

  const activateResume = async (
    nextPath: string,
  ): Promise<WorkspaceReadResult> => {
    const resolvedPath = resolve(nextPath);
    if (resolvedPath === resolve(activePath)) {
      return workspace.read();
    }

    const nextWorkspace = new WorkspaceService(resolvedPath);
    const doc = await nextWorkspace.read();
    activePath = resolvedPath;
    workspace = nextWorkspace;
    lastKnownRevision = doc.revision;
    await notifyActiveFileChange(activePath);
    return doc;
  };

  const resolveIconsForBaseDir = async (
    baseDir?: string,
    fallbackWorkspace: WorkspaceService = workspace,
  ) => {
    if (baseDir && isAbsolute(baseDir) && existsSync(baseDir)) {
      try {
        return await new WorkspaceService(join(baseDir, 'resume.md')).loadIconRegistry();
      } catch {
        // Fall through to active workspace icons
      }
    }
    return fallbackWorkspace.loadIconRegistry();
  };

  const routeRequest = async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const method = req.method ?? 'GET';

    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Internal loopback routes are strictly gated by timing-safe X-AgentCV-Internal-Token
    // and never send permissive CORS headers.
    if (url.pathname.startsWith('/api/internal/')) {
      if (!internalToken) {
        throw new HttpError(404, 'Not found');
      }
      if (!verifyInternalToken(req, internalToken)) {
        throw new HttpError(403, 'Forbidden');
      }

      if (method === 'GET' && url.pathname === '/api/internal/health') {
        sendJson(
          res,
          200,
          { ok: true, workspaceRoot, filePath: activePath },
          { 'Cache-Control': 'no-store' },
        );
        return;
      }

      if (method === 'POST' && url.pathname === '/api/internal/fit') {
        const body = asRecord(await readJsonBody(req, MAX_INTERNAL_JSON_BODY_BYTES));
        const requestWorkspace = workspace;
        const requestPath = activePath;
        const providedMarkdown = optionalString(body, 'rawMarkdown');
        const targetPages = optionalPositiveNumber(body, 'targetPages');
        const iconColorModeRaw = optionalString(body, 'iconColorMode');
        if (
          iconColorModeRaw !== undefined &&
          iconColorModeRaw !== 'brand' &&
          iconColorModeRaw !== 'monochrome'
        ) {
          throw new HttpError(400, 'iconColorMode must be brand or monochrome');
        }
        const iconColorMode: 'brand' | 'monochrome' | undefined = iconColorModeRaw;
        const providedBaseDir = optionalString(body, 'baseDir');
        const effectiveBaseDir =
          providedBaseDir && isAbsolute(providedBaseDir)
            ? providedBaseDir
            : dirname(requestPath);
        const rawMarkdown =
          providedMarkdown ?? (await requestWorkspace.read()).content;
        const icons = await resolveIconsForBaseDir(effectiveBaseDir, requestWorkspace);

        const result = await exporter.fitResumeOnePage(rawMarkdown, {
          icons,
          baseDir: effectiveBaseDir,
          ...(targetPages !== undefined ? { targetPages } : {}),
          ...(iconColorMode ? { iconColorMode } : {}),
        });
        sendJson(res, 200, { ok: true, result }, { 'Cache-Control': 'no-store' });
        return;
      }

      if (method === 'POST' && url.pathname === '/api/internal/export') {
        const body = asRecord(await readJsonBody(req, MAX_INTERNAL_JSON_BODY_BYTES));
        const format = requiredString(body, 'format');
        if (format !== 'pdf' && format !== 'png') {
          throw new HttpError(400, 'format must be pdf or png');
        }
        const requestWorkspace = workspace;
        const requestPath = activePath;
        const providedMarkdown = optionalString(body, 'rawMarkdown');
        const providedBaseDir = optionalString(body, 'baseDir');
        const deviceScaleFactor = optionalPositiveNumber(body, 'deviceScaleFactor');
        const iconColorModeRaw = optionalString(body, 'iconColorMode');
        if (
          iconColorModeRaw !== undefined &&
          iconColorModeRaw !== 'brand' &&
          iconColorModeRaw !== 'monochrome'
        ) {
          throw new HttpError(400, 'iconColorMode must be brand or monochrome');
        }
        const iconColorMode: 'brand' | 'monochrome' | undefined = iconColorModeRaw;
        const effectiveBaseDir =
          providedBaseDir && isAbsolute(providedBaseDir)
            ? providedBaseDir
            : dirname(requestPath);
        const doc =
          providedMarkdown !== undefined
            ? parseResumeMarkdown(providedMarkdown)
            : (await requestWorkspace.read()).parsed;
        const icons = await resolveIconsForBaseDir(effectiveBaseDir, requestWorkspace);
        const renderOptions = {
          icons,
          baseDir: effectiveBaseDir,
          ...(iconColorMode ? { iconColorMode } : {}),
        };

        if (format === 'pdf') {
          const pdf = await exporter.exportResumePdf(doc, renderOptions);
          const buffer = Buffer.isBuffer(pdf.buffer)
            ? pdf.buffer
            : Buffer.from(pdf.buffer);
          sendJson(
            res,
            200,
            {
              ok: true,
              result: {
                pageCount: pdf.pageCount,
                byteLength: buffer.length,
                bufferBase64: buffer.toString('base64'),
              },
            },
            { 'Cache-Control': 'no-store' },
          );
          return;
        }

        const png = await exporter.exportResumePng(doc, {
          ...renderOptions,
          ...(deviceScaleFactor !== undefined ? { deviceScaleFactor } : {}),
        });
        const buffer = Buffer.isBuffer(png.buffer)
          ? png.buffer
          : Buffer.from(png.buffer);
        sendJson(
          res,
          200,
          {
            ok: true,
            result: {
              width: png.width,
              height: png.height,
              bufferBase64: buffer.toString('base64'),
            },
          },
          { 'Cache-Control': 'no-store' },
        );
        return;
      }

      throw new HttpError(404, 'Not found');
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, PUT, POST, DELETE, OPTIONS',
    );
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, filePath: activePath });
      return;
    }

    if (method === 'GET' && url.pathname === '/api/resumes') {
      sendJson(res, 200, {
        activeFileName: basename(activePath),
        resumes: listWorkspaceResumes(workspaceRoot, activePath),
      });
      return;
    }

    if (method === 'POST' && url.pathname === '/api/resumes') {
      const body = asRecord(await readJsonBody(req));
      const name = optionalString(body, 'name');
      const templateId = optionalString(body, 'templateId');
      const markdown = optionalString(body, 'markdown');
      const select = optionalBoolean(body, 'select') ?? true;
      const created = createResumeFile({
        workspaceRoot,
        ...(name !== undefined ? { name } : {}),
        ...(templateId !== undefined ? { templateId } : {}),
        ...(markdown !== undefined ? { markdown } : {}),
      });

      let activeDoc: WorkspaceReadResult;
      if (select) {
        activeDoc = await activateResume(created.path);
        commitChange(
          activeDoc.revision,
          activeDoc.content,
          'web',
          `创建并切换简历 ${created.fileName}`,
        );
      } else {
        activeDoc = await workspace.read();
      }

      const resume =
        listWorkspaceResumes(workspaceRoot, activePath).find(
          (candidate) => resolve(candidate.path) === resolve(created.path),
        ) ?? { ...created, active: select };
      sendJson(res, 201, {
        resume,
        activeFileName: basename(activePath),
        doc: toDocPayload(activeDoc),
      });
      return;
    }

    if (method === 'POST' && url.pathname === '/api/resumes/select') {
      const body = asRecord(await readJsonBody(req));
      const fileName = requiredString(body, 'fileName');
      const targetPath = resolveExistingResumeFile(
        workspaceRoot,
        fileName,
      );
      const changed = resolve(targetPath) !== resolve(activePath);
      const doc = await activateResume(targetPath);
      if (changed) {
        commitChange(
          doc.revision,
          doc.content,
          'web',
          `已切换简历为 ${basename(targetPath)}`,
        );
      }
      sendJson(res, 200, toSelectedDocPayload(doc));
      return;
    }

    if (method === 'POST' && url.pathname === '/api/resumes/duplicate') {
      const body = asRecord(await readJsonBody(req));
      const fileName = requiredString(body, 'fileName');
      const newName = optionalString(body, 'newName');
      const select = optionalBoolean(body, 'select') ?? false;
      const duplicate = duplicateResumeFile({
        workspaceRoot,
        sourceFileName: fileName,
        ...(newName !== undefined ? { newName } : {}),
      });

      if (select) {
        const doc = await activateResume(duplicate.path);
        commitChange(
          doc.revision,
          doc.content,
          'web',
          `复制并切换简历 ${duplicate.fileName}`,
        );
      }

      const resume =
        listWorkspaceResumes(workspaceRoot, activePath).find(
          (candidate) => resolve(candidate.path) === resolve(duplicate.path),
        ) ?? { ...duplicate, active: select };
      sendJson(res, 201, {
        resume,
        activeFileName: basename(activePath),
      });
      return;
    }

    if (method === 'POST' && url.pathname === '/api/resumes/rename') {
      const body = asRecord(await readJsonBody(req));
      const fileName = requiredString(body, 'fileName');
      const newName = requiredString(body, 'newName');
      const sourcePath = resolveExistingResumeFile(workspaceRoot, fileName);
      const wasActive = resolve(sourcePath) === resolve(activePath);
      const renamed = renameResumeFile({
        workspaceRoot,
        fileName,
        newName,
      });

      if (wasActive) {
        const doc = await activateResume(renamed.path);
        if (resolve(renamed.path) !== resolve(sourcePath)) {
          commitChange(
            doc.revision,
            doc.content,
            'web',
            `重命名当前简历为 ${renamed.fileName}`,
          );
        }
      }

      const resume =
        listWorkspaceResumes(workspaceRoot, activePath).find(
          (candidate) => resolve(candidate.path) === resolve(renamed.path),
        ) ?? { ...renamed, active: wasActive };
      sendJson(res, 200, {
        resume,
        activeFileName: basename(activePath),
      });
      return;
    }

    if (
      method === 'DELETE' &&
      url.pathname.startsWith('/api/resumes/')
    ) {
      const rawName = url.pathname.slice('/api/resumes/'.length);
      const fileName = parseResumeRouteFileName(rawName);
      if (!fileName) {
        throw new HttpError(400, 'Invalid resume filename');
      }
      const targetPath = resolveExistingResumeFile(workspaceRoot, fileName);
      const wasActive = resolve(targetPath) === resolve(activePath);
      const trashed = trashResumeFile({ workspaceRoot, fileName });

      let activeDoc: WorkspaceReadResult;
      if (wasActive) {
        let nextPath = trashed.remaining[0]?.path;
        if (!nextPath) {
          const created = createResumeFile({
            workspaceRoot,
            templateId: 'agent-dev',
          });
          nextPath = created.path;
        }
        activeDoc = await activateResume(nextPath);
        commitChange(
          activeDoc.revision,
          activeDoc.content,
          'web',
          '删除当前简历并切换',
        );
      } else {
        activeDoc = await workspace.read();
      }

      sendJson(res, 200, {
        trashedPath: trashed.trashedPath,
        activeFileName: basename(activePath),
        doc: toDocPayload(activeDoc),
      });
      return;
    }

    if (method === 'GET' && url.pathname === '/api/doc') {
      const doc = await workspace.read();
      sendJson(res, 200, toDocPayload(doc));
      return;
    }

    if (method === 'PUT' && url.pathname === '/api/doc') {
      const body = asRecord(await readJsonBody(req));
      const content = requiredString(body, 'content');
      const expectedRevision = optionalString(body, 'expectedRevision');
      const source = parseRevisionSource(body.source, 'web');
      const summary = optionalString(body, 'summary');
      const sectionId = optionalString(body, 'sectionId');
      const requestWorkspace = workspace;
      const requestPath = activePath;

      const result = await requestWorkspace.writeAtomic({
        content,
        expectedRevision,
        source,
        summary,
        sectionId,
      });
      if (resolve(activePath) === resolve(requestPath)) {
        commitChange(
          result.revision,
          content,
          source,
          result.journalEntry.summary,
          sectionId,
        );
      }
      sendJson(res, 200, result);
      return;
    }

    if (method === 'GET' && url.pathname === '/api/history') {
      const limitRaw = url.searchParams.get('limit');
      let limit = 50;
      if (limitRaw !== null) {
        const parsed = Number(limitRaw);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          throw new HttpError(400, 'limit must be a positive number');
        }
        limit = Math.floor(parsed);
      }
      sendJson(res, 200, workspace.listHistory(limit));
      return;
    }

    if (method === 'POST' && url.pathname === '/api/history/restore') {
      const body = asRecord(await readJsonBody(req));
      const snapshotId = requiredString(body, 'snapshotId');
      const expectedRevision = optionalString(body, 'expectedRevision');
      const source: 'web' | 'cli' =
        body.source === 'cli' ? 'cli' : 'web';
      const requestWorkspace = workspace;
      const requestPath = activePath;

      const result = await requestWorkspace.restoreSnapshot(
        snapshotId,
        expectedRevision,
        source,
      );
      const doc = await requestWorkspace.read();
      if (resolve(activePath) === resolve(requestPath)) {
        commitChange(
          result.revision,
          doc.content,
          source,
          result.journalEntry.summary,
        );
      }
      sendJson(res, 200, { ...result, content: doc.content });
      return;
    }

    if (method === 'GET' && url.pathname === '/api/icons') {
      const query =
        url.searchParams.get('q') ?? url.searchParams.get('query') ?? '';
      const categoryRaw = url.searchParams.get('category');
      if (categoryRaw && !ICON_CATEGORIES.has(categoryRaw)) {
        throw new HttpError(400, 'Invalid icon category');
      }
      const limitRaw = url.searchParams.get('limit');
      let limit: number | undefined;
      if (limitRaw !== null) {
        const parsed = Number(limitRaw);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          throw new HttpError(400, 'limit must be a positive number');
        }
        limit = Math.floor(parsed);
      }

      const registry = await workspace.loadIconRegistry();
      const icons = registry.search(query, {
        category: categoryRaw as 'tech-brand' | 'contact-ui' | 'custom' | undefined,
        limit,
      });
      sendJson(res, 200, {
        query,
        category: categoryRaw ?? null,
        count: icons.length,
        icons: icons.map((icon) => ({
          ...icon,
          usage: `icon:${icon.slug}`,
        })),
      });
      return;
    }

    if (method === 'POST' && url.pathname === '/api/icons') {
      const body = asRecord(await readJsonBody(req));
      const slug = requiredString(body, 'slug');
      const format = optionalString(body, 'format');
      if (format !== undefined && format !== 'svg' && format !== 'image') {
        throw new HttpError(400, 'format must be svg or image');
      }
      const filename =
        optionalString(body, 'filename') ??
        (format === 'svg' ? `${slug}.svg` : `${slug}.png`);
      const extension = extname(filename).toLowerCase();
      if (format === 'svg' && extension !== '.svg') {
        throw new HttpError(400, 'SVG icon filename must end with .svg');
      }
      if (
        format === 'image' &&
        extension !== '.png' &&
        extension !== '.webp'
      ) {
        throw new HttpError(400, 'Image icon filename must end with .png or .webp');
      }

      let aliases: string[] | undefined;
      if (Array.isArray(body.aliases)) {
        aliases = body.aliases.filter(
          (alias): alias is string => typeof alias === 'string',
        );
      } else if (typeof body.aliases === 'string') {
        aliases = body.aliases
          .split(',')
          .map((alias) => alias.trim())
          .filter(Boolean);
      } else if (body.aliases !== undefined && body.aliases !== null) {
        throw new HttpError(400, 'aliases must be an array or string');
      }

      const data = decodeBase64(body.contentBase64, 'contentBase64');
      const entry = await workspace.addCustomIcon({
        slug,
        filename,
        data,
        name: optionalString(body, 'name'),
        aliases,
      });
      sendJson(res, 200, {
        ...entry,
        usage: `icon:${entry.slug}`,
      });
      return;
    }

    if (method === 'GET' && url.pathname.startsWith('/api/assets/')) {
      const rawName = url.pathname.slice('/api/assets/'.length);
      const name = parseAssetName(rawName);
      if (!name) {
        throw new HttpError(404, 'Asset not found');
      }
      const asset = loadAssetFile(workspace.assetsDir, name);
      if (!asset) {
        throw new HttpError(404, 'Asset not found');
      }
      const extension = extname(name).toLowerCase();
      sendBinary(res, 200, asset.buffer, {
        'Content-Type': asset.contentType,
        'Cache-Control': 'no-cache',
        ...(extension === '.svg'
          ? {
              'Content-Security-Policy':
                "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            }
          : {}),
      });
      return;
    }

    if (method === 'POST' && url.pathname === '/api/assets') {
      const body = asRecord(await readJsonBody(req));
      const filename = requiredString(body, 'filename');
      const data = decodeBase64(body.contentBase64, 'contentBase64');
      const saved = await workspace.saveAsset({
        filename,
        data,
        mimeType: optionalString(body, 'mimeType'),
      });
      sendJson(res, 200, saved);
      return;
    }

    if (method === 'POST' && url.pathname === '/api/fit') {
      const body = asRecord(await readJsonBody(req));
      const targetPages = optionalPositiveNumber(body, 'targetPages');
      const apply = optionalBoolean(body, 'apply') ?? true;
      const expectedRevision = optionalString(body, 'expectedRevision');
      const source = parseRevisionSource(body.source, 'web');
      const summary = optionalString(body, 'summary') ?? '智能一页';
      const requestWorkspace = workspace;
      const requestPath = activePath;

      const doc = await requestWorkspace.read();
      const icons = await requestWorkspace.loadIconRegistry();
      const fit = await exporter.fitResumeOnePage(doc.content, {
        icons,
        baseDir: dirname(requestPath),
        ...(targetPages !== undefined ? { targetPages } : {}),
      });

      if (apply) {
        const writeResult = await requestWorkspace.writeAtomic({
          content: fit.updatedMarkdown,
          expectedRevision: expectedRevision ?? doc.revision,
          source,
          summary,
        });
        if (resolve(activePath) === resolve(requestPath)) {
          commitChange(
            writeResult.revision,
            fit.updatedMarkdown,
            source,
            writeResult.journalEntry.summary,
          );
        }
        sendJson(res, 200, {
          ...fit,
          applied: true,
          path: requestPath,
          revision: writeResult.revision,
          snapshotId: writeResult.snapshotId,
          journalEntry: writeResult.journalEntry,
        });
      } else {
        sendJson(res, 200, {
          ...fit,
          applied: false,
          path: requestPath,
          revision: doc.revision,
          snapshotId: null,
        });
      }
      return;
    }

    if (
      method === 'POST' &&
      (url.pathname === '/api/export/pdf' || url.pathname === '/api/export/png')
    ) {
      asRecord(await readJsonBody(req));
      const format = url.pathname.endsWith('/pdf') ? 'pdf' : 'png';
      const requestWorkspace = workspace;
      const requestPath = activePath;
      const doc = await requestWorkspace.read();
      const icons = await requestWorkspace.loadIconRegistry();
      const renderOptions = {
        icons,
        baseDir: dirname(requestPath),
      };

      const result =
        format === 'pdf'
          ? await exporter.exportResumePdf(doc.parsed, renderOptions)
          : await exporter.exportResumePng(doc.parsed, renderOptions);
      const buffer = Buffer.isBuffer(result.buffer)
        ? result.buffer
        : Buffer.from(result.buffer);
      const stem = basename(requestPath, extname(requestPath)) || 'resume';
      const safeStem = stem.replace(/[^A-Za-z0-9._-]+/g, '_') || 'resume';
      const contentType =
        format === 'pdf' ? 'application/pdf' : 'image/png';

      sendBinary(res, 200, buffer, {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${safeStem}.${format}"`,
        'Cache-Control': 'no-store',
      });
      return;
    }

    if (
      (method === 'GET' || method === 'HEAD') &&
      staticWebRoot
    ) {
      const staticFile = resolveStaticFile(staticWebRoot, url.pathname);
      if (staticFile) {
        res.writeHead(200, {
          'Content-Type': staticFile.contentType,
          'Content-Length': String(staticFile.buffer.length),
          'Cache-Control': 'no-cache',
        });
        res.end(method === 'HEAD' ? undefined : staticFile.buffer);
        return;
      }
    }

    throw new HttpError(404, 'Not found');
  };

  const handleRequest = async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> => {
    try {
      await routeRequest(req, res);
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof RevisionConflictError) {
        sendJson(res, 409, {
          error: 'Revision conflict',
          currentRevision: error.currentRevision,
          currentContent: error.currentContent,
          latestSummary: error.latestSummary,
        });
        return;
      }
      if (error instanceof HttpError) {
        sendJson(res, error.statusCode, { error: error.message });
        return;
      }
      if (error instanceof WorkspaceValidationError) {
        sendJson(res, 400, { error: error.message });
        return;
      }
      const errorStatusCode = (
        error as { statusCode?: unknown } | null
      )?.statusCode;
      if (
        typeof errorStatusCode === 'number' &&
        errorStatusCode >= 400 &&
        errorStatusCode <= 599
      ) {
        sendJson(res, errorStatusCode, {
          error: error instanceof Error ? error.message : 'Request failed',
        });
        return;
      }
      if (isMissingFileError(error)) {
        sendJson(res, 404, { error: 'File not found' });
        return;
      }
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  };

  const handleFileChange = (changedPath = activePath): void => {
    if (resolve(changedPath) !== resolve(activePath)) return;
    try {
      const content = readFileSync(activePath, 'utf8');
      const revision = computeRevision(content);
      if (revision === lastKnownRevision) return;
      const entry = workspace.getLatestJournalForRevision(revision);
      lastKnownRevision = revision;
      publish({
        type: 'doc_updated',
        revision,
        content,
        source: entry?.source ?? 'agent',
        summary: entry?.summary ?? '检测到外部文件更新',
        fileName: basename(activePath),
        ...(entry?.sectionId !== undefined
          ? { sectionId: entry.sectionId }
          : {}),
      });
    } catch {
      return;
    }
  };

  return {
    workspaceRoot,
    get filePath() {
      return activePath;
    },
    exporter,
    get lastKnownRevision() {
      return lastKnownRevision;
    },
    handleRequest,
    handleFileChange,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onActiveFileChange(listener) {
      activeFileListeners.add(listener);
      return () => {
        activeFileListeners.delete(listener);
      };
    },
  };
}

export async function startDevServer(
  opts: DevServerOptions,
): Promise<DevServerHandle> {
  const runtime = await createDevServerRuntime(opts);
  const clientSet = new Set<WebSocket>();
  const server = http.createServer((req, res) => {
    void runtime.handleRequest(req, res);
  });

  const host = opts.host ?? '127.0.0.1';
  const requestedPort = opts.port ?? 4390;
  let boundPort = requestedPort;
  const maxAttempts = requestedPort === 0 ? 1 : 20;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const tryPort = requestedPort === 0 ? 0 : requestedPort + attempt;
    try {
      await new Promise<void>((resolveListen, rejectListen) => {
        const onError = (error: NodeJS.ErrnoException) => {
          server.removeListener('listening', onListening);
          rejectListen(error);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          resolveListen();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(tryPort, host);
      });
      boundPort = (server.address() as AddressInfo).port;
      break;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EADDRINUSE' && attempt + 1 < maxAttempts) continue;
      throw error;
    }
  }

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    clientSet.add(ws);
    ws.on('close', () => clientSet.delete(ws));
    ws.on('error', () => clientSet.delete(ws));
  });
  const unsubscribe = runtime.subscribe((event) => {
    const message = JSON.stringify(event);
    for (const ws of clientSet) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(message);
        } catch {
          continue;
        }
      }
    }
  });

  const openWatcher = async (filePath: string) => {
    const watcher = chokidar.watch(filePath, {
      ignoreInitial: true,
      usePolling: true,
      interval: 50,
      awaitWriteFinish: { stabilityThreshold: 80, pollInterval: 20 },
    });
    const handleFileEvent = (changedPath: string) => {
      runtime.handleFileChange(changedPath);
    };
    watcher.on('add', handleFileEvent);
    watcher.on('change', handleFileEvent);
    watcher.on('unlink', handleFileEvent);
    await new Promise<void>((resolveReady) => {
      watcher.once('ready', () => resolveReady());
    });
    return watcher;
  };

  let watchedPath = runtime.filePath;
  let activeWatcher = await openWatcher(watchedPath);
  let watcherSwitchQueue = Promise.resolve();
  const unsubscribeActive = runtime.onActiveFileChange((nextPath) => {
    const nextResolved = resolve(nextPath);
    if (nextResolved === resolve(watchedPath)) return undefined;
    watchedPath = nextResolved;
    const switchTask = watcherSwitchQueue.then(async () => {
      if (resolve(watchedPath) !== nextResolved) return;
      const previousWatcher = activeWatcher;
      const nextWatcher = await openWatcher(nextResolved);
      if (resolve(watchedPath) !== nextResolved) {
        await nextWatcher.close();
        return;
      }
      activeWatcher = nextWatcher;
      await previousWatcher.close();
    });
    watcherSwitchQueue = switchTask.catch(() => undefined);
    return switchTask;
  });

  const actualUrl = `http://${host}:${boundPort}`;
  const wsUrl = `ws://${host}:${boundPort}/ws`;
  let closePromise: Promise<void> | null = null;

  return {
    url: actualUrl,
    wsUrl,
    port: boundPort,
    close: () => {
      if (closePromise) return closePromise;
      closePromise = (async () => {
        unsubscribe();
        unsubscribeActive();
        await watcherSwitchQueue;
        await activeWatcher.close();
        for (const ws of clientSet) {
          try {
            ws.terminate();
          } catch {
            continue;
          }
        }
        clientSet.clear();
        await new Promise<void>((resolveWss) => {
          wss.close(() => resolveWss());
        });
        await new Promise<void>((resolveServer) => {
          server.close(() => resolveServer());
        });
      })();
      return closePromise;
    },
  };
}
