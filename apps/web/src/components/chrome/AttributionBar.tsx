import { SOURCES, type SourceId } from '@terra/shared';
import { ShieldAlert } from 'lucide-react';
import { useAppStore } from '../../state/store';

/** Credits for whatever the current toggles draw, by agency. Each product is credited in full in the About menu. */
function useCredits(): string[] {
  const layers = useAppStore((s) => s.layers);
  const g = layers.groups;
  const ids: SourceId[] = [];
  if (g.earthquakes) ids.push('usgs');
  if (g.fires || g.volcanoes || g.floods || g.storms || g.other) ids.push('eonet', 'gdacs');
  if (g.storms) ids.push('nhc');
  if (g.fires && layers.detections) ids.push('firms');
  if ((g.tornadoes || g.floods || g.storms) && (layers.warnings || layers.watches)) ids.push('nws');
  if ((g.tornadoes && layers.stormReports) || layers.outlook || layers.mesoscale) ids.push('spc');
  if (layers.mesoscale) ids.push('iem');
  const agency = (id: SourceId) =>
    id === 'nhc' || id === 'nws' || id === 'spc'
      ? 'NOAA'
      : id === 'eonet' || id === 'firms'
        ? 'NASA'
        : SOURCES[id].shortName;
  return [...new Set(ids.map(agency))];
}

/** Unobtrusive but always visible: the disclaimer and the data credits. */
export function AttributionBar({ className = '' }: { className?: string }) {
  const credits = useCredits();
  return (
    <div
      className={`glass flex items-center gap-2 rounded-md px-2.5 py-1.5 text-2xs text-ink-3 ${className}`}
    >
      <ShieldAlert className="size-3.5 shrink-0 text-status-warn" aria-hidden />
      <p className="leading-tight">
        <span className="text-ink-2">Not an official warning system.</span> Follow local authorities
        for safety decisions.
        <span className="mx-1.5 text-line-strong" aria-hidden>
          ·
        </span>
        {credits.length > 0 && <span>Data: {credits.join(', ')}</span>}
        <span className="mx-1.5 text-line-strong" aria-hidden>
          ·
        </span>
        <span className="whitespace-nowrap">Imagery: NASA GIBS, EOX</span>
      </p>
    </div>
  );
}
