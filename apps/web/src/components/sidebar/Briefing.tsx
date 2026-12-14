import { HAZARDS, type HazardEvent } from '@terra/shared';
import { ArrowUpRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo } from 'react';
import { ease } from '../../design/motion';
import { briefing } from '../../lib/briefing';
import { glyphFor } from '../../lib/hazardFormat';
import { useNow } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import { HazardBadge } from '../ui/HazardGlyph';

/** "Right now": what is active on Earth in a few plain sentences. Each one opens its most important event. */
export function Briefing({ events }: { events: readonly HazardEvent[] }) {
  const now = useNow(60_000);
  const select = useAppStore((s) => s.select);
  const lines = useMemo(() => briefing(events, now), [events, now]);
  if (lines.length === 0) return null;
  return (
    <section aria-labelledby="briefing-title" className="flex flex-col gap-1">
      <h2 id="briefing-title" className="label px-2 pb-0.5">
        Right now
      </h2>
      {/* On short windows only the two most important lines, so the list keeps its room. */}
      <ul className="flex flex-col [@media(max-height:820px)]:[&>li:nth-child(n+3)]:hidden">
        {lines.map((line, i) => (
          <motion.li
            key={`${line.group}-${line.lead}`}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: ease.outExpo, delay: 0.04 * i }}
          >
            <button
              type="button"
              onClick={() => select(line.focus.id, { fly: true })}
              className="group duration-fast flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
            >
              <HazardBadge
                meta={HAZARDS[line.focus.hazardType]}
                glyph={glyphFor(line.focus)}
                size="sm"
                className="mt-[3px]"
              />
              <span className="min-w-0 flex-1 text-base leading-[1.4] text-ink-2">
                <span className="font-medium text-ink">{line.lead}</span>
                {line.rest}
              </span>
              <ArrowUpRight
                className="mt-0.5 size-3.5 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100"
                aria-hidden
              />
            </button>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
