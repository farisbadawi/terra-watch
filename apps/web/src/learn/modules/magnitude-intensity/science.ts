import { earthquakeScience } from '@terra/shared';

/**
 * Magnitude versus intensity.
 *
 * Shaking (Modified Mercalli Intensity) comes from the hypocentral distance
 * intensity prediction equation of Allen, Wald and Worden (2012), "Intensity
 * attenuation for active crustal regions", Journal of Seismology 16: 409 to 433.
 * Coefficients as implemented in the GEM OpenQuake hazard library
 * (openquake.hazardlib.gsim.allen_2012_ipe, AllenEtAl2012Rhypo), the module
 * USGS ShakeMap lists as its Allen12IPE. The equation was fitted for moment
 * magnitudes 5.0 to 7.9, intensities II and above, within 300 km.
 *
 *   R_M = m1 + m2 * exp(M - 5)
 *   MMI = c0 + c1 * M + c2 * ln(sqrt(Rhyp^2 + R_M^2))           (Rhyp <= 50 km)
 *       + c4 * ln(Rhyp / 50)                                     (Rhyp > 50 km)
 *   sigma = s1 + s2 / (1 + (Rhyp / s3)^2)
 *
 * Energy reuses the shared Gutenberg-Richter helpers. Intensity wording comes
 * from the USGS abbreviated Modified Mercalli scale ("The Severity of an
 * Earthquake", USGS General Interest Publication).
 */

export const AWW12 = {
  c0: 2.085,
  c1: 1.428,
  c2: -1.402,
  c4: 0.078,
  m1: -0.209,
  m2: 2.042,
  s1: 0.82,
  s2: 0.37,
  s3: 22.9,
} as const;

/** The range the equation was fitted to. Outside it the numbers are extrapolated. */
export const FITTED = { minMagnitude: 5.0, maxMagnitude: 7.9, maxDistanceKm: 300 } as const;

export const MAGNITUDE_RANGE = { min: 4.0, max: 9.0 } as const;
export const DEPTH_RANGE = { min: 1, max: 700 } as const;

export const hypocentralKm = (epicentralKm: number, depthKm: number): number =>
  Math.hypot(epicentralKm, depthKm);

/** Median shaking (MMI, unrounded) at a hypocentral distance. Never below I. */
export function intensityAtHypocentral(magnitude: number, rhypKm: number): number {
  const { c0, c1, c2, c4, m1, m2 } = AWW12;
  const r = Math.max(0, rhypKm);
  const rm = m1 + m2 * Math.exp(magnitude - 5);
  let mmi = c0 + c1 * magnitude + c2 * Math.log(Math.sqrt(r * r + rm * rm));
  if (r > 50) mmi += c4 * Math.log(r / 50);
  return Math.min(12, Math.max(1, mmi));
}

/** Median shaking at a point on the map, `epicentralKm` from the epicenter. */
export const intensityAt = (magnitude: number, epicentralKm: number, depthKm: number): number =>
  intensityAtHypocentral(magnitude, hypocentralKm(epicentralKm, depthKm));

/** One standard deviation of the equation, in intensity units. */
export const intensitySigma = (rhypKm: number): number =>
  AWW12.s1 + AWW12.s2 / (1 + (rhypKm / AWW12.s3) ** 2);

/** The whole intensity level people would report (I to XII). */
export const intensityLevel = (mmi: number): number => Math.max(1, Math.min(12, Math.round(mmi)));

export const roman = earthquakeScience.toRoman;

/**
 * Epicentral distance (km) at which shaking drops to `mmi`, or null when the
 * epicenter itself is weaker than that. Shaking only decreases with distance,
 * so a bisection is exact to well under a kilometer.
 */
export function distanceForIntensity(
  magnitude: number,
  depthKm: number,
  mmi: number,
  maxKm = 2000,
): number | null {
  if (intensityAt(magnitude, 0, depthKm) < mmi) return null;
  if (intensityAt(magnitude, maxKm, depthKm) >= mmi) return maxKm;
  let lo = 0;
  let hi = maxKm;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (intensityAt(magnitude, mid, depthKm) >= mmi) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Outer edge of each rounded intensity band (where MMI falls below level minus 0.5). */
export function intensityBands(
  magnitude: number,
  depthKm: number,
): Array<{ level: number; radiusKm: number }> {
  const bands: Array<{ level: number; radiusKm: number }> = [];
  for (let level = 2; level <= 12; level++) {
    const r = distanceForIntensity(magnitude, depthKm, level - 0.5);
    if (r == null) break;
    bands.push({ level, radiusKm: r });
  }
  return bands;
}

export interface Caveat {
  kind: 'magnitude' | 'distance';
  text: string;
}

export function caveatsFor(magnitude: number, rhypKm: number): Caveat[] {
  const out: Caveat[] = [];
  if (magnitude < FITTED.minMagnitude - 1e-9 || magnitude > FITTED.maxMagnitude + 1e-9)
    out.push({
      kind: 'magnitude',
      text: `The shaking equation was fitted to magnitudes ${FITTED.minMagnitude.toFixed(1)} to ${FITTED.maxMagnitude.toFixed(1)}, so this value is stretched beyond its data. Treat it as a rough guide.`,
    });
  if (rhypKm > FITTED.maxDistanceKm)
    out.push({
      kind: 'distance',
      text: 'You are more than 300 km from the source, beyond the distances the equation was fitted to. Treat this value as a rough guide.',
    });
  return out;
}

/* Depth slider: most earthquakes are shallow, so the first half of the track covers 1 to about 150 km. */
const DEPTH_CURVE = 2.2;
export const depthFromSlider = (p: number): number => {
  const d =
    DEPTH_RANGE.min +
    (DEPTH_RANGE.max - DEPTH_RANGE.min) * Math.max(0, Math.min(1, p)) ** DEPTH_CURVE;
  return d < 30 ? Math.round(d) : d < 150 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10;
};
export const sliderFromDepth = (d: number): number =>
  ((Math.max(DEPTH_RANGE.min, Math.min(DEPTH_RANGE.max, d)) - DEPTH_RANGE.min) /
    (DEPTH_RANGE.max - DEPTH_RANGE.min)) **
  (1 / DEPTH_CURVE);

/** Single hue (earthquake amber), monotone lightness, I to X+. Validated at 3:1 or better on the stage. */
export const MMI_COLORS = [
  '#86653d',
  '#9c6f37',
  '#b2792e',
  '#c78423',
  '#dc8f18',
  '#f09b13',
  '#ffaa34',
  '#fec075',
  '#fed4a4',
  '#ffe7cc',
] as const;

export const mmiColor = (level: number): string =>
  MMI_COLORS[Math.max(0, Math.min(MMI_COLORS.length - 1, Math.round(level) - 1))]!;

/** Text color that clears 4.5:1 on each ramp step. */
export const mmiInk = (level: number): string => (Math.round(level) <= 1 ? '#ffffff' : '#120b02');

/**
 * What people notice at each level, condensed from the USGS abbreviated
 * Modified Mercalli Intensity scale.
 */
export const NOTICE: Record<number, string> = {
  1: 'Not felt except by a very few under especially favorable conditions.',
  2: 'Felt only by a few people at rest, especially on upper floors. Delicately hung objects may swing.',
  3: 'Felt quite noticeably indoors, like a passing truck. Many people do not recognize it as an earthquake.',
  4: 'Felt indoors by many. Dishes, windows, and doors rattle, and walls make cracking sounds.',
  5: 'Felt by nearly everyone, and many wake up. Some dishes and windows break, and unstable objects tip over.',
  6: 'Felt by all, and many are frightened. Some heavy furniture moves and a little plaster falls. Damage is slight.',
  7: 'Little damage in well designed buildings, slight to moderate in ordinary ones, considerable in poorly built ones. Some chimneys break.',
  8: 'Considerable damage to ordinary buildings, with partial collapse. Chimneys and walls fall, and heavy furniture overturns.',
  9: 'Considerable damage even in specially designed buildings. Frames are thrown out of plumb and buildings shift off their foundations.',
  10: 'Some well built wooden structures are destroyed, and most masonry and frame structures are destroyed with their foundations.',
  11: 'Few if any masonry structures remain standing. Bridges are destroyed.',
  12: 'Damage is total. Objects are thrown into the air.',
};

export const intensityLabel = (level: number) =>
  earthquakeScience.intensityDescription(level).label;

/**
 * Room state for the illustration, one step per intensity level. Every part
 * only gets worse as the level rises.
 */
export interface RoomState {
  /** 0 still, 1 dishes rattle, 2 vase tips over. */
  objects: 0 | 1 | 2;
  /** 0 hanging straight, 1 tilted, 2 fallen. */
  picture: 0 | 1 | 2;
  /** 0 neat, 1 a few books fall, 2 bookcase overturned. */
  bookcase: 0 | 1 | 2;
  /** 0 none, 1 hairline cracks, 2 fallen plaster, 3 wide cracks. */
  cracks: 0 | 1 | 2 | 3;
  /** 0 square, 1 racked out of plumb, 2 partly collapsed. */
  frame: 0 | 1 | 2;
  /** Armchair slides across the floor. */
  chairSlides: boolean;
}

const ROOMS: readonly RoomState[] = [
  { objects: 0, picture: 0, bookcase: 0, cracks: 0, frame: 0, chairSlides: false },
  { objects: 0, picture: 0, bookcase: 0, cracks: 0, frame: 0, chairSlides: false },
  { objects: 0, picture: 0, bookcase: 0, cracks: 0, frame: 0, chairSlides: false },
  { objects: 1, picture: 0, bookcase: 0, cracks: 0, frame: 0, chairSlides: false },
  { objects: 2, picture: 1, bookcase: 0, cracks: 0, frame: 0, chairSlides: false },
  { objects: 2, picture: 1, bookcase: 1, cracks: 2, frame: 0, chairSlides: true },
  { objects: 2, picture: 2, bookcase: 1, cracks: 2, frame: 0, chairSlides: true },
  { objects: 2, picture: 2, bookcase: 2, cracks: 3, frame: 0, chairSlides: true },
  { objects: 2, picture: 2, bookcase: 2, cracks: 3, frame: 1, chairSlides: true },
  { objects: 2, picture: 2, bookcase: 2, cracks: 3, frame: 2, chairSlides: true },
];

export const roomFor = (level: number): RoomState =>
  ROOMS[Math.max(0, Math.min(ROOMS.length - 1, Math.round(level) - 1))]!;

/** Illustrative shaking amplitude in scene pixels. Visual only, not a ground motion value. */
export const shakePixels = (mmi: number): number => (mmi < 1.8 ? 0 : 1.1 * (mmi - 1.8) ** 1.3);

export interface Focus {
  magnitude?: number;
  mmi?: number;
  depthKm?: number;
}

/**
 * `6.5`, `M6.5`, `M7` are magnitudes; `VIII`, `8`, `MMI 8` are intensities;
 * `deep`, `intermediate`, `shallow` set the depth.
 */
export function parseFocus(raw: string | undefined): Focus {
  const s = raw?.trim();
  if (!s) return {};
  const lower = s.toLowerCase();
  if (lower === 'deep') return { depthKm: 600 };
  if (lower === 'intermediate') return { depthKm: 150 };
  if (lower === 'shallow') return { depthKm: 10 };
  const romanMatch = /^(?:mmi\s*)?([ivx]+)\+?$/i.exec(s);
  if (romanMatch) {
    const level = ROMAN_VALUES.indexOf(romanMatch[1]!.toUpperCase()) + 1;
    if (level > 0) return { mmi: level };
  }
  const mmiNumber = /^mmi\s*(\d{1,2})$/i.exec(s);
  if (mmiNumber) return { mmi: clampLevel(Number(mmiNumber[1])) };
  const mag = /^m(?:w|l|b)?\s*(\d(?:\.\d+)?)$/i.exec(s);
  if (mag) return { magnitude: clampMagnitude(Number(mag[1])) };
  if (/^\d+\.\d+$/.test(s)) return { magnitude: clampMagnitude(Number(s)) };
  if (/^\d{1,2}$/.test(s)) return { mmi: clampLevel(Number(s)) };
  return {};
}

const ROMAN_VALUES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const clampLevel = (n: number) => Math.max(1, Math.min(12, Math.round(n)));
const clampMagnitude = (m: number) =>
  Math.round(Math.max(MAGNITUDE_RANGE.min, Math.min(MAGNITUDE_RANGE.max, m)) * 10) / 10;

export const DEFAULT_SCENARIO = { magnitude: 6.5, depthKm: 10, epicentralKm: 40 } as const;

/**
 * A scenario that puts you where the shaking is `level`: keep the magnitude
 * if it can produce that level within reach of the map, otherwise adjust it.
 */
export function scenarioForLevel(
  level: number,
  magnitude: number,
  depthKm: number,
  maxKm = 190,
): { magnitude: number; epicentralKm: number } {
  let m = magnitude;
  while (m < MAGNITUDE_RANGE.max && intensityAt(m, 0, depthKm) < level + 0.25) m += 0.1;
  // Weak levels can sit far off the map, so a smaller quake brings them closer.
  while (m > MAGNITUDE_RANGE.min && (distanceForIntensity(m, depthKm, level) ?? 0) > maxKm)
    m -= 0.1;
  m = Math.round(m * 10) / 10;
  const r = distanceForIntensity(m, depthKm, level) ?? 0;
  return { magnitude: m, epicentralKm: r };
}

export const energy = {
  ratio: earthquakeScience.energyRatio,
  tnt: earthquakeScience.formatTnt,
  familiar: earthquakeScience.familiarComparison,
  joules: earthquakeScience.energyJoules,
  magnitudeClass: earthquakeScience.magnitudeClass,
};

export const depthClass = earthquakeScience.depthClass;
export const DEPTH_EXPLANATIONS = earthquakeScience.DEPTH_EXPLANATIONS;
