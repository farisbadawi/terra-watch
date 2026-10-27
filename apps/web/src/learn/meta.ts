import { HAZARDS, type HazardGroup } from '@terra/shared';
import type { LearnModuleDef } from './types';

/** Learn hub sections, in display order. They follow the globe's hazard toggles. */
export const LEARN_SECTIONS: Array<{ group: HazardGroup | 'general'; label: string }> = [
  { group: 'tornadoes', label: 'Tornadoes and severe storms' },
  { group: 'storms', label: 'Tropical cyclones' },
  { group: 'earthquakes', label: 'Earthquakes' },
  { group: 'volcanoes', label: 'Volcanoes' },
  { group: 'floods', label: 'Floods and tsunamis' },
  { group: 'fires', label: 'Wildfires' },
  { group: 'other', label: 'Other hazards' },
  { group: 'general', label: 'Weather basics' },
];

export function learnSection(def: LearnModuleDef): string {
  const group = def.hazard === 'general' ? 'general' : HAZARDS[def.hazard].group;
  return LEARN_SECTIONS.find((s) => s.group === group)?.label ?? 'Other hazards';
}

export function hazardLabel(def: LearnModuleDef): {
  label: string;
  color: string;
  glyph: (typeof HAZARDS)['earthquake']['glyph'];
} {
  if (def.hazard === 'general')
    return { label: 'Weather basics', color: 'var(--color-accent)', glyph: 'other' };
  const h = HAZARDS[def.hazard];
  return { label: h.plural, color: `var(${h.colorToken})`, glyph: h.glyph };
}
