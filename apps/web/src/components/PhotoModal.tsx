import { useState } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import type { OverlayConfig } from '@agentcv/core';

export interface PhotoModalProps {
  open: boolean;
  avatar?: OverlayConfig;
  schoolBadge?: OverlayConfig;
  resolveAssetUrl: (src: string) => string;
  onUploadAsset: (file: File) => Promise<{ src: string; previewUrl: string }>;
  onUpdateOverlay: (kind: 'avatar' | 'schoolBadge', patch: Partial<OverlayConfig>) => void;
  onClose: () => void;
}

const DEFAULT_AVATAR: OverlayConfig = {
  src: '',
  shape: 'rounded',
  x: 172,
  y: 10,
  width: 24,
  height: 30,
  visible: false,
};

const DEFAULT_BADGE: OverlayConfig = {
  src: '',
  shape: 'strip',
  x: 14,
  y: 8,
  width: 34,
  height: 11,
  visible: false,
};

export function PhotoModal({
  open,
  avatar,
  schoolBadge,
  resolveAssetUrl,
  onUploadAsset,
  onUpdateOverlay,
  onClose,
}: PhotoModalProps) {
  const [tab, setTab] = useState<'avatar' | 'schoolBadge'>('avatar');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const current: OverlayConfig =
    tab === 'avatar' ? { ...DEFAULT_AVATAR, ...avatar } : { ...DEFAULT_BADGE, ...schoolBadge };

  const shapes: Array<{ value: OverlayConfig['shape']; label: string }> =
    tab === 'avatar'
      ? [
          { value: 'rect', label: '矩形' },
          { value: 'rounded', label: '圆角矩形' },
          { value: 'circle', label: '圆形' },
        ]
      : [
          { value: 'strip', label: '长条形' },
          { value: 'circle', label: '圆形' },
        ];

  const handleFile = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const { src } = await onUploadAsset(file);
      onUpdateOverlay(tab, {
        ...current,
        src,
        visible: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="photo-modal"
    >
      <div className="acv-modal w-full max-w-md rounded-3xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="inline-flex rounded-full bg-black/5 p-0.5 text-[13px] dark:bg-white/10">
            <button
              type="button"
              onClick={() => setTab('avatar')}
              data-testid="photo-tab-avatar"
              className={`rounded-full px-3.5 py-1 ${
                tab === 'avatar' ? 'bg-[var(--surface-editor)] font-medium shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              证件照
            </button>
            <button
              type="button"
              onClick={() => setTab('schoolBadge')}
              data-testid="photo-tab-badge"
              className={`rounded-full px-3.5 py-1 ${
                tab === 'schoolBadge' ? 'bg-[var(--surface-editor)] font-medium shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              高校校徽
            </button>
          </div>
          <button type="button" className="acv-icon-btn" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 text-[13px]">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)]">
              {current.src ? (
                <img
                  src={resolveAssetUrl(current.src)}
                  alt={tab === 'avatar' ? '证件照预览' : '校徽预览'}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-[11px] text-[var(--text-secondary)]">未上传</span>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <label className="acv-btn acv-btn-primary w-full cursor-pointer justify-center">
                <Upload size={14} />
                <span>{uploading ? '上传中…' : tab === 'avatar' ? '上传证件照' : '上传校徽 SVG/PNG'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  data-testid={`upload-${tab}-input`}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    e.target.value = '';
                  }}
                />
              </label>
              {current.src && (
                <button
                  type="button"
                  onClick={() => onUpdateOverlay(tab, { src: '', visible: false })}
                  className="acv-btn w-full justify-center text-red-500"
                >
                  <Trash2 size={13} />
                  <span>移除{tab === 'avatar' ? '证件照' : '校徽'}</span>
                </button>
              )}
            </div>
          </div>

          {error && <div className="text-[12px] text-red-500">{error}</div>}

          <div>
            <div className="mb-1.5 text-[12px] text-[var(--text-secondary)]">裁切形状</div>
            <div className="flex gap-2">
              {shapes.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => onUpdateOverlay(tab, { ...current, shape: s.value })}
                  className={`acv-btn flex-1 justify-center ${
                    current.shape === s.value ? 'border-[var(--accent)] text-[var(--accent)]' : ''
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[12px]">
            <label>
              <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                <span>宽度</span>
                <span className="tabular-nums text-[var(--text-primary)]">{current.width}mm</span>
              </div>
              <input
                type="range"
                min={12}
                max={65}
                step={1}
                value={current.width}
                onChange={(e) => onUpdateOverlay(tab, { ...current, width: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </label>
            <label>
              <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                <span>高度</span>
                <span className="tabular-nums text-[var(--text-primary)]">{current.height}mm</span>
              </div>
              <input
                type="range"
                min={8}
                max={65}
                step={1}
                value={current.height}
                onChange={(e) => onUpdateOverlay(tab, { ...current, height: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </label>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] px-3 py-2 text-[12.5px]">
            <span>在简历上显示（可在 A4 画布直接拖拽定位）</span>
            <input
              type="checkbox"
              checked={current.visible}
              disabled={!current.src}
              onChange={(e) => onUpdateOverlay(tab, { ...current, visible: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
