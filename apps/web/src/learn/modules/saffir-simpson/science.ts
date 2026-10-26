/**
 * Saffir-Simpson Hurricane Wind Scale facts used by the hurricane explainer.
 *
 * Wind ranges and damage text: NOAA National Hurricane Center,
 * "Saffir-Simpson Hurricane Wind Scale" (nhc.noaa.gov/aboutsshws.php).
 * Tropical depression and tropical storm thresholds: NHC glossary. All speeds
 * are maximum sustained surface winds, the U.S. 1 minute average at 10 m.
 * The scale is based only on wind. It does not include storm surge, rainfall
 * flooding, or tornadoes.
 *
 * Deaths by cause: Rappaport (2014), "Fatalities in the United States from
 * Atlantic tropical cyclones: new data and interpretation", Bulletin of the
 * American Meteorological Society 95, 341 to 346. U.S. direct deaths, 1963 to
 * 2012, as presented by NHC (Rappaport, 2019 WMO workshop).
 * Update through 2024: Muller and others (2026), npj Natural Hazards.
 */

export type StormClass = 'TD' | 'TS' | '1' | '2' | '3' | '4' | '5';

export interface StormLevel {
  id: StormClass;
  /** 0 tropical depression, 1 tropical storm, 2 to 6 for Categories 1 to 5. */
  index: number;
  /** Short label for the scale: TD, TS, Cat 1. */
  short: string;
  name: string;
  mphMin: number | null;
  /** null for Category 5 (157 mph or higher). */
  mphMax: number | null;
  ktMin: number | null;
  ktMax: number | null;
  kmhMin: number | null;
  kmhMax: number | null;
  /** NHC's headline for the category, or a plain note for weaker storms. */
  headline: string;
  /** NHC's wind damage description, in its own words. */
  damage: readonly string[];
  major: boolean;
  /** A wind speed in the middle of the range, mph, used to drive the animation. */
  sceneMph: number;
}

export const STORM_LEVELS: readonly StormLevel[] = [
  {
    id: 'TD',
    index: 0,
    short: 'TD',
    name: 'Tropical depression',
    mphMin: null,
    mphMax: 38,
    ktMin: null,
    ktMax: 33,
    kmhMin: null,
    kmhMax: 62,
    headline: 'Not on the hurricane scale yet',
    damage: [
      'An organized tropical system with sustained winds of 38 mph or less.',
      'The wind is not the main danger at this stage, but heavy rain can still cause deadly flooding.',
    ],
    major: false,
    sceneMph: 30,
  },
  {
    id: 'TS',
    index: 1,
    short: 'TS',
    name: 'Tropical storm',
    mphMin: 39,
    mphMax: 73,
    ktMin: 34,
    ktMax: 63,
    kmhMin: 63,
    kmhMax: 118,
    headline: 'Named, but below hurricane strength',
    damage: [
      'Sustained winds of 39 to 73 mph. At this strength a storm is typically given a name.',
      'Tropical storms sit below the hurricane scale, but their rain and surge can still be deadly.',
    ],
    major: false,
    sceneMph: 56,
  },
  {
    id: '1',
    index: 2,
    short: 'Cat 1',
    name: 'Category 1 hurricane',
    mphMin: 74,
    mphMax: 95,
    ktMin: 64,
    ktMax: 82,
    kmhMin: 119,
    kmhMax: 153,
    headline: 'Very dangerous winds will produce some damage',
    damage: [
      'Well-constructed frame homes could have damage to roof, shingles, vinyl siding and gutters.',
      'Large branches of trees will snap and shallowly rooted trees may be toppled.',
      'Extensive damage to power lines and poles likely will result in power outages that could last a few to several days.',
    ],
    major: false,
    sceneMph: 85,
  },
  {
    id: '2',
    index: 3,
    short: 'Cat 2',
    name: 'Category 2 hurricane',
    mphMin: 96,
    mphMax: 110,
    ktMin: 83,
    ktMax: 95,
    kmhMin: 154,
    kmhMax: 177,
    headline: 'Extremely dangerous winds will cause extensive damage',
    damage: [
      'Well-constructed frame homes could sustain major roof and siding damage.',
      'Many shallowly rooted trees will be snapped or uprooted and block numerous roads.',
      'Near-total power loss is expected with outages that could last from several days to weeks.',
    ],
    major: false,
    sceneMph: 103,
  },
  {
    id: '3',
    index: 4,
    short: 'Cat 3',
    name: 'Category 3 hurricane',
    mphMin: 111,
    mphMax: 129,
    ktMin: 96,
    ktMax: 112,
    kmhMin: 178,
    kmhMax: 208,
    headline: 'Devastating damage will occur',
    damage: [
      'Well-built framed homes may incur major damage or removal of roof decking and gable ends.',
      'Many trees will be snapped or uprooted, blocking numerous roads.',
      'Electricity and water will be unavailable for several days to weeks after the storm passes.',
    ],
    major: true,
    sceneMph: 120,
  },
  {
    id: '4',
    index: 5,
    short: 'Cat 4',
    name: 'Category 4 hurricane',
    mphMin: 130,
    mphMax: 156,
    ktMin: 113,
    ktMax: 136,
    kmhMin: 209,
    kmhMax: 251,
    headline: 'Catastrophic damage will occur',
    damage: [
      'Well-built framed homes can sustain severe damage with loss of most of the roof structure and/or some exterior walls.',
      'Most trees will be snapped or uprooted and power poles downed. Fallen trees and power poles will isolate residential areas.',
      'Power outages will last weeks to possibly months. Most of the area will be uninhabitable for weeks or months.',
    ],
    major: true,
    sceneMph: 143,
  },
  {
    id: '5',
    index: 6,
    short: 'Cat 5',
    name: 'Category 5 hurricane',
    mphMin: 157,
    mphMax: null,
    ktMin: 137,
    ktMax: null,
    kmhMin: 252,
    kmhMax: null,
    headline: 'Catastrophic damage will occur',
    damage: [
      'A high percentage of framed homes will be destroyed, with total roof failure and wall collapse.',
      'Fallen trees and power poles will isolate residential areas.',
      'Power outages will last for weeks to possibly months. Most of the area will be uninhabitable for weeks or months.',
    ],
    major: true,
    sceneMph: 168,
  },
];

/**
 * Cyan ordinal ramp, TD to Category 5: one hue, monotone lightness, every step
 * visible on the dark surface (3.1:1 at the low end).
 */
export const STORM_COLORS = [
  '#3f6c71',
  '#478188',
  '#4f979f',
  '#56aeb8',
  '#5ec5d0',
  '#65ddea',
  '#82f2ff',
] as const;

const MAJOR_FROM_MPH = 111;

/** The storm class for a maximum sustained wind in mph. */
export function levelForWind(mph: number): StormLevel {
  for (let i = STORM_LEVELS.length - 1; i >= 0; i--) {
    const l = STORM_LEVELS[i]!;
    if (l.mphMin == null || mph >= l.mphMin) return l;
  }
  return STORM_LEVELS[0]!;
}

/** The storm class for a maximum sustained wind in knots, the unit NHC forecasts in. */
export function levelForKnots(kt: number): StormLevel {
  for (let i = STORM_LEVELS.length - 1; i >= 0; i--) {
    const l = STORM_LEVELS[i]!;
    if (l.ktMin == null || kt >= l.ktMin) return l;
  }
  return STORM_LEVELS[0]!;
}

export const isMajor = (mph: number) => mph >= MAJOR_FROM_MPH;

/** Reads a focus value: '1' to '5', 'TS', 'TD', 'Cat 3', 'H4', 'category 2'. */
export function levelFor(focus: string | undefined): StormLevel {
  const f = focus
    ?.trim()
    .toUpperCase()
    .replace(/^(CATEGORY|CAT|C|H)\s*/, '');
  return STORM_LEVELS.find((l) => l.id === f) ?? STORM_LEVELS[4]!;
}

export function windRange(l: StormLevel, unit: 'mph' | 'kt' | 'kmh' = 'mph'): string {
  const [lo, hi] =
    unit === 'mph'
      ? [l.mphMin, l.mphMax]
      : unit === 'kt'
        ? [l.ktMin, l.ktMax]
        : [l.kmhMin, l.kmhMax];
  if (lo == null) return `up to ${hi}`;
  if (hi == null) return `${lo}+`;
  return `${lo} to ${hi}`;
}

/** U.S. direct deaths from Atlantic tropical cyclones by cause, 1963 to 2012 (Rappaport 2014). */
export const DEATHS_BY_CAUSE = [
  { id: 'surge', label: 'Storm surge', share: 49, water: true },
  { id: 'rain', label: 'Rain flooding', share: 27, water: true },
  { id: 'wind', label: 'Wind', share: 8, water: false },
  { id: 'surf', label: 'Surf and rip currents', share: 6, water: true },
  { id: 'offshore', label: 'Offshore, at sea', share: 6, water: true },
  { id: 'tornado', label: 'Tornadoes', share: 3, water: false },
  { id: 'other', label: 'Other', share: 1, water: false },
] as const;

export const DEATHS_PERIOD = '1963 to 2012';

/** Share of those deaths caused by water: surge, rain, surf, and offshore. */
export const waterShare = () =>
  DEATHS_BY_CAUSE.filter((c) => c.water).reduce((a, c) => a + c.share, 0);

/** The 2026 update, 1963 to 2024: freshwater flooding now leads. */
export const UPDATE_2024 = { freshwater: 36, surge: 33 } as const;

/**
 * Simplified wind damage states for the coastal scene, by storm index.
 * Each object's state never decreases as the wind gets stronger. Based on the
 * NHC damage descriptions above. Storm surge is a separate control.
 */
export interface CoastDamage {
  /** 0 intact, 1 shingles, siding, and gutter damage, 2 major roof and siding damage, 3 roof decking and gable end removed, 4 most of the roof structure and a wall gone, 5 roof failure and wall collapse. */
  house: 0 | 1 | 2 | 3 | 4 | 5;
  /** 0 intact, 1 large branch snapped, 2 uprooted. */
  tree: 0 | 1 | 2;
  /** How many of the three palms are snapped. */
  palms: 0 | 1 | 2 | 3;
  /** 0 intact, 1 one line down, 2 all lines down. */
  lines: 0 | 1 | 2;
  /** 0 standing, 1 downed. */
  pole: 0 | 1;
  /** Power out in the house. */
  outage: boolean;
}

const DAMAGE: readonly CoastDamage[] = [
  { house: 0, tree: 0, palms: 0, lines: 0, pole: 0, outage: false },
  { house: 0, tree: 0, palms: 0, lines: 0, pole: 0, outage: false },
  { house: 1, tree: 1, palms: 0, lines: 1, pole: 0, outage: true },
  { house: 2, tree: 2, palms: 0, lines: 2, pole: 0, outage: true },
  { house: 3, tree: 2, palms: 1, lines: 2, pole: 0, outage: true },
  { house: 4, tree: 2, palms: 2, lines: 2, pole: 1, outage: true },
  { house: 5, tree: 2, palms: 3, lines: 2, pole: 1, outage: true },
];

export const damageFor = (index: number): CoastDamage =>
  DAMAGE[Math.max(0, Math.min(DAMAGE.length - 1, index))]!;

/** Storm surge control, feet of water above normally dry ground. */
export const SURGE_MAX_FT = 15;

/**
 * What a given depth of surge means for the house in the scene, a one story
 * home on a slab. NHC's Potential Storm Surge Flooding Map shades water above
 * ground in bands: more than 1, 3, 6, and 9 feet.
 */
export function surgeNote(ft: number): { title: string; body: string } {
  if (ft <= 0)
    return {
      title: 'No surge',
      body: 'Drag the surge up. It is a separate dial because the category alone cannot tell you how high the water will rise.',
    };
  if (ft < 3)
    return {
      title: 'Moving water around the house',
      body: 'Even this much moving water can knock people off their feet and float cars. Waves ride on top of the surge.',
    };
  if (ft < 6)
    return {
      title: 'Water inside the house',
      body: 'Water weighs about 1,700 pounds per cubic yard. Pounded by waves, it can demolish buildings not built to withstand it.',
    };
  if (ft < 9)
    return {
      title: 'Most of the first floor under water',
      body: 'Above the windows of a one story home. This is why NHC urges people to evacuate from areas vulnerable to storm surge.',
    };
  if (ft < 14)
    return {
      title: 'Up to the roof of a one story home',
      body: 'The walls are under water and waves batter the roof. There is no safe room in a house this deep in the surge.',
    };
  return {
    title: 'Over the roof',
    body: 'Storm tides can reach 20 feet or more in some places. Only leaving before the water arrives keeps people safe.',
  };
}
