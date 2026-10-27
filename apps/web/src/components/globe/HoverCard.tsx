import { HAZARDS, type FiresResponse, type HazardEvent } from '@terra/shared';
import { AnimatePresence, motion } from 'motion/react';
import { ease } from '../../design/motion';
import type { HoverInfo } from '../../globe/GlobeEngine';
import { relativeTime } from '../../lib/format';
import { glyphFor, rowMetric, subtitleFor } from '../../lib/hazardFormat';
import { HazardBadge } from '../ui/HazardGlyph';

const CLUSTER_NOUN: Record<string, string> = {
  earthquakes: 'minor earthquakes',
  tornadoes: 'tornado reports',
  storms: 'storm reports',
  fires: 'fires',
  volcanoes: 'volcanoes',
  floods: 'floods',
  other: 'events',
};

/** Quick look tooltip that follows the pointer over anything on the globe. */
export function HoverCard({
  hover,
  event,
  fires,
}: {
  hover: HoverInfo | null;
  event: HazardEvent | undefined;
  fires: FiresResponse | null;
}) {
  const pick = hover?.pick;
  const content = (() => {
    if (!pick) return null;
    if (pick.kind === 'cluster') {
      return (
        <p className="text-sm text-ink">
          <span className="num font-semibold">{pick.count}</span>{' '}
          {CLUSTER_NOUN[pick.layer] ?? 'events'}
          <span className="block text-xs text-ink-3">Click to zoom in</span>
        </p>
      );
    }
    if (pick.kind === 'outlook') {
      return (
        <p className="text-sm text-ink">
          <span className="font-semibold">{pick.label2 || pick.label}</span>
          <span className="block text-xs text-ink-3">
            SPC Day 1 outlook · click to learn what it means
          </span>
        </p>
      );
    }
    if (pick.kind === 'discussion') {
      return (
        <p className="max-w-60 text-sm text-ink">
          {pick.title}
          <span className="block text-xs text-ink-3">Click to read it on spc.noaa.gov</span>
        </p>
      );
    }
    if (pick.kind === 'fire') {
      if (!fires) return null;
      const i = pick.index;
      const n = fires.n[i] ?? 1;
      const frp = fires.frp[i] ?? 0;
      return (
        <p className="text-sm text-ink">
          <span className="font-semibold">
            {n > 1 ? `${n.toLocaleString('en-US')} fire detections` : 'Fire detection'}
          </span>
          <span className="num block text-xs text-ink-3">
            {Math.round(frp).toLocaleString('en-US')} MW radiative power ·{' '}
            {relativeTime(new Date((fires.time[i] ?? 0) * 60000).toISOString())}
          </span>
        </p>
      );
    }
    if (!event) return null;
    const meta = HAZARDS[event.hazardType];
    const metric = rowMetric(event);
    return (
      <div className="flex items-center gap-3">
        <HazardBadge meta={meta} glyph={glyphFor(event)} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{event.title}</span>
          <span className="block truncate text-xs text-ink-3 tabular-nums">
            {subtitleFor(event)}
          </span>
        </span>
        {metric.value && (
          <span className="num shrink-0 pl-1 text-sm font-semibold text-ink">{metric.value}</span>
        )}
      </div>
    );
  })();
  const flipX = hover ? hover.x > window.innerWidth - 320 : false;

  return (
    <AnimatePresence>
      {hover && content && (
        <motion.div
          key={pick?.kind}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.16, ease: ease.outExpo }}
          className="glass-strong pointer-events-none absolute z-30 w-max max-w-80 rounded-lg px-3 py-2.5"
          style={{
            left: hover.x,
            top: hover.y,
            translate: flipX ? 'calc(-100% - 16px) -50%' : '16px -50%',
          }}
          role="status"
        >
          {content}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
