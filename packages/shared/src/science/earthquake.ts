/**
 * Plain language earthquake science used by Explorer mode cards.
 * Energy uses the Gutenberg-Richter relation log10(E) = 1.5 M + 4.8 (E in joules).
 */

const JOULES_PER_TON_TNT = 4.184e9;

export const energyJoules = (magnitude: number): number => 10 ** (1.5 * magnitude + 4.8);

/** How many times more energy an `a` quake releases than a `b` quake. */
export const energyRatio = (a: number, b: number): number => 10 ** (1.5 * (a - b));

export const tntTons = (magnitude: number): number => energyJoules(magnitude) / JOULES_PER_TON_TNT;

/** Rounds to a friendly figure: 31.6 to "32", 1000 to "1,000", 31622 to "32,000". */
export function friendlyNumber(value: number): string {
  if (value < 10) return value.toFixed(1).replace(/\.0$/, '');
  const digits = Math.floor(Math.log10(value));
  const step = 10 ** Math.max(0, digits - 1);
  return (Math.round(value / step) * step).toLocaleString('en-US');
}

export function formatTnt(magnitude: number): string {
  const tons = tntTons(magnitude);
  if (tons < 1) return `${friendlyNumber(tons * 1000)} kilograms of TNT`;
  if (tons < 1000) return `${friendlyNumber(tons)} tons of TNT`;
  if (tons < 1e6) return `${friendlyNumber(tons / 1000)} kilotons of TNT`;
  if (tons < 1e9) return `${friendlyNumber(tons / 1e6)} megatons of TNT`;
  return `${friendlyNumber(tons / 1e9)} gigatons of TNT`;
}

interface Benchmark {
  magnitude: number;
  label: string;
}

/** Familiar energy benchmarks, expressed as the magnitude that matches their energy. */
const BENCHMARKS: Benchmark[] = [
  { magnitude: 2.8, label: 'a typical lightning bolt' },
  { magnitude: 6.0, label: 'the Hiroshima atomic bomb' },
  { magnitude: 7.9, label: 'a full day of electricity use in the United States' },
  { magnitude: 8.35, label: 'the largest nuclear test ever conducted' },
  { magnitude: 9.5, label: 'the largest earthquake ever recorded (Chile, 1960)' },
];

/**
 * A sentence comparing the energy to something familiar, or null when no
 * benchmark is close enough to be meaningful (the TNT figure covers those).
 */
export function familiarComparison(magnitude: number): string | null {
  const below = [...BENCHMARKS].reverse().find((b) => b.magnitude <= magnitude + 0.05);
  if (below) {
    const ratio = energyRatio(magnitude, below.magnitude);
    if (ratio < 1.5) return `about the same energy as ${below.label}`;
    if (ratio <= 300) return `about ${friendlyNumber(ratio)} times the energy of ${below.label}`;
  }
  const above = BENCHMARKS.find((b) => b.magnitude > magnitude + 0.05);
  if (above) {
    const share = energyRatio(magnitude, above.magnitude) * 100;
    if (share >= 10) return `about ${Math.round(share)}% of the energy of ${above.label}`;
  }
  return null;
}

/** "A magnitude 6.1 releases about 32 times more energy than a 5.1." */
export function energyStepSentence(magnitude: number): string {
  const m = Math.round(magnitude * 10) / 10;
  const lower = Math.round((m - 1) * 10) / 10;
  return `A magnitude ${m.toFixed(1)} releases about 32 times more energy than a ${lower.toFixed(1)}, and about 1,000 times more than a ${(lower - 1).toFixed(1)}.`;
}

export type MagnitudeClass =
  'Micro' | 'Minor' | 'Light' | 'Moderate' | 'Strong' | 'Major' | 'Great';

export function magnitudeClass(magnitude: number): MagnitudeClass {
  if (magnitude >= 8) return 'Great';
  if (magnitude >= 7) return 'Major';
  if (magnitude >= 6) return 'Strong';
  if (magnitude >= 5) return 'Moderate';
  if (magnitude >= 4) return 'Light';
  if (magnitude >= 3) return 'Minor';
  return 'Micro';
}

export type DepthClass = 'shallow' | 'intermediate' | 'deep';

export function depthClass(depthKm: number): DepthClass {
  if (depthKm < 70) return 'shallow';
  if (depthKm < 300) return 'intermediate';
  return 'deep';
}

export const DEPTH_EXPLANATIONS: Record<DepthClass, string> = {
  shallow:
    'Shallow earthquakes (under 70 km) happen in the brittle crust. Their energy has less distance to travel, so they are usually felt most strongly.',
  intermediate:
    'Intermediate depth earthquakes (70 to 300 km) usually happen inside a tectonic plate that is sinking beneath another one.',
  deep: 'Deep earthquakes (over 300 km) happen far down in sinking slabs of ocean plate. Shaking spreads over a wide area but is rarely damaging.',
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function toRoman(intensity: number): string {
  const i = Math.max(1, Math.min(12, Math.round(intensity)));
  return ROMAN[i - 1] ?? 'I';
}

/** Modified Mercalli Intensity in everyday terms. */
export function intensityDescription(intensity: number): { label: string; effect: string } {
  const i = Math.max(1, Math.min(12, Math.round(intensity)));
  if (i <= 1)
    return {
      label: 'Not felt',
      effect: 'Too weak or too far away for people to notice. Only instruments recorded it.',
    };
  if (i <= 3)
    return { label: 'Weak', effect: 'Felt by a few people at rest, especially on upper floors.' };
  if (i === 4)
    return { label: 'Light', effect: 'Felt indoors by many. Dishes and windows rattle.' };
  if (i === 5)
    return {
      label: 'Moderate',
      effect: 'Felt by nearly everyone. Some dishes break and unstable objects tip over.',
    };
  if (i === 6)
    return {
      label: 'Strong',
      effect: 'Felt by all. Heavy furniture can move and plaster may crack.',
    };
  if (i === 7)
    return {
      label: 'Very strong',
      effect: 'Little damage to well built buildings, considerable damage to poorly built ones.',
    };
  if (i === 8)
    return {
      label: 'Severe',
      effect: 'Considerable damage to ordinary buildings, with partial collapse possible.',
    };
  if (i === 9)
    return { label: 'Violent', effect: 'Heavy damage even to buildings designed for earthquakes.' };
  return { label: 'Extreme', effect: 'Most structures are destroyed.' };
}

export const WHY_EARTHQUAKES_HAPPEN =
  'The outer shell of the Earth is broken into tectonic plates that slowly grind past, pull apart, or dive beneath one another. Friction locks their edges until the built up strain suddenly slips along a fault, sending out seismic waves.';
