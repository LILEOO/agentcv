import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { Image as ImageIcon, LayoutTemplate, SlidersHorizontal, Wand2 } from 'lucide-react';

export interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenTemplates: () => void;
  onOpenStyle: () => void;
  onOpenPhoto: () => void;
  onFitOnePage: () => void;
}

/** Apple fluid momentum projection (WWDC 2018 Designing Fluid Interfaces). */
function projectVelocity(velocityPxPerSec: number, decel = 0.992): number {
  return (velocityPxPerSec / 1000) * decel / (1 - decel);
}

export function MobileSheet({
  open,
  onClose,
  onOpenTemplates,
  onOpenStyle,
  onOpenPhoto,
  onFitOnePage,
}: MobileSheetProps) {
  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const projectedY = info.offset.y + projectVelocity(info.velocity.y);
    if (projectedY > 95 || info.velocity.y > 450) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="mobile-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="no-print fixed inset-0 z-50 flex items-end bg-black/35 backdrop-blur-xs lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          data-testid="mobile-sheet"
        >
          <motion.div
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.12, bottom: 0.6 }}
            onDragEnd={handleDragEnd}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', bounce: 0, duration: 0.34 }}
            className="w-full rounded-t-[28px] border-t border-[var(--surface-border)] bg-[var(--surface-elevated)] px-5 pt-3 shadow-2xl"
            style={{
              paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
              touchAction: 'pan-x',
            }}
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
            <div className="mb-3 text-[14px] font-semibold">简历工具箱</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3.5 text-left text-[13.5px] font-medium active:scale-[0.97]"
                onClick={() => {
                  onClose();
                  onOpenTemplates();
                }}
              >
                <LayoutTemplate size={18} className="text-[var(--accent)]" />
                <span>切换模板</span>
              </button>
              <button
                type="button"
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3.5 text-left text-[13.5px] font-medium active:scale-[0.97]"
                onClick={() => {
                  onClose();
                  onOpenStyle();
                }}
              >
                <SlidersHorizontal size={18} className="text-[var(--accent)]" />
                <span>排版与字号</span>
              </button>
              <button
                type="button"
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3.5 text-left text-[13.5px] font-medium active:scale-[0.97]"
                onClick={() => {
                  onClose();
                  onOpenPhoto();
                }}
              >
                <ImageIcon size={18} className="text-[var(--accent)]" />
                <span>证件照 / 校徽</span>
              </button>
              <button
                type="button"
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3.5 text-left text-[13.5px] font-medium active:scale-[0.97]"
                onClick={() => {
                  onClose();
                  onFitOnePage();
                }}
              >
                <Wand2 size={18} className="text-[var(--accent)]" />
                <span>智能一页</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
