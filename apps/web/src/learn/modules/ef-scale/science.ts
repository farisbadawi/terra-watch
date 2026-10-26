/**
 * Enhanced Fujita scale facts used by the EF scale explainer.
 *
 * Wind ranges: NOAA SPC operational EF scale (3 second gusts, mph). They are
 * estimates inferred from damage, not measurements.
 * Frequency and deaths: computed from the SPC Severe Weather Database
 * (1950-2025_actual_tornadoes.csv), US tornadoes 2007 to 2025 with a known
 * rating (22,616 tornadoes). 2007 is when the EF scale replaced the F scale.
 */

export type EfRating = 'EF0' | 'EF1' | 'EF2' | 'EF3' | 'EF4' | 'EF5';

export interface EfLevel {
  rating: EfRating;
  index: number;
  mphMin: number;
  /** null for EF5 (over 200 mph). */
  mphMax: number | null;
  title: string;
  summary: string;
  /** Tornadoes with this rating, 2007 to 2025. */
  count: number;
  /** Share of rated tornadoes, percent. */
  share: number;
  /** Share of tornado deaths, percent. */
  deathShare: number;
  strength: 'weak' | 'strong' | 'violent';
  example: string | null;
}

export const EF_LEVELS: readonly EfLevel[] = [
  {
    rating: 'EF0',
    index: 0,
    mphMin: 65,
    mphMax: 85,
    title: 'Light damage',
    summary: 'Shingles and gutters peel off, branches snap, and shallow rooted trees tip over.',
    count: 11568,
    share: 51.15,
    deathShare: 0.2,
    strength: 'weak',
    example: null,
  },
  {
    rating: 'EF1',
    index: 1,
    mphMin: 86,
    mphMax: 110,
    title: 'Moderate damage',
    summary:
      'Roof coverings are stripped, windows and doors blow in, and mobile homes are pushed over.',
    count: 8306,
    share: 36.73,
    deathShare: 3.6,
    strength: 'weak',
    example: null,
  },
  {
    rating: 'EF2',
    index: 2,
    mphMin: 111,
    mphMax: 135,
    title: 'Considerable damage',
    summary:
      'Roofs are torn off well built houses, mobile homes are destroyed, big trees snap, and cars are lifted off the ground.',
    count: 2108,
    share: 9.32,
    deathShare: 12.3,
    strength: 'strong',
    example: null,
  },
  {
    rating: 'EF3',
    index: 3,
    mphMin: 136,
    mphMax: 165,
    title: 'Severe damage',
    summary:
      'Entire stories of well built houses are destroyed, trees are stripped of bark, and heavy cars are thrown.',
    count: 526,
    share: 2.33,
    deathShare: 28.7,
    strength: 'strong',
    example:
      'Nashville, Tennessee, March 3, 2020: an EF3 on a 60 mile path that injured 220 people.',
  },
  {
    rating: 'EF4',
    index: 4,
    mphMin: 166,
    mphMax: 200,
    title: 'Devastating damage',
    summary:
      'Well built houses are leveled to piles of debris, and cars are thrown long distances.',
    count: 98,
    share: 0.43,
    deathShare: 33.5,
    strength: 'violent',
    example: 'Rolling Fork, Mississippi, March 24, 2023: an EF4 that tracked 59 miles.',
  },
  {
    rating: 'EF5',
    index: 5,
    mphMin: 201,
    mphMax: null,
    title: 'Incredible damage',
    summary:
      'Strong frame houses are swept clean off their foundations and car sized objects fly more than 100 meters.',
    count: 10,
    share: 0.04,
    deathShare: 21.8,
    strength: 'violent',
    example:
      'Moore, Oklahoma, May 20, 2013: an EF5 up to 1,900 yards wide. Only 10 EF5s were rated from 2007 to 2025.',
  },
];

/** Violet ordinal ramp for EF0 to EF5 (validated: one hue, monotone lightness, visible steps). */
export const EF_COLORS = [
  '#635775',
  '#7f66a5',
  '#9c71d5',
  '#b782fd',
  '#c8a4fe',
  '#dac5fd',
] as const;

export const RATED_TORNADOES_2007_2025 = 22616;
export const YEARS_COUNTED = 19;

export const MPH_TO_KMH = 1.609344;

export const levelFor = (rating: string | undefined): EfLevel => {
  const normalized = rating?.toUpperCase().replace(/^F(?=\d)/, 'EF');
  return EF_LEVELS.find((l) => l.rating === normalized) ?? EF_LEVELS[3]!;
};

export function windRange(level: EfLevel, unit: 'mph' | 'kmh' = 'mph'): string {
  const k = unit === 'mph' ? 1 : MPH_TO_KMH;
  const lo = Math.round(level.mphMin * k);
  if (level.mphMax == null) return `over ${Math.round(200 * k)}`;
  return `${lo} to ${Math.round(level.mphMax * k)}`;
}

/** EF4 and EF5 together: about 0.47% of tornadoes, about 55% of deaths. */
export function violentShares() {
  const violent = EF_LEVELS.filter((l) => l.strength === 'violent');
  return {
    share: violent.reduce((a, l) => a + l.share, 0),
    deathShare: violent.reduce((a, l) => a + l.deathShare, 0),
  };
}

/**
 * Simplified damage states for the scene, one per "damage indicator" object.
 * Higher numbers are worse; each object's state never decreases as the
 * rating increases. Based on the damage descriptions above.
 */
export interface DamageState {
  /** 0 intact, 1 shingles lost, 2 roof covering stripped and windows out, 3 roof gone, 4 walls gone, 5 leveled, 6 swept clean. */
  house: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** 0 intact, 1 skirting loose, 2 overturned, 3 destroyed. */
  mobileHome: 0 | 1 | 2 | 3;
  /** 0 intact, 1 small branches gone, 2 large limbs gone, 3 snapped, 4 debarked stump. */
  tree: 0 | 1 | 2 | 3 | 4;
  /** 0 parked, 1 pushed, 2 lifted and moved, 3 rolled, 4 thrown away. */
  car: 0 | 1 | 2 | 3 | 4;
  /** 0 standing, 1 leaning, 2 snapped. */
  pole: 0 | 1 | 2;
}

export const INTACT: DamageState = { house: 0, mobileHome: 0, tree: 0, car: 0, pole: 0 };

const DAMAGE: readonly DamageState[] = [
  { house: 1, mobileHome: 1, tree: 1, car: 0, pole: 0 },
  { house: 2, mobileHome: 2, tree: 2, car: 1, pole: 1 },
  { house: 3, mobileHome: 3, tree: 3, car: 2, pole: 2 },
  { house: 4, mobileHome: 3, tree: 4, car: 3, pole: 2 },
  { house: 5, mobileHome: 3, tree: 4, car: 4, pole: 2 },
  { house: 6, mobileHome: 3, tree: 4, car: 4, pole: 2 },
];

export const damageFor = (index: number): DamageState =>
  DAMAGE[Math.max(0, Math.min(5, index))] ?? INTACT;

/** What a surveyor would note on each object, at a given damage state. */
export const SURVEY_NOTES = {
  house: [
    'Intact.',
    'Some shingles and gutters gone.',
    'Roof covering stripped, windows and door blown in.',
    'Entire roof structure torn off.',
    'Most walls collapsed, a few interior walls standing.',
    'Leveled to a pile of debris.',
    'Swept clean off the foundation.',
  ],
  mobileHome: [
    'Intact.',
    'Skirting torn loose.',
    'Overturned off its blocks.',
    'Destroyed, debris scattered.',
  ],
  tree: [
    'Intact.',
    'Small branches broken.',
    'Large limbs broken off.',
    'Trunk snapped.',
    'Debarked stump.',
  ],
  car: [
    'Parked.',
    'Pushed a few feet.',
    'Lifted and moved.',
    'Rolled over.',
    'Thrown out of sight.',
  ],
  pole: ['Standing.', 'Leaning.', 'Snapped.'],
} as const;
