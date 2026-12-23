import type { IconEntry } from '@agentcv/icons';
import type { AutoFitResult } from '@agentcv/core';

export type RuntimeMode = 'local' | 'static';

export interface HistoryItem {
  id: string;
  timestamp: string;
  revision: string;
  source: string;
  summary: string;
  sectionId?: string;
}

export interface ResumeListItem {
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

export interface DocPayload {
  path: string;
  fileName?: string;
  content: string;
  revision: string;
  historyCount: number;
}

export interface ConflictState {
  currentRevision: string;
  currentContent: string;
  latestSummary?: string;
}

export interface SaveResult {
  ok: true;
  revision: string;
}

export interface SaveConflict {
  ok: false;
  conflict: ConflictState;
}

export interface RemoteUpdateEvent {
  revision: string;
  content: string;
  source: string;
  summary: string;
  sectionId?: string;
  fileName?: string;
}

export interface UploadIconInput {
  slug: string;
  name?: string;
  aliases?: string[];
  filename: string;
  format: 'svg' | 'image';
  contentBase64: string;
}

export interface CreateResumeInput {
  name?: string;
  templateId?: string;
  markdown?: string;
  select?: boolean;
}

export interface DocumentRepository {
  readonly mode: RuntimeMode;
  load(): Promise<DocPayload>;
  save(content: string, expectedRevision?: string, summary?: string): Promise<SaveResult | SaveConflict>;
  listResumes(): Promise<{ activeId: string; resumes: ResumeListItem[] }>;
  selectResume(id: string): Promise<DocPayload>;
  createResume(input: CreateResumeInput): Promise<{ resume: ResumeListItem; doc?: DocPayload }>;
  duplicateResume(id: string, newName?: string): Promise<ResumeListItem>;
  renameResume(id: string, newName: string): Promise<ResumeListItem>;
  deleteResume(id: string): Promise<{ activeId: string; doc: DocPayload }>;
  listHistory(): Promise<HistoryItem[]>;
  restoreSnapshot(snapshotId: string, expectedRevision?: string): Promise<DocPayload>;
  loadCustomIcons(): Promise<IconEntry[]>;
  uploadCustomIcon(input: UploadIconInput): Promise<IconEntry>;
  uploadAsset(file: File): Promise<{ src: string; previewUrl: string }>;
  resolveAssetUrl(src: string): string;
  fitOnePage?(targetPages?: number): Promise<(AutoFitResult & { content: string; revision: string }) | null>;
  exportBinary?(format: 'pdf' | 'png'): Promise<Blob | null>;
  subscribe?(onUpdate: (ev: RemoteUpdateEvent) => void): () => void;
}
