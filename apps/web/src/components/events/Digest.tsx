import { HAZARDS, type HazardEvent } from '@terra/shared';
import { ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo } from 'react';
import { ease } from '../../design/motion';
import { digest, digestSentence } from '../../lib/hazardFormat';
import { useNow } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import { HazardGlyph } from '../ui/HazardGlyph';

/** "What's happening now": the most significant event in each hazard, in one sentence each. */
export function Digest({ events }: { events: readonly HazardEvent[] }) {
  const now = useNow(60_000);
  const select = useAppStore((s) => s.select);
  const top = useMemo(() => digest(events, 3, now), [events, now]);
  if (top.length === 0) return null;
  return (
    <section aria-labelledby="digest-title">
      <h3 id="digest-title" className="label mb-2">
        What&apos;s happening now
      </h3>
      <ul className="flex flex-col gap-1.5">
        {top.map((e, i) => {
          const meta = HAZARDS[e.hazardType];
          return (
            <motion.li
              key={e.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: ease.outExpo, delay: 0.05 * i }}
            >
              <button
                type="button"
                onClick={() => select(e.id, { fly: true })}
                className="group flex w-full items-start gap-2.5 rounded-md bg-surface-raised px-3 py-2.5 text-left shadow-hairline transition-colors hover:bg-hover"
              >
                <span
                  className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full"
                  style={{
                    background: `color-mix(in oklab, var(${meta.colorToken}) 18%, transparent)`,
                  }}
                >
                  <HazardGlyph
                    glyph={meta.glyph}
                    color={`var(${meta.colorToken})`}
                    className="size-3.5"
                  />
                </span>
                <span className="min-w-0 flex-1 text-sm leading-snug text-ink-2">
                  {digestSentence(e, now)}
                </span>
                <ChevronRight
                  className="mt-0.5 size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </button>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
