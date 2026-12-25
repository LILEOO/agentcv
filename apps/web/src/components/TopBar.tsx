import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Download,
  FileCode2,
  FolderOpen,
  FolderSync,
  History,
  Image as ImageIcon,
  LayoutTemplate,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  Wand2,
} from 'lucide-react';
import type { RuntimeMode } from '../repositories/types';
import { getPathBasename, type DesktopPlatform } from '../desktop-bridge';

export type EditorMode = 'visual' | 'md';

export interface TopBarProps {
  fileName: string;
  resumeCount: number;
  runtimeMode: RuntimeMode;
  statusText: string;
  editorMode: EditorMode;
  onEditorModeChange: (mode: EditorMode) => void;
  editorCollapsed: boolean;
  onToggleEditorCollapsed: () => void;
  colorTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  zoom: number;
  onZoomChange: (z: number) => void;
  isFitting: boolean;
  onFitOnePage: () => void;
  onOpenMyResumes: () => void;
  onOpenTemplates: () => void;
  onOpenStyle: () => void;
  onOpenPhoto: () => void;
  onOpenHistory: () => void;
  onImportMarkdown: (file: File) => void;
  onExport: (format: 'pdf' | 'png' | 'md' | 'print') => void;
  exportingFormat: string | null;
  desktopPlatform?: DesktopPlatform;
  workspaceDir?: string;
  recentWorkspaces?: string[];
  onPickWorkspace?: () => void;
  onSwitchWorkspace?: (dir: string) => void;
  onOpenMarkdownDialog?: () => void;
  onRevealWorkspace?: () => void;
  onOpenAgentConnect?: () => void;
}

export function TopBar({
  fileName,
  resumeCount,
  runtimeMode,
  statusText,
  editorMode,
  onEditorModeChange,
  editorCollapsed,
  onToggleEditorCollapsed,
  colorTheme,
  onToggleTheme,
  zoom,
  onZoomChange,
  isFitting,
  onFitOnePage,
  onOpenMyResumes,
  onOpenTemplates,
  onOpenStyle,
  onOpenPhoto,
  onOpenHistory,
  onImportMarkdown,
  onExport,
  exportingFormat,
  desktopPlatform,
  workspaceDir,
  recentWorkspaces = [],
  onPickWorkspace,
  onSwitchWorkspace,
  onOpenMarkdownDialog,
  onRevealWorkspace,
  onOpenAgentConnect,
}: TopBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!exportOpen && !workspaceOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setWorkspaceOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [exportOpen, workspaceOpen]);

  const isDesktop = Boolean(desktopPlatform);
  const safeAreaClass =
    desktopPlatform === 'darwin'
      ? 'pl-[78px] pr-3 sm:pr-4 acv-drag-region'
      : desktopPlatform === 'win32'
        ? 'pl-3 sm:pl-4 pr-[138px] acv-drag-region'
        : isDesktop
          ? 'px-3 sm:px-4 acv-drag-region'
          : 'px-3 sm:px-4';
  const workspaceLabel = workspaceDir ? getPathBasename(workspaceDir) : '工作区';

  return (
    <header
      className={`acv-chrome no-print z-30 flex h-13 shrink-0 items-center justify-between gap-2 ${safeAreaClass}`}
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      data-testid="top-bar"
    >
      {/* Left: My Resumes + Active File + Collapse Toggle */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          className="acv-btn"
          onClick={onOpenMyResumes}
          data-testid="btn-my-resumes"
          title="返回「我的简历」独立页面"
        >
          <ArrowLeft size={14} className="text-[var(--accent)]" />
          <span>我的简历</span>
          <span className="rounded-full bg-[var(--accent)]/14 px-1.5 py-0.2 text-[11px] font-semibold tabular-nums text-[var(--accent)]">
            {resumeCount}
          </span>
        </button>

        <div className="hidden min-w-0 leading-tight sm:block">
          <div className={`${isDesktop ? 'max-w-[104px]' : 'max-w-[140px]'} truncate text-[13px] font-semibold tracking-[-0.015em]`}>
            {fileName}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]" data-testid="sync-status">
            <span
              className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                runtimeMode === 'local' ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
            />
            <span className={`${isDesktop ? 'max-w-[92px]' : ''} truncate`}>{statusText}</span>
          </div>
        </div>

        {isDesktop && (
          <div ref={workspaceRef} className="relative hidden md:block">
            <button
              type="button"
              className="acv-btn px-2 py-1 text-[11.5px]"
              onClick={() => setWorkspaceOpen((v) => !v)}
              title={workspaceDir ? `当前工作区：${workspaceDir}` : '切换工作区'}
              data-testid="btn-workspace-switcher"
            >
              <FolderOpen size={13} className="text-[var(--text-secondary)]" />
              <span className="hidden max-w-[92px] truncate 2xl:inline">{workspaceLabel}</span>
              <ChevronDown size={12} className="text-[var(--text-secondary)]" />
            </button>

            {workspaceOpen && (
              <div
                className="acv-popover absolute top-full left-0 mt-2 w-68 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-1.5 shadow-xl"
                style={{ transformOrigin: 'top left' }}
                data-testid="workspace-switcher-popover"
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

        <button
          type="button"
          className="acv-icon-btn hidden lg:inline-flex"
          onClick={onToggleEditorCollapsed}
          data-testid="btn-toggle-editor-pane"
          title={editorCollapsed ? '展开编辑区 (⌘\\)' : '收起编辑区专注看简历 (⌘\\)'}
        >
          {editorCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      {/* Center: Mode Switcher & Core Workbench Tools */}
      <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
        {/* Zero-animation instant Apple Segmented Control (⌘+M) */}
        <div
          className="inline-flex shrink-0 rounded-full border border-[var(--surface-border)] bg-black/5 p-0.5 whitespace-nowrap dark:bg-white/10"
          role="tablist"
          aria-label="编辑模式"
        >
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === 'visual'}
            data-testid="mode-tab-visual"
            onClick={() => onEditorModeChange('visual')}
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium ${
              editorMode === 'visual'
                ? 'bg-[var(--surface-editor)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
            title="可视化块编辑 (⌘M)"
          >
            可视化
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === 'md'}
            data-testid="mode-tab-md"
            onClick={() => onEditorModeChange('md')}
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium ${
              editorMode === 'md'
                ? 'bg-[var(--surface-editor)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
            title="Markdown 源码编辑 (⌘M)"
          >
            MD 源码
          </button>
        </div>

        <button
          type="button"
          className={`acv-btn ${isDesktop ? 'px-2.5' : ''}`}
          onClick={onOpenTemplates}
          data-testid="btn-templates"
        >
          <LayoutTemplate size={14} />
          <span>{isDesktop ? '模板' : '模板中心'}</span>
        </button>

        <button
          type="button"
          className={`acv-btn ${isDesktop ? 'px-2.5' : ''}`}
          onClick={onOpenStyle}
          data-testid="btn-style"
        >
          <SlidersHorizontal size={14} />
          <span>{isDesktop ? '风格' : '风格与排版'}</span>
        </button>

        <button
          type="button"
          className={`acv-btn ${isDesktop ? 'px-2.5' : ''}`}
          onClick={onOpenPhoto}
          data-testid="btn-photo"
        >
          <ImageIcon size={14} />
          <span>证件照</span>
        </button>

        <button
          type="button"
          className={`acv-btn ${isDesktop ? 'px-2.5' : ''}`}
          onClick={onFitOnePage}
          disabled={isFitting}
          data-testid="btn-fit-one-page"
        >
          <Wand2 size={14} className={isFitting ? 'animate-spin' : ''} />
          <span>{isFitting ? '收敛中…' : '智能一页'}</span>
        </button>
      </div>

      {/* Right: Zoom, Import, History, Theme, Agent, Export */}
      <div className="flex items-center gap-1.5">
        <label className={`hidden items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)] ${isDesktop ? '2xl:flex' : 'xl:flex'}`}>
          <span className="w-8 text-right tabular-nums">{Math.round(zoom * 100)}%</span>
          <input
            type="range"
            min={0.5}
            max={1.25}
            step={0.05}
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="w-18 accent-[var(--accent)]"
          />
        </label>

        <input
          ref={fileInputRef}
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
          className="acv-icon-btn hidden sm:inline-flex"
          onClick={() => fileInputRef.current?.click()}
          title="导入 Markdown 简历（兼容 CodeCV 导出）"
        >
          <Upload size={15} />
        </button>

        <button
          type="button"
          className="acv-icon-btn"
          onClick={onOpenHistory}
          title="版本快照与撤销"
          data-testid="btn-history"
        >
          <History size={15} />
        </button>

        <button
          type="button"
          className="acv-icon-btn"
          onClick={onToggleTheme}
          title={colorTheme === 'dark' ? '切换浅色外观' : '切换深色外观'}
          data-testid="btn-theme-toggle"
        >
          {colorTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        {isDesktop && (
          <button
            type="button"
            className="acv-btn px-2.5 py-1.5 text-[12px]"
            onClick={onOpenAgentConnect}
            title="接入 AI Agent (MCP + Skill)"
            data-testid="btn-agent-connect"
          >
            <Plug size={13} className="text-[var(--accent)]" />
            <span className="hidden 2xl:inline">接入 AI Agent</span>
            <span className="2xl:hidden">AI Agent</span>
          </button>
        )}

        <div ref={exportRef} className="relative">
          <button
            type="button"
            className="acv-btn acv-btn-primary"
            onClick={() => setExportOpen((v) => !v)}
            data-testid="btn-export-menu"
          >
            <Download size={14} />
            <span>{exportingFormat ? `导出 ${exportingFormat.toUpperCase()}…` : '导出'}</span>
          </button>

          {exportOpen && (
            <div
              className="acv-popover absolute top-full right-0 mt-2 w-48 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-1.5 shadow-xl"
              style={{ transformOrigin: 'top right' }}
              data-testid="export-popover"
            >
              {runtimeMode === 'local' && (
                <>
                  <button
                    type="button"
                    className="acv-menu-item"
                    onClick={() => {
                      setExportOpen(false);
                      onExport('pdf');
                    }}
                    data-testid="export-pdf-btn"
                  >
                    <Sparkles size={14} className="text-[var(--accent)]" />
                    <span>导出矢量 PDF（推荐）</span>
                  </button>
                  <button
                    type="button"
                    className="acv-menu-item"
                    onClick={() => {
                      setExportOpen(false);
                      onExport('png');
                    }}
                    data-testid="export-png-btn"
                  >
                    <ImageIcon size={14} />
                    <span>导出高清 PNG</span>
                  </button>
                </>
              )}
              <button
                type="button"
                className="acv-menu-item"
                onClick={() => {
                  setExportOpen(false);
                  onExport('print');
                }}
                data-testid="export-print-btn"
              >
                <Printer size={14} />
                <span>浏览器矢量打印 / PDF</span>
              </button>
              <button
                type="button"
                className="acv-menu-item"
                onClick={() => {
                  setExportOpen(false);
                  onExport('md');
                }}
                data-testid="export-md-btn"
              >
                <FileCode2 size={14} />
                <span>下载 Markdown (.md)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
