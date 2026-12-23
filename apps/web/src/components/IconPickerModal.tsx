import { useMemo, useState } from 'react';
import { Search, Upload, X } from 'lucide-react';
import type { IconCategory, IconEntry, IconRegistry } from '@agentcv/icons';
import type { UploadIconInput } from '../repositories/types';

export interface IconPickerModalProps {
  open: boolean;
  icons: IconRegistry;
  colorMode: 'brand' | 'monochrome';
  onPick: (slug: string) => void;
  onUploadCustomIcon: (input: UploadIconInput) => Promise<IconEntry>;
  onClose: () => void;
}

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result ?? '');
      const idx = s.indexOf(',');
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

export function IconPickerModal({
  open,
  icons,
  colorMode,
  onPick,
  onUploadCustomIcon,
  onClose,
}: IconPickerModalProps) {
  const [tab, setTab] = useState<'all' | IconCategory>('all');
  const [query, setQuery] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [aliasInput, setAliasInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const items = useMemo(() => {
    const category = tab === 'all' ? undefined : tab;
    if (query.trim()) {
      return icons.search(query.trim(), { category, limit: 80 });
    }
    return icons.list(category);
  }, [icons, tab, query]);

  if (!open) return null;

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setUploading(true);
    try {
      const baseSlug =
        slugInput.trim() ||
        file.name
          .replace(/\.[^.]+$/, '')
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, '-');
      const isSvg = file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml';
      const contentBase64 = await readFileBase64(file);
      const aliases = aliasInput
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const entry = await onUploadCustomIcon({
        slug: baseSlug,
        name: baseSlug,
        aliases,
        filename: file.name,
        format: isSvg ? 'svg' : 'image',
        contentBase64,
      });
      setSlugInput('');
      setAliasInput('');
      onPick(entry.slug);
      onClose();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '上传图标失败');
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
      data-testid="icon-picker-modal"
    >
      <div className="acv-modal flex max-h-[82dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--surface-border)] px-5 py-3.5">
          <div>
            <h3 className="text-[15px] font-semibold">矢量图标库</h3>
            <p className="text-[12px] text-[var(--text-secondary)]">
              支持中英文别名检索（如 字节、CSDN、GitHub、电话）与个人自定义大厂/校徽上传
            </p>
          </div>
          <button type="button" className="acv-icon-btn" onClick={onClose} aria-label="关闭图标库">
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--surface-border)] px-5 py-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索图标：字节 / CSDN / github / 电话…"
              className="w-full rounded-full border border-[var(--surface-border)] bg-[var(--surface-canvas)] py-1.5 pr-3 pl-8 text-[13.5px]"
              data-testid="icon-search-input"
              autoFocus
            />
          </div>

          <div className="inline-flex rounded-full bg-black/5 p-0.5 text-[12px] dark:bg-white/10">
            {(
              [
                ['all', '全部'],
                ['tech-brand', '科技大厂'],
                ['contact-ui', '通用图标'],
                ['custom', '我的自定义'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                data-testid={`icon-tab-${key}`}
                className={`rounded-full px-3 py-1 ${
                  tab === key ? 'bg-[var(--surface-editor)] font-medium shadow-sm' : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Upload Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--surface-border)] bg-[var(--surface-canvas)]/60 px-5 py-2.5 text-[12px]">
          <input
            type="text"
            value={slugInput}
            onChange={(e) => setSlugInput(e.target.value)}
            placeholder="标识，如 tencent / csdn"
            className="w-48 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-editor)] px-2.5 py-1 text-[12.5px]"
            data-testid="custom-icon-slug"
          />
          <input
            type="text"
            value={aliasInput}
            onChange={(e) => setAliasInput(e.target.value)}
            placeholder="中文别名（逗号分隔，如 腾讯,鹅厂）"
            className="flex-1 min-w-[160px] rounded-lg border border-[var(--surface-border)] bg-[var(--surface-editor)] px-2.5 py-1 text-[12.5px]"
          />
          <label className="acv-btn cursor-pointer">
            <Upload size={13} />
            <span>{uploading ? '上传中…' : '上传 SVG / PNG'}</span>
            <input
              type="file"
              accept=".svg,.png,.webp,image/svg+xml,image/png,image/webp"
              className="hidden"
              data-testid="custom-icon-file-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.target.value = '';
              }}
            />
          </label>
          {uploadError && <div className="w-full text-[12px] text-red-500">{uploadError}</div>}
        </div>

        <div
          className="grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-y-auto p-4 sm:grid-cols-5"
          style={{ overscrollBehavior: 'contain' }}
        >
          {items.map((item) => (
            <button
              key={item.slug}
              type="button"
              onClick={() => {
                onPick(item.slug);
                onClose();
              }}
              data-testid={`icon-item-${item.slug}`}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)]/50 p-3 text-center transition-transform hover:border-[var(--accent)] active:scale-95"
            >
              <span
                className="flex h-7 w-7 items-center justify-center text-[22px]"
                dangerouslySetInnerHTML={{ __html: icons.renderInlineHtml(item.slug, { colorMode }) }}
              />
              <span className="w-full truncate text-[11.5px] font-medium">{item.name}</span>
              <span className="w-full truncate font-mono text-[10px] text-[var(--text-secondary)]">
                icon:{item.slug}
              </span>
            </button>
          ))}
          {items.length === 0 && (
            <div className="col-span-full py-10 text-center text-[13px] text-[var(--text-secondary)]">
              未找到匹配图标，可在上方直接上传自己的 SVG / PNG 图标。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
