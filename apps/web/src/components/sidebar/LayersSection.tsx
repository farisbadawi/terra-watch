import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ease } from '../../design/motion';
import { cn } from '../ui/cn';
import { LayerToggles } from '../events/LayerToggles';

const KEY = 'terra-watch:layers-open';
const read = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};

/** Meteorologist layers and filters, collapsible so the list keeps its room. */
export function LayersSection() {
  const [open, setOpen] = useState(read);
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(KEY, o ? '0' : '1');
      } catch {
        /* not remembered */
      }
      return !o;
    });
  return (
    <section className="rounded-lg bg-surface-raised shadow-[inset_0_0_0_1px_var(--color-line)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex h-9 w-full items-center justify-between px-3 text-left"
      >
        <span className="eyebrow">Layers and filters</span>
        <ChevronDown
          className={cn(
            'duration-base size-4 text-ink-3 transition-transform',
            !open && '-rotate-90',
          )}
          aria-hidden
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: ease.outExpo }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3">
              <LayerToggles />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
