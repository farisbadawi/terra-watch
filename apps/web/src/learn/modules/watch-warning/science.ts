/**
 * Watch vs warning: one fictional afternoon on a stylized county map.
 *
 * The scenario is made up, but every rule it shows comes from the NWS and SPC:
 * - Watches come from the Storm Prediction Center, cover many whole counties,
 *   and last for hours (SPC FAQ, NWS "Understand Tornado Alerts").
 * - Warnings come from the local NWS office and, since October 1, 2007, are
 *   storm based polygons that cover only the threatened part of each county
 *   (NWS Birmingham, Storm-Based Warnings).
 * - Damage threat and source tags follow the NWS Impact-Based Tornado Warnings
 *   sheet (weather.gov/media/impacts/Tornado-IBW.pdf).
 *
 * Times are minutes after midnight. Map coordinates are in the scene's
 * 960 by 540 view box, y pointing down.
 */

export interface Pt {
  x: number;
  y: number;
}

export const VIEW_W = 960;
export const VIEW_H = 540;

export type Phase = 'morning' | 'watch' | 'storm' | 'warning' | 'next' | 'clear';
export type Threat = 'base' | 'considerable' | 'catastrophic';

export const DAY_START = 10 * 60;
export const DAY_END = 21 * 60;

/** The watch: issued at 2 PM, valid until 9 PM (SPC: watches cover the next few hours). */
export const WATCH_ISSUED = 14 * 60;
export const WATCH_EXPIRES = 21 * 60;

/** The storm forms at 3:45 PM in the southwest and dies out by 7:45 PM in the northeast. */
export const STORM_START = 15 * 60 + 45;
export const STORM_END = 19 * 60 + 45;
const STORM_FROM: Pt = { x: 110, y: 470 };
const STORM_TO: Pt = { x: 900, y: 95 };

const DX = STORM_TO.x - STORM_FROM.x;
const DY = STORM_TO.y - STORM_FROM.y;
const LEN = Math.hypot(DX, DY);
/** Unit vector of storm motion (toward the northeast). */
export const AHEAD: Pt = { x: DX / LEN, y: DY / LEN };
/** Unit vector to the right of the storm's motion (toward the southeast). */
export const RIGHT: Pt = { x: -AHEAD.y, y: AHEAD.x };
/** Storm heading in degrees, for SVG rotate(). */
export const HEADING_DEG = (Math.atan2(DY, DX) * 180) / Math.PI;

const add = (p: Pt, v: Pt, k: number): Pt => ({ x: p.x + v.x * k, y: p.y + v.y * k });
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Where the storm's center is at time t (extrapolated before and after its life). */
export function pathPoint(t: number): Pt {
  const f = (t - STORM_START) / (STORM_END - STORM_START);
  return { x: STORM_FROM.x + DX * f, y: STORM_FROM.y + DY * f };
}

/** Storm strength 0 to 1: grows for 25 minutes, matures, then decays. */
export function stormStrength(t: number): number {
  if (t <= STORM_START || t >= STORM_END) return 0;
  const grow = clamp01((t - STORM_START) / 25);
  const decay = clamp01((STORM_END - t) / 35);
  return Math.min(grow, decay);
}

/**
 * The hook of the echo, where a tornado would be: behind the storm's center
 * and to the right of its motion, in storm relative coordinates.
 */
export const HOOK = { ahead: -28, right: 30 } as const;

export function hookPoint(t: number): Pt {
  return add(add(pathPoint(t), AHEAD, HOOK.ahead), RIGHT, HOOK.right);
}

/** In the "confirmed tornado" scenarios, the tornado is on the ground for this stretch. */
export const TORNADO_START = 16 * 60 + 40;
export const TORNADO_END = 18 * 60 + 55;

/** You live in Ashford, a little to the right of the storm's track. */
export const YOU_PASS_TIME = 17 * 60 + 48;
export const YOU: Pt = add(pathPoint(YOU_PASS_TIME), RIGHT, 30);

// ---------------------------------------------------------------------------
// Counties
// ---------------------------------------------------------------------------

export interface County {
  id: string;
  col: number;
  row: number;
  points: Pt[];
  center: Pt;
}

const COLS = 8;
const ROWS = 5;
const X0 = -50;
const Y0 = -40;
const CW = (VIEW_W + 100) / COLS;
const CH = (VIEW_H + 80) / ROWS;

/** Small deterministic hash in [-0.5, 0.5), so the map never changes between renders. */
function jitter(a: number, b: number, salt: number): number {
  let h = (a * 374761393 + b * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 10000) / 10000 - 0.5;
}

const corner = (i: number, j: number): Pt => ({
  x: X0 + i * CW + jitter(i, j, 1) * 22,
  y: Y0 + j * CH + jitter(i, j, 2) * 22,
});

/** Midpoint of the horizontal side from corner (i, j) to (i + 1, j), nudged so borders look surveyed, not ruled. */
const hMid = (i: number, j: number): Pt => {
  const a = corner(i, j);
  const b = corner(i + 1, j);
  return { x: (a.x + b.x) / 2 + jitter(i, j, 3) * 18, y: (a.y + b.y) / 2 + jitter(i, j, 4) * 20 };
};
/** Midpoint of the vertical side from corner (i, j) to (i, j + 1). */
const vMid = (i: number, j: number): Pt => {
  const a = corner(i, j);
  const b = corner(i, j + 1);
  return { x: (a.x + b.x) / 2 + jitter(i, j, 5) * 20, y: (a.y + b.y) / 2 + jitter(i, j, 6) * 18 };
};

function buildCounties(): County[] {
  const out: County[] = [];
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const a = corner(i, j);
      const b = corner(i + 1, j);
      const c = corner(i + 1, j + 1);
      const d = corner(i, j + 1);
      out.push({
        id: `${i}-${j}`,
        col: i,
        row: j,
        points: [a, hMid(i, j), b, vMid(i + 1, j), c, hMid(i, j + 1), d, vMid(i, j)],
        center: { x: (a.x + b.x + c.x + d.x) / 4, y: (a.y + b.y + c.y + d.y) / 4 },
      });
    }
  }
  return out;
}

export const COUNTIES: readonly County[] = buildCounties();

/** Signed distance from the storm track: positive to the right (southeast). */
export function offTrack(p: Pt): number {
  return (p.x - STORM_FROM.x) * RIGHT.x + (p.y - STORM_FROM.y) * RIGHT.y;
}

/**
 * The watch is a block of whole counties along the expected storm corridor,
 * the way SPC lists watch counties. A typical watch covers about 25,000
 * square miles, which on this map is most of the view.
 */
export const WATCH_COUNTY_IDS: ReadonlySet<string> = new Set(
  COUNTIES.filter((c) => Math.abs(offTrack(c.center) - 10) < 190).map((c) => c.id),
);

export type Segment = [Pt, Pt];

/**
 * The outer border of the watch: every county side used by exactly one
 * watch county. Shared sides between two watch counties cancel out.
 */
export function watchOutline(ids: ReadonlySet<string> = WATCH_COUNTY_IDS): Segment[] {
  const sides = new Map<string, { count: number; seg: Segment[] }>();
  const push = (key: string, seg: Segment[]) => {
    const s = sides.get(key);
    if (s) s.count++;
    else sides.set(key, { count: 1, seg });
  };
  for (const c of COUNTIES) {
    if (!ids.has(c.id)) continue;
    const { col: i, row: j } = c;
    push(`h${i},${j}`, [
      [corner(i, j), hMid(i, j)],
      [hMid(i, j), corner(i + 1, j)],
    ]);
    push(`h${i},${j + 1}`, [
      [corner(i, j + 1), hMid(i, j + 1)],
      [hMid(i, j + 1), corner(i + 1, j + 1)],
    ]);
    push(`v${i},${j}`, [
      [corner(i, j), vMid(i, j)],
      [vMid(i, j), corner(i, j + 1)],
    ]);
    push(`v${i + 1},${j}`, [
      [corner(i + 1, j), vMid(i + 1, j)],
      [vMid(i + 1, j), corner(i + 1, j + 1)],
    ]);
  }
  return [...sides.values()].filter((s) => s.count === 1).flatMap((s) => s.seg);
}

/** Ray casting point in polygon test. */
export function pointInPolygon(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export const countyAt = (p: Pt): County | undefined =>
  COUNTIES.find((c) => pointInPolygon(p, c.points));

// ---------------------------------------------------------------------------
// Warnings
// ---------------------------------------------------------------------------

export interface WarningDef {
  id: string;
  issued: number;
  expires: number;
  /** The town named in the warning text. */
  town: string;
  polygon: Pt[];
}

/**
 * A storm based polygon: it starts just behind the storm's hook and reaches
 * a little past where the storm should be when the warning expires, widening
 * downstream for uncertainty in the storm's track.
 */
function warningPolygon(issued: number, expires: number): Pt[] {
  const back = pathPoint(issued - 12);
  const front = pathPoint(expires + 4);
  const bias = 10;
  const hb = 30;
  const hf = 58;
  return [
    add(back, RIGHT, bias - hb),
    add(back, RIGHT, bias + hb),
    add(front, RIGHT, bias + hf),
    add(front, RIGHT, bias - hf),
  ];
}

const SCHEDULE: Array<[number, number, string]> = [
  [16 * 60 + 8, 16 * 60 + 50, 'Pruitt'],
  [16 * 60 + 45, 17 * 60 + 30, 'Calder'],
  [17 * 60 + 25, 18 * 60 + 10, 'Ashford'],
  [18 * 60 + 5, 18 * 60 + 48, 'Millbrook'],
  [18 * 60 + 43, 19 * 60 + 25, 'Dunmore'],
  [19 * 60 + 20, 19 * 60 + 45, 'Hollis'],
];

export const WARNINGS: readonly WarningDef[] = SCHEDULE.map(([issued, expires, town], i) => ({
  id: `w${i + 1}`,
  issued,
  expires,
  town,
  polygon: warningPolygon(issued, expires),
}));

export const isActive = (w: WarningDef, t: number) => t >= w.issued && t < w.expires;

/** Towns on the map. Warning towns sit inside their warning, ahead of the storm. */
export const TOWNS: ReadonlyArray<{ name: string; at: Pt; size: number }> = [
  ...WARNINGS.filter((w) => w.town !== 'Ashford').map((w, i) => ({
    name: w.town,
    at: add(pathPoint(w.issued + 24), RIGHT, i % 2 ? -22 : 34),
    size: 0.8 + (i % 3) * 0.15,
  })),
  { name: 'Ashford', at: add(YOU, RIGHT, 6), size: 1.25 },
  { name: 'Lorne', at: { x: 150, y: 120 }, size: 0.9 },
  { name: 'Kessler', at: { x: 800, y: 455 }, size: 1 },
];

// ---------------------------------------------------------------------------
// Status over time
// ---------------------------------------------------------------------------

export interface Status {
  inWatch: boolean;
  /** The warning that covers you, if any. */
  warning: WarningDef | null;
  /** Every warning in effect anywhere on the map. */
  active: WarningDef[];
}

export function statusAt(t: number, you: Pt = YOU): Status {
  const active = WARNINGS.filter((w) => isActive(w, t));
  const inWatch =
    t >= WATCH_ISSUED && t < WATCH_EXPIRES && WATCH_COUNTY_IDS.has(countyAt(you)?.id ?? '');
  return {
    inWatch,
    warning: active.find((w) => pointInPolygon(you, w.polygon)) ?? null,
    active,
  };
}

export interface PhaseDef {
  id: Phase;
  label: string;
  /** When the timeline stops for this phase. */
  time: number;
}

export const PHASES: readonly PhaseDef[] = [
  { id: 'morning', label: 'Morning', time: DAY_START },
  { id: 'watch', label: 'Watch', time: WATCH_ISSUED },
  { id: 'storm', label: 'Storm', time: 16 * 60 + 30 },
  { id: 'warning', label: 'Warning', time: 17 * 60 + 30 },
  { id: 'next', label: 'Passed', time: 18 * 60 + 15 },
  { id: 'clear', label: 'All clear', time: DAY_END },
];

export const phaseDef = (id: Phase): PhaseDef => PHASES.find((p) => p.id === id) ?? PHASES[0]!;

/** The latest phase whose time has come. */
export function phaseAt(t: number): Phase {
  let current: Phase = 'morning';
  for (const p of PHASES) if (t >= p.time - 0.01) current = p.id;
  return current;
}

/** How fast the timeline plays, in simulated minutes per second: slow while the storm is alive. */
export const playRate = (t: number) => (t >= STORM_START - 5 && t <= STORM_END + 5 ? 24 : 110);

export function formatClock(t: number, short = false): string {
  const total = Math.round(t);
  const h24 = Math.floor(total / 60) % 24;
  const m = total % 60;
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = h24 < 12 ? 'AM' : 'PM';
  if (short && m === 0) return `${h} ${suffix}`;
  return `${h}:${String(m).padStart(2, '0')} ${suffix}`;
}

// ---------------------------------------------------------------------------
// Damage threat tags (NWS Impact-Based Tornado Warnings)
// ---------------------------------------------------------------------------

export interface ThreatDef {
  id: Threat;
  /** What forecasters know, the control's label. */
  known: string;
  knownShort: string;
  /** The product's name. */
  product: 'Tornado Warning' | 'Tornado Emergency';
  /** Common name for the tag, if any. */
  alias: string | null;
  /** Source information tag line as it appears in the warning text. */
  sourceTag: 'TORNADO...RADAR INDICATED' | 'TORNADO...OBSERVED';
  /** Damage threat tag line, null for a base warning. */
  damageTag: string | null;
  /** NWS explanation of the tag, quoted from the Impact-Based Warnings sheet. */
  nws: string;
}

export const THREATS: Record<Threat, ThreatDef> = {
  base: {
    id: 'base',
    known: 'Rotation on radar',
    knownShort: 'On radar',
    product: 'Tornado Warning',
    alias: null,
    sourceTag: 'TORNADO...RADAR INDICATED',
    damageTag: null,
    nws: 'Default threshold for a Warning, issued when there is radar indication and/or reliable reports of a tornado or developing tornado.',
  },
  considerable: {
    id: 'considerable',
    known: 'Strong tornado confirmed',
    knownShort: 'Strong, confirmed',
    product: 'Tornado Warning',
    alias: 'Particularly Dangerous Situation',
    sourceTag: 'TORNADO...OBSERVED',
    damageTag: 'TORNADO DAMAGE THREAT...CONSIDERABLE',
    nws: 'Issued in rare situations when there is a considerable threat to life and property due to a strong, ongoing tornado.',
  },
  catastrophic: {
    id: 'catastrophic',
    known: 'Violent tornado confirmed',
    knownShort: 'Violent, confirmed',
    product: 'Tornado Emergency',
    alias: 'Tornado Emergency',
    sourceTag: 'TORNADO...OBSERVED',
    damageTag: 'TORNADO DAMAGE THREAT...CATASTROPHIC',
    nws: 'Issued in exceedingly rare situations when a violent tornado capable of producing catastrophic damage and a severe threat to human life is ongoing.',
  },
};

export const THREAT_ORDER: readonly Threat[] = ['base', 'considerable', 'catastrophic'];

// ---------------------------------------------------------------------------
// Focus
// ---------------------------------------------------------------------------

const FOCUS: Record<string, { phase: Phase; threat?: Threat }> = {
  morning: { phase: 'morning' },
  outlook: { phase: 'morning' },
  watch: { phase: 'watch' },
  'tornado-watch': { phase: 'watch' },
  storm: { phase: 'storm' },
  'storm-forms': { phase: 'storm' },
  warning: { phase: 'warning', threat: 'base' },
  'tornado-warning': { phase: 'warning', threat: 'base' },
  base: { phase: 'warning', threat: 'base' },
  default: { phase: 'warning', threat: 'base' },
  radar: { phase: 'warning', threat: 'base' },
  'radar-indicated': { phase: 'warning', threat: 'base' },
  considerable: { phase: 'warning', threat: 'considerable' },
  pds: { phase: 'warning', threat: 'considerable' },
  'particularly-dangerous-situation': { phase: 'warning', threat: 'considerable' },
  observed: { phase: 'warning', threat: 'considerable' },
  catastrophic: { phase: 'warning', threat: 'catastrophic' },
  emergency: { phase: 'warning', threat: 'catastrophic' },
  'tornado-emergency': { phase: 'warning', threat: 'catastrophic' },
  next: { phase: 'next' },
  'next-warning': { phase: 'next' },
  'moves-on': { phase: 'next' },
  passed: { phase: 'next' },
  clear: { phase: 'clear' },
  'all-clear': { phase: 'clear' },
  expired: { phase: 'clear' },
};

/**
 * Opens on a phase and a damage threat. Accepts forgiving spellings:
 * 'Warning', 'tornado warning', 'PDS', 'Tornado_Emergency', 'damage-threat:considerable'.
 */
export function parseFocus(focus: string | undefined): {
  phase: Phase;
  threat: Threat;
  matched: boolean;
} {
  const key = (focus ?? '')
    .trim()
    .toLowerCase()
    .replace(/^damage[-_ ]?threat[:=]/, '')
    .replace(/[\s_.]+/g, '-');
  const hit = FOCUS[key];
  if (!hit) return { phase: 'watch', threat: 'base', matched: false };
  return { phase: hit.phase, threat: hit.threat ?? 'base', matched: true };
}
