import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Download,
  FileCode2,
  History,
  Image as ImageIcon,
  LayoutTemplate,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  Wand2,
} from 'lucide-react';
import type { RuntimeMode } from '../repositories/types';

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
}: TopBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [exportOpen]);

  return (
    <header
      className="acv-chrome no-print z-30 flex h-13 shrink-0 items-center justify-between gap-2 px-3 sm:px-4"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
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
          <div className="max-w-[160px] truncate text-[13px] font-semibold tracking-[-0.015em]">
            {fileName}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]" data-testid="sync-status">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                runtimeMode === 'local' ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
            />
            <span className="truncate">{statusText}</span>
          </div>
        </div>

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
      <div className="hidden items-center gap-1.5 lg:flex">
        {/* Zero-animation instant Apple Segmented Control (⌘+M) */}
        <div
          className="inline-flex rounded-full border border-[var(--surface-border)] bg-black/5 p-0.5 dark:bg-white/10"
          role="tablist"
          aria-label="编辑模式"
        >
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === 'visual'}
            data-testid="mode-tab-visual"
            onClick={() => onEditorModeChange('visual')}
            className={`rounded-full px-3 py-1 text-[12px] font-medium ${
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
            className={`rounded-full px-3 py-1 text-[12px] font-medium ${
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
          className="acv-btn"
          onClick={onOpenTemplates}
          data-testid="btn-templates"
        >
          <LayoutTemplate size={14} />
          <span>模板中心</span>
        </button>

        <button
          type="button"
          className="acv-btn"
          onClick={onOpenStyle}
          data-testid="btn-style"
        >
          <SlidersHorizontal size={14} />
          <span>风格与排版</span>
        </button>

        <button
          type="button"
          className="acv-btn"
          onClick={onOpenPhoto}
          data-testid="btn-photo"
        >
          <ImageIcon size={14} />
          <span>证件照</span>
        </button>

        <button
          type="button"
          className="acv-btn"
          onClick={onFitOnePage}
          disabled={isFitting}
          data-testid="btn-fit-one-page"
        >
          <Wand2 size={14} className={isFitting ? 'animate-spin' : ''} />
          <span>{isFitting ? '收敛中…' : '智能一页'}</span>
        </button>
      </div>

      {/* Right: Zoom, Import, History, Theme, Export */}
      <div className="flex items-center gap-1.5">
        <label className="hidden items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)] xl:flex">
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
