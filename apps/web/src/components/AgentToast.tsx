import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, RotateCcw, Sparkles, X } from 'lucide-react';
import type { ConflictState } from '../repositories/types';

export interface AgentToastNotice {
  summary: string;
  sectionId?: string;
  hideUndo?: boolean;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface AgentToastProps {
  notice: AgentToastNotice | null;
  onUndo: () => void;
  onDismissNotice: () => void;
  conflict: ConflictState | null;
  onAcceptLatest: () => void;
  onForceSaveMine: () => void;
}

export function AgentToast({
  notice,
  onUndo,
  onDismissNotice,
  conflict,
  onAcceptLatest,
  onForceSaveMine,
}: AgentToastProps) {
  return (
    <div className="no-print pointer-events-none fixed top-15 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {notice && (
          <motion.div
            key="agent-notice"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
            data-testid="agent-toast"
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-[var(--surface-border)] bg-[var(--surface-chrome)] py-1.5 pr-2 pl-3.5 text-[12.5px] font-medium shadow-xl backdrop-blur-xl"
          >
            <Sparkles size={14} className="shrink-0 text-[var(--accent)]" />
            <span>{notice.summary}</span>
            {notice.action && (
              <button
                type="button"
                onClick={notice.action.onClick}
                data-testid="agent-toast-action"
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/14 px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--accent)] transition-transform hover:bg-[var(--accent)]/22 active:scale-95"
              >
                {notice.action.label}
              </button>
            )}
            {!notice.hideUndo && (
              <button
                type="button"
                onClick={onUndo}
                data-testid="agent-toast-undo"
                className="inline-flex items-center gap-1 rounded-full bg-black/8 px-2.5 py-0.5 text-[11.5px] font-medium transition-transform hover:bg-black/14 active:scale-95 dark:bg-white/15 dark:hover:bg-white/22"
              >
                <RotateCcw size={11} />
                <span>撤销</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismissNotice}
              className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
              aria-label="关闭通知"
            >
              <X size={12} />
            </button>
          </motion.div>
        )}

        {conflict && (
          <motion.div
            key="conflict-banner"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.28 }}
            data-testid="conflict-banner"
            className="pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-2xl border border-amber-500/40 bg-[var(--surface-elevated)] px-4 py-2.5 text-[12.5px] shadow-2xl"
          >
            <AlertTriangle size={15} className="text-amber-500" />
            <span>
              检测到磁盘版本更新冲突{conflict.latestSummary ? `（${conflict.latestSummary}）` : ''}
            </span>
            <button type="button" className="acv-btn acv-btn-primary py-1 text-[12px]" onClick={onAcceptLatest}>
              采用磁盘最新
            </button>
            <button type="button" className="acv-btn py-1 text-[12px]" onClick={onForceSaveMine}>
              保留我的覆盖
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
