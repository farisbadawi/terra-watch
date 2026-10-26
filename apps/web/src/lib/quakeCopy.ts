import type { PagerAlert } from '@terra/shared';

/** USGS PAGER alert meanings, phrased as PAGER phrases them. */
export const PAGER_COPY: Record<PagerAlert, { title: string; body: string }> = {
  green: { title: 'PAGER green', body: 'Limited impact expected from shaking.' },
  yellow: { title: 'PAGER yellow', body: 'Some casualties and damage are possible.' },
  orange: { title: 'PAGER orange', body: 'Significant casualties and damage are likely.' },
  red: { title: 'PAGER red', body: 'High casualties and extensive damage are probable.' },
};

/** What each common magnitude type means, for the Learn popover and pro tooltips. */
export const MAG_TYPES: Record<string, string> = {
  mww: 'Moment magnitude from W phase inversion. The standard for large quakes.',
  mwc: 'Moment magnitude from a centroid moment tensor.',
  mwb: 'Moment magnitude from body wave inversion.',
  mwr: 'Moment magnitude from regional waveforms.',
  mw: 'Moment magnitude, based on the physical size of the fault slip.',
  mb: 'Body wave magnitude, from the first P waves. Common for distant M4 to M6 quakes.',
  ms: 'Surface wave magnitude, from long period surface waves.',
  ml: 'Local magnitude, the modern version of the original Richter scale.',
  md: 'Duration magnitude, from how long the shaking lasts on a seismogram.',
  mh: 'Magnitude assigned by hand by an analyst.',
};

export const magTypeDescription = (magType: string | null) =>
  (magType && MAG_TYPES[magType.toLowerCase()]) ??
  'Magnitude as reported by the contributing network.';

export type FaultStyle = 'strike-slip' | 'reverse' | 'normal' | 'oblique';

/** Classifies faulting from the rake angle of a nodal plane (Aki and Richards convention). */
export function faultStyle(rake: number): FaultStyle {
  const r = ((((rake + 180) % 360) + 360) % 360) - 180;
  const a = Math.abs(r);
  if (a <= 30 || a >= 150) return 'strike-slip';
  if (r >= 60 && r <= 120) return 'reverse';
  if (r <= -60 && r >= -120) return 'normal';
  return 'oblique';
}

export const FAULT_COPY: Record<FaultStyle, string> = {
  'strike-slip': 'Strike slip: the two sides slid past each other horizontally.',
  reverse:
    'Reverse (thrust): one side was pushed up and over the other. Typical where plates collide.',
  normal: 'Normal: the crust was stretched and one side dropped down.',
  oblique: 'Oblique: a mix of sideways and vertical motion.',
};

export const LEARN_MAGNITUDE = {
  title: 'Richter vs moment magnitude',
  paragraphs: [
    'The Richter scale (1935) measured how big the wiggles were on one kind of seismometer in southern California. It saturates for big quakes: above about magnitude 7 the readings stop growing even though the quake keeps getting bigger.',
    'Moment magnitude (Mw) measures the physical size of the rupture: how large an area of fault slipped, and how far. It works for every size of earthquake, so agencies use it for anything significant.',
    'Both scales are logarithmic. Each whole number step means about 10 times more ground motion and about 32 times more energy.',
  ],
};

const DIRECTIONAL = /^(near|off|south|north|east|west|southeast|southwest|northeast|northwest)\b/i;
const ADJECTIVE = /^(central|northern|southern|eastern|western)\b/i;
const FEATURE =
  /\b(region|ridge|islands|peninsula|sea|trench|rise|basin|zone|coast|gulf|strait|plateau)\b/i;

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Turns a USGS place string into the end of "A magnitude 6.1 earthquake struck ...".
 *   "74 km SE of Rasht, Tajikistan"   -> unchanged
 *   "South of the Fiji Islands"       -> "south of the Fiji Islands"
 *   "Central Mid-Atlantic Ridge"      -> "in the central Mid-Atlantic Ridge"
 *   "Bonin Islands, Japan region"     -> "in the Bonin Islands, Japan region"
 *   "Tonga"                           -> "in Tonga"
 */
export function placePhrase(place: string): string {
  if (/^\d/.test(place)) return place;
  if (DIRECTIONAL.test(place)) return lowerFirst(place);
  if (ADJECTIVE.test(place)) return `in the ${lowerFirst(place)}`;
  if (FEATURE.test(place)) return `in the ${place.replace(/^the\s+/i, '')}`;
  return `in ${place}`;
}
