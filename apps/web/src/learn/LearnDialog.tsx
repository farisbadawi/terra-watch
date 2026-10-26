import { AnimatePresence, motion } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { spring } from '../design/motion';
import { useIsDesktop } from '../lib/hooks';
import { cn } from '../components/ui/cn';
import { useDialogFocus } from './useDialogFocus';

/** A large dialog over the dimmed globe. Shared by the Learn module sheet and the Learn hub. */
export function LearnDialog({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel, onClose, open);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="learn-dialog"
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.18 } }}
        >
          <button
            type="button"
            aria-label="Close"
            tabIndex={-1}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-[rgb(2_4_10/0.55)] backdrop-blur-[3px] light:bg-[rgb(20_30_50/0.28)]"
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            data-popover=""
            tabIndex={-1}
            initial={desktop ? { opacity: 0, scale: 0.97, y: 12 } : { y: '100%' }}
            animate={desktop ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={
              desktop
                ? { opacity: 0, scale: 0.98, y: 8, transition: { duration: 0.16 } }
                : { y: '100%' }
            }
            transition={spring.panel}
            className={cn(
              'glass-strong relative flex flex-col overflow-hidden outline-none',
              desktop
                ? 'h-[min(88vh,880px)] w-[min(1100px,94vw)] rounded-2xl'
                : 'h-[calc(100dvh-24px)] w-full rounded-t-2xl',
            )}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
