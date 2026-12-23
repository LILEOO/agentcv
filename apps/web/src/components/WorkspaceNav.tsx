import { useRef } from 'react';
import {
  ArrowLeft,
  FileText,
  FolderOpen,
  LayoutTemplate,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import type { AppRoute } from '../routing';

export interface WorkspaceNavProps {
  activeRoute: Exclude<AppRoute, 'editor'>;
  activeFileName: string;
  resumeCount: number;
  templateCount: number;
  colorTheme: 'light' | 'dark';
  onNavigate: (route: AppRoute) => void;
  onImportMarkdown: (file: File) => void;
  onToggleTheme: () => void;
}

export function WorkspaceNav({
  activeRoute,
  activeFileName,
  resumeCount,
  templateCount,
  colorTheme,
  onNavigate,
  onImportMarkdown,
  onToggleTheme,
}: WorkspaceNavProps) {
  const importRef = useRef<HTMLInputElement | null>(null);

  return (
    <header
      className="acv-chrome no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      data-testid="workspace-nav"
    >
      {/* Left: Brand + Primary Page Tabs */}
      <div className="flex min-w-0 items-center gap-3 sm:gap-5">
        <button
          type="button"
          onClick={() => onNavigate('resumes')}
          className="flex shrink-0 cursor-pointer items-center gap-2 text-left transition-opacity hover:opacity-85"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[var(--accent)] text-white shadow-xs">
            <FileText size={15} />
          </span>
          <span className="hidden text-[15px] font-semibold tracking-[-0.02em] sm:inline">
            AgentCV
          </span>
        </button>

        <nav
          className="inline-flex rounded-full border border-[var(--surface-border)] bg-black/5 p-0.5 dark:bg-white/10"
          aria-label="主工作区导航"
        >
          <button
            type="button"
            onClick={() => onNavigate('resumes')}
            data-testid="nav-tab-resumes"
            aria-current={activeRoute === 'resumes' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
              activeRoute === 'resumes'
                ? 'bg-[var(--surface-editor)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FolderOpen size={14} />
            <span>我的简历</span>
            <span className="rounded-full bg-[var(--accent)]/12 px-1.5 text-[11px] font-semibold tabular-nums text-[var(--accent)]">
              {resumeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('templates')}
            data-testid="nav-tab-templates"
            aria-current={activeRoute === 'templates' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
              activeRoute === 'templates'
                ? 'bg-[var(--surface-editor)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <LayoutTemplate size={14} />
            <span>模板中心</span>
            <span className="rounded-full bg-black/8 px-1.5 text-[11px] tabular-nums text-[var(--text-secondary)] dark:bg-white/12">
              {templateCount}
            </span>
          </button>
        </nav>
      </div>

      {/* Right: Return to Editor + Import + Theme */}
      <div className="flex items-center gap-2">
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
          className="acv-btn hidden sm:inline-flex"
          onClick={() => importRef.current?.click()}
          data-testid="workspace-import-btn"
          title="导入 Markdown 简历（兼容 CodeCV 导出）"
        >
          <Upload size={14} />
          <span>导入 .md</span>
        </button>

        <button
          type="button"
          className="acv-btn acv-btn-primary"
          onClick={() => onNavigate('editor')}
          data-testid="btn-back-to-editor"
          title={`返回编辑：${activeFileName}`}
        >
          <ArrowLeft size={14} />
          <span className="hidden md:inline">返回编辑 ·</span>
          <span className="max-w-[130px] truncate">{activeFileName}</span>
        </button>

        <button
          type="button"
          className="acv-icon-btn"
          onClick={onToggleTheme}
          title={colorTheme === 'dark' ? '切换浅色外观' : '切换深色外观'}
        >
          {colorTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
}
