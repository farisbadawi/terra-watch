import { AnimatePresence, motion } from 'motion/react';
import { useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { cloneElement } from 'react';
import { ease } from '../../design/motion';
import { cn } from './cn';

type Side = 'top' | 'bottom' | 'left' | 'right';

const placement: Record<Side, string> = {
  top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
  bottom: 'top-full left-1/2 mt-2 -translate-x-1/2',
  left: 'right-full top-1/2 mr-2 -translate-y-1/2',
  right: 'left-full top-1/2 ml-2 -translate-y-1/2',
};

const offset: Record<Side, { x?: number; y?: number }> = {
  top: { y: 3 },
  bottom: { y: -3 },
  left: { x: 3 },
  right: { x: -3 },
};

interface TooltipProps {
  content: ReactNode;
  side?: Side;
  shortcut?: string;
  children: ReactElement<{ 'aria-describedby'?: string }>;
  className?: string;
}

/** Hover and focus tooltip with a short intent delay. */
export function Tooltip({ content, side = 'bottom', shortcut, children, className }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const id = useId();

  const show = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), 380);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };

  return (
    <span
      className={cn('relative inline-flex', className)}
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(e) => e.key === 'Escape' && hide()}
    >
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, scale: 0.96, ...offset[side] }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.08 } }}
            transition={{ duration: 0.16, ease: ease.outExpo }}
            className={cn(
              'glass-strong pointer-events-none absolute z-50 flex items-center gap-2 rounded-sm px-2 py-1 text-xs whitespace-nowrap text-ink',
              placement[side],
            )}
          >
            {content}
            {shortcut && (
              <kbd className="num rounded-[4px] bg-hover px-1 text-2xs text-ink-2">{shortcut}</kbd>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
