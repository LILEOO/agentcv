import { randomBytes } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import {
  computeRevision,
  parseResumeMarkdown,
  type ResumeDocument,
} from '@agentcv/core';
import {
  createIconRegistry,
  sanitizeSvg,
  type IconEntry,
  type IconRegistry,
} from '@agentcv/icons';
import {
  loadCustomIconsFromDir,
  saveCustomIconToDir,
} from '@agentcv/icons/node';

export type RevisionSource = 'web' | 'agent' | 'cli';

export interface WorkspaceServiceOptions {
  maxSnapshots?: number;
  staleLockMs?: number;
}

export interface JournalEntry {
  timestamp: string;
  revision: string;
  previousRevision: string;
  source: RevisionSource;
  summary: string;
  sectionId?: string;
  snapshotId: string | null;
}

export interface HistorySnapshot {
  id: string;
  timestamp: string;
  revision: string;
  source: RevisionSource;
  summary: string;
  sectionId?: string;
}

export interface WorkspaceReadResult {
  path: string;
  content: string;
  revision: string;
  parsed: ResumeDocument;
  historyCount: number;
  customIcons: IconEntry[];
}

export interface WriteAtomicOptions {
  content: string;
  expectedRevision?: string;
  source: RevisionSource;
  summary?: string;
  sectionId?: string;
}

export interface WriteAtomicResult {
  revision: string;
  path: string;
  snapshotId: string | null;
  journalEntry: JournalEntry;
}

export interface SaveAssetOptions {
  filename: string;
  data: Buffer;
  mimeType?: string;
}

export interface SaveAssetResult {
  relativePath: string;
  url: string;
}

export interface AddCustomIconOptions {
  slug: string;
  filename: string;
  data: Buffer;
  name?: string;
  aliases?: string[];
}

export const DEFAULT_MAX_SNAPSHOTS = 50;
export const STALE_LOCK_TIMEOUT_MS = 15_000;
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;

const SNAPSHOT_PATTERN =
  /^(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)-([0-9a-f]{8})\.md$/;
const ASSET_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
const ICON_EXTENSIONS = new Set(['.svg', '.png', '.webp']);
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

export class RevisionConflictError extends Error {
  readonly statusCode = 409;
  readonly currentRevision: string;
  readonly currentContent: string;
  readonly latestSummary?: string;

  constructor(details: {
    currentRevision: string;
    currentContent: string;
    latestSummary?: string;
    message?: string;
  }) {
    super(
      details.message ??
        'Revision conflict: expectedRevision does not match current disk revision',
    );
    this.name = 'RevisionConflictError';
    this.currentRevision = details.currentRevision;
    this.currentContent = details.currentContent;
    if (details.latestSummary !== undefined) {
      this.latestSummary = details.latestSummary;
    }
  }
}

export class WorkspaceValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceValidationError';
  }
}

function isMissingFileError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

function formatSnapshotStamp(timestampMs: number): string {
  return new Date(timestampMs).toISOString().replace(/[:.]/g, '-');
}

function snapshotStampToIso(stamp: string): string {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/.exec(stamp);
  if (!match) return stamp;
  return `${match[1]}T${match[2]}:${match[3]}:${match[4]}.${match[5]}Z`;
}

function defaultSummary(source: RevisionSource): string {
  if (source === 'agent') return 'Agent 更新简历';
  if (source === 'cli') return 'CLI 更新简历';
  return '已保存简历变更';
}

function isContainedPath(rootPath: string, candidatePath: string): boolean {
  const rel = relative(rootPath, candidatePath);
  return (
    rel === '' ||
    (!rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) &&
      rel !== '..' &&
      !isAbsolute(rel))
  );
}

function sanitizeUploadFilename(filename: string): {
  safeName: string;
  extension: string;
} {
  if (typeof filename !== 'string') {
    throw new WorkspaceValidationError('filename must be a string');
  }
  const trimmed = filename.trim();
  if (!trimmed) {
    throw new WorkspaceValidationError('filename is required');
  }
  if (
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.startsWith('.') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    CONTROL_CHAR_PATTERN.test(trimmed)
  ) {
    throw new WorkspaceValidationError(
      'filename must be a safe file name without path separators',
    );
  }

  const rawExtension = extname(trimmed);
  const extension = rawExtension.toLowerCase();
  if (!ASSET_EXTENSIONS.has(extension)) {
    throw new WorkspaceValidationError(
      'Unsupported asset extension. Allowed: .png, .jpg, .jpeg, .webp, .svg',
    );
  }

  const rawStem = trimmed.slice(0, trimmed.length - rawExtension.length);
  const safeStem = rawStem
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  if (!safeStem) {
    throw new WorkspaceValidationError('filename stem is invalid');
  }

  return {
    safeName: `${safeStem}${extension}`,
    extension,
  };
}

function validateBinaryPayload(
  data: Buffer | Uint8Array,
  label: string,
): Buffer {
  const buffer = Buffer.isBuffer(data)
    ? data
    : data instanceof Uint8Array
      ? Buffer.from(data)
      : null;
  if (!buffer) {
    throw new WorkspaceValidationError(`${label} must be a Buffer`);
  }
  if (buffer.length === 0) {
    throw new WorkspaceValidationError(`${label} cannot be empty`);
  }
  if (buffer.length > MAX_ASSET_BYTES) {
    throw new WorkspaceValidationError(
      `${label} exceeds the 5MB upload limit`,
    );
  }
  return buffer;
}

export class WorkspaceService {
  readonly filePath: string;
  readonly workspaceDir: string;
  readonly historyDir: string;
  readonly assetsDir: string;
  readonly iconsDir: string;
  readonly journalPath: string;
  readonly lockPath: string;
  readonly maxSnapshots: number;
  private readonly staleLockMs: number;
  private lastSnapshotTimestamp = 0;

  constructor(filePath: string, options: WorkspaceServiceOptions = {}) {
    this.filePath = resolve(filePath);
    this.workspaceDir = join(dirname(this.filePath), '.agentcv');
    this.historyDir = join(this.workspaceDir, 'history');
    this.assetsDir = join(this.workspaceDir, 'assets');
    this.iconsDir = join(this.workspaceDir, 'icons');
    this.journalPath = join(this.workspaceDir, 'journal.jsonl');
    this.lockPath = join(this.workspaceDir, '.lock');

    const requestedMax = options.maxSnapshots;
    this.maxSnapshots =
      typeof requestedMax === 'number' && Number.isFinite(requestedMax)
        ? Math.max(0, Math.floor(requestedMax))
        : DEFAULT_MAX_SNAPSHOTS;
    const requestedStale = options.staleLockMs;
    this.staleLockMs =
      typeof requestedStale === 'number' &&
      Number.isFinite(requestedStale) &&
      requestedStale > 0
        ? requestedStale
        : STALE_LOCK_TIMEOUT_MS;
  }

  async read(): Promise<WorkspaceReadResult> {
    const content = readFileSync(this.filePath, 'utf8');
    const revision = computeRevision(content);
    const parsed = parseResumeMarkdown(content);
    const historyCount = this.listSnapshotFiles().length;
    const customIcons = await loadCustomIconsFromDir(this.iconsDir);

    return {
      path: this.filePath,
      content,
      revision,
      parsed,
      historyCount,
      customIcons,
    };
  }

  async writeAtomic(opts: WriteAtomicOptions): Promise<WriteAtomicResult> {
    if (typeof opts.content !== 'string') {
      throw new WorkspaceValidationError('content must be a string');
    }
    if (
      opts.source !== 'web' &&
      opts.source !== 'agent' &&
      opts.source !== 'cli'
    ) {
      throw new WorkspaceValidationError(`Unsupported source: ${String(opts.source)}`);
    }

    let lockAcquired = false;
    try {
      await this.acquireLock();
      lockAcquired = true;

      let previousContent: string | null = null;
      try {
        previousContent = readFileSync(this.filePath, 'utf8');
      } catch (error) {
        if (!isMissingFileError(error)) throw error;
      }

      const previousRevision =
        previousContent === null ? '' : computeRevision(previousContent);
      if (
        opts.expectedRevision !== undefined &&
        opts.expectedRevision !== previousRevision
      ) {
        const latest = this.getLatestJournalForRevision(previousRevision);
        throw new RevisionConflictError({
          currentRevision: previousRevision,
          currentContent: previousContent ?? '',
          latestSummary: latest?.summary,
        });
      }

      let snapshotId: string | null = null;
      if (previousContent !== null) {
        snapshotId = this.createSnapshot(previousContent, previousRevision);
        this.pruneSnapshots();
      }

      this.atomicWriteResume(opts.content);
      const nextRevision = computeRevision(opts.content);
      const journalEntry: JournalEntry = {
        timestamp: new Date().toISOString(),
        revision: nextRevision,
        previousRevision,
        source: opts.source,
        summary: opts.summary ?? defaultSummary(opts.source),
        ...(opts.sectionId !== undefined ? { sectionId: opts.sectionId } : {}),
        snapshotId,
      };

      appendFileSync(
        this.journalPath,
        `${JSON.stringify(journalEntry)}\n`,
        'utf8',
      );

      return {
        revision: nextRevision,
        path: this.filePath,
        snapshotId,
        journalEntry,
      };
    } finally {
      if (lockAcquired) {
        this.releaseLock();
      }
    }
  }

  listHistory(limit = DEFAULT_MAX_SNAPSHOTS): HistorySnapshot[] {
    const resolvedLimit = Number.isFinite(limit)
      ? Math.max(0, Math.floor(limit))
      : DEFAULT_MAX_SNAPSHOTS;
    if (resolvedLimit === 0) return [];

    const journalBySnapshot = new Map<string, JournalEntry>();
    for (const entry of this.readJournalEntries()) {
      if (entry.snapshotId) {
        journalBySnapshot.set(entry.snapshotId, entry);
      }
    }

    const files = this.listSnapshotFiles().reverse();
    const snapshots: HistorySnapshot[] = [];

    for (const filename of files) {
      const match = SNAPSHOT_PATTERN.exec(filename);
      const fullPath = join(this.historyDir, filename);
      let timestamp = '';
      if (match?.[1]) {
        timestamp = snapshotStampToIso(match[1]);
      } else {
        try {
          timestamp = statSync(fullPath).mtime.toISOString();
        } catch {
          timestamp = new Date(0).toISOString();
        }
      }

      const journal = journalBySnapshot.get(filename);
      const snapshot: HistorySnapshot = {
        id: filename,
        timestamp,
        revision: journal?.previousRevision || match?.[2] || '',
        source: journal?.source ?? 'cli',
        summary: journal?.summary ?? '历史快照',
        ...(journal?.sectionId !== undefined
          ? { sectionId: journal.sectionId }
          : {}),
      };
      snapshots.push(snapshot);
      if (snapshots.length >= resolvedLimit) break;
    }

    return snapshots;
  }

  async restoreSnapshot(
    snapshotId: string,
    expectedRevision?: string,
    source: 'web' | 'cli' = 'cli',
  ): Promise<WriteAtomicResult> {
    const filename = this.resolveSnapshotFilename(snapshotId);
    let content: string;
    try {
      content = readFileSync(join(this.historyDir, filename), 'utf8');
    } catch (error) {
      if (isMissingFileError(error)) {
        throw new WorkspaceValidationError(`Snapshot not found: ${snapshotId}`);
      }
      throw error;
    }

    return this.writeAtomic({
      content,
      expectedRevision,
      source: source === 'web' ? 'web' : 'cli',
      summary: '恢复历史快照',
    });
  }

  getLatestJournalForRevision(revision: string): JournalEntry | undefined {
    if (typeof revision !== 'string' || revision.length === 0) {
      return undefined;
    }
    const entries = this.readJournalEntries();
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const entry = entries[index];
      if (entry?.revision === revision) return entry;
    }
    return undefined;
  }

  async saveAsset(opts: SaveAssetOptions): Promise<SaveAssetResult> {
    const { safeName, extension } = sanitizeUploadFilename(opts.filename);
    const data = validateBinaryPayload(opts.data, 'Asset');
    if (opts.mimeType !== undefined && typeof opts.mimeType !== 'string') {
      throw new WorkspaceValidationError('mimeType must be a string');
    }

    let storedData = data;
    if (extension === '.svg') {
      const sanitized = sanitizeSvg(data.toString('utf8'));
      if (!sanitized.ok) {
        throw new WorkspaceValidationError(`Invalid SVG: ${sanitized.reason}`);
      }
      storedData = Buffer.from(sanitized.svg, 'utf8');
    }

    mkdirSync(this.assetsDir, { recursive: true });
    const targetPath = resolve(this.assetsDir, safeName);
    if (!isContainedPath(resolve(this.assetsDir), targetPath)) {
      throw new WorkspaceValidationError('Asset path escapes .agentcv/assets');
    }
    writeFileSync(targetPath, storedData);

    return {
      relativePath: `./.agentcv/assets/${safeName}`,
      url: `/api/assets/${encodeURIComponent(safeName)}`,
    };
  }

  async addCustomIcon(opts: AddCustomIconOptions): Promise<IconEntry> {
    const data = validateBinaryPayload(opts.data, 'Icon');
    if (typeof opts.filename !== 'string' || !opts.filename.trim()) {
      throw new WorkspaceValidationError('Icon filename is required');
    }
    if (
      opts.filename.includes('/') ||
      opts.filename.includes('\\') ||
      opts.filename.includes('..') ||
      CONTROL_CHAR_PATTERN.test(opts.filename)
    ) {
      throw new WorkspaceValidationError('Icon filename is invalid');
    }

    const extension = extname(opts.filename.trim()).toLowerCase();
    if (!ICON_EXTENSIONS.has(extension)) {
      throw new WorkspaceValidationError(
        'Custom icons must be .svg, .png, or .webp files',
      );
    }

    if (extension === '.svg') {
      const sanitized = sanitizeSvg(data.toString('utf8'));
      if (!sanitized.ok) {
        throw new WorkspaceValidationError(`Invalid SVG: ${sanitized.reason}`);
      }
      return saveCustomIconToDir(this.iconsDir, {
        slug: opts.slug,
        name: opts.name,
        aliases: opts.aliases,
        category: 'custom',
        format: 'svg',
        content: sanitized.svg,
      });
    }

    const mime = extension === '.png' ? 'image/png' : 'image/webp';
    return saveCustomIconToDir(this.iconsDir, {
      slug: opts.slug,
      name: opts.name,
      aliases: opts.aliases,
      category: 'custom',
      format: 'image',
      content: `data:${mime};base64,${data.toString('base64')}`,
    });
  }

  async loadIconRegistry(): Promise<IconRegistry> {
    const customIcons = await loadCustomIconsFromDir(this.iconsDir);
    return createIconRegistry(customIcons);
  }

  private async acquireLock(): Promise<void> {
    mkdirSync(this.workspaceDir, { recursive: true });
    const deadline = Date.now() + Math.max(this.staleLockMs * 2, 30_000);

    while (true) {
      try {
        const fd = openSync(this.lockPath, 'wx', 0o600);
        try {
          writeFileSync(
            fd,
            JSON.stringify({
              pid: process.pid,
              createdAt: new Date().toISOString(),
            }),
            'utf8',
          );
        } finally {
          closeSync(fd);
        }
        return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
          throw error;
        }

        try {
          const stat = statSync(this.lockPath);
          if (Date.now() - stat.mtimeMs > this.staleLockMs) {
            try {
              unlinkSync(this.lockPath);
            } catch (unlinkError) {
              if (!isMissingFileError(unlinkError)) throw unlinkError;
            }
            continue;
          }
        } catch (statError) {
          if (isMissingFileError(statError)) continue;
          throw statError;
        }

        if (Date.now() >= deadline) {
          throw new Error(
            `Timed out waiting for workspace lock: ${this.lockPath}`,
          );
        }
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
      }
    }
  }

  private releaseLock(): void {
    try {
      unlinkSync(this.lockPath);
    } catch (error) {
      if (!isMissingFileError(error)) throw error;
    }
  }

  private atomicWriteResume(content: string): void {
    const directory = dirname(this.filePath);
    mkdirSync(directory, { recursive: true });
    const tempPath = join(
      directory,
      `.${basename(this.filePath)}.tmp.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}`,
    );
    try {
      writeFileSync(tempPath, content, 'utf8');
      renameSync(tempPath, this.filePath);
    } catch (error) {
      try {
        unlinkSync(tempPath);
      } catch {}
      throw error;
    }
  }

  private createSnapshot(content: string, revision: string): string {
    mkdirSync(this.historyDir, { recursive: true });
    const revisionPrefix = (revision || '00000000').slice(0, 8).padEnd(8, '0');
    let timestampMs = Math.max(Date.now(), this.lastSnapshotTimestamp + 1);
    let stamp = formatSnapshotStamp(timestampMs);
    let filename = `${stamp}-${revisionPrefix}.md`;

    while (existsSync(join(this.historyDir, filename))) {
      timestampMs += 1;
      stamp = formatSnapshotStamp(timestampMs);
      filename = `${stamp}-${revisionPrefix}.md`;
    }

    this.lastSnapshotTimestamp = timestampMs;
    writeFileSync(join(this.historyDir, filename), content, 'utf8');
    return filename;
  }

  private pruneSnapshots(): void {
    const files = this.listSnapshotFiles();
    const excess = files.length - this.maxSnapshots;
    for (let index = 0; index < excess; index += 1) {
      const filename = files[index];
      if (!filename) continue;
      try {
        unlinkSync(join(this.historyDir, filename));
      } catch (error) {
        if (!isMissingFileError(error)) throw error;
      }
    }
  }

  private listSnapshotFiles(): string[] {
    let entries;
    try {
      entries = readdirSync(this.historyDir, { withFileTypes: true });
    } catch (error) {
      if (isMissingFileError(error)) return [];
      throw error;
    }

    const files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => entry.name);

    files.sort((left, right) => {
      const leftMs = this.snapshotSortTimestamp(left);
      const rightMs = this.snapshotSortTimestamp(right);
      return leftMs - rightMs || left.localeCompare(right);
    });
    return files;
  }

  private snapshotSortTimestamp(filename: string): number {
    const match = SNAPSHOT_PATTERN.exec(filename);
    if (match?.[1]) {
      const parsed = Date.parse(snapshotStampToIso(match[1]));
      if (Number.isFinite(parsed)) return parsed;
    }
    try {
      return statSync(join(this.historyDir, filename)).mtimeMs;
    } catch {
      return 0;
    }
  }

  private resolveSnapshotFilename(snapshotId: string): string {
    if (typeof snapshotId !== 'string' || !snapshotId.trim()) {
      throw new WorkspaceValidationError('snapshotId is required');
    }
    let filename = snapshotId.trim();
    if (!filename.endsWith('.md')) filename = `${filename}.md`;
    if (
      filename !== basename(filename) ||
      filename.includes('..') ||
      filename.includes('/') ||
      filename.includes('\\') ||
      CONTROL_CHAR_PATTERN.test(filename)
    ) {
      throw new WorkspaceValidationError('snapshotId is invalid');
    }
    return filename;
  }

  private readJournalEntries(): JournalEntry[] {
    let raw: string;
    try {
      raw = readFileSync(this.journalPath, 'utf8');
    } catch (error) {
      if (isMissingFileError(error)) return [];
      throw error;
    }

    const entries: JournalEntry[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed) as Partial<JournalEntry> | null;
        if (
          parsed &&
          typeof parsed === 'object' &&
          typeof parsed.revision === 'string' &&
          typeof parsed.timestamp === 'string' &&
          typeof parsed.source === 'string'
        ) {
          entries.push(parsed as JournalEntry);
        }
      } catch {
        continue;
      }
    }
    return entries;
  }
}
