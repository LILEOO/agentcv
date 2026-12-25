import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  FileCode2,
  FileText,
  FolderOpen,
  FolderSync,
  LayoutTemplate,
  Moon,
  Plug,
  Sun,
  Upload,
} from 'lucide-react';
import type { AppRoute } from '../routing';
import { getPathBasename, type DesktopPlatform } from '../desktop-bridge';

export interface WorkspaceNavProps {
  activeRoute: Exclude<AppRoute, 'editor'>;
  activeFileName: string;
  resumeCount: number;
  templateCount: number;
  colorTheme: 'light' | 'dark';
  onNavigate: (route: AppRoute) => void;
  onImportMarkdown: (file: File) => void;
  onToggleTheme: () => void;
  desktopPlatform?: DesktopPlatform;
  workspaceDir?: string;
  recentWorkspaces?: string[];
  onPickWorkspace?: () => void;
  onSwitchWorkspace?: (dir: string) => void;
  onOpenMarkdownDialog?: () => void;
  onRevealWorkspace?: () => void;
  onOpenAgentConnect?: () => void;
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
  desktopPlatform,
  workspaceDir,
  recentWorkspaces = [],
  onPickWorkspace,
  onSwitchWorkspace,
  onOpenMarkdownDialog,
  onRevealWorkspace,
  onOpenAgentConnect,
}: WorkspaceNavProps) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  useEffect(() => {
    if (!workspaceOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setWorkspaceOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [workspaceOpen]);

  const isDesktop = Boolean(desktopPlatform);
  const safeAreaClass =
    desktopPlatform === 'darwin'
      ? 'pl-[78px] pr-4 sm:pr-6 acv-drag-region'
      : desktopPlatform === 'win32'
        ? 'pl-4 sm:pl-6 pr-[138px] acv-drag-region'
        : isDesktop
          ? 'px-4 sm:px-6 acv-drag-region'
          : 'px-4 sm:px-6';
  const workspaceLabel = workspaceDir ? getPathBasename(workspaceDir) : '工作区';

  return (
    <header
      className={`acv-chrome no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 ${safeAreaClass}`}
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

      {/* Right: Workspace Switcher (Desktop) + Agent (Desktop) + Return to Editor + Import + Theme */}
      <div className="flex items-center gap-2">
        {isDesktop && (
          <div ref={workspaceRef} className="relative hidden md:block">
            <button
              type="button"
              className="acv-btn"
              onClick={() => setWorkspaceOpen((v) => !v)}
              title={workspaceDir ? `当前工作区：${workspaceDir}` : '切换工作区'}
              data-testid="workspace-nav-folder-pill"
            >
              <FolderOpen size={14} className="text-[var(--text-secondary)]" />
              <span className="max-w-[110px] truncate">{workspaceLabel}</span>
              <ChevronDown size={12} className="text-[var(--text-secondary)]" />
            </button>

            {workspaceOpen && (
              <div
                className="acv-popover absolute top-full right-0 mt-2 w-68 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-1.5 shadow-xl"
                style={{ transformOrigin: 'top right' }}
              >
                {workspaceDir && (
                  <div className="border-b border-[var(--surface-border)] px-2.5 py-2">
                    <div className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                      当前工作区
                    </div>
                    <div className="truncate font-mono text-[11.5px]" title={workspaceDir}>
                      {workspaceDir}
                    </div>
                  </div>
                )}
                <div className="py-1">
                  <button
                    type="button"
                    className="acv-menu-item"
                    onClick={() => {
                      setWorkspaceOpen(false);
                      onPickWorkspace?.();
                    }}
                  >
                    <FolderSync size={14} className="text-[var(--accent)]" />
                    <span>切换工作区文件夹…</span>
                  </button>
                  <button
                    type="button"
                    className="acv-menu-item"
                    onClick={() => {
                      setWorkspaceOpen(false);
                      onOpenMarkdownDialog?.();
                    }}
                  >
                    <FileCode2 size={14} />
                    <span>打开本地 .md 文件…</span>
                  </button>
                  <button
                    type="button"
                    className="acv-menu-item"
                    onClick={() => {
                      setWorkspaceOpen(false);
                      onRevealWorkspace?.();
                    }}
                  >
                    <FolderOpen size={14} />
                    <span>{desktopPlatform === 'darwin' ? '在 Finder 中显示' : '在文件夹中显示'}</span>
                  </button>
                </div>
                {recentWorkspaces.filter((dir) => dir !== workspaceDir).length > 0 && (
                  <div className="border-t border-[var(--surface-border)] pt-1">
                    <div className="px-2.5 py-1 text-[10.5px] font-medium text-[var(--text-secondary)]">
                      最近工作区
                    </div>
                    {recentWorkspaces
                      .filter((dir) => dir !== workspaceDir)
                      .slice(0, 5)
                      .map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          className="acv-menu-item"
                          title={dir}
                          onClick={() => {
                            setWorkspaceOpen(false);
                            onSwitchWorkspace?.(dir);
                          }}
                        >
                          <FolderOpen size={13} className="shrink-0 text-[var(--text-secondary)]" />
                          <span className="truncate">{getPathBasename(dir)}</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isDesktop && (
          <button
            type="button"
            className="acv-btn"
            onClick={onOpenAgentConnect}
            title="接入 AI Agent (MCP + Skill)"
            data-testid="workspace-nav-agent-connect"
          >
            <Plug size={14} className="text-[var(--accent)]" />
            <span className="hidden lg:inline">接入 AI Agent</span>
          </button>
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
