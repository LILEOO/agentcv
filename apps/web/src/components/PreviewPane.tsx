import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Sparkles, Trash2 } from 'lucide-react';
import type { OverlayConfig, ResumeDocument } from '@agentcv/core';
import type { IconRegistry } from '@agentcv/icons';
import { renderResumeHtml } from '@agentcv/templates';

export interface PreviewPaneProps {
  doc: ResumeDocument;
  icons: IconRegistry;
  iconColorMode: 'brand' | 'monochrome';
  zoom: number;
  resolveAssetUrl: (src: string) => string;
  onMoveSection: (sectionId: string, direction: -1 | 1) => void;
  onDeleteSection: (sectionId: string) => void;
  onUpdateOverlay: (kind: 'avatar' | 'schoolBadge', patch: Partial<OverlayConfig>) => void;
  onFitOnePage: () => void;
  isFitting: boolean;
  onMetricsChange?: (metrics: { contentHeightMm: number; pageCount: number; overflowMm: number }) => void;
}

const MM_TO_PX = 96 / 25.4;
const A4_HEIGHT_MM = 297;

export function PreviewPane({
  doc,
  icons,
  iconColorMode,
  zoom,
  resolveAssetUrl,
  onMoveSection,
  onDeleteSection,
  onUpdateOverlay,
  onFitOnePage,
  isFitting,
  onMetricsChange,
}: PreviewPaneProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sheetWrapRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(900);
  const [contentHeightMm, setContentHeightMm] = useState<number>(A4_HEIGHT_MM);
  const [hoveredSec, setHoveredSec] = useState<{
    id: string;
    top: number;
    canUp: boolean;
    canDown: boolean;
  } | null>(null);
  const [dragOverlay, setDragOverlay] = useState<{
    kind: 'avatar' | 'schoolBadge';
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const rendered = useMemo(
    () =>
      renderResumeHtml(doc, {
        icons,
        iconColorMode,
        resolveAssetUrl,
      }),
    [doc, icons, iconColorMode, resolveAssetUrl],
  );

  const movableSections = useMemo(
    () => doc.sections.filter((s) => s.id !== 'header'),
    [doc.sections],
  );

  const measureHeight = useCallback(() => {
    const wrap = sheetWrapRef.current;
    const article = wrap?.querySelector<HTMLElement>('.acv-page');
    if (!article) return;
    const prevMin = article.style.minHeight;
    article.style.minHeight = '0px';
    const rawPx = article.scrollHeight;
    article.style.minHeight = prevMin;
    const mm = Number((rawPx / MM_TO_PX).toFixed(1));
    setContentHeightMm((prev) => (prev === mm ? prev : mm));
    const targetPages = doc.frontmatter.style.targetPages || 1;
    const targetMm = targetPages * A4_HEIGHT_MM;
    const overflowMm = Math.max(0, Number((mm - targetMm).toFixed(1)));
    const pageCount = Math.max(1, Math.ceil((mm - 1.2) / A4_HEIGHT_MM));
    onMetricsChange?.({ contentHeightMm: mm, pageCount, overflowMm });
  }, [doc.frontmatter.style.targetPages, onMetricsChange]);

  useEffect(() => {
    let rafId = requestAnimationFrame(measureHeight);
    const wrap = sheetWrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') {
      return () => cancelAnimationFrame(rafId);
    }
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measureHeight);
    });
    ro.observe(wrap);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [rendered.html, rendered.css, measureHeight]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const updateWidth = () => {
      const next = el.clientWidth;
      setContainerWidth((prev) => (prev === next ? prev : next));
    };
    updateWidth();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateWidth);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const effectiveZoom = useMemo(() => {
    const a4Px = 210 * MM_TO_PX;
    const available = Math.max(260, containerWidth - 28);
    const fitScale = available / a4Px;
    return Number(Math.min(zoom, fitScale).toFixed(3));
  }, [zoom, containerWidth]);

  const targetPages = doc.frontmatter.style.targetPages || 1;
  const targetMm = targetPages * A4_HEIGHT_MM;
  const overflowMm = Math.max(0, Number((contentHeightMm - targetMm).toFixed(1)));
  const pageCount = Math.max(1, Math.ceil((contentHeightMm - 1.2) / A4_HEIGHT_MM));

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('section.acv-section[data-section-id]');
    if (!target || !sheetWrapRef.current) {
      setHoveredSec(null);
      return;
    }
    const id = target.getAttribute('data-section-id') ?? '';
    if (!id || id === 'header') {
      setHoveredSec(null);
      return;
    }
    const idx = movableSections.findIndex((s) => s.id === id);
    if (idx < 0) {
      setHoveredSec(null);
      return;
    }
    const wrapRect = sheetWrapRef.current.getBoundingClientRect();
    const secRect = target.getBoundingClientRect();
    setHoveredSec({
      id,
      top: (secRect.top - wrapRect.top) / effectiveZoom,
      canUp: idx > 0,
      canDown: idx < movableSections.length - 1,
    });
  };

  const startOverlayDrag = (
    kind: 'avatar' | 'schoolBadge',
    cfg: OverlayConfig,
    mode: 'move' | 'resize',
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const init = { x: cfg.x, y: cfg.y, width: cfg.width, height: cfg.height };
    let latest = { ...init };
    setDragOverlay({ kind, ...init });

    const onMove = (ev: PointerEvent) => {
      const dxMm = (ev.clientX - startClientX) / (effectiveZoom * MM_TO_PX);
      const dyMm = (ev.clientY - startClientY) / (effectiveZoom * MM_TO_PX);
      if (mode === 'move') {
        latest = {
          ...init,
          x: Math.max(0, Math.min(210 - init.width, Math.round((init.x + dxMm) * 10) / 10)),
          y: Math.max(0, Math.min(297 * pageCount - init.height, Math.round((init.y + dyMm) * 10) / 10)),
        };
      } else {
        latest = {
          ...init,
          width: Math.max(10, Math.min(80, Math.round((init.width + dxMm) * 10) / 10)),
          height: Math.max(8, Math.min(80, Math.round((init.height + dyMm) * 10) / 10)),
        };
      }
      setDragOverlay({ kind, ...latest });
    };

    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      setDragOverlay(null);
      onUpdateOverlay(kind, latest);
    };

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  };

  const pageGuides = Array.from({ length: Math.max(0, pageCount - 1) }, (_, idx) => (idx + 1) * A4_HEIGHT_MM);

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--surface-canvas)]"
      aria-label="A4 实时预览"
    >
      <style>{rendered.css}</style>

      {/* Floating Page Status Pill */}
      <div className="no-print pointer-events-none absolute top-3 right-4 z-10 flex items-center gap-2">
        <div
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--surface-border)] bg-[var(--surface-chrome)] px-3 py-1 text-[12px] font-medium shadow-sm backdrop-blur-xl"
          data-testid="page-status-pill"
        >
          <span className={overflowMm > 0 ? 'text-amber-500' : 'text-[var(--text-secondary)]'}>
            {pageCount} / {targetPages} 页
            {overflowMm > 0 ? ` · 超出 ${overflowMm}mm` : ' · 刚好一页'}
          </span>
          {overflowMm > 0 && (
            <button
              type="button"
              onClick={onFitOnePage}
              disabled={isFitting}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-white transition-transform active:scale-95"
            >
              <Sparkles size={11} />
              <span>{isFitting ? '收敛中…' : '智能一页'}</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-auto px-3 py-8 sm:px-6"
        style={{ overscrollBehavior: 'contain' }}
      >
        <div
          className="mx-auto"
          style={{
            width: `${210 * MM_TO_PX * effectiveZoom}px`,
            minHeight: `${Math.max(A4_HEIGHT_MM, contentHeightMm) * MM_TO_PX * effectiveZoom}px`,
          }}
        >
          <div
            ref={sheetWrapRef}
            className="acv-paper-shell relative w-fit"
            style={{ transform: `scale(${effectiveZoom})`, transformOrigin: 'top left' }}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredSec(null)}
            data-testid="a4-preview"
          >
            <div dangerouslySetInnerHTML={{ __html: rendered.html }} />

            {/* Subtle dashed 297mm A4 page-break guides */}
            {pageGuides.map((yMm, idx) => (
              <div
                key={yMm}
                className="no-print pointer-events-none absolute right-0 left-0 z-10 border-t border-dashed border-sky-500/60"
                style={{ top: `${yMm}mm` }}
              >
                <span className="absolute -top-2.5 right-3 rounded bg-sky-500/90 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  第 {idx + 1} 页分页线 (297mm)
                </span>
              </div>
            ))}

            {/* Hover section reorder / delete pill */}
            {hoveredSec && (
              <div
                className="no-print absolute right-3 z-20 flex items-center gap-0.5 rounded-full border border-black/10 bg-white/90 p-0.5 text-slate-700 shadow-md backdrop-blur-md"
                style={{ top: `${Math.max(4, hoveredSec.top - 2)}px` }}
                data-testid="section-hover-actions"
              >
                <button
                  type="button"
                  disabled={!hoveredSec.canUp}
                  onClick={() => onMoveSection(hoveredSec.id, -1)}
                  className="rounded-full p-1 transition hover:bg-black/5 active:scale-95 disabled:opacity-30"
                  title="上移模块"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  disabled={!hoveredSec.canDown}
                  onClick={() => onMoveSection(hoveredSec.id, 1)}
                  className="rounded-full p-1 transition hover:bg-black/5 active:scale-95 disabled:opacity-30"
                  title="下移模块"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSection(hoveredSec.id);
                    setHoveredSec(null);
                  }}
                  className="rounded-full p-1 text-red-500 transition hover:bg-red-50 active:scale-95"
                  title="删除模块"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}

            {/* Draggable/Resizable Overlay Handles (Avatar & School Badge) */}
            {(['avatar', 'schoolBadge'] as const).map((kind) => {
              const cfg = doc.frontmatter[kind];
              if (!cfg?.visible || !cfg.src) return null;
              const active = dragOverlay?.kind === kind ? dragOverlay : cfg;
              return (
                <div
                  key={kind}
                  data-testid={`overlay-handle-${kind}`}
                  onPointerDown={(e) => startOverlayDrag(kind, cfg, 'move', e)}
                  className="no-print group absolute z-20 cursor-grab rounded border border-transparent transition-colors hover:border-[var(--accent)] active:cursor-grabbing"
                  style={{
                    left: `${active.x}mm`,
                    top: `${active.y}mm`,
                    width: `${active.width}mm`,
                    height: `${active.height}mm`,
                    touchAction: 'none',
                  }}
                  title={`拖拽调整${kind === 'avatar' ? '证件照' : '校徽'}位置`}
                >
                  <div
                    onPointerDown={(e) => startOverlayDrag(kind, cfg, 'resize', e)}
                    className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-full border border-white bg-[var(--accent)] opacity-0 shadow transition-opacity group-hover:opacity-100"
                    title="拖拽缩放尺寸"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
