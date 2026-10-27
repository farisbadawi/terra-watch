/**
 * Read radar like a meteorologist: the facts and small physics behind the
 * module. Everything a reader sees as a number traces back to one of these
 * NOAA and NWS pages (checked October 2026):
 *
 * - NOAA JetStream, Radar images: Reflectivity (noaa.gov/jetstream/reflectivity):
 *   the dBZ bands, the hourly rain rate table, "a hook echo is a good indication
 *   that a storm has obtained rotation", tornadoes "located at the tip of the
 *   hook", bow echoes "can be an indication of damaging winds".
 * - NOAA JetStream, Radar images: Velocity (noaa.gov/jetstream/velocity):
 *   green toward the radar (negative), red away (positive), only the motion
 *   toward or away is measured, zero where the wind crosses the beam, a strong
 *   inbound/outbound couplet "indicates very strong rotation".
 * - NOAA JetStream, Dual polarization (noaa.gov/jetstream/dual-polarization):
 *   CC runs 0 to 1; low below 0.80 (birds, bugs, buildings, smoke), moderate
 *   0.80 to 0.97 (hail, mixtures), high above 0.97 (all rain or all snow); a
 *   debris signature is a CC drop co-located with a strong couplet, it confirms
 *   but does not predict, and it only shows if debris is lofted into the beam.
 * - NOAA JetStream, Radar beams and How radar works: the beam spreads about
 *   1,000 ft every 10 miles, is nearly 2 miles wide at 100 miles, and VCP 12
 *   scans 14 angles in about 4 1/2 minutes.
 * - NWS Warning Decision Training Division, RAC glossary (FY17): tornado debris
 *   signature (CC under 0.9, typically under 0.8, at least 40 dBZ, near a
 *   vortex), tornado vortex signature (velocity peaks about one beamwidth
 *   apart), hook echo ("figure 6"), inflow notch, rotational velocity, three
 *   body scatter spike (hail spike), mesocyclone signature.
 * - NOAA NSSL, Severe weather 101: tornado detection, and the NSSL Doppler
 *   velocity guide, chapter 4 (flow away is on the right, toward on the left,
 *   for a counterclockwise circulation).
 */

export type Product = 'dbz' | 'vel' | 'cc';
export type Rgb = readonly [number, number, number];

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

export const KM_PER_MILE = 1.609344;
export const FT_PER_KM = 3280.84;
export const KT_PER_MS = 1.943844;
export const MPH_PER_KT = 1.150779;

export const kmToMiles = (km: number) => km / KM_PER_MILE;
export const ktToMph = (kt: number) => kt * MPH_PER_KT;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

/** Hermite smoothstep from 0 at a to 1 at b. */
export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---------------------------------------------------------------------------
// Reflectivity
// ---------------------------------------------------------------------------

/**
 * The standard NWS reflectivity color table, one color per 5 dBZ step from 5
 * to 75 dBZ and above. Below 5 dBZ nothing is drawn.
 */
export const DBZ_COLORS: ReadonlyArray<{ dbz: number; color: string; name: string }> = [
  { dbz: 5, color: '#04e9e7', name: 'light cyan' },
  { dbz: 10, color: '#019ff4', name: 'sky blue' },
  { dbz: 15, color: '#0300f4', name: 'deep blue' },
  { dbz: 20, color: '#02fd02', name: 'bright green' },
  { dbz: 25, color: '#01c501', name: 'green' },
  { dbz: 30, color: '#008e00', name: 'dark green' },
  { dbz: 35, color: '#fdf802', name: 'yellow' },
  { dbz: 40, color: '#e5bc00', name: 'gold' },
  { dbz: 45, color: '#fd9500', name: 'orange' },
  { dbz: 50, color: '#fd0000', name: 'red' },
  { dbz: 55, color: '#d40000', name: 'deep red' },
  { dbz: 60, color: '#bc0000', name: 'dark red' },
  { dbz: 65, color: '#f800fd', name: 'magenta' },
  { dbz: 70, color: '#9854c6', name: 'purple' },
  { dbz: 75, color: '#fdfdfd', name: 'white' },
];

export const DBZ_MIN_DRAWN = 5;

/** Color for a reflectivity value, or null where nothing is drawn. */
export function dbzColor(dbz: number): Rgb | null {
  if (!Number.isFinite(dbz) || dbz < DBZ_MIN_DRAWN) return null;
  const i = clamp(Math.floor((dbz - 5) / 5), 0, DBZ_COLORS.length - 1);
  return hexToRgb(DBZ_COLORS[i]!.color);
}

/** The 5 dBZ step a value falls in: 47 is in the 45 step. */
export const dbzStep = (dbz: number) => clamp(Math.floor(dbz / 5) * 5, 5, 75);

export interface DbzBand {
  id: 'clutter' | 'light' | 'moderate' | 'heavy' | 'extreme';
  from: number;
  to: number | null;
  /** JetStream's wording, lightly edited for plain reading. */
  label: string;
  plain: string;
}

/** JetStream's dBZ guide (drawn values start at 5 dBZ). */
export const DBZ_BANDS: readonly DbzBand[] = [
  {
    id: 'clutter',
    from: 5,
    to: 20,
    label: 'Very light precipitation or clutter',
    plain:
      'Mist, a few drops, or not weather at all. Near the radar, faint echoes like these are often bugs, birds, or the ground.',
  },
  {
    id: 'light',
    from: 20,
    to: 40,
    label: 'Light precipitation',
    plain: 'Steady light to modest rain. Umbrella weather.',
  },
  {
    id: 'moderate',
    from: 40,
    to: 50,
    label: 'Moderate precipitation',
    plain: 'A downpour. Wipers on high, puddles growing.',
  },
  {
    id: 'heavy',
    from: 50,
    to: 65,
    label: 'Heavy precipitation or some hail',
    plain: 'Torrential rain, and hail is possible. This is a thunderstorm core.',
  },
  {
    id: 'extreme',
    from: 65,
    to: null,
    label: 'Extremely heavy, including hail',
    plain:
      'Magenta, purple, and white. JetStream calls this extremely heavy precipitation, including hail coated in water.',
  },
];

export function dbzBand(dbz: number): DbzBand {
  for (let i = DBZ_BANDS.length - 1; i >= 0; i--) {
    const b = DBZ_BANDS[i]!;
    if (dbz >= b.from) return b;
  }
  return DBZ_BANDS[0]!;
}

/**
 * JetStream's approximate hourly rain rates. They are rates, not totals, and
 * hail makes them meaningless, which the module says next to the number.
 */
export const RAIN_RATES: ReadonlyArray<{
  dbz: number;
  inHr: number;
  mmHr: number;
  plus?: boolean;
}> = [
  { dbz: 20, inHr: 0.01, mmHr: 0 },
  { dbz: 25, inHr: 0.05, mmHr: 1 },
  { dbz: 30, inHr: 0.1, mmHr: 3 },
  { dbz: 35, inHr: 0.22, mmHr: 6 },
  { dbz: 40, inHr: 0.45, mmHr: 12 },
  { dbz: 45, inHr: 0.92, mmHr: 24 },
  { dbz: 50, inHr: 1.9, mmHr: 47 },
  { dbz: 55, inHr: 4, mmHr: 100 },
  { dbz: 60, inHr: 8, mmHr: 205 },
  { dbz: 65, inHr: 16, mmHr: 420, plus: true },
];

/** The table row at or just below a value; null below 15 dBZ ("no rain"), trace from 15 to 20. */
export function rainRate(dbz: number): { inHr: number; mmHr: number; plus: boolean } | null {
  if (dbz < 15) return null;
  let row = null as (typeof RAIN_RATES)[number] | null;
  for (const r of RAIN_RATES) if (dbz >= r.dbz) row = r;
  if (!row) return { inHr: 0, mmHr: 0, plus: false };
  return { inHr: row.inHr, mmHr: row.mmHr, plus: row.plus ?? false };
}

export function formatRainRate(dbz: number): string {
  const r = rainRate(dbz);
  if (!r) return 'no rain reaching the ground';
  if (r.inHr === 0) return 'a trace';
  if (r.inHr <= 0.01) return 'a trace, about 0.01 inch an hour';
  const n = r.inHr >= 1 ? r.inHr.toFixed(r.inHr % 1 === 0 ? 0 : 1) : r.inHr.toFixed(2);
  return `about ${n}${r.plus ? '+' : ''} inch${r.inHr === 1 ? '' : 'es'} an hour`;
}

// ---------------------------------------------------------------------------
// Velocity
// ---------------------------------------------------------------------------

/**
 * The classic NWS base velocity table in knots: greens toward the radar
 * (negative), reds away (positive), brightest where the wind is strongest,
 * gray near zero where the wind crosses the beam.
 */
export const VEL_COLORS: ReadonlyArray<{ upTo: number; color: string }> = [
  { upTo: -64, color: '#02fc02' },
  { upTo: -50, color: '#01e401' },
  { upTo: -36, color: '#01c501' },
  { upTo: -26, color: '#07ac04' },
  { upTo: -20, color: '#068f03' },
  { upTo: -10, color: '#047202' },
  { upTo: -1, color: '#7c977b' },
  { upTo: 1, color: '#777777' },
  { upTo: 10, color: '#987777' },
  { upTo: 20, color: '#890000' },
  { upTo: 26, color: '#a20000' },
  { upTo: 36, color: '#b90000' },
  { upTo: 50, color: '#d80000' },
  { upTo: 64, color: '#ef0000' },
  { upTo: Infinity, color: '#fe0000' },
];

export function velColor(kt: number): Rgb | null {
  if (!Number.isFinite(kt)) return null;
  for (const c of VEL_COLORS) if (kt <= c.upTo) return hexToRgb(c.color);
  return hexToRgb(VEL_COLORS[VEL_COLORS.length - 1]!.color);
}

/** JetStream: negative is toward the radar (green), positive is away (red). */
export function velDirection(kt: number): 'toward' | 'away' | 'across' {
  if (kt <= -1) return 'toward';
  if (kt >= 1) return 'away';
  return 'across';
}

/**
 * The part of a wind the radar can measure: its component along the beam.
 * (x, y) is where the air is, east and north of the radar in km; (u, v) is
 * the wind toward the east and north. Positive means moving away.
 */
export function radialComponent(u: number, v: number, x: number, y: number): number {
  const r = Math.hypot(x, y);
  if (r === 0) return 0;
  return (u * x + v * y) / r;
}

/**
 * A Rankine vortex: solid body spin inside the core, falling off as 1/r
 * outside (or faster, with `decay`). Returns the wind (u, v) at offset
 * (dx, dy) from the center.
 * Counterclockwise when `ccw`, as almost all supercell mesocyclones turn in
 * the Northern Hemisphere.
 */
export function rankine(
  dx: number,
  dy: number,
  coreKm: number,
  vmax: number,
  ccw = true,
  /** 1 is the classic vortex; real mesocyclones fade faster outside their core. */
  decay = 1,
): [number, number] {
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return [0, 0];
  const speed =
    r <= coreKm
      ? (vmax * r) / coreKm
      : decay === 1
        ? (vmax * coreKm) / r
        : vmax * Math.pow(coreKm / r, decay);
  const s = ccw ? 1 : -1;
  return [(-dy / r) * speed * s, (dx / r) * speed * s];
}

/** WDTD: rotational velocity is the average of the strongest inbound and outbound speeds. */
export const rotationalVelocity = (inbound: number, outbound: number) =>
  (Math.abs(inbound) + Math.abs(outbound)) / 2;

export type CoupletKind = 'none' | 'broad' | 'tight';

/**
 * A rough read of a couplet, the way the module explains it: a tight couplet
 * has strong inbound and outbound speeds right next to each other (within a
 * couple of beamwidths); broad rotation has them miles apart.
 */
export function classifyCouplet(vrKt: number, separationKm: number, rangeKm: number): CoupletKind {
  if (vrKt < 20) return 'none';
  const beam = beamWidthKm(rangeKm);
  if (separationKm <= Math.max(1.2, beam * 2.5) && vrKt >= 35) return 'tight';
  return 'broad';
}

// ---------------------------------------------------------------------------
// Correlation coefficient
// ---------------------------------------------------------------------------

export const CC_STOPS: ReadonlyArray<{ cc: number; color: string }> = [
  { cc: 0.2, color: '#0c0c3a' },
  { cc: 0.45, color: '#1c2aa0' },
  { cc: 0.6, color: '#2a6ff0' },
  { cc: 0.7, color: '#45b8f2' },
  { cc: 0.75, color: '#3dd36a' },
  { cc: 0.8, color: '#a3e63a' },
  { cc: 0.85, color: '#f6e43c' },
  { cc: 0.9, color: '#f5a032' },
  { cc: 0.93, color: '#ec4a2c' },
  { cc: 0.95, color: '#b8203e' },
  { cc: 0.97, color: '#c23a8e' },
  { cc: 0.99, color: '#e7a5df' },
  { cc: 1.0, color: '#f6def4' },
  { cc: 1.05, color: '#ffffff' },
];

export function ccColor(cc: number): Rgb | null {
  if (!Number.isFinite(cc)) return null;
  const v = clamp(cc, CC_STOPS[0]!.cc, CC_STOPS[CC_STOPS.length - 1]!.cc);
  for (let i = 1; i < CC_STOPS.length; i++) {
    const b = CC_STOPS[i]!;
    if (v <= b.cc) {
      const a = CC_STOPS[i - 1]!;
      const t = (v - a.cc) / (b.cc - a.cc);
      const ca = hexToRgb(a.color);
      const cb = hexToRgb(b.color);
      return [
        Math.round(ca[0] + (cb[0] - ca[0]) * t),
        Math.round(ca[1] + (cb[1] - ca[1]) * t),
        Math.round(ca[2] + (cb[2] - ca[2]) * t),
      ];
    }
  }
  return hexToRgb(CC_STOPS[CC_STOPS.length - 1]!.color);
}

export type CcClass = 'uniform' | 'mixed' | 'non-weather';

/** JetStream's three CC groups. */
export function ccClass(cc: number): CcClass {
  if (cc > 0.97) return 'uniform';
  if (cc >= 0.8) return 'mixed';
  return 'non-weather';
}

export const CC_CLASS_COPY: Record<CcClass, { range: string; title: string; examples: string }> = {
  uniform: {
    range: 'above 0.97',
    title: 'All alike',
    examples: 'All rain or all snow',
  },
  mixed: {
    range: '0.80 to 0.97',
    title: 'A mix of weather',
    examples: 'Hail, rain and hail together, rain and snow mixed',
  },
  'non-weather': {
    range: 'below 0.80',
    title: 'Not weather',
    examples: 'Birds, bugs, smoke, and tornado debris',
  },
};

/**
 * WDTD's tornado debris signature, simplified: a localized CC minimum under
 * 0.9, typically under 0.8, with reflectivity of at least 40 dBZ, sitting on
 * a strong rotation couplet. The module uses the typical value, 0.8, so hail
 * (which can dip into the 0.8s) is not mistaken for debris.
 */
export const DEBRIS_CC = 0.8;

export function isDebrisSignature(cc: number, dbz: number, couplet: CoupletKind): boolean {
  return cc < DEBRIS_CC && dbz >= 40 && couplet === 'tight';
}

// ---------------------------------------------------------------------------
// The beam
// ---------------------------------------------------------------------------

const EARTH_RADIUS_KM = 6371;
/** Standard refraction: the beam bends as if the Earth were 4/3 its size. */
const EFFECTIVE_RADIUS_KM = (4 / 3) * EARTH_RADIUS_KM;

/** Height of the beam center above the radar, in km, at a slant range and elevation angle. */
export function beamHeightKm(rangeKm: number, elevationDeg = 0.5): number {
  const a = EFFECTIVE_RADIUS_KM;
  const e = (elevationDeg * Math.PI) / 180;
  return Math.sqrt(rangeKm * rangeKm + a * a + 2 * rangeKm * a * Math.sin(e)) - a;
}

/** Width of the WSR-88D beam (about 1 degree between half power points) at a range, in km. */
export const beamWidthKm = (rangeKm: number, beamDeg = 1) => rangeKm * ((beamDeg * Math.PI) / 180);

/** WSR-88D super resolution sampling: 0.5 degree radials, 250 m gates. */
export const AZ_STEP_DEG = 0.5;
export const GATE_KM = 0.25;

/** JetStream: in severe weather the radar scans 14 angles in about 4 1/2 minutes. */
export const SCAN_MINUTES = 4.5;

// ---------------------------------------------------------------------------
// The storm's timeline
// ---------------------------------------------------------------------------

export const STORM_MINUTES = 40;

export interface Milestone {
  id: 'cell' | 'core' | 'hail' | 'flank' | 'notch' | 'pendant' | 'hook' | 'tornado';
  at: number;
  title: string;
  body: string;
}

/** What forms when, in the storm the module grows. Minutes from first echo. */
export const MILESTONES: readonly Milestone[] = [
  {
    id: 'cell',
    at: 0,
    title: 'A new shower',
    body: 'A small blob of greens and yellows: light to moderate rain from a young storm, drifting northeast.',
  },
  {
    id: 'core',
    at: 7,
    title: 'The core deepens',
    body: 'Reds bloom in the middle. Above 50 dBZ the rain is heavy and hail is possible, so this is now a thunderstorm core.',
  },
  {
    id: 'hail',
    at: 13,
    title: 'Hail in the core',
    body: 'Magenta and purple appear: 65 dBZ and up. JetStream reads echoes this strong as extremely heavy precipitation, including hail.',
  },
  {
    id: 'flank',
    at: 17,
    title: 'The forward flank',
    body: 'Most of the rain falls in the front part of the storm, and winds aloft carry lighter rain far out ahead, so a long tail of echo stretches downwind.',
  },
  {
    id: 'notch',
    at: 22,
    title: 'An inflow notch',
    body: 'The south edge caves in, ringed by a sharp edge of strong echo. This inflow notch marks a very strong updraft, drinking in warm, moist air that holds no rain yet.',
  },
  {
    id: 'pendant',
    at: 27,
    title: 'Rain starts to wrap',
    body: 'A tail of echo hangs off the back of the storm. The rotating updraft and the downdraft behind it are pulling rain around the rotation.',
  },
  {
    id: 'hook',
    at: 32,
    title: 'A hook echo',
    body: 'The tail curls into a hook, shaped like the number 6. JetStream calls it a good indication that the storm has obtained rotation.',
  },
  {
    id: 'tornado',
    at: 37,
    title: 'Tornado at the tip',
    body: 'A tornado in a supercell is usually at the tip of the hook, inside the 6. A small ball of stronger echo there can be debris the tornado has thrown into the air.',
  },
];

export function milestoneAt(minute: number): Milestone {
  let m = MILESTONES[0]!;
  for (const s of MILESTONES) if (minute >= s.at) m = s;
  return m;
}

export interface ChecklistStep {
  id: 'inflow' | 'hook' | 'couplet' | 'warning' | 'debris';
  at: number;
  product: Product;
  title: string;
  body: string;
}

/**
 * How forecasters know a tornado is coming, in the order the signs show up in
 * this storm. The warning goes out on the couplet, before any debris: debris
 * confirms a tornado, it does not predict one.
 */
export const CHECKLIST: readonly ChecklistStep[] = [
  {
    id: 'inflow',
    at: 22,
    product: 'dbz',
    title: 'A strong storm, feeding',
    body: 'One dominant storm with a hail core and a sharp inflow notch on its south side: a strong updraft drinking in warm, moist air.',
  },
  {
    id: 'hook',
    at: 32,
    product: 'dbz',
    title: 'A hook echo',
    body: 'Rain wraps into a hook around the back of the updraft. The storm is rotating. Watch the tip.',
  },
  {
    id: 'couplet',
    at: 35,
    product: 'vel',
    title: 'The couplet tightens',
    body: 'Broad rotation shrinks into bright green right beside bright red at the hook tip: strong winds toward and away from the radar, side by side.',
  },
  {
    id: 'warning',
    at: 36,
    product: 'vel',
    title: 'Tornado Warning issued',
    body: 'Forecasters do not wait to see a tornado. A tight, strengthening couplet at the tip of a hook is often enough to warn: "radar indicated rotation".',
  },
  {
    id: 'debris',
    at: 38.5,
    product: 'cc',
    title: 'Debris confirms it',
    body: 'CC drops right on the couplet: the radar is hitting things that are not rain. A tornado is on the ground, and the warning can say so.',
  },
];

export function checklistDone(minute: number): number {
  return CHECKLIST.filter((s) => minute >= s.at).length;
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

export type Verdict = 'rain' | 'hail' | 'wind' | 'rotation' | 'tornado' | 'birds';

export const VERDICTS: ReadonlyArray<{ id: Verdict; label: string }> = [
  { id: 'rain', label: 'Heavy rain, nothing severe' },
  { id: 'hail', label: 'Large hail' },
  { id: 'wind', label: 'Damaging straight line winds' },
  { id: 'rotation', label: 'Rotation, but no tornado yet' },
  { id: 'tornado', label: 'Tornado on the ground' },
  { id: 'birds', label: 'Not weather: birds' },
];

export type ScenarioId = 'shower' | 'hail' | 'birds' | 'bow' | 'broad' | 'tornadic';

export interface Tell {
  product: Product;
  text: string;
}

export interface ScenarioCopy {
  id: ScenarioId;
  answer: Verdict;
  title: string;
  /** What the radar shows, for screen readers, before the answer is revealed. */
  describe: string;
  tells: Tell[];
  /** One line on why it is not the most tempting wrong answer. */
  trap: string;
}

export const SCENARIOS: Record<ScenarioId, ScenarioCopy> = {
  shower: {
    id: 'shower',
    answer: 'rain',
    title: 'A cluster of downpours',
    describe:
      'A few blobby cells with yellow and red centers. Velocity shows smooth, gentle colors with no tight pairing. CC is high, pink and white, almost everywhere.',
    tells: [
      {
        product: 'dbz',
        text: 'Cores reach the 40s and low 50s: heavy rain, but no magenta or purple hail core.',
      },
      {
        product: 'vel',
        text: 'Gentle greens and reds with no bright pair side by side. Nothing is spinning.',
      },
      {
        product: 'cc',
        text: 'High CC, above 0.97, through the rain: the radar sees nothing but raindrops.',
      },
    ],
    trap: 'Bright red reflectivity alone means heavy rain, not a severe storm.',
  },
  hail: {
    id: 'hail',
    answer: 'hail',
    title: 'A hail core',
    describe:
      'One intense storm with a magenta, purple, and white core. A thin, faint spike of echo points straight away from the radar behind it. CC dips inside the core.',
    tells: [
      {
        product: 'dbz',
        text: 'The core tops 65 dBZ: magenta, purple, even white. That is hail territory.',
      },
      {
        product: 'dbz',
        text: 'A faint spike trails straight away from the radar behind the core: a three body scatter spike, the radar bouncing off big hail, the ground, and back. It is a classic large hail tell.',
      },
      {
        product: 'cc',
        text: 'CC dips to the 0.8s and low 0.9s in the core: hail mixed with rain. In the spike it is very low.',
      },
      { product: 'vel', text: 'No tight couplet, so the low CC is hail, not debris.' },
    ],
    trap: 'Low CC by itself is not a tornado. Without a tight couplet on top of it, think hail.',
  },
  birds: {
    id: 'birds',
    answer: 'birds',
    title: 'A ring at dawn',
    describe:
      'A faint blue and green ring of echo, spreading out from one spot. Velocity shows air moving outward in all directions. CC is very low across the ring.',
    tells: [
      {
        product: 'dbz',
        text: 'Faint echo, mostly under 20 dBZ, in a neat ring: no storm looks like this.',
      },
      {
        product: 'cc',
        text: 'Very low CC across the ring. Birds come in all shapes and angles, so CC drops, like debris.',
      },
      {
        product: 'vel',
        text: 'Everything moves outward from the center: birds leaving a roost at sunrise to feed.',
      },
    ],
    trap: 'NWS offices see these roost rings just before sunrise, when thousands of birds take off at once.',
  },
  bow: {
    id: 'bow',
    answer: 'wind',
    title: 'A bowing line',
    describe:
      'A line of storms bulging outward like an archer’s bow, with a notch of weaker echo behind the bulge. Velocity shows a wide stream of strong wind of one color behind the bow.',
    tells: [
      {
        product: 'dbz',
        text: 'The line bows outward, with a notch of weaker echo behind the bulge: the rear inflow jet punching through. JetStream: bow echoes can be an indication of damaging winds.',
      },
      {
        product: 'vel',
        text: 'A broad stream of strong wind in one color, not a green and red pair. That is a straight line wind surge.',
      },
      { product: 'cc', text: 'CC is high: it is rain. The danger here is the wind.' },
    ],
    trap: 'Strong velocity is not rotation unless green and red sit side by side.',
  },
  broad: {
    id: 'broad',
    answer: 'rotation',
    title: 'A rotating storm',
    describe:
      'A supercell with a tail hanging off its back side. Velocity shows green and red on either side of the tail, but miles apart and not very bright. CC is high.',
    tells: [
      {
        product: 'dbz',
        text: 'A supercell shape: a strong core, an inflow notch, and rain starting to wrap at the back.',
      },
      {
        product: 'vel',
        text: 'Green and red do pair up around the tail, but they sit miles apart and are dull: broad rotation, a mesocyclone.',
      },
      {
        product: 'cc',
        text: 'High CC everywhere: no debris, so no sign of a tornado on the ground.',
      },
    ],
    trap: 'This storm deserves close watching, and maybe a warning if the couplet tightens. Not every rotating storm makes a tornado.',
  },
  tornadic: {
    id: 'tornadic',
    answer: 'tornado',
    title: 'A tornadic supercell',
    describe:
      'A supercell with a sharp hook echo. At the tip of the hook, velocity shows bright green right next to bright red. CC drops to a small blue and green blob in the same spot.',
    tells: [
      { product: 'dbz', text: 'A classic hook echo, with a ball of stronger echo at its tip.' },
      {
        product: 'vel',
        text: 'Bright green right next to bright red at the hook tip: a tight, gate to gate couplet.',
      },
      {
        product: 'cc',
        text: 'A CC drop on top of the couplet: debris. A tornado is on the ground.',
      },
    ],
    trap: 'All three line up in one spot. That is about as sure as radar gets.',
  },
};

export const SCENARIO_ORDER: readonly ScenarioId[] = [
  'shower',
  'hail',
  'birds',
  'bow',
  'broad',
  'tornadic',
];

/** How close a tap must land to the tornado to count, in km. */
export const TAP_TOLERANCE_KM = 3;

// ---------------------------------------------------------------------------
// Focus
// ---------------------------------------------------------------------------

export type SectionId = 'reflectivity' | 'growth' | 'velocity' | 'debris' | 'together' | 'game';

export const SECTIONS: ReadonlyArray<{ id: SectionId; short: string; title: string }> = [
  { id: 'reflectivity', short: 'Colors', title: 'What the colors mean' },
  { id: 'growth', short: 'A storm grows', title: 'Watch a storm grow a hook' },
  { id: 'velocity', short: 'Spin', title: 'Seeing the wind spin' },
  { id: 'debris', short: 'Debris', title: 'When the radar sees debris' },
  { id: 'together', short: 'All together', title: 'How forecasters know a tornado is coming' },
  { id: 'game', short: 'Spot it', title: 'Spot the tornado' },
];

const FOCUS_ALIASES: Record<string, SectionId> = {
  reflectivity: 'reflectivity',
  'radar-reflectivity': 'reflectivity',
  dbz: 'reflectivity',
  colors: 'reflectivity',
  colours: 'reflectivity',
  growth: 'growth',
  grow: 'growth',
  storm: 'growth',
  supercell: 'growth',
  hook: 'growth',
  'hook-echo': 'growth',
  velocity: 'velocity',
  'radar-velocity': 'velocity',
  couplet: 'velocity',
  rotation: 'velocity',
  debris: 'debris',
  'debris-signature': 'debris',
  cc: 'debris',
  tds: 'debris',
  together: 'together',
  checklist: 'together',
  warning: 'together',
  game: 'game',
  quiz: 'game',
  spot: 'game',
};

export interface RadarFocus {
  section: SectionId | null;
  /** Minute to open the growing storm on. */
  minute: number;
}

export function parseFocus(focus: string | undefined): RadarFocus {
  const key = (focus ?? '').trim().toLowerCase();
  const section = FOCUS_ALIASES[key] ?? null;
  const hook = key === 'hook' || key === 'hook-echo';
  return { section, minute: hook ? 34 : 0 };
}
