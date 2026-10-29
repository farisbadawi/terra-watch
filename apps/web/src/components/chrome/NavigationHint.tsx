import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { ease } from '../../design/motion';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';

const KEY = 'terra-watch:nav-hint-seen';
const seen = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const remember = () => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* fine, it shows again next visit */
  }
};

const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const TIPS = touch
  ? [
      ['Drag', 'to spin'],
      ['Pinch', 'to zoom'],
      ['Two fingers', 'to tilt'],
    ]
  : [
      ['Drag', 'to spin'],
      ['Scroll', 'to zoom'],
      ['Right drag', 'to tilt'],
      ['Double click', 'to dive in'],
    ];

/** A one time hint on how to move around the globe. Gone the moment you do. */
export function NavigationHint({ className = '' }: { className?: string }) {
  const introDone = useAppStore((s) => s.introDone);
  const touched = useAppStore((s) => s.globeTouched);
  const onMap = useAppStore((s) => s.surface === 'map');
  const [dismissed, setDismissed] = useState(seen);
  const show = introDone && !touched && !dismissed && !onMap;

  useEffect(() => {
    if (touched && !dismissed) remember();
  }, [touched, dismissed]);
  useEffect(() => {
    if (!show) return;
    const t = window.setTimeout(() => {
      setDismissed(true);
      remember();
    }, 12_000);
    return () => window.clearTimeout(t);
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: { delay: 0.8, duration: 0.4, ease: ease.outExpo },
          }}
          exit={{ opacity: 0, y: 4, transition: { duration: 0.18 } }}
          className={cn(
            'glass pointer-events-auto flex items-center gap-1 rounded-full py-1.5 pr-1.5 pl-4 text-sm whitespace-nowrap text-ink-2',
            className,
          )}
          role="note"
        >
          {TIPS.map(([action, effect], i) => (
            <span key={action} className="flex items-center">
              {i > 0 && <span className="mx-2.5 h-3.5 w-px bg-line-strong" aria-hidden />}
              <span className="font-medium text-ink">{action}</span>&nbsp;{effect}
            </span>
          ))}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              setDismissed(true);
              remember();
            }}
            className="ml-2 flex size-7 items-center justify-center rounded-full text-ink-3 hover:bg-hover hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
