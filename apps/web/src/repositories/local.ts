import type { IconEntry } from '@agentcv/icons';
import type {
  CreateResumeInput,
  DocPayload,
  DocumentRepository,
  HistoryItem,
  RemoteUpdateEvent,
  ResumeListItem,
  SaveConflict,
  SaveResult,
  UploadIconInput,
} from './types';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export class LocalRepository implements DocumentRepository {
  readonly mode = 'local' as const;

  async load(): Promise<DocPayload> {
    const res = await fetch('/api/doc');
    if (!res.ok) throw new Error(`Local API unavailable (${res.status})`);
    const data = (await res.json()) as {
      path: string;
      fileName?: string;
      content: string;
      revision: string;
      historyCount?: number;
    };
    return {
      path: data.path,
      fileName: data.fileName ?? data.path.split(/[/\\]/).pop() ?? 'resume.md',
      content: data.content,
      revision: data.revision,
      historyCount: data.historyCount ?? 0,
    };
  }

  async save(content: string, expectedRevision?: string, summary?: string): Promise<SaveResult | SaveConflict> {
    const res = await fetch('/api/doc', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        content,
        expectedRevision: expectedRevision || undefined,
        source: 'web',
        summary: summary ?? 'Web 编辑器保存',
      }),
    });
    if (res.status === 409) {
      const data = (await res.json()) as {
        currentRevision: string;
        currentContent: string;
        latestSummary?: string;
      };
      return { ok: false, conflict: data };
    }
    if (!res.ok) throw new Error(`Save failed (${res.status})`);
    const data = (await res.json()) as { revision: string };
    return { ok: true, revision: data.revision };
  }

  async listResumes(): Promise<{ activeId: string; resumes: ResumeListItem[] }> {
    const res = await fetch('/api/resumes');
    if (!res.ok) throw new Error(`List resumes failed (${res.status})`);
    const data = (await res.json()) as { activeFileName: string; resumes: ResumeListItem[] };
    return { activeId: data.activeFileName, resumes: data.resumes ?? [] };
  }

  async selectResume(fileName: string): Promise<DocPayload> {
    const res = await fetch('/api/resumes/select', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fileName }),
    });
    if (!res.ok) throw new Error(`Select resume failed (${res.status})`);
    const data = (await res.json()) as {
      path: string;
      fileName?: string;
      content: string;
      revision: string;
      historyCount?: number;
    };
    return {
      path: data.path,
      fileName: data.fileName ?? fileName,
      content: data.content,
      revision: data.revision,
      historyCount: data.historyCount ?? 0,
    };
  }

  async createResume(input: CreateResumeInput): Promise<{ resume: ResumeListItem; doc?: DocPayload }> {
    const res = await fetch('/api/resumes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...input, select: input.select ?? true }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Create resume failed (${res.status})`);
    }
    const data = (await res.json()) as { resume: ResumeListItem; doc?: DocPayload };
    return data;
  }

  async duplicateResume(fileName: string, newName?: string): Promise<ResumeListItem> {
    const res = await fetch('/api/resumes/duplicate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fileName, newName, select: false }),
    });
    if (!res.ok) throw new Error(`Duplicate resume failed (${res.status})`);
    const data = (await res.json()) as { resume: ResumeListItem };
    return data.resume;
  }

  async renameResume(fileName: string, newName: string): Promise<ResumeListItem> {
    const res = await fetch('/api/resumes/rename', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fileName, newName }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Rename failed (${res.status})`);
    }
    const data = (await res.json()) as { resume: ResumeListItem };
    return data.resume;
  }

  async deleteResume(fileName: string): Promise<{ activeId: string; doc: DocPayload }> {
    const res = await fetch(`/api/resumes/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(`Delete resume failed (${res.status})`);
    const data = (await res.json()) as { activeFileName: string; doc: DocPayload };
    return { activeId: data.activeFileName, doc: data.doc };
  }

  async listHistory(): Promise<HistoryItem[]> {
    const res = await fetch('/api/history');
    if (!res.ok) return [];
    const data = (await res.json()) as HistoryItem[] | { items?: HistoryItem[]; history?: HistoryItem[] };
    return Array.isArray(data) ? data : (data.items ?? data.history ?? []);
  }

  async restoreSnapshot(snapshotId: string, expectedRevision?: string): Promise<DocPayload> {
    const res = await fetch('/api/history/restore', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ snapshotId, expectedRevision }),
    });
    if (!res.ok) throw new Error(`Restore failed (${res.status})`);
    return this.load();
  }

  async loadCustomIcons(): Promise<IconEntry[]> {
    const res = await fetch('/api/icons?category=custom');
    if (!res.ok) return [];
    const data = (await res.json()) as IconEntry[] | { icons?: IconEntry[]; items?: IconEntry[] };
    const list = Array.isArray(data) ? data : (data.icons ?? data.items ?? []);
    return list.filter((i) => i.source === 'custom');
  }

  async uploadCustomIcon(input: UploadIconInput): Promise<IconEntry> {
    const res = await fetch('/api/icons', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Icon upload failed (${res.status})`);
    }
    const data = (await res.json()) as { icon?: IconEntry } & IconEntry;
    return data.icon ?? data;
  }

  async uploadAsset(file: File): Promise<{ src: string; previewUrl: string }> {
    const contentBase64 = await fileToBase64(file);
    const res = await fetch('/api/assets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        contentBase64,
        mimeType: file.type,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Asset upload failed (${res.status})`);
    }
    const data = (await res.json()) as { relativePath: string; url: string };
    return { src: data.relativePath, previewUrl: data.url };
  }

  resolveAssetUrl(src: string): string {
    const trimmed = src.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/api/')) {
      return trimmed;
    }
    const m = trimmed.match(/^\.?\/?\.agentcv\/assets\/([^/?#]+)$/);
    if (m) return `/api/assets/${encodeURIComponent(m[1])}`;
    return trimmed;
  }

  async fitOnePage(targetPages = 1) {
    const res = await fetch('/api/fit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetPages, apply: true }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: {
        fitted: boolean;
        targetPages: number;
        targetHeightMm: number;
        finalHeightMm: number;
        overflowMm: number;
        suggestedTrimLines: number;
        appliedStyle: import('@agentcv/core').ResumeStyle;
        stepsTried: number;
      };
      fitted?: boolean;
      targetPages?: number;
      targetHeightMm?: number;
      finalHeightMm?: number;
      overflowMm?: number;
      suggestedTrimLines?: number;
      appliedStyle?: import('@agentcv/core').ResumeStyle;
      stepsTried?: number;
      content?: string;
      revision?: string;
    };
    const doc = await this.load();
    const fit = data.result ?? (data as Required<typeof data>);
    return {
      fitted: Boolean(fit.fitted),
      targetPages: fit.targetPages ?? targetPages,
      targetHeightMm: fit.targetHeightMm ?? targetPages * 297,
      finalHeightMm: fit.finalHeightMm ?? 297,
      overflowMm: fit.overflowMm ?? 0,
      suggestedTrimLines: fit.suggestedTrimLines ?? 0,
      appliedStyle: fit.appliedStyle!,
      stepsTried: fit.stepsTried ?? 0,
      content: data.content ?? doc.content,
      revision: data.revision ?? doc.revision,
    };
  }

  async exportBinary(format: 'pdf' | 'png'): Promise<Blob | null> {
    const res = await fetch(`/api/export/${format}`, { method: 'POST' });
    if (!res.ok) throw new Error(`Export ${format} failed (${res.status})`);
    return res.blob();
  }

  subscribe(onUpdate: (ev: RemoteUpdateEvent) => void): () => void {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          revision?: string;
          content?: string;
          source?: string;
          summary?: string;
          sectionId?: string;
          fileName?: string;
        };
        if (msg.type === 'doc_updated' && typeof msg.content === 'string') {
          onUpdate({
            revision: msg.revision ?? '',
            content: msg.content,
            source: msg.source ?? 'agent',
            summary: msg.summary ?? 'Agent 已更新本地简历',
            sectionId: msg.sectionId,
            fileName: msg.fileName,
          });
        }
      } catch {
        // Ignore malformed frame
      }
    };
    return () => ws.close();
  }
}
