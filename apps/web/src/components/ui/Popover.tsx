import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ease } from '../../design/motion';
import { cn } from './cn';

interface PopoverProps {
  /** Renders the trigger. Spread the props onto a button. */
  trigger: (props: {
    'aria-expanded': boolean;
    'aria-controls': string;
    'aria-haspopup': 'dialog';
    onClick: () => void;
  }) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: 'start' | 'end';
  side?: 'bottom' | 'top';
  label: string;
  className?: string;
  /** Cap the height to the room between the trigger and the top (or bottom) of the window. */
  fitViewport?: boolean;
}

/** Click popover: closes on Escape and outside click, and returns focus to its trigger. */
export function Popover({
  trigger,
  children,
  align = 'end',
  side = 'bottom',
  label,
  className,
  fitViewport = false,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    panel.current?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Fit the panel to the room between its trigger and the window edge (leaving the toolbar clear).
  useLayoutEffect(() => {
    if (!open || !fitViewport || !root.current || !panel.current) return;
    const r = root.current.getBoundingClientRect();
    const room = side === 'top' ? r.top - 76 : window.innerHeight - r.bottom - 16;
    panel.current.style.maxHeight = `${Math.max(200, room)}px`;
  }, [open, fitViewport, side]);

  const close = () => setOpen(false);

  return (
    <div ref={root} className="relative">
      {trigger({
        'aria-expanded': open,
        'aria-controls': id,
        'aria-haspopup': 'dialog',
        onClick: () => setOpen((o) => !o),
      })}
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            id={id}
            role="dialog"
            data-popover=""
            aria-label={label}
            tabIndex={-1}
            initial={{ opacity: 0, y: side === 'bottom' ? -4 : 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: side === 'bottom' ? -2 : 2,
              scale: 0.99,
              transition: { duration: 0.1 },
            }}
            transition={{ duration: 0.2, ease: ease.outExpo }}
            className={cn(
              'glass-strong absolute z-50 rounded-lg outline-none',
              side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2',
              align === 'end' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
              className,
            )}
          >
            {typeof children === 'function' ? children(close) : children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
