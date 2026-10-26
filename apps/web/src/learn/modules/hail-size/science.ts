/**
 * Hail size facts used by the hail size explainer.
 *
 * Sizes: NWS Instruction 10-1605 (Storm Data Preparation), Table A3, Hail
 * Conversion Table. The NWS notes the comparisons "may not be accurate, but
 * may be used for estimates".
 * Severe criterion: 1 inch, nationwide since January 5, 2010 (NWS).
 * Significant severe: 2 inches or larger (NOAA SPC).
 * Fall speeds: NSSL Severe Weather 101, Hail. Ranges, with much uncertainty.
 * Record: NOAA National Climate Extremes Committee, Vivian, South Dakota, 2010.
 */

export type HailId =
  | 'pea'
  | 'marble'
  | 'penny'
  | 'nickel'
  | 'quarter'
  | 'half-dollar'
  | 'ping-pong'
  | 'golf-ball'
  | 'lime'
  | 'tennis-ball'
  | 'baseball'
  | 'apple'
  | 'softball'
  | 'grapefruit'
  | 'cd'
  | 'record';

export interface HailSize {
  id: HailId;
  /** The everyday object, as the NWS chart names it. */
  name: string;
  /** Diameter in inches (the low end when the chart gives a range). */
  inches: number;
  /** High end, when the chart gives a range. */
  inchesMax?: number;
  /** Short label for the slider, with unicode fractions. */
  label: string;
  /** Words people use for it, normalized (lowercase, single spaces). */
  aliases: readonly string[];
  /** One or two plain sentences shown with this size. */
  note: string;
}

export const HAIL_SIZES: readonly HailSize[] = [
  {
    id: 'pea',
    name: 'Pea',
    inches: 0.25,
    inchesMax: 0.375,
    label: '¼',
    aliases: ['pea', 'peas'],
    note: 'The smallest size on the NWS chart, from ¼ to ⅜ inch. Hail this small is not severe, but it can pile up.',
  },
  {
    id: 'marble',
    name: 'Small marble',
    inches: 0.5,
    label: '½',
    aliases: ['marble', 'small marble'],
    note: 'Marbles come in many sizes, so the NWS recommends not saying "marble size". A small marble is about ½ inch.',
  },
  {
    id: 'penny',
    name: 'Penny',
    inches: 0.75,
    label: '¾',
    aliases: ['penny', 'dime'],
    note: 'Until 2010 this was the line for severe hail. Older reports may say "dime size" for ¾ inch, but a dime is only 11/16 inch, a bit smaller than a penny.',
  },
  {
    id: 'nickel',
    name: 'Nickel',
    inches: 0.88,
    label: '⅞',
    aliases: ['nickel'],
    note: 'Just under the 1 inch line, so a storm dropping only this size is not counted as severe.',
  },
  {
    id: 'quarter',
    name: 'Quarter',
    inches: 1,
    label: '1',
    aliases: ['quarter'],
    note: 'The severe line. Since January 5, 2010, the NWS issues severe thunderstorm warnings for hail 1 inch or larger.',
  },
  {
    id: 'half-dollar',
    name: 'Half dollar',
    inches: 1.25,
    label: '1¼',
    aliases: ['half dollar', 'half'],
    note: 'Severe hail, a quarter inch past the line.',
  },
  {
    id: 'ping-pong',
    name: 'Ping pong ball',
    inches: 1.5,
    label: '1½',
    aliases: ['ping pong', 'ping pong ball', 'pingpong', 'table tennis', 'walnut'],
    note: 'The NWS chart pairs a ping pong ball with a walnut, both about 1½ inches.',
  },
  {
    id: 'golf-ball',
    name: 'Golf ball',
    inches: 1.75,
    label: '1¾',
    aliases: ['golf ball', 'golfball', 'golf'],
    note: 'NSSL describes hail from 1 to 1¾ inches as what you would typically see in a severe thunderstorm.',
  },
  {
    id: 'lime',
    name: 'Lime',
    inches: 2,
    label: '2',
    aliases: ['lime'],
    note: 'At 2 inches, the Storm Prediction Center counts hail as significant severe.',
  },
  {
    id: 'tennis-ball',
    name: 'Tennis ball',
    inches: 2.5,
    label: '2½',
    aliases: ['tennis ball', 'tennis'],
    note: 'NSSL links hail from 2 to 4 inches with the strongest supercells.',
  },
  {
    id: 'baseball',
    name: 'Baseball',
    inches: 2.75,
    label: '2¾',
    aliases: ['baseball'],
    note: 'Stones from 2 to 4 inches are expected to fall at roughly 44 to 72 mph.',
  },
  {
    id: 'apple',
    name: 'Large apple',
    inches: 3,
    label: '3',
    aliases: ['apple', 'large apple'],
    note: 'Apples vary a lot, so the NWS asks for care with comparisons like this one.',
  },
  {
    id: 'softball',
    name: 'Softball',
    inches: 4,
    label: '4',
    aliases: ['softball'],
    note: 'The NWS notes that softballs range from 3.50 to 5.09 inches, so "softball size" is only an estimate.',
  },
  {
    id: 'grapefruit',
    name: 'Grapefruit',
    inches: 4.5,
    label: '4½',
    aliases: ['grapefruit'],
    note: 'Past 4 inches, NSSL says a hailstone can fall at over 100 mph.',
  },
  {
    id: 'cd',
    name: 'CD or DVD',
    inches: 4.75,
    inchesMax: 5,
    label: '4¾',
    aliases: ['cd', 'dvd', 'cd dvd', 'cd or dvd', 'computer cd', 'compact disc', 'disc'],
    note: 'The NWS chart puts a computer CD or DVD at 4¾ to 5 inches across.',
  },
  {
    id: 'record',
    name: 'US record',
    inches: 8,
    label: '8',
    aliases: ['record', 'us record', 'vivian', 'vivian sd', 'vivian south dakota', 'largest'],
    note: 'The largest and heaviest hailstone on record in the US: 8.0 inches across, found in Vivian, South Dakota, after a storm on July 23, 2010.',
  },
];

export const INCH_TO_CM = 2.54;
export const MPH_TO_KMH = 1.609344;

/** NWS: "the minimum size of hail qualifying as severe is 1 inch diameter". */
export const SEVERE_MIN_INCHES = 1;
/** NWS warnings moved from ¾ inch to 1 inch on this date. */
export const SEVERE_SINCE = 'January 5, 2010';
export const OLD_SEVERE_INCHES = 0.75;
/** SPC significant severe hail: 2 inches or larger. */
export const SIGNIFICANT_MIN_INCHES = 2;

export type Severity = 'not-severe' | 'severe' | 'significant';

export function severityFor(inches: number): Severity {
  if (inches >= SIGNIFICANT_MIN_INCHES) return 'significant';
  if (inches >= SEVERE_MIN_INCHES) return 'severe';
  return 'not-severe';
}

export const SEVERITY_LABEL: Record<Severity, string> = {
  'not-severe': 'Not severe',
  severe: 'Severe',
  significant: 'Significant severe',
};

/**
 * NSSL fall speed estimates. `overMph` marks the open ended "over 100 mph"
 * statement for stones larger than 4 inches.
 */
export interface FallBand {
  lo: number | null;
  hi: number | null;
  overMph?: number;
  /** Size range the estimate covers, as NSSL states it. */
  sizes: string;
}

export const FALL_BANDS = {
  small: { lo: 9, hi: 25, sizes: 'under 1 inch' },
  typical: { lo: 25, hi: 40, sizes: '1 to 1¾ inches' },
  large: { lo: 44, hi: 72, sizes: '2 to 4 inches' },
  giant: { lo: null, hi: null, overMph: 100, sizes: 'over 4 inches' },
} as const satisfies Record<string, FallBand>;

/** NSSL gives no range between 1¾ and 2 inches, so that gap returns null. */
export function fallBandFor(inches: number): FallBand | null {
  if (inches < 1) return FALL_BANDS.small;
  if (inches <= 1.75) return FALL_BANDS.typical;
  if (inches < 2) return null;
  if (inches <= 4) return FALL_BANDS.large;
  return FALL_BANDS.giant;
}

export function fallSpeedText(band: FallBand, unit: 'mph' | 'kmh' = 'mph'): string {
  const k = unit === 'mph' ? 1 : MPH_TO_KMH;
  if (band.overMph != null) return `over ${Math.round(band.overMph * k)}`;
  return `${Math.round((band.lo ?? 0) * k)} to ${Math.round((band.hi ?? 0) * k)}`;
}

/**
 * A single speed for the animation only: the middle of the NSSL range, or the
 * stated 100 mph floor for the largest stones.
 */
export function animationMph(band: FallBand): number {
  if (band.overMph != null) return band.overMph;
  return ((band.lo ?? 0) + (band.hi ?? 0)) / 2;
}

/** Inches as the NWS chart writes them: two decimals, three when needed (0.375). */
const fmtIn = (n: number) =>
  Number.isInteger(Math.round(n * 1000) / 10) ? n.toFixed(2) : n.toFixed(3);

/** "1.75", "0.25 to 0.375" (inches) or "4.4", "0.6 to 1.0" (cm). */
export function formatSize(size: HailSize, unit: 'in' | 'cm' = 'in'): string {
  const one = (n: number) => (unit === 'in' ? fmtIn(n) : (n * INCH_TO_CM).toFixed(1));
  if (size.inchesMax == null) return one(size.inches);
  return `${one(size.inches)} to ${one(size.inchesMax)}`;
}

/** The US record hailstone (NOAA, July 30, 2010; NWS Aberdeen). */
export const RECORD = {
  place: 'Vivian, South Dakota',
  date: 'July 23, 2010',
  finder: 'Les Scott',
  diameterIn: 8.0,
  weightLb: 1.9375,
  /** NOAA release; the NWS Aberdeen page gives 18.625. */
  circumferenceIn: 18.62,
  previous: {
    diameter: { inches: 7.0, place: 'Aurora, Nebraska', date: 'June 22, 2003' },
    weight: { pounds: 1.67, place: 'Coffeyville, Kansas', date: 'September 3, 1970' },
    /** Aurora keeps the circumference record. */
    circumferenceIn: 18.75,
  },
} as const;

/** Pounds as "1 pound, 15 ounces". */
export function poundsAndOunces(pounds: number): { pounds: number; ounces: number } {
  const whole = Math.floor(pounds);
  return { pounds: whole, ounces: Math.round((pounds - whole) * 16) };
}

/** Ice blue ordinal ramp, one per size (single hue, monotone lightness). */
export const HAIL_RAMP = [
  '#268bb6',
  '#3792bc',
  '#4499c1',
  '#51a0c6',
  '#5da6cb',
  '#68add1',
  '#74b4d6',
  '#7fbbdb',
  '#8ac2e0',
  '#94c9e6',
  '#9fd0eb',
  '#aad7f0',
  '#b5dff5',
  '#bfe6fb',
  '#cbedff',
  '#ddf2fe',
] as const;

/**
 * The same ramp for light surfaces, running light to dark like the severity
 * tokens do in the light theme. The scene keeps its dark palette and HAIL_RAMP.
 */
export const HAIL_RAMP_LIGHT = [
  '#71bae9',
  '#69b2e1',
  '#61aad8',
  '#59a2d0',
  '#519ac8',
  '#4993c0',
  '#418bb7',
  '#3883af',
  '#307ba7',
  '#27749f',
  '#1d6c97',
  '#12658f',
  '#035e88',
  '#04567d',
  '#044f73',
  '#004869',
] as const;

/** Position from 0 to 1 on a log scale from the smallest size to the record. */
export function sizeT(inches: number): number {
  const lo = HAIL_SIZES[0]!.inches;
  const hi = HAIL_SIZES[HAIL_SIZES.length - 1]!.inches;
  const t = Math.log(inches / lo) / Math.log(hi / lo);
  return Math.max(0, Math.min(1, t));
}

const DEFAULT_ID: HailId = 'golf-ball';

/** Small deterministic random generator (mulberry32), for repeatable shapes. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hailById = (id: HailId): HailSize =>
  HAIL_SIZES.find((s) => s.id === id) ?? HAIL_SIZES[7]!;

const FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

/** Reads "1.75", "1.75in", '2"', "3/4", "1 3/4", "1¾", "4.4 cm", "44 mm". Returns inches. */
export function parseInches(text: string): number | null {
  let s = text.trim().toLowerCase().replace(/[”″]/g, '"');
  s = s.replace(/(\d*)\s*([¼½¾⅛⅜⅝⅞])/g, (_, whole: string, f: string) =>
    String((whole ? Number(whole) : 0) + (FRACTIONS[f] ?? 0)),
  );
  const unit = /\s*(inches|inch|in|"|cm|mm)?\.?$/;
  const m = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)/) ?? null;
  let value: number;
  let rest: string;
  if (m) {
    const den = Number(m[3]);
    if (!den) return null;
    value = (m[1] ? Number(m[1]) : 0) + Number(m[2]) / den;
    rest = s.slice(m[0].length);
  } else {
    const d = s.match(/^(\d*\.?\d+)/);
    if (!d) return null;
    value = Number(d[1]);
    rest = s.slice(d[0].length);
  }
  const u = rest.match(unit);
  if (!u || u[0].length !== rest.length) return null;
  const which = u[1];
  if (which === 'cm') value /= INCH_TO_CM;
  if (which === 'mm') value /= INCH_TO_CM * 10;
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** The chart entry closest to a diameter. A size inside a range counts as an exact match. */
export function nearestSize(inches: number): HailSize {
  let best = HAIL_SIZES[0]!;
  let bestDistance = Infinity;
  for (const s of HAIL_SIZES) {
    const hi = s.inchesMax ?? s.inches;
    const distance = Math.max(0, s.inches - inches, inches - hi);
    if (distance < bestDistance) {
      best = s;
      bestDistance = distance;
    }
  }
  return best;
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[-_/.,]/g, ' ')
    .replace(/\b(size|sized|hail|hailstone|hailstones|stone)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Focus values: a size ("1.75", '2"', "3/4", "4.4 cm") or a name ("golf ball", "quarter", "record"). */
export function sizeFor(focus: string | undefined): HailSize {
  if (!focus) return hailById(DEFAULT_ID);
  const inches = parseInches(focus);
  if (inches != null) return nearestSize(inches);
  const key = normalize(focus);
  const named = HAIL_SIZES.find((s) => s.id === key.replace(/ /g, '-') || s.aliases.includes(key));
  return named ?? hailById(DEFAULT_ID);
}
