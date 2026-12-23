import { AnimatePresence, motion } from 'motion/react';
import { History, RotateCcw, X } from 'lucide-react';
import type { HistoryItem } from '../repositories/types';

export interface HistoryDrawerProps {
  open: boolean;
  items: HistoryItem[];
  onRestore: (snapshotId: string) => void;
  onClose: () => void;
}

export function HistoryDrawer({ open, items, onRestore, onClose }: HistoryDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="history-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="no-print fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          data-testid="history-drawer"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', bounce: 0, duration: 0.34 }}
            className="flex h-full w-full max-w-sm flex-col border-l border-[var(--surface-border)] bg-[var(--surface-elevated)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--surface-border)] px-5 py-4">
              <div className="flex items-center gap-2">
                <History size={16} className="text-[var(--accent)]" />
                <h3 className="text-[15px] font-semibold">历史快照（最近 50 份）</h3>
              </div>
              <button type="button" className="acv-icon-btn" onClick={onClose} aria-label="关闭历史记录">
                <X size={16} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4" style={{ overscrollBehavior: 'contain' }}>
              {items.length === 0 && (
                <div className="py-10 text-center text-[13px] text-[var(--text-secondary)]">
                  尚无历史快照，编辑或由 Agent 更新后会自动保存快照。
                </div>
              )}
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)]/60 p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium">{item.summary || '历史版本'}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {item.source === 'agent' ? 'Agent 协同' : '手动编辑'} ·{' '}
                      {new Date(item.timestamp).toLocaleTimeString('zh-CN', { hour12: false })}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="acv-btn shrink-0 py-1 text-[12px]"
                    onClick={() => {
                      onRestore(item.id);
                      onClose();
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>恢复</span>
                  </button>
                </div>
              ))}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
