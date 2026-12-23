import { Check, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_ICON_SCALE,
  ICON_SCALE_MAX,
  ICON_SCALE_MIN,
  type ResumeStyle,
} from '@agentcv/core';
import { STYLE_SKINS, type StyleSkinId } from '@agentcv/templates';

export interface StylePopoverProps {
  open: boolean;
  activeSkinId: string;
  onSelectSkin: (skinId: StyleSkinId) => void;
  style: ResumeStyle;
  iconColorMode: 'brand' | 'monochrome';
  onChangeIconColorMode: (mode: 'brand' | 'monochrome') => void;
  onPatchStyle: (patch: Partial<ResumeStyle>) => void;
  onClose: () => void;
}

const THEME_SWATCHES = [
  '#c8433d',
  '#0071e3',
  '#1e3a5f',
  '#2563eb',
  '#0f766e',
  '#8b1e24',
  '#6d28d9',
  '#1d1d1f',
];

const FONT_PRESETS = [
  {
    label: '苹果苹方 / 思源黑体（默认）',
    value: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {
    label: '思源宋体 / 学术衬线',
    value: "'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif",
  },
  {
    label: '简洁现代无衬线',
    value: "'Helvetica Neue', 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif",
  },
  {
    label: '等宽极客风',
    value: "'SF Mono', 'JetBrains Mono', 'PingFang SC', Menlo, monospace",
  },
];

export function StylePopover({
  open,
  activeSkinId,
  onSelectSkin,
  style,
  iconColorMode,
  onChangeIconColorMode,
  onPatchStyle,
  onClose,
}: StylePopoverProps) {
  if (!open) return null;

  return (
    <div
      className="no-print acv-popover fixed top-15 right-4 z-40 max-h-[calc(100dvh-80px)] w-[356px] overflow-y-auto rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4 shadow-2xl"
      style={{ transformOrigin: 'top right', overscrollBehavior: 'contain' }}
      data-testid="style-popover"
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[14px] font-semibold tracking-[-0.01em]">风格与排版</h3>
        <button type="button" className="acv-icon-btn" onClick={onClose} aria-label="关闭风格与排版">
          <X size={15} />
        </button>
      </div>

      <div className="space-y-4 text-[12.5px]">
        {/* 6 Decoupled CSS Style Skins */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-medium text-[var(--text-secondary)]">视觉风格（仅换皮肤，保留内容）</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STYLE_SKINS.map((skin) => {
              const active = skin.id === activeSkinId;
              const isDark = skin.id === 'dark-geek';
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => onSelectSkin(skin.id)}
                  data-testid={`apply-skin-${skin.id}`}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all active:scale-[0.98] ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 font-medium text-[var(--text-primary)]'
                      : 'border-[var(--surface-border)] bg-[var(--surface-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                    style={{
                      background: isDark ? '#0d1117' : skin.defaultThemeColor,
                    }}
                  />
                  <span className="truncate text-[12px]">{skin.name}</span>
                  {active && <Check size={12} className="ml-auto shrink-0 text-[var(--accent)]" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme Color */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-medium text-[var(--text-secondary)]">主题色</span>
            <input
              type="color"
              value={style.themeColor}
              onChange={(e) => onPatchStyle({ themeColor: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border border-[var(--surface-border)] bg-transparent"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {THEME_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onPatchStyle({ themeColor: hex })}
                className={`h-6 w-6 rounded-full border-2 transition-transform active:scale-90 ${
                  style.themeColor.toLowerCase() === hex ? 'scale-110 border-[var(--accent)]' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
                title={hex}
              />
            ))}
          </div>
        </div>

        {/* Font Family */}
        <div>
          <label className="mb-1.5 block font-medium text-[var(--text-secondary)]">字体方案</label>
          <select
            value={
              FONT_PRESETS.some((p) => p.value === style.fontFamily)
                ? style.fontFamily
                : FONT_PRESETS[0].value
            }
            onChange={(e) => onPatchStyle({ fontFamily: e.target.value })}
            className="w-full rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
          >
            {FONT_PRESETS.map((preset) => (
              <option key={preset.label} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>字号</span>
              <span className="tabular-nums text-[var(--text-primary)]">{style.fontSize}px</span>
            </div>
            <input
              type="range"
              min={11.5}
              max={16}
              step={0.5}
              value={style.fontSize}
              onChange={(e) => onPatchStyle({ fontSize: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>行高</span>
              <span className="tabular-nums text-[var(--text-primary)]">{style.lineHeight}</span>
            </div>
            <input
              type="range"
              min={1.25}
              max={1.9}
              step={0.05}
              value={style.lineHeight}
              onChange={(e) => onPatchStyle({ lineHeight: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>左右边距</span>
              <span className="tabular-nums text-[var(--text-primary)]">{style.marginX}mm</span>
            </div>
            <input
              type="range"
              min={8}
              max={24}
              step={1}
              value={style.marginX}
              onChange={(e) => onPatchStyle({ marginX: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>上下边距</span>
              <span className="tabular-nums text-[var(--text-primary)]">{style.marginY}mm</span>
            </div>
            <input
              type="range"
              min={8}
              max={24}
              step={1}
              value={style.marginY}
              onChange={(e) => onPatchStyle({ marginY: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>模块间距</span>
              <span className="tabular-nums text-[var(--text-primary)]">{style.sectionGap}px</span>
            </div>
            <input
              type="range"
              min={4}
              max={20}
              step={1}
              value={style.sectionGap}
              onChange={(e) => onPatchStyle({ sectionGap: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex items-center justify-between text-[var(--text-secondary)]">
              <span>图标大小</span>
              <span className="flex items-center gap-1 tabular-nums text-[var(--text-primary)]">
                <span>{(style.iconScale ?? DEFAULT_ICON_SCALE).toFixed(2)}×</span>
                {Math.abs((style.iconScale ?? DEFAULT_ICON_SCALE) - DEFAULT_ICON_SCALE) > 0.001 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      onPatchStyle({ iconScale: DEFAULT_ICON_SCALE });
                    }}
                    className="inline-flex items-center text-[var(--accent)] hover:opacity-80"
                    title={`恢复默认图标大小 (${DEFAULT_ICON_SCALE}×)`}
                    data-testid="icon-scale-reset"
                  >
                    <RotateCcw size={11} />
                  </button>
                )}
              </span>
            </div>
            <input
              type="range"
              min={ICON_SCALE_MIN}
              max={ICON_SCALE_MAX}
              step={0.05}
              value={style.iconScale ?? DEFAULT_ICON_SCALE}
              onChange={(e) => onPatchStyle({ iconScale: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
              data-testid="icon-scale-slider"
            />
          </label>
        </div>

        {/* Toggles */}
        <div className="flex items-center justify-between rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] px-3 py-2">
          <span>正文两端对齐</span>
          <input
            type="checkbox"
            checked={style.justify}
            onChange={(e) => onPatchStyle({ justify: e.target.checked })}
            className="h-4 w-4 accent-[var(--accent)]"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] px-3 py-2">
          <span>图标配色模式</span>
          <div className="inline-flex rounded-full bg-black/5 p-0.5 dark:bg-white/10">
            <button
              type="button"
              onClick={() => onChangeIconColorMode('brand')}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] ${
                iconColorMode === 'brand' ? 'bg-[var(--surface-editor)] font-medium shadow-sm' : ''
              }`}
            >
              品牌彩色
            </button>
            <button
              type="button"
              onClick={() => onChangeIconColorMode('monochrome')}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] ${
                iconColorMode === 'monochrome' ? 'bg-[var(--surface-editor)] font-medium shadow-sm' : ''
              }`}
            >
              极简纯色
            </button>
          </div>
        </div>

        {/* Custom CSS */}
        <div>
          <label className="mb-1 block font-medium text-[var(--text-secondary)]">
            自定义 CSS（作用域 `.acv-page`）
          </label>
          <textarea
            rows={3}
            value={style.customCss}
            onChange={(e) => onPatchStyle({ customCss: e.target.value })}
            placeholder=".acv-page h2 { letter-spacing: 0.04em; }"
            className="w-full rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-2 font-mono text-[12px] text-[var(--text-primary)]"
          />
        </div>
      </div>
    </div>
  );
}
