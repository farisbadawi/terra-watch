import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ease } from '../../design/motion';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';

const SIZES = [
  { m: 3, px: 6 },
  { m: 5, px: 10.5 },
  { m: 7, px: 15 },
];

const LEGEND_KEY = 'terra-watch:legend-open';

function readOpen(): boolean {
  try {
    return localStorage.getItem(LEGEND_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Marker key. Mirrors exactly how the globe draws earthquakes. */
export function Legend({ forceCollapsed = false }: { forceCollapsed?: boolean }) {
  const mode = useAppStore((s) => s.mode);
  const [open, setOpenState] = useState(() => readOpen());
  const setOpen = (update: (open: boolean) => boolean) =>
    setOpenState((prev) => {
      const next = update(prev);
      try {
        localStorage.setItem(LEGEND_KEY, next ? '1' : '0');
      } catch {
        /* storage unavailable: the choice just is not remembered */
      }
      return next;
    });
  const pro = mode === 'meteorologist';
  const expanded = open && !forceCollapsed;

  return (
    <motion.div
      layout
      transition={{ duration: 0.26, ease: ease.outExpo }}
      className={cn('glass rounded-lg text-xs', expanded ? 'w-56' : 'w-auto')}
    >
      <button
        type="button"
        aria-expanded={expanded}
        disabled={forceCollapsed}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left disabled:cursor-default"
      >
        <span className="label">Legend</span>
        <ChevronDown
          className={cn(
            'duration-base size-3.5 text-ink-3 transition-transform',
            !expanded && '-rotate-90',
          )}
          aria-hidden
        />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: ease.outExpo }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2.5 px-3 pb-3">
              <div className="flex items-end justify-between">
                {SIZES.map(({ m, px }) => (
                  <span key={m} className="flex flex-col items-center gap-1.5">
                    <span className="flex size-6 items-center justify-center">
                      <Dot size={px} />
                    </span>
                    <span className="num text-2xs text-ink-3">M{m}</span>
                  </span>
                ))}
              </div>
              <Row
                icon={<Pulse />}
                text={pro ? 'Origin time under 1 h' : 'Happened in the last hour'}
              />
              <Row
                icon={<Ripple />}
                text={pro ? 'M6+ or PAGER yellow and above' : 'Strong, M6 or more'}
              />
              <Row
                icon={<Dot size={8} faded />}
                text={pro ? 'Opacity decays with age' : 'Older events fade out'}
              />
              <Row
                icon={<ClusterDot />}
                text={pro ? 'Cluster of minor events (under M5)' : 'Group of small quakes'}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Row({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2.5 text-ink-2">
      <span className="flex size-6 items-center justify-center">{icon}</span>
      {text}
    </div>
  );
}

const glow = 'var(--globe-hazard-earthquake)';

function Dot({ size, faded }: { size: number; faded?: boolean }) {
  return (
    <span
      className="rounded-full"
      style={{
        width: size,
        height: size,
        opacity: faded ? 0.45 : 1,
        background: `radial-gradient(circle, #fff 0%, ${glow} 45%, ${glow} 70%)`,
        boxShadow: `0 0 ${size * 0.9}px ${size * 0.25}px color-mix(in oklab, ${glow} 55%, transparent)`,
      }}
    />
  );
}

function Pulse() {
  return (
    <span className="relative flex size-6 items-center justify-center">
      <span
        className="absolute size-5 rounded-full border motion-safe:animate-ping"
        style={{ borderColor: glow }}
      />
      <Dot size={7} />
    </span>
  );
}

function Ripple() {
  return (
    <span className="relative flex size-6 items-center justify-center">
      <span
        className="absolute size-6 rounded-full border opacity-40"
        style={{ borderColor: glow }}
      />
      <span
        className="absolute size-4 rounded-full border opacity-70"
        style={{ borderColor: glow }}
      />
      <Dot size={7} />
    </span>
  );
}

function ClusterDot() {
  return (
    <span
      className="num flex size-5 items-center justify-center rounded-full bg-[#0b0f1a] text-[9px] font-semibold text-[#f4f6fb]"
      style={{
        boxShadow: `inset 0 0 0 1.5px ${glow}, 0 0 8px color-mix(in oklab, ${glow} 60%, transparent)`,
      }}
    >
      12
    </span>
  );
}
