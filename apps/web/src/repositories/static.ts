import { computeRevision, parseResumeMarkdown } from '@agentcv/core';
import { sanitizeSvg, type IconEntry } from '@agentcv/icons';
import { getResumeTemplate } from '@agentcv/templates';
import type {
  CreateResumeInput,
  DocPayload,
  DocumentRepository,
  HistoryItem,
  ResumeListItem,
  SaveResult,
  UploadIconInput,
} from './types';

const DB_NAME = 'agentcv-static-db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const LEGACY_DOC_KEY = 'active-resume';
const RESUMES_KEY = 'resumes-v2';
const ACTIVE_ID_KEY = 'active-resume-id-v2';
const HISTORY_KEY = 'resume-history';
const ICONS_KEY = 'custom-icons';

interface StoredResume {
  id: string;
  fileName: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredSnapshot extends HistoryItem {
  resumeId?: string;
  content: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(`agentcv:${key}`);
    return raw ? (JSON.parse(raw) as T) : undefined;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(`agentcv:${key}`, JSON.stringify(value));
  }
}

function extractTitle(content: string, fallback: string): string {
  const m = content.match(/^#{1,3}\s+(.+)$/m);
  if (!m) return fallback.replace(/\.md$/i, '');
  const clean = m[1]
    .replace(/!bg\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/!c\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/icon:[a-zA-Z0-9_-]+/g, '')
    .replace(/[*_`~]/g, '')
    .trim();
  return clean || fallback.replace(/\.md$/i, '');
}

function normalizeFileName(name: string): string {
  const cleaned = name.trim().replace(/[/\\:*?"<>|]/g, '-') || 'resume';
  return cleaned.endsWith('.md') ? cleaned : `${cleaned}.md`;
}

function toListItem(r: StoredResume, activeId: string): ResumeListItem {
  const parsed = parseResumeMarkdown(r.content);
  return {
    id: r.id,
    fileName: r.fileName,
    path: r.fileName,
    title: r.title || extractTitle(r.content, r.fileName),
    template: parsed.frontmatter.template,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    active: r.id === activeId,
    content: r.content,
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export class StaticRepository implements DocumentRepository {
  readonly mode = 'static' as const;

  private async ensureStore(): Promise<{ resumes: StoredResume[]; activeId: string }> {
    let resumes = await idbGet<StoredResume[]>(RESUMES_KEY);
    let activeId = await idbGet<string>(ACTIVE_ID_KEY);

    if (!resumes || resumes.length === 0) {
      const legacy = await idbGet<{ content: string; name?: string }>(LEGACY_DOC_KEY);
      const now = new Date().toISOString();
      const content = legacy?.content ?? getResumeTemplate('agent-dev').markdown;
      const fileName = normalizeFileName(legacy?.name ?? 'resume.md');
      const first: StoredResume = {
        id: 'resume-default',
        fileName,
        title: extractTitle(content, fileName),
        content,
        createdAt: now,
        updatedAt: now,
      };
      resumes = [first];
      activeId = first.id;
      await idbSet(RESUMES_KEY, resumes);
      await idbSet(ACTIVE_ID_KEY, activeId);
    }

    if (!activeId || !resumes.some((r) => r.id === activeId)) {
      activeId = resumes[0].id;
      await idbSet(ACTIVE_ID_KEY, activeId);
    }

    return { resumes, activeId };
  }

  async load(): Promise<DocPayload> {
    const { resumes, activeId } = await this.ensureStore();
    const active = resumes.find((r) => r.id === activeId) ?? resumes[0];
    const history = (await idbGet<StoredSnapshot[]>(HISTORY_KEY)) ?? [];
    return {
      path: active.fileName,
      fileName: active.fileName,
      content: active.content,
      revision: computeRevision(active.content),
      historyCount: history.length,
    };
  }

  async save(content: string, _expectedRevision?: string, summary = '本地保存'): Promise<SaveResult> {
    const { resumes, activeId } = await this.ensureStore();
    const idx = resumes.findIndex((r) => r.id === activeId);
    const target = resumes[idx >= 0 ? idx : 0];
    const nextRev = computeRevision(content);
    if (target.content !== content) {
      const history = (await idbGet<StoredSnapshot[]>(HISTORY_KEY)) ?? [];
      const prevRev = computeRevision(target.content);
      history.unshift({
        id: `${Date.now()}-${prevRev.slice(0, 8)}`,
        resumeId: target.id,
        timestamp: new Date().toISOString(),
        revision: prevRev,
        source: 'web',
        summary,
        content: target.content,
      });
      await idbSet(HISTORY_KEY, history.slice(0, 50));
      target.content = content;
      target.title = extractTitle(content, target.fileName);
      target.updatedAt = new Date().toISOString();
      await idbSet(RESUMES_KEY, resumes);
    }
    return { ok: true, revision: nextRev };
  }

  async listResumes(): Promise<{ activeId: string; resumes: ResumeListItem[] }> {
    const { resumes, activeId } = await this.ensureStore();
    const sorted = [...resumes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return {
      activeId,
      resumes: sorted.map((r) => toListItem(r, activeId)),
    };
  }

  async selectResume(id: string): Promise<DocPayload> {
    const { resumes } = await this.ensureStore();
    const found = resumes.find((r) => r.id === id || r.fileName === id);
    if (!found) throw new Error('Resume not found');
    await idbSet(ACTIVE_ID_KEY, found.id);
    return this.load();
  }

  async createResume(input: CreateResumeInput): Promise<{ resume: ResumeListItem; doc?: DocPayload }> {
    const { resumes } = await this.ensureStore();
    const tpl = getResumeTemplate(input.templateId ?? 'agent-dev');
    const content = input.markdown ?? tpl.markdown;
    const baseName = input.name?.trim() || tpl.name;
    const fileName = normalizeFileName(baseName);
    const now = new Date().toISOString();
    const created: StoredResume = {
      id: `resume-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fileName,
      title: extractTitle(content, fileName),
      content,
      createdAt: now,
      updatedAt: now,
    };
    resumes.unshift(created);
    await idbSet(RESUMES_KEY, resumes);
    const shouldSelect = input.select !== false;
    if (shouldSelect) {
      await idbSet(ACTIVE_ID_KEY, created.id);
    }
    const doc = shouldSelect ? await this.load() : undefined;
    return { resume: toListItem(created, shouldSelect ? created.id : ''), doc };
  }

  async duplicateResume(id: string, newName?: string): Promise<ResumeListItem> {
    const { resumes, activeId } = await this.ensureStore();
    const src = resumes.find((r) => r.id === id || r.fileName === id);
    if (!src) throw new Error('Source resume not found');
    const now = new Date().toISOString();
    const base = newName?.trim() || `${src.fileName.replace(/\.md$/i, '')}-副本`;
    const fileName = normalizeFileName(base);
    const copy: StoredResume = {
      id: `resume-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fileName,
      title: `${src.title}（副本）`,
      content: src.content,
      createdAt: now,
      updatedAt: now,
    };
    resumes.unshift(copy);
    await idbSet(RESUMES_KEY, resumes);
    return toListItem(copy, activeId);
  }

  async renameResume(id: string, newName: string): Promise<ResumeListItem> {
    const { resumes, activeId } = await this.ensureStore();
    const target = resumes.find((r) => r.id === id || r.fileName === id);
    if (!target) throw new Error('Resume not found');
    target.fileName = normalizeFileName(newName);
    target.title = newName.trim().replace(/\.md$/i, '') || target.title;
    target.updatedAt = new Date().toISOString();
    await idbSet(RESUMES_KEY, resumes);
    return toListItem(target, activeId);
  }

  async deleteResume(id: string): Promise<{ activeId: string; doc: DocPayload }> {
    const { resumes, activeId } = await this.ensureStore();
    const remaining = resumes.filter((r) => r.id !== id && r.fileName !== id);
    if (remaining.length === 0) {
      const now = new Date().toISOString();
      const fallback = getResumeTemplate('agent-dev');
      remaining.push({
        id: `resume-${Date.now()}`,
        fileName: 'resume.md',
        title: fallback.name,
        content: fallback.markdown,
        createdAt: now,
        updatedAt: now,
      });
    }
    const nextActive = remaining.some((r) => r.id === activeId) ? activeId : remaining[0].id;
    await idbSet(RESUMES_KEY, remaining);
    await idbSet(ACTIVE_ID_KEY, nextActive);
    return { activeId: nextActive, doc: await this.load() };
  }

  async listHistory(): Promise<HistoryItem[]> {
    const history = (await idbGet<StoredSnapshot[]>(HISTORY_KEY)) ?? [];
    return history.map(({ content: _c, ...meta }) => meta);
  }

  async restoreSnapshot(snapshotId: string): Promise<DocPayload> {
    const history = (await idbGet<StoredSnapshot[]>(HISTORY_KEY)) ?? [];
    const found = history.find((item) => item.id === snapshotId);
    if (!found) throw new Error('Snapshot not found');
    await this.save(found.content, undefined, '恢复历史快照');
    return this.load();
  }

  async loadCustomIcons(): Promise<IconEntry[]> {
    return (await idbGet<IconEntry[]>(ICONS_KEY)) ?? [];
  }

  async uploadCustomIcon(input: UploadIconInput): Promise<IconEntry> {
    const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (!slug) throw new Error('图标标识不能为空');

    let content: string;
    if (input.format === 'svg') {
      const rawSvg = new TextDecoder().decode(
        Uint8Array.from(atob(input.contentBase64), (c) => c.charCodeAt(0)),
      );
      const sanitized = sanitizeSvg(rawSvg);
      if (!sanitized.ok) throw new Error(sanitized.reason);
      content = sanitized.svg;
    } else {
      const ext = input.filename.toLowerCase().endsWith('.webp') ? 'webp' : 'png';
      content = `data:image/${ext};base64,${input.contentBase64}`;
    }

    const entry: IconEntry = {
      slug,
      name: input.name?.trim() || slug,
      aliases: input.aliases ?? [],
      category: 'custom',
      source: 'custom',
      format: input.format,
      content,
    };

    const existing = await this.loadCustomIcons();
    const filtered = existing.filter((i) => i.slug !== slug);
    filtered.unshift(entry);
    await idbSet(ICONS_KEY, filtered);
    return entry;
  }

  async uploadAsset(file: File): Promise<{ src: string; previewUrl: string }> {
    const dataUrl = await fileToDataUrl(file);
    return { src: dataUrl, previewUrl: dataUrl };
  }

  resolveAssetUrl(src: string): string {
    return src;
  }
}
