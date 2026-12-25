import { ArrowUpCircle, X } from 'lucide-react';
import type { UpdateCheckState } from '../desktop-bridge';

export interface DesktopUpdateBannerProps {
  state: UpdateCheckState | null;
  dismissed: boolean;
  onAction: () => void;
  onDismiss: () => void;
}

export function DesktopUpdateBanner({
  state,
  dismissed,
  onAction,
  onDismiss,
}: DesktopUpdateBannerProps) {
  if (!state || dismissed) return null;
  if (
    state.status !== 'available' &&
    state.status !== 'downloading' &&
    state.status !== 'downloaded'
  ) {
    return null;
  }

  const versionLabel = state.latestVersion ? `v${state.latestVersion}` : '新版本';
  const message =
    state.status === 'downloaded'
      ? `新版本 ${versionLabel} 已下载完成`
      : state.status === 'downloading'
        ? `正在下载 ${versionLabel}${typeof state.progressPercent === 'number' ? `（${state.progressPercent}%）` : '…'}`
        : `发现新版本 ${versionLabel}`;
  const actionLabel =
    state.mode === 'download-link'
      ? '前往下载新版'
      : state.status === 'downloaded'
        ? '重启并安装'
        : '立即下载';

  return (
    <div
      className="no-print flex items-center justify-center gap-2.5 border-b border-[var(--surface-border)] bg-[var(--accent)]/8 px-4 py-1.5 text-[12px]"
      data-testid="desktop-update-banner"
    >
      <ArrowUpCircle size={14} className="shrink-0 text-[var(--accent)]" />
      <span className="font-medium text-[var(--text-primary)]">{message}</span>
      {state.status !== 'downloading' && (
        <button
          type="button"
          className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        className="rounded-full p-0.5 text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
        onClick={onDismiss}
        aria-label="忽略更新提示"
      >
        <X size={13} />
      </button>
    </div>
  );
}
