import { HAZARDS, isAlert, isStormReport, type HazardEvent, type HazardGroup } from '@terra/shared';
import { useMemo } from 'react';
import { useAllEvents } from '../../data/queries';
import { significance } from '../../lib/hazardFormat';
import { useNow } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import type { LayerVisibility } from '../../globe/GlobeEngine';

export function isVisible(e: HazardEvent, layers: LayerVisibility): boolean {
  if (!layers.groups[HAZARDS[e.hazardType].group]) return false;
  if (isAlert(e)) return e.details.alertType === 'warning' ? layers.warnings : layers.watches;
  if (isStormReport(e)) return layers.stormReports;
  return true;
}

/** Everything the current toggles show, in the list's sort order. */
export function useVisibleEvents(): HazardEvent[] {
  const all = useAllEvents();
  const layers = useAppStore((s) => s.layers);
  const sortBy = useAppStore((s) => s.sortBy);
  // Significance decays with age, so re-rank once a minute.
  const now = useNow(60_000);
  return useMemo(() => {
    const visible = all.filter((e) => isVisible(e, layers));
    if (sortBy === 'time') return visible.sort((a, b) => b.startTime.localeCompare(a.startTime));
    return visible.sort((a, b) => significance(b, now) - significance(a, now));
  }, [all, layers, sortBy, now]);
}

/** Counts per Explorer toggle, whether or not the toggle is on. */
export function useGroupCounts(): Record<HazardGroup, number> {
  const all = useAllEvents();
  const layers = useAppStore((s) => s.layers);
  return useMemo(() => {
    const counts: Record<HazardGroup, number> = {
      earthquakes: 0,
      tornadoes: 0,
      fires: 0,
      storms: 0,
      volcanoes: 0,
      floods: 0,
      other: 0,
    };
    const everyGroup = {
      ...layers,
      groups: {
        earthquakes: true,
        tornadoes: true,
        fires: true,
        storms: true,
        volcanoes: true,
        floods: true,
        other: true,
      },
    };
    for (const e of all) if (isVisible(e, everyGroup)) counts[HAZARDS[e.hazardType].group]++;
    return counts;
  }, [all, layers]);
}
