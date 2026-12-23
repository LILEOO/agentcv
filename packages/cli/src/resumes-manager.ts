import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import { parseResumeMarkdown } from '@agentcv/core';
import { getResumeTemplate } from '@agentcv/templates';
import { WorkspaceValidationError } from './workspace.js';

export interface ResumeSummary {
  id: string;
  fileName: string;
  path: string;
  title: string;
  template: string;
  updatedAt: string;
  createdAt: string;
  active: boolean;
  content: string;
}

interface CreateResumeFileOptions {
  workspaceRoot: string;
  name?: string;
  templateId?: string;
  markdown?: string;
}

interface DuplicateResumeFileOptions {
  workspaceRoot: string;
  sourceFileName: string;
  newName?: string;
}

interface RenameResumeFileOptions {
  workspaceRoot: string;
  fileName: string;
  newName: string;
}

interface TrashResumeFileOptions {
  workspaceRoot: string;
  fileName: string;
}

interface TrashResumeFileResult {
  trashedPath: string;
  remaining: ResumeSummary[];
}

class ResumeOperationError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ResumeOperationError';
    this.statusCode = statusCode;
  }
}

const IGNORED_WORKSPACE_DOCUMENTS = new Set([
  'readme.md',
  'agents.md',
  'claude.md',
  'changelog.md',
  'contributing.md',
  'license.md',
]);
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

function isMissingFileError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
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

function pathExists(filePath: string): boolean {
  try {
    lstatSync(filePath);
    return true;
  } catch (error) {
    if (isMissingFileError(error)) return false;
    throw error;
  }
}

function resolveWorkspaceRoot(workspaceRoot: string): string {
  if (typeof workspaceRoot !== 'string' || workspaceRoot.trim().length === 0) {
    throw new WorkspaceValidationError('workspaceRoot must be a non-empty string');
  }
  const resolved = resolve(workspaceRoot);
  let stats;
  try {
    stats = statSync(resolved);
  } catch (error) {
    if (isMissingFileError(error)) {
      throw new ResumeOperationError(404, 'Workspace directory not found');
    }
    throw error;
  }
  if (!stats.isDirectory()) {
    throw new WorkspaceValidationError('workspaceRoot must be a directory');
  }
  return resolved;
}

export function resolveExistingResumeFile(
  workspaceRoot: string,
  inputName: string,
): string {
  if (typeof inputName !== 'string' || inputName.trim().length === 0) {
    throw new WorkspaceValidationError('Resume filename is required');
  }
  const trimmed = inputName.trim();
  if (
    CONTROL_CHAR_PATTERN.test(trimmed) ||
    trimmed.replace(/\\/g, '/').split('/').includes('..')
  ) {
    throw new WorkspaceValidationError('Resume filename contains an invalid path');
  }

  const root = resolveWorkspaceRoot(workspaceRoot);
  const candidate = isAbsolute(trimmed)
    ? resolve(trimmed)
    : resolve(root, trimmed);
  if (!isPathInside(root, candidate)) {
    throw new WorkspaceValidationError(
      'Resume file must stay inside workspaceRoot',
    );
  }
  if (dirname(candidate) !== root) {
    throw new WorkspaceValidationError(
      'Resume file must be a top-level file in workspaceRoot',
    );
  }
  if (extname(candidate).toLowerCase() !== '.md') {
    throw new WorkspaceValidationError('Resume file must end with .md');
  }
  if (!pathExists(candidate)) {
    throw new ResumeOperationError(404, 'Resume file not found');
  }

  const realRoot = realpathSync(root);
  const realCandidate = realpathSync(candidate);
  if (
    !isPathInside(realRoot, realCandidate) ||
    dirname(realCandidate) !== realRoot
  ) {
    throw new WorkspaceValidationError(
      'Resume file must stay inside workspaceRoot',
    );
  }
  if (!statSync(candidate).isFile()) {
    throw new WorkspaceValidationError('Resume path is not a file');
  }
  return candidate;
}

function cleanResumeTitle(rawTitle: string): string {
  return rawTitle
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!c\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!bg\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/icon:[A-Za-z0-9_-]+/g, ' ')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(content: string, fileName: string): string {
  let body = content;
  try {
    body = parseResumeMarkdown(content).bodyMarkdown;
  } catch {
    body = content;
  }

  let fence: string | null = null;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trimStart();
    const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
    if (fenceMatch?.[1]) {
      const marker = fenceMatch[1][0]!;
      if (fence === null) {
        fence = marker;
      } else if (fence === marker) {
        fence = null;
      }
      continue;
    }
    if (fence !== null) continue;

    const headingMatch =
      /^[ \t]{0,3}#{1,3}[ \t]+(.+?)(?:[ \t]+#+[ \t]*)?$/.exec(line);
    if (!headingMatch?.[1]) continue;
    const title = cleanResumeTitle(headingMatch[1]);
    if (title.length > 0) return title;
  }

  return basename(fileName, extname(fileName));
}

function summarizeResumeFile(
  filePath: string,
  activePath?: string,
): ResumeSummary {
  const fileName = basename(filePath);
  const stats = statSync(filePath);
  const content = readFileSync(filePath, 'utf8');
  let template = 'agent-engineer';
  try {
    template = parseResumeMarkdown(content).frontmatter.template || template;
  } catch {
    template = 'agent-engineer';
  }

  const created = stats.birthtimeMs > 0 ? stats.birthtime : stats.ctime;
  return {
    id: fileName,
    fileName,
    path: filePath,
    title: extractTitle(content, fileName),
    template,
    updatedAt: stats.mtime.toISOString(),
    createdAt: created.toISOString(),
    active:
      activePath !== undefined &&
      resolve(filePath) === resolve(activePath),
    content,
  };
}

function writeUniqueResumeFile(
  workspaceRoot: string,
  requestedFileName: string,
  content: Buffer,
): { fileName: string; path: string } {
  const stem = requestedFileName.slice(0, -'.md'.length);
  for (let index = 1; index < 100_000; index += 1) {
    const fileName =
      index === 1 ? requestedFileName : `${stem}-${index}.md`;
    const filePath = join(workspaceRoot, fileName);
    try {
      writeFileSync(filePath, content, { flag: 'wx' });
      return { fileName, path: filePath };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue;
      throw error;
    }
  }
  throw new ResumeOperationError(409, 'Unable to allocate a unique resume filename');
}

function ensureCreateRoot(workspaceRoot: string): string {
  if (typeof workspaceRoot !== 'string' || workspaceRoot.trim().length === 0) {
    throw new WorkspaceValidationError('workspaceRoot must be a non-empty string');
  }
  const resolved = resolve(workspaceRoot);
  mkdirSync(resolved, { recursive: true });
  if (!statSync(resolved).isDirectory()) {
    throw new WorkspaceValidationError('workspaceRoot must be a directory');
  }
  return resolved;
}

export function sanitizeResumeFilename(name: string): string {
  if (typeof name !== 'string') {
    throw new WorkspaceValidationError('Resume filename must be a string');
  }
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new WorkspaceValidationError('Resume filename is required');
  }
  if (CONTROL_CHAR_PATTERN.test(trimmed)) {
    throw new WorkspaceValidationError(
      'Resume filename contains invalid control characters',
    );
  }
  if (trimmed.replace(/\\/g, '/').split('/').includes('..')) {
    throw new WorkspaceValidationError(
      'Resume filename cannot contain path traversal',
    );
  }

  const withoutExtension = trimmed.replace(/\.md$/i, '');
  const safeStem = withoutExtension
    .normalize('NFKC')
    .replace(/[\\/]+/g, '-')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '');
  if (
    safeStem.length === 0 ||
    safeStem === '.' ||
    safeStem === '..'
  ) {
    throw new WorkspaceValidationError('Resume filename stem is invalid');
  }
  return `${safeStem}.md`;
}

export function isIgnoredWorkspaceMarkdown(fileName: string): boolean {
  if (typeof fileName !== 'string') return false;
  const baseName =
    fileName.replace(/\\/g, '/').split('/').pop()?.trim() ?? '';
  if (!baseName) return false;
  if (baseName.startsWith('.')) return true;
  return IGNORED_WORKSPACE_DOCUMENTS.has(baseName.toLowerCase());
}

export function listWorkspaceResumes(
  workspaceRoot: string,
  activeFilePath?: string,
): ResumeSummary[] {
  let root: string;
  try {
    root = resolveWorkspaceRoot(workspaceRoot);
  } catch (error) {
    if (error instanceof ResumeOperationError) return [];
    throw error;
  }

  const activeResolved =
    activeFilePath === undefined
      ? undefined
      : isAbsolute(activeFilePath)
        ? resolve(activeFilePath)
        : resolve(root, activeFilePath);

  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch (error) {
    if (isMissingFileError(error)) return [];
    throw error;
  }

  const resumes: ResumeSummary[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    const filePath = join(root, entry.name);
    const active =
      activeResolved !== undefined &&
      resolve(filePath) === resolve(activeResolved);
    if (isIgnoredWorkspaceMarkdown(entry.name) && !active) continue;
    try {
      resumes.push(summarizeResumeFile(filePath, active ? filePath : undefined));
    } catch (error) {
      if (isMissingFileError(error)) continue;
      throw error;
    }
  }

  resumes.sort((left, right) => {
    const updatedDiff =
      Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
    return updatedDiff || left.fileName.localeCompare(right.fileName);
  });
  return resumes;
}

export function createResumeFile(
  opts: CreateResumeFileOptions,
): ResumeSummary {
  const root = ensureCreateRoot(opts.workspaceRoot);
  const fileName = sanitizeResumeFilename(opts.name ?? 'resume.md');
  let content: string;
  if (opts.markdown !== undefined) {
    if (typeof opts.markdown !== 'string') {
      throw new WorkspaceValidationError('markdown must be a string');
    }
    content = opts.markdown;
  } else {
    content = getResumeTemplate(opts.templateId ?? 'agent-dev').markdown;
  }

  const written = writeUniqueResumeFile(
    root,
    fileName,
    Buffer.from(content, 'utf8'),
  );
  return summarizeResumeFile(written.path);
}

export function duplicateResumeFile(
  opts: DuplicateResumeFileOptions,
): ResumeSummary {
  const root = resolveWorkspaceRoot(opts.workspaceRoot);
  const sourcePath = resolveExistingResumeFile(
    root,
    opts.sourceFileName,
  );
  const sourceStem = basename(sourcePath, extname(sourcePath));
  const targetName = sanitizeResumeFilename(
    opts.newName ?? `${sourceStem}-copy`,
  );
  const written = writeUniqueResumeFile(
    root,
    targetName,
    readFileSync(sourcePath),
  );
  return summarizeResumeFile(written.path);
}

export function renameResumeFile(
  opts: RenameResumeFileOptions,
): ResumeSummary {
  const root = resolveWorkspaceRoot(opts.workspaceRoot);
  const sourcePath = resolveExistingResumeFile(root, opts.fileName);
  const targetName = sanitizeResumeFilename(opts.newName);
  const targetPath = join(root, targetName);
  if (!isPathInside(root, targetPath)) {
    throw new WorkspaceValidationError(
      'Resume file must stay inside workspaceRoot',
    );
  }
  if (targetPath === sourcePath) {
    return summarizeResumeFile(sourcePath);
  }
  if (pathExists(targetPath)) {
    const targetLinkStats = lstatSync(targetPath);
    if (targetLinkStats.isSymbolicLink() || !targetLinkStats.isFile()) {
      throw new ResumeOperationError(
        409,
        `Resume file already exists: ${targetName}`,
      );
    }
    const sourceStats = statSync(sourcePath);
    const targetStats = statSync(targetPath);
    if (
      sourceStats.dev !== targetStats.dev ||
      sourceStats.ino !== targetStats.ino
    ) {
      throw new ResumeOperationError(
        409,
        `Resume file already exists: ${targetName}`,
      );
    }
  }

  renameSync(sourcePath, targetPath);
  return summarizeResumeFile(targetPath);
}

export function trashResumeFile(
  opts: TrashResumeFileOptions,
): TrashResumeFileResult {
  const root = resolveWorkspaceRoot(opts.workspaceRoot);
  const realRoot = realpathSync(root);
  const sourcePath = resolveExistingResumeFile(root, opts.fileName);
  const metadataDir = join(root, '.agentcv');
  const trashDir = join(metadataDir, 'trash');

  for (const directory of [metadataDir, trashDir]) {
    if (!pathExists(directory)) continue;
    const stats = lstatSync(directory);
    if (!stats.isDirectory() || stats.isSymbolicLink()) {
      throw new WorkspaceValidationError(
        'Trash directory must be a real directory inside workspaceRoot',
      );
    }
  }

  mkdirSync(trashDir, { recursive: true });
  const realTrashDir = realpathSync(trashDir);
  if (!isPathInside(realRoot, realTrashDir)) {
    throw new WorkspaceValidationError(
      'Trash directory must stay inside workspaceRoot',
    );
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const sourceName = basename(sourcePath);
  let trashedPath = join(trashDir, `${stamp}-${sourceName}`);
  for (let index = 2; pathExists(trashedPath); index += 1) {
    trashedPath = join(trashDir, `${stamp}-${index}-${sourceName}`);
  }
  renameSync(sourcePath, trashedPath);

  return {
    trashedPath,
    remaining: listWorkspaceResumes(root),
  };
}
