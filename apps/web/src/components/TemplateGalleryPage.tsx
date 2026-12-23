import { useMemo, useState } from 'react';
import { FilePlus2, Replace, Search } from 'lucide-react';
import type { IconRegistry } from '@agentcv/icons';
import {
  RESUME_TEMPLATES,
  type ResumeTemplateCategory,
  type ResumeTemplateMeta,
} from '@agentcv/templates';
import { ResumeThumb } from './ResumeThumb';

export interface TemplateGalleryPageProps {
  icons: IconRegistry;
  onCreateFromTemplate: (tpl: ResumeTemplateMeta) => void;
  onReplaceCurrentWithTemplate: (tpl: ResumeTemplateMeta) => void;
}

const CATEGORIES: Array<{ id: 'all' | ResumeTemplateCategory; label: string }> = [
  { id: 'all', label: '全部岗位' },
  { id: 'ai-agent', label: 'AI / Agent' },
  { id: 'tech', label: '互联网技术' },
  { id: 'product', label: '产品与运营' },
  { id: 'academic', label: '考研与学术' },
  { id: 'finance', label: '金融与商科' },
  { id: 'geek', label: '极客与开源' },
];

export function TemplateGalleryPage({
  icons,
  onCreateFromTemplate,
  onReplaceCurrentWithTemplate,
}: TemplateGalleryPageProps) {
  const [category, setCategory] = useState<'all' | ResumeTemplateCategory>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESUME_TEMPLATES.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.roleTitle.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.categoryLabel.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  return (
    <main
      className="min-h-0 flex-1 overflow-y-auto bg-[var(--surface-canvas)]"
      style={{ overscrollBehavior: 'contain' }}
      data-testid="template-gallery-page"
    >
      <div className="mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-8 sm:py-9">
        {/* Hero Header */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[26px] font-semibold tracking-[-0.025em]">模板中心</h1>
              <span className="rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 text-[12px] font-medium tabular-nums text-[var(--accent)]">
                {RESUME_TEMPLATES.length} 套完整岗位范本
              </span>
            </div>
            <p className="text-[13.5px] text-[var(--text-secondary)]">
              挑一套提前写好的行业范本直接新建简历；改完内容后随时可在编辑器「风格与排版」无损切换 6 套视觉皮肤
            </p>
          </div>

          <div className="relative w-full sm:w-68">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜岗位：Agent / 后端 / 考研 / 银行…"
              className="w-full rounded-full border border-[var(--surface-border)] bg-[var(--surface-editor)] py-2 pr-4 pl-9 text-[13px] shadow-2xs"
              data-testid="template-search-input"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="mb-7 flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              data-testid={`template-cat-${cat.id}`}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                category === cat.id
                  ? 'bg-[var(--accent)] text-white shadow-xs'
                  : 'border border-[var(--surface-border)] bg-[var(--surface-editor)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Full-Page Real A4 Thumbnail Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-[var(--surface-border)] bg-[var(--surface-editor)] py-16 text-center">
            <p className="text-[14.5px] font-medium">没有匹配到相关岗位模板</p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setQuery('');
              }}
              className="acv-btn mt-3"
            >
              重置筛选条件
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((tpl) => (
              <article
                key={tpl.id}
                data-testid={`template-card-${tpl.id}`}
                className="group flex flex-col items-center rounded-[22px] border border-[var(--surface-border)] bg-[var(--surface-editor)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)]/60 hover:shadow-xl"
              >
                {/* True Miniature A4 Preview */}
                <div className="relative mb-3.5">
                  <ResumeThumb markdown={tpl.markdown} icons={icons} widthPx={252} />
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-xl bg-black/48 opacity-0 backdrop-blur-[2px] transition-opacity duration-150 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => onCreateFromTemplate(tpl)}
                      data-testid={`create-from-template-${tpl.id}`}
                      className="acv-btn acv-btn-primary px-4 py-2 text-[13px] shadow-md"
                    >
                      <FilePlus2 size={14} />
                      <span>使用此模板新建</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onReplaceCurrentWithTemplate(tpl)}
                      data-testid={`replace-with-template-${tpl.id}`}
                      className="acv-btn bg-white/92 text-slate-900 hover:bg-white"
                    >
                      <Replace size={13} />
                      <span>覆盖当前简历</span>
                    </button>
                  </div>
                </div>

                {/* Meta (Full readable title without clipping) */}
                <div className="flex w-full flex-1 flex-col justify-between space-y-2">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2
                        className="text-[14.5px] leading-snug font-semibold tracking-[-0.01em]"
                        title={tpl.name}
                      >
                        {tpl.name}
                      </h2>
                      <span className="mt-0.5 shrink-0 rounded-md bg-black/6 px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)] dark:bg-white/10">
                        {tpl.categoryLabel}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1">
                      {tpl.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-[var(--accent)]/10 px-1.5 py-0.5 text-[10.5px] text-[var(--accent)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {/* Touch / Mobile Always-Accessible Action Row */}
                    <div className="flex gap-2 pt-1 sm:hidden">
                      <button
                        type="button"
                        onClick={() => onCreateFromTemplate(tpl)}
                        className="acv-btn acv-btn-primary flex-1 justify-center py-1.5 text-[12.5px]"
                      >
                        使用此模板新建
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
