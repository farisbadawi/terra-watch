import { HAZARDS, type HazardEvent } from '@terra/shared';
import { useAppStore } from '../state/store';

/** Opening an event whose hazard group is switched off turns that group back on, so its marker shows. */
export function revealGroup(event: HazardEvent) {
  const s = useAppStore.getState();
  const group = HAZARDS[event.hazardType].group;
  if (!s.layers.groups[group]) s.toggleGroup(group, true);
}
