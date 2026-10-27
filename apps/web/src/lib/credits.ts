import { SOURCES, type SourceId } from '@terra/shared';
import { useAppStore } from '../state/store';

/** Credits for whatever the current toggles draw, by agency. Each product is credited in full in the About menu. */
export function useCredits(): string[] {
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
