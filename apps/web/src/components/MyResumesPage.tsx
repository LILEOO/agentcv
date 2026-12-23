import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  FilePlus2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { IconRegistry } from '@agentcv/icons';
import type { ResumeListItem, RuntimeMode } from '../repositories/types';
import { ResumeThumb } from './ResumeThumb';

export interface MyResumesPageProps {
  runtimeMode: RuntimeMode;
  resumes: ResumeListItem[];
  icons: IconRegistry;
  resolveAssetUrl: (src: string) => string;
  onSelect: (id: string) => void;
  onOpenTemplateGallery: () => void;
  onDuplicate: (id: string) => void;
  onRename: (id: string, newName: string) => Promise<void>;
  onDelete: (id: string) => void;
  onImportMarkdown: (file: File) => void;
}

export function MyResumesPage({
  runtimeMode,
  resumes,
  icons,
  resolveAssetUrl,
  onSelect,
  onOpenTemplateGallery,
  onDuplicate,
  onRename,
  onDelete,
  onImportMarkdown,
}: MyResumesPageProps) {
  const [query, setQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return resumes;
    return resumes.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.template.toLowerCase().includes(q),
    );
  }, [resumes, query]);

  const commitRename = async (id: string) => {
    const next = renameValue.trim();
    if (!next) {
      setRenamingId(null);
      return;
    }
    setError(null);
    try {
      await onRename(id, next);
      setRenamingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '重命名失败');
    }
  };

  return (
    <main
      className="min-h-0 flex-1 overflow-y-auto bg-[var(--surface-canvas)]"
      style={{ overscrollBehavior: 'contain' }}
      data-testid="my-resumes-page"
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-8 sm:py-9">
        {/* Page Header */}
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[26px] font-semibold tracking-[-0.025em]">我的简历</h1>
              <span className="rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 text-[12px] font-medium tabular-nums text-[var(--accent)]">
                {resumes.length} 份 · 无数量上限
              </span>
            </div>
            <p className="text-[13.5px] text-[var(--text-secondary)]">
              {runtimeMode === 'local'
                ? '每份简历对应工作目录下独立的 .md 文件，删除安全移入 .agentcv/trash/，人与 Agent 可按岗位自由派生版本'
                : '存储于本地浏览器 IndexedDB，无数量限制，可随时导出标准 .md 文件带走'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {resumes.length > 2 && (
              <div className="relative w-52">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-secondary)]"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索我的简历…"
                  className="w-full rounded-full border border-[var(--surface-border)] bg-[var(--surface-editor)] py-1.5 pr-3 pl-8 text-[13px]"
                  data-testid="my-resumes-search-input"
                />
              </div>
            )}

            <input
              ref={importRef}
              type="file"
              accept=".md,text/markdown,text/plain"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportMarkdown(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              className="acv-btn"
              onClick={() => importRef.current?.click()}
              data-testid="my-resumes-import-btn"
            >
              <Upload size={14} />
              <span>导入 .md（兼容 CodeCV）</span>
            </button>

            <button
              type="button"
              className="acv-btn acv-btn-primary"
              onClick={onOpenTemplateGallery}
              data-testid="my-resumes-new-btn"
            >
              <FilePlus2 size={14} />
              <span>从模板新建简历</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-[13px] text-red-500">
            {error}
          </div>
        )}

        {/* Full-Page Resume Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const isRenaming = renamingId === item.id;
            return (
              <article
                key={item.id}
                data-testid={`resume-card-${item.fileName}`}
                className={`flex gap-4 rounded-[22px] border p-4 transition-all ${
                  item.active
                    ? 'border-[var(--accent)] bg-[var(--surface-editor)] shadow-md ring-1 ring-[var(--accent)]/20'
                    : 'border-[var(--surface-border)] bg-[var(--surface-editor)]/90 hover:border-[var(--accent)]/45 hover:shadow-md'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="shrink-0 cursor-pointer text-left transition-transform active:scale-[0.98]"
                  title="点击进入编辑器"
                >
                  <ResumeThumb
                    markdown={item.content}
                    icons={icons}
                    resolveAssetUrl={resolveAssetUrl}
                    widthPx={132}
                  />
                </button>

                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <div className="space-y-1.5">
                    {isRenaming ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void commitRename(item.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="w-full rounded-lg border border-[var(--accent)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[13px]"
                          autoFocus
                        />
                        <button
                          type="button"
                          className="acv-icon-btn text-[var(--accent)]"
                          onClick={() => void commitRename(item.id)}
                          title="确认重命名"
                        >
                          <Check size={15} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <h2
                          className="line-clamp-2 text-[15.5px] leading-snug font-semibold tracking-[-0.01em]"
                          title={item.title}
                        >
                          {item.title}
                        </h2>
                        {item.active && (
                          <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10.5px] font-medium text-white">
                            当前编辑
                          </span>
                        )}
                      </div>
                    )}

                    <div className="truncate font-mono text-[11.5px] text-[var(--text-secondary)]">
                      {item.fileName}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-secondary)]">
                      更新：{new Date(item.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      data-testid={`open-resume-${item.fileName}`}
                      className="acv-btn acv-btn-primary px-2.5 py-1 text-[12px]"
                    >
                      <Edit3 size={12} />
                      <span>编辑</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDuplicate(item.id)}
                      data-testid={`duplicate-resume-${item.fileName}`}
                      className="acv-btn px-2.5 py-1 text-[12px]"
                      title="复制一份投递不同岗位"
                    >
                      <Copy size={12} />
                      <span>副本</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(item.id);
                        setRenameValue(item.fileName.replace(/\.md$/i, ''));
                      }}
                      className="acv-icon-btn"
                      title="重命名"
                    >
                      <Pencil size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      data-testid={`delete-resume-${item.fileName}`}
                      className="acv-icon-btn text-red-500 hover:bg-red-500/10"
                      title={runtimeMode === 'local' ? '移入 .agentcv/trash/ 回收站' : '删除这份简历'}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Create New Resume Card */}
          <button
            type="button"
            onClick={onOpenTemplateGallery}
            className="flex min-h-[222px] cursor-pointer flex-col items-center justify-center gap-3 rounded-[22px] border border-dashed border-[var(--surface-border)] bg-[var(--surface-editor)]/45 p-6 text-[var(--text-secondary)] transition-all hover:border-[var(--accent)] hover:bg-[var(--accent)]/5 hover:text-[var(--accent)] active:scale-[0.99]"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)]/10 text-[var(--accent)]">
              <Plus size={22} />
            </span>
            <div className="text-center">
              <div className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                从模板中心新建简历
              </div>
              <div className="mt-1 text-[12px] text-[var(--text-secondary)]">
                10 套完整行业岗位范本，挑好即用
              </div>
            </div>
          </button>
        </div>
      </div>
    </main>
  );
}
