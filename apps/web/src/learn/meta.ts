import { HAZARDS } from '@terra/shared';
import type { LearnModuleDef } from './types';

export function hazardLabel(def: LearnModuleDef): {
  label: string;
  color: string;
  glyph: (typeof HAZARDS)['earthquake']['glyph'];
} {
  if (def.hazard === 'general')
    return { label: 'Weather basics', color: 'var(--color-accent)', glyph: 'dot' };
  const h = HAZARDS[def.hazard];
  return { label: h.plural, color: `var(${h.colorToken})`, glyph: h.glyph };
}
