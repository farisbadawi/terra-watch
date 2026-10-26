import type { EarthquakeEvent } from '@terra/shared';
import { AnimatePresence, motion } from 'motion/react';
import { ease } from '../../design/motion';
import type { HoverInfo } from '../../globe/GlobeEngine';
import { depth, magnitude, relativeTime } from '../../lib/format';

/** Quick look tooltip that follows the pointer over globe markers. */
export function HoverCard({
  hover,
  event,
}: {
  hover: HoverInfo | null;
  event: EarthquakeEvent | undefined;
}) {
  const cluster = hover?.pick.kind === 'cluster' ? hover.pick : null;
  const visible = hover && (event || cluster);
  const flipX = hover ? hover.x > window.innerWidth - 300 : false;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={cluster ? 'cluster' : 'event'}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.16, ease: ease.outExpo }}
          className="glass-strong pointer-events-none absolute z-30 max-w-64 rounded-md px-3 py-2"
          style={{
            left: hover.x,
            top: hover.y,
            translate: flipX ? 'calc(-100% - 16px) -50%' : '16px -50%',
          }}
          role="status"
        >
          {cluster ? (
            <p className="text-sm text-ink">
              <span className="num font-semibold">{cluster.count}</span> minor earthquakes
              <span className="block text-xs text-ink-3">Click to zoom in</span>
            </p>
          ) : event ? (
            <div className="flex items-start gap-2.5">
              <span className="num mt-0.5 text-md font-semibold text-hazard-earthquake">
                {magnitude(event.magnitude)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">{event.title}</span>
                <span className="block text-xs text-ink-3 tabular-nums">
                  {relativeTime(event.startTime)} · {depth(event.details.depthKm)} deep
                </span>
              </span>
            </div>
          ) : null}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
