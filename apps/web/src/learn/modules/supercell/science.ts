/**
 * Facts and the teaching model behind the supercell explainer.
 *
 * Process: NOAA NSSL Severe Weather 101 (tornado types, thunderstorm basics),
 * the SPC Tornado FAQ, and the NWS glossary (mesocyclone, rear flank
 * downdraft, supercell, CAPE).
 * Shear guidance: SPC mesoanalysis help, surface to 6 km shear: "Supercells
 * are commonly associated with vertical shear values of 35-40 knots and
 * greater through this depth."
 *
 * The rotation model is for teaching only. It keeps the one relationship the
 * explainer is about (an updraft tilting spin that shear created) and nothing
 * else, so it never prints physical speeds and never decides whether a
 * tornado forms.
 */

export type StageId = 'ingredients' | 'shear' | 'tilt' | 'mesocyclone' | 'rfd' | 'tornado';

export interface SupercellStage {
  id: StageId;
  index: number;
  /** Short name under the step slider. */
  name: string;
  title: string;
  summary: string;
  /** Extra words a focus value may use for this stage. */
  aliases: readonly string[];
}

export const STAGES: readonly SupercellStage[] = [
  {
    id: 'ingredients',
    index: 0,
    name: 'Ingredients',
    title: 'Four ingredients',
    summary:
      'Forecasters look for moisture to feed the clouds, instability so rising air keeps rising, lift to give it the first nudge, and wind shear: winds that change speed or direction with height. The first three build a thunderstorm. Shear is what can make it spin.',
    aliases: ['ingredient', 'basics', 'moisture', 'instability', 'lift'],
  },
  {
    id: 'shear',
    index: 1,
    name: 'Shear',
    title: 'Shear sets the air rolling',
    summary:
      'Near the ground, friction slows the wind. Higher up it blows faster. The air in between starts to roll, like a pencil rolled between your palms, and an invisible tube of air spins on its side.',
    aliases: ['wind shear', 'vortex', 'tube', 'horizontal', 'roll', 'rolling'],
  },
  {
    id: 'tilt',
    index: 2,
    name: 'Tilt',
    title: 'The updraft stands it up',
    summary:
      'A growing storm pulls the middle of the tube upward. The spin tips from horizontal to vertical, leaving two spinning columns side by side: one turning counterclockwise, the other clockwise.',
    aliases: ['tilting', 'updraft', 'stretch', 'arch'],
  },
  {
    id: 'mesocyclone',
    index: 3,
    name: 'Mesocyclone',
    title: 'A rotating updraft',
    summary:
      'Once the updraft itself rotates, the storm is a supercell. Radar sees the rotation as a mesocyclone, typically 2 to 6 miles across, and it can keep going for hours, fed by warm, moist air flowing in near the ground.',
    aliases: ['meso', 'rotation', 'rotating updraft', 'supercell'],
  },
  {
    id: 'rfd',
    index: 4,
    name: 'Downdraft',
    title: 'The downdraft wraps around',
    summary:
      'On the back side of the storm, drier air sinks in the rear flank downdraft and wraps around the mesocyclone. You can sometimes see it as a clear slot curling around the wall cloud, and radar can show it carving a hook.',
    aliases: ['downdraft', 'rear flank downdraft', 'hook', 'hook echo', 'wall cloud', 'clear slot'],
  },
  {
    id: 'tornado',
    index: 5,
    name: 'Tornado',
    title: 'Sometimes, a tornado',
    summary:
      'In some storms the spin tightens near the ground and a tornado forms, spinning up fast from the ground upward. More often it never happens: as few as 20 percent of supercells produce tornadoes, and scientists are still working out why.',
    aliases: ['tornadogenesis', 'genesis', 'funnel'],
  },
];

/** One violet hue (the tornado family), lightness rising with each stage. */
export const STAGE_COLORS = [
  '#5e5672',
  '#74649a',
  '#8b72c2',
  '#a383ea',
  '#bba2f6',
  '#d3c3fb',
] as const;

export const DEFAULT_STAGE: StageId = 'mesocyclone';

const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, ' ');

/** Reads a focus value such as 'rfd', 'Downdraft', '5', or 'stage 2'. */
export function stageFor(focus: string | undefined): SupercellStage {
  const fallback = STAGES.find((s) => s.id === DEFAULT_STAGE)!;
  if (!focus) return fallback;
  const q = normalize(focus).replace(/^(stage|step) ?/, '');
  const n = Number(q);
  if (q !== '' && Number.isInteger(n)) return STAGES[n - 1] ?? fallback;
  return (
    STAGES.find(
      (s) => s.id === q || normalize(s.name) === q || s.aliases.some((a) => normalize(a) === q),
    ) ?? fallback
  );
}

/** Surface to 6 km shear slider, knots. */
export const SHEAR = { min: 0, max: 70, step: 5, supercellFrom: 35, supercellTo: 40 } as const;

/** Instability (CAPE) slider, joules per kilogram. */
export const CAPE = { min: 0, max: 5000, step: 250, common: 1000 } as const;

export const DEFAULTS = { shear: 50, cape: 2500 } as const;

/** NSSL: "As few as 20 percent of all supercell thunderstorms actually produce tornadoes." */
export const TORNADIC_SHARE_AS_FEW_AS = 0.2;

/** NWS glossary: a mesocyclone is "typically around 2-6 miles in diameter". */
export const MESOCYCLONE_MILES = { min: 2, max: 6 } as const;

/** NSSL: "Nearly 20% of all tornadoes" come from lines of storms (QLCS). */
export const QLCS_SHARE_NEARLY = 0.2;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Teaching model, 0 to 1. A parcel's top updraft speed grows with the square
 * root of CAPE (NWS: CAPE is "directly related to the maximum potential
 * vertical speed within an updraft"), so the updraft meter does too.
 */
export const updraftStrength = (cape: number) => Math.sqrt(clamp01(cape / CAPE.max));

/** Teaching model, 0 to 1. Spin from shear, made vertical by the updraft: their product. */
export const rotationStrength = (shearKt: number, cape: number) =>
  clamp01(shearKt / SHEAR.max) * updraftStrength(cape);

export type Level = 'none' | 'weak' | 'moderate' | 'strong';

export const levelOf = (x: number): Level =>
  x < 0.02 ? 'none' : x < 0.2 ? 'weak' : x < 0.4 ? 'moderate' : 'strong';

export const LEVEL_LABEL: Record<Level, string> = {
  none: 'None',
  weak: 'Weak',
  moderate: 'Moderate',
  strong: 'Strong',
};

export const updraftLevel = (cape: number): Level => {
  const u = updraftStrength(cape);
  return u < 0.02 ? 'none' : u < 0.4 ? 'weak' : u < 0.75 ? 'moderate' : 'strong';
};

export type StormMode = 'no-storm' | 'disorganized' | 'organizing' | 'supercell';

export function stormMode(shearKt: number, cape: number): StormMode {
  if (cape <= 0) return 'no-storm';
  if (shearKt < 20) return 'disorganized';
  if (shearKt < SHEAR.supercellFrom) return 'organizing';
  return 'supercell';
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * Teaching model, 0 to 1: how much rotating structure (mesocyclone, wall
 * cloud, wrapping downdraft) the scene draws. Storms in weak shear rarely
 * organize, so they get none.
 */
export function organizedSpin(shearKt: number, cape: number): number {
  const mode = stormMode(shearKt, cape);
  if (mode === 'no-storm' || mode === 'disorganized') return 0;
  return smoothstep(0.12, 0.4, rotationStrength(shearKt, cape));
}

/**
 * The tornado step only draws a tornado when the storm is clearly rotating.
 * Strong rotation never guarantees one: most supercells never produce a tornado.
 */
export const TORNADO_DRAWN_FROM = 0.5;

export const MODE_COPY: Record<StormMode, { title: string; body: string }> = {
  'no-storm': {
    title: 'No instability',
    body: 'Air that gets nudged upward just sinks back. No thunderstorm grows, so nothing tilts the spin upright.',
  },
  disorganized: {
    title: 'Weak shear',
    body: 'Storms in weak shear tend to be disorganized and short lived. They rarely organize into supercells.',
  },
  organizing: {
    title: 'Moderate shear',
    body: 'Thunderstorms become more organized and longer lasting as shear increases, but this is still on the low side for supercells.',
  },
  supercell: {
    title: 'Supercell territory',
    body: 'Supercells are commonly associated with 35 to 40 knots of shear or more, from the ground up to about 6 km.',
  },
};
