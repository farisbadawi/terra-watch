/**
 * Storm Prediction Center convective outlook facts used by the SPC outlook explainer.
 *
 * Definitions and category wording: SPC, "About the SPC products"
 * (https://www.spc.noaa.gov/misc/about.html). Probabilities are "the best
 * estimate of a severe weather event occurring within 25 miles of a point".
 * Conditional Intensity Groups and the probability to category tables:
 * SPC, "Conditional intensity information", in effect from the 1630Z Day 1
 * outlook on March 3, 2026 (https://www.spc.noaa.gov/exper/conditional-intensity-information).
 * Category colors: the fill and stroke values in SPC's own categorical
 * outlook GeoJSON (https://www.spc.noaa.gov/gis/).
 */

export type Category = 'TSTM' | 'MRGL' | 'SLGT' | 'ENH' | 'MDT' | 'HIGH';
export type Hazard = 'tornado' | 'wind' | 'hail';
/** 0 means no intensity area is drawn at that point. */
export type Cig = 0 | 1 | 2 | 3;

export interface CategoryDef {
  id: Category;
  /** SPC's number for the level. TSTM has none. */
  level: number | null;
  name: string;
  /** Plain-language summary based on SPC's definition. */
  summary: string;
  fill: string;
  stroke: string;
}

export const CATEGORIES: readonly CategoryDef[] = [
  {
    id: 'TSTM',
    level: null,
    name: 'General thunderstorms',
    summary: 'Thunderstorms are possible, but they are not expected to be severe.',
    fill: '#C1E9C1',
    stroke: '#55BB55',
  },
  {
    id: 'MRGL',
    level: 1,
    name: 'Marginal',
    summary:
      'Isolated severe storms: short lived and poorly organized, or very few and only marginally severe.',
    fill: '#66A366',
    stroke: '#005500',
  },
  {
    id: 'SLGT',
    level: 2,
    name: 'Slight',
    summary: 'Organized severe storms, but not widespread. Intensity can vary.',
    fill: '#FFE066',
    stroke: '#DDAA00',
  },
  {
    id: 'ENH',
    level: 3,
    name: 'Enhanced',
    summary: 'More severe storms than a Slight risk, covering more ground, with varying intensity.',
    fill: '#FFA366',
    stroke: '#FF6600',
  },
  {
    id: 'MDT',
    level: 4,
    name: 'Moderate',
    summary:
      'Widespread severe weather is likely, with several tornadoes or numerous severe storms, some of them intense.',
    fill: '#E06666',
    stroke: '#CC0000',
  },
  {
    id: 'HIGH',
    level: 5,
    name: 'High',
    summary:
      'A severe weather outbreak is expected: numerous intense, long-tracked tornadoes, or a long-lived derecho with hurricane-force gusts.',
    fill: '#EE99EE',
    stroke: '#CC00CC',
  },
];

/** Single hue (storm blue), monotone lightness, for probability levels from low to high. */
export const PROB_RAMP = [
  '#4b5b85',
  '#5a6f9f',
  '#6c85b8',
  '#839ecd',
  '#9fb6de',
  '#bdcdec',
  '#dde7f9',
] as const;
export const BELOW_COLOR = '#3a4254';
/** The same ramp for light surfaces: light to dark, so higher levels still stand out. */
export const PROB_RAMP_LIGHT = [
  '#aebde0',
  '#93a7d6',
  '#7890c9',
  '#5f79b8',
  '#4a64a3',
  '#38518c',
  '#283f73',
] as const;
export const BELOW_COLOR_LIGHT = '#c9d0dc';

export const categoryDef = (id: Category): CategoryDef =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]!;

/** The probability levels SPC can draw for each hazard on Days 1 and 2, in percent. */
export const PROBABILITY_LEVELS: Record<Hazard, readonly number[]> = {
  tornado: [2, 5, 10, 15, 30, 45, 60],
  wind: [5, 15, 30, 45, 60, 75, 90],
  hail: [5, 15, 30, 45, 60],
};

/** Tornado and wind have three intensity levels, hail has two. */
export const MAX_CIG: Record<Hazard, Cig> = { tornado: 3, wind: 3, hail: 2 };

type Row = readonly (Category | null)[];

/**
 * SPC's probability to category conversion tables. Each row lists the
 * category for no intensity area, CIG1, CIG2, CIG3. null means SPC does not
 * use that combination.
 */
export const CONVERSION: Record<Hazard, Readonly<Record<number, Row>>> = {
  tornado: {
    2: ['MRGL', 'MRGL', 'SLGT', null],
    5: ['SLGT', 'SLGT', 'ENH', null],
    10: ['SLGT', 'ENH', 'ENH', 'ENH'],
    15: ['ENH', 'ENH', 'MDT', 'MDT'],
    30: ['ENH', 'MDT', 'HIGH', 'HIGH'],
    45: ['ENH', 'MDT', 'HIGH', 'HIGH'],
    60: ['ENH', 'HIGH', 'HIGH', 'HIGH'],
  },
  wind: {
    5: ['MRGL', 'MRGL', 'SLGT', null],
    15: ['SLGT', 'SLGT', 'ENH', null],
    30: ['SLGT', 'ENH', 'ENH', null],
    45: ['ENH', 'ENH', 'MDT', 'HIGH'],
    60: ['ENH', 'MDT', 'HIGH', 'HIGH'],
    75: ['ENH', 'MDT', 'HIGH', 'HIGH'],
    90: ['ENH', 'MDT', 'HIGH', 'HIGH'],
  },
  hail: {
    5: ['MRGL', 'MRGL', 'SLGT'],
    15: ['SLGT', 'SLGT', 'ENH'],
    30: ['SLGT', 'ENH', 'ENH'],
    45: ['ENH', 'ENH', 'MDT'],
    60: ['ENH', 'MDT', 'MDT'],
  },
};

export type Conversion =
  /** Below the lowest line SPC draws for this hazard. */
  | { kind: 'below' }
  /** A combination SPC does not use. */
  | { kind: 'unused' }
  | { kind: 'category'; category: Category };

/** The category a single hazard forecast converts to. `probability` 0 means below the lowest line. */
export function convert(hazard: Hazard, probability: number, cig: Cig): Conversion {
  if (probability <= 0) return { kind: 'below' };
  const row = CONVERSION[hazard][probability];
  if (!row || cig > MAX_CIG[hazard]) return { kind: 'unused' };
  const category = row[cig];
  return category ? { kind: 'category', category } : { kind: 'unused' };
}

export const HAZARD_LABEL: Record<
  Hazard,
  { name: string; event: string; severe: string; significant: string }
> = {
  tornado: {
    name: 'Tornado',
    event: 'a tornado',
    severe: 'Any tornado',
    significant: 'EF2 or stronger',
  },
  wind: {
    name: 'Wind',
    event: 'damaging wind',
    severe: 'Gusts of 58 mph (50 kt) or more, or wind damage',
    significant: '75 mph (65 kt) or more',
  },
  hail: {
    name: 'Hail',
    event: 'large hail',
    severe: 'Hail 1 inch across or larger',
    significant: '2 inches or larger',
  },
};

/**
 * If a tornado happens, how strong is it likely to be? The share of
 * tornadoes rated EF2+ and EF3+ in SPC's 20 year sample, by intensity group.
 */
export const TORNADO_INTENSITY: readonly {
  cig: Cig;
  ef2plus: number;
  ef3plus: number;
  /** SPC writes some values with a tilde. */
  approx: { ef2plus: boolean; ef3plus: boolean };
}[] = [
  { cig: 0, ef2plus: 7, ef3plus: 1, approx: { ef2plus: false, ef3plus: true } },
  { cig: 1, ef2plus: 20, ef3plus: 6, approx: { ef2plus: false, ef3plus: false } },
  { cig: 2, ef2plus: 30, ef3plus: 12, approx: { ef2plus: false, ef3plus: false } },
  { cig: 3, ef2plus: 40, ef3plus: 19, approx: { ef2plus: true, ef3plus: false } },
];

/** Day 1 outlook issuance times, UTC. */
export const DAY1_ISSUANCES_UTC = ['0600Z', '1300Z', '1630Z', '2000Z', '0100Z'] as const;

/** Radius SPC uses for its probabilities, miles. */
export const RADIUS_MILES = 25;
/** Area of the circle the probability refers to: about 1,963 square miles. */
export const circleAreaSqMi = (radius = RADIUS_MILES) => Math.PI * radius * radius;

/** "15%" as a plain frequency: "about 1 day in 7". */
export function asFrequency(probability: number): string {
  const table: Record<number, string> = {
    2: '1 day in 50',
    5: '1 day in 20',
    10: '1 day in 10',
    15: 'about 1 day in 7',
    30: 'about 3 days in 10',
    45: 'about 9 days in 20',
    60: 'about 3 days in 5',
    75: 'about 3 days in 4',
    90: 'about 9 days in 10',
  };
  return table[probability] ?? `about ${probability} days in 100`;
}

/** The compact form for slider captions: "1 in 7". */
export const shortFrequency = (probability: number) =>
  asFrequency(probability)
    .replace('about ', '')
    .replace(/ days? in /, ' in ');

/** A small, fast, seedable random number generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One simulated day: does the event happen within 25 miles of the point? */
export const simulateDay = (probability: number, random: () => number) =>
  random() < probability / 100;

export function simulateDays(probability: number, days: number, seed: number): boolean[] {
  const random = rng(seed);
  return Array.from({ length: days }, () => simulateDay(probability, random));
}

function logChoose(n: number, k: number): number {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

/**
 * The range of hit counts you would see in about 90% of runs of `days` days
 * (binomial 5th to 95th percentile). Pure chance, nothing about the weather.
 */
export function likelyRange(probability: number, days: number): [number, number] {
  const p = probability / 100;
  if (p <= 0) return [0, 0];
  if (p >= 1) return [days, days];
  let cdf = 0;
  let lo = 0;
  let hi = days;
  let foundLo = false;
  for (let k = 0; k <= days; k++) {
    cdf += Math.exp(logChoose(days, k) + k * Math.log(p) + (days - k) * Math.log(1 - p));
    if (!foundLo && cdf >= 0.05) {
      lo = k;
      foundLo = true;
    }
    if (cdf >= 0.95) {
      hi = k;
      break;
    }
  }
  return [lo, hi];
}

export interface OutlookState {
  hazard: Hazard;
  /** Percent, one of PROBABILITY_LEVELS[hazard], or 0 for below the lowest line. */
  probability: number;
  cig: Cig;
}

export const DEFAULT_STATE: OutlookState = { hazard: 'tornado', probability: 15, cig: 0 };

/** A forecast that converts to each category, used when a category is picked or focused. */
const REPRESENTATIVE: Record<Hazard, Partial<Record<Category, [number, Cig]>>> = {
  tornado: {
    TSTM: [0, 0],
    MRGL: [2, 0],
    SLGT: [5, 0],
    ENH: [15, 0],
    MDT: [30, 1],
    HIGH: [30, 2],
  },
  wind: { TSTM: [0, 0], MRGL: [5, 0], SLGT: [15, 0], ENH: [45, 0], MDT: [60, 1], HIGH: [60, 2] },
  hail: { TSTM: [0, 0], MRGL: [5, 0], SLGT: [15, 0], ENH: [45, 0], MDT: [60, 1] },
};

/** Where a category can come from. Hail alone never reaches HIGH, so that falls back to tornado. */
export function representative(category: Category, hazard: Hazard): OutlookState {
  const own = REPRESENTATIVE[hazard][category];
  if (own) return { hazard, probability: own[0], cig: own[1] };
  const t = REPRESENTATIVE.tornado[category]!;
  return { hazard: 'tornado', probability: t[0], cig: t[1] };
}

/** Snap to the nearest level SPC draws for the hazard (0 stays below the lowest line). */
export function snapProbability(hazard: Hazard, probability: number): number {
  if (probability <= 0) return 0;
  const levels = PROBABILITY_LEVELS[hazard];
  let best = levels[0]!;
  for (const l of levels) if (Math.abs(l - probability) < Math.abs(best - probability)) best = l;
  return best;
}

/** Keep the intensity level inside what SPC uses for this hazard and probability. */
export function clampCig(hazard: Hazard, probability: number, cig: Cig): Cig {
  let c = Math.min(cig, MAX_CIG[hazard]) as Cig;
  if (probability <= 0) return 0;
  while (c > 0 && convert(hazard, probability, c).kind === 'unused') c = (c - 1) as Cig;
  return c;
}

const CATEGORY_WORDS: Record<string, Category> = {
  tstm: 'TSTM',
  general: 'TSTM',
  thunder: 'TSTM',
  thunderstorms: 'TSTM',
  mrgl: 'MRGL',
  marginal: 'MRGL',
  slgt: 'SLGT',
  slight: 'SLGT',
  enh: 'ENH',
  enhanced: 'ENH',
  mdt: 'MDT',
  mod: 'MDT',
  moderate: 'MDT',
  high: 'HIGH',
};

const HAZARD_WORDS: Record<string, Hazard> = {
  tornado: 'tornado',
  tornadoes: 'tornado',
  torn: 'tornado',
  tor: 'tornado',
  wind: 'wind',
  winds: 'wind',
  wnd: 'wind',
  hail: 'hail',
};

/** Typical probabilities when only an intensity level is given (every level is used at these). */
const CIG_DEFAULT_PROBABILITY: Record<Hazard, number> = { tornado: 15, wind: 45, hail: 30 };

/**
 * Read a focus value in any of the notations the app uses: 'ENH', 'moderate',
 * 'tornado:15', 'wind 30%', 'hail:0.15', '15', 'CIG2', 'tornado:30:CIG2', '<2'.
 */
export function parseFocus(focus: string | undefined): OutlookState {
  if (!focus) return DEFAULT_STATE;
  const text = focus
    .toLowerCase()
    .trim()
    .replace(/cig\s*[-_ ]?\s*([0-3])/g, 'cig$1');
  let hazard: Hazard | undefined;
  let category: Category | undefined;
  let cig: Cig | undefined;
  let probability: number | undefined;
  if (/^(<|less|below)/.test(text)) probability = 0;
  for (const token of text.split(/[\s,;:+/|_=-]+/).filter(Boolean)) {
    const word = token.replace(/[^a-z0-9.%<]/g, '');
    if (HAZARD_WORDS[word]) hazard = HAZARD_WORDS[word];
    else if (CATEGORY_WORDS[word]) category = CATEGORY_WORDS[word];
    else if (/^cig[0-3]$/.test(word)) cig = Number(word.slice(3)) as Cig;
    else if (/^<?\d*\.?\d+%?$/.test(word) && probability === undefined) {
      if (word.startsWith('<')) probability = 0;
      else {
        const n = parseFloat(word.replace('%', ''));
        probability = n > 0 && n < 1 && word.includes('.') ? n * 100 : n;
      }
    }
  }
  const h = hazard ?? 'tornado';
  if (probability === undefined && cig === undefined) {
    return category ? representative(category, h) : { ...DEFAULT_STATE, hazard: h };
  }
  const p =
    probability === undefined ? CIG_DEFAULT_PROBABILITY[h] : snapProbability(h, probability);
  return { hazard: h, probability: p, cig: clampCig(h, p, cig ?? 0) };
}
