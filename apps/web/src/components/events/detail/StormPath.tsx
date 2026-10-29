import type { AlertEvent } from '@terra/shared';
import { Navigation } from 'lucide-react';
import { useStormPath } from '../../../data/queries';
import { clockTime, utcClock } from '../../../lib/format';
import { useNow } from '../../../lib/hooks';
import { heading, ktToKmh, ktToMph } from '../../../lib/hazardFormat';
import { placeName } from '../../../lib/location';
import { useAppStore } from '../../../state/store';
import { Section } from './parts';

/**
 * Who is in the storm's way: towns ahead along its current motion, with
 * arrival times counted from the warning's position fix. Only for warnings
 * that give a motion (radar tracked storms).
 */
export function StormPath({ event }: { event: AlertEvent }) {
  const now = useNow(30_000);
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const m = event.details.motion;
  const ends = Date.parse(event.details.ends ?? event.details.expires);
  const lat = m?.lat ?? event.anchor[1];
  const lon = m?.lon ?? event.anchor[0];
  const fixTime = m?.time ? Date.parse(m.time) : Date.parse(event.startTime);
  // Look as far ahead as the warning lasts, at least 30 minutes, at most two hours.
  const minutes = Math.round(Math.min(120, Math.max(30, (ends - fixTime) / 60_000)));
  const path = useStormPath(
    m && m.speedKt >= 3 ? { lat, lon, toward: m.dirDeg, speedKt: m.speedKt, minutes } : null,
  );
  if (!m || m.speedKt < 3) return null;
  const elapsed = (now - fixTime) / 60_000;
  const towns = (path.data?.towns ?? [])
    .map((t) => ({ ...t, inMin: Math.round(t.etaMin - elapsed) }))
    .filter((t) => t.inMin > -5);

  return (
    <Section title="In the path">
      <p className="flex items-center gap-1.5">
        <Navigation
          className="size-3.5 shrink-0 text-ink-3"
          style={{ transform: `rotate(${m.dirDeg - 45}deg)` }}
          aria-hidden
        />
        Moving {heading(m.dirDeg)} at {ktToKmh(m.speedKt)} km/h ({ktToMph(m.speedKt)} mph
        {pro && `, ${Math.round(m.speedKt)} kt`}).
      </p>
      {path.isPending ? (
        <p className="mt-2 text-xs text-ink-3">Finding towns ahead of the storm.</p>
      ) : towns.length === 0 ? (
        <p className="mt-2 text-xs text-ink-3">
          No towns of 5,000 people or more in its projected path while the warning lasts.
        </p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {towns.map((t) => (
            <li
              key={`${t.name}-${t.admin1}`}
              className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-b-0"
            >
              <span className="min-w-0 truncate text-sm text-ink">
                {placeName({ ...t, distanceKm: 0, bearingDeg: 0 })}
              </span>
              <span className="num shrink-0 text-sm font-medium text-ink">
                {t.inMin <= 0 ? 'Now' : `in ${t.inMin} min`}
                <span className="ml-1.5 text-xs font-normal text-ink-3">
                  {(pro ? utcClock : clockTime)(
                    new Date(now + Math.max(0, t.inMin) * 60_000).toISOString(),
                  )}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-ink-3">
        Estimated from the storm&apos;s motion when the warning was issued. Storms turn, speed up,
        and weaken: if you are in or near the warning, act on the warning, not on this estimate.
      </p>
    </Section>
  );
}
