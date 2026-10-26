/**
 * Volcanic Explosivity Index facts.
 *
 * Criteria: Newhall and Self (1982) as modified by USGS ("Criteria for
 * estimation of Volcanic Explosivity Index"): ejecta volume, column height,
 * description, and stratospheric injection by level.
 * How often: Newhall, Self and Robock (2018, Geosphere): small eruptions happen
 * every day somewhere; from VEI 3 up each step is about 6 to 7 times rarer;
 * VEI 7 about 1 to 2 per thousand years; VEI 8 tens to hundreds of thousands
 * of years apart. USGS: VEI 5 or larger about once every 2 decades, 21 since
 * A.D. 1500.
 * Examples: USGS Yellowstone Volcano Observatory, USGS Mount St. Helens and
 * Pinatubo pages, NASA Earth Observatory (Tambora).
 */

export type Vei = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface VeiLevel {
  vei: Vei;
  /** USGS table wording. */
  description: string;
  /** Erupted volume range in cubic meters; max is null for VEI 8 (no upper limit). */
  minM3: number;
  maxM3: number | null;
  /** Column height range in km; max is null above 25 km. */
  columnMinKm: number;
  columnMaxKm: number | null;
  stratosphere: 'none' | 'possible' | 'definite' | 'significant';
  /** Plain words for the kind of eruption. */
  style: string;
  frequency: string;
  example: { title: string; detail: string } | null;
}

export const VEI_LEVELS: readonly VeiLevel[] = [
  {
    vei: 0,
    description: 'Non-explosive',
    minM3: 0,
    maxM3: 1e4,
    columnMinKm: 0,
    columnMaxKm: 0.1,
    stratosphere: 'none',
    style: 'Lava flows or a lava dome with no explosions. Gentle and effusive.',
    frequency: 'Somewhere in the world, small eruptions happen every day.',
    example: {
      title: 'Most eruptions in Hawaiʻi',
      detail: 'Lava flows with no explosions rate VEI 0, unless there are massive lava fountains.',
    },
  },
  {
    vei: 1,
    description: 'Small',
    minM3: 1e4,
    maxM3: 1e6,
    columnMinKm: 0.1,
    columnMaxKm: 1,
    stratosphere: 'none',
    style: 'Lava with a small explosive part, like lava fountaining or minor ash emissions.',
    frequency: 'Somewhere in the world, small eruptions happen every day.',
    example: null,
  },
  {
    vei: 2,
    description: 'Moderate',
    minM3: 1e6,
    maxM3: 1e7,
    columnMinKm: 1,
    columnMaxKm: 5,
    stratosphere: 'none',
    style: 'Explosive bursts that throw ash and rock a few kilometers up.',
    frequency: 'Somewhere in the world, small eruptions happen every day.',
    example: null,
  },
  {
    vei: 3,
    description: 'Moderate to large',
    minM3: 1e7,
    maxM3: 1e8,
    columnMinKm: 3,
    columnMaxKm: 15,
    stratosphere: 'possible',
    style: 'A strong explosive eruption. Ash may reach the stratosphere.',
    frequency: 'From VEI 3 up, each step is about 6 to 7 times rarer than the one below.',
    example: null,
  },
  {
    vei: 4,
    description: 'Large',
    minM3: 1e8,
    maxM3: 1e9,
    columnMinKm: 10,
    columnMaxKm: 25,
    stratosphere: 'definite',
    style: 'A large explosive eruption with a column 10 to 25 km high.',
    frequency: 'From VEI 3 up, each step is about 6 to 7 times rarer than the one below.',
    example: {
      title: 'La Soufrière, St. Vincent, 2021',
      detail: 'Around 0.1 cubic kilometers, the size of a typical VEI 4.',
    },
  },
  {
    vei: 5,
    description: 'Very large',
    minM3: 1e9,
    maxM3: 1e10,
    columnMinKm: 25,
    columnMaxKm: null,
    stratosphere: 'significant',
    style: 'A cataclysmic, Plinian eruption with a column more than 25 km high.',
    frequency:
      'VEI 5 or larger happens about once every 20 years worldwide. Only 21 since A.D. 1500.',
    example: {
      title: 'Mount St. Helens, May 18, 1980',
      detail:
        'A VEI 5, but just barely. The column rose more than 24 km and the Plinian phase lasted 9 hours. 57 people died.',
    },
  },
  {
    vei: 6,
    description: 'Very large',
    minM3: 1e10,
    maxM3: 1e11,
    columnMinKm: 25,
    columnMaxKm: null,
    stratosphere: 'significant',
    style:
      'Ten times more material again. Pinatubo, a VEI 6, cooled the whole planet for two years.',
    frequency:
      'Since the mid-1800s, the largest eruptions anywhere have been a few low-end VEI 6s: Krakatau 1883, Katmai 1912, and Pinatubo 1991.',
    example: {
      title: 'Pinatubo, Philippines, June 15, 1991',
      detail:
        'The ash cloud rose 35 km. Global temperatures dropped by about 0.5 °C (1 °F) from 1991 to 1993.',
    },
  },
  {
    vei: 7,
    description: 'Very large',
    minM3: 1e11,
    maxM3: 1e12,
    columnMinKm: 25,
    columnMaxKm: null,
    stratosphere: 'significant',
    style:
      'At least 100 cubic kilometers of ash and pumice, with gases that circle the Earth many times.',
    frequency: 'About 1 to 2 per thousand years.',
    example: {
      title: 'Tambora, Indonesia, 1815',
      detail:
        'About 150 cubic kilometers of tephra. Tens of thousands of people died, and 1816 became the "year without a summer."',
    },
  },
  {
    vei: 8,
    description: 'Very large',
    minM3: 1e12,
    maxM3: null,
    columnMinKm: 25,
    columnMaxKm: null,
    stratosphere: 'significant',
    style: 'A "super eruption": more than 1,000 cubic kilometers.',
    frequency: 'Tens to hundreds of thousands of years apart. No VEI 8 has ever been witnessed.',
    example: {
      title: 'Yellowstone, 631,000 years ago',
      detail:
        'The eruption that formed Yellowstone Caldera was a VEI 8. An earlier one, 2.1 million years ago, erupted about 2,450 cubic kilometers.',
    },
  },
];

export const levelFor = (vei: number): VeiLevel =>
  VEI_LEVELS[Math.max(0, Math.min(8, Math.round(vei)))]!;

/** Single hue (volcano magenta), monotone lightness, VEI 0 to 8. At least 3:1 on the stage. */
export const VEI_COLORS = [
  '#8c556f',
  '#a75b81',
  '#c36093',
  '#de67a4',
  '#f76fb6',
  '#ff89c4',
  '#ffa8d1',
  '#ffc3de',
  '#fedeec',
] as const;

/** Text color that clears 4.5:1 on each ramp step. */
export const veiInk = (vei: number) => (vei <= 1 ? '#ffffff' : '#1a0710');

/* ---------------------------------------------------------------- *
 * Making volumes tangible                                          *
 * ---------------------------------------------------------------- */

/** An Olympic pool, 50 by 25 m and at least 2 m deep, holds at least this much (FINA facilities rules). */
export const OLYMPIC_POOL_M3 = 2500;
/** USGS: most large jet aircraft fly above 30,000 feet. */
export const JET_ALTITUDE_KM = 30000 * 0.0003048;

export const cubeEdgeM = (m3: number): number => Math.cbrt(m3);
export const pools = (m3: number): number => m3 / OLYMPIC_POOL_M3;

const round2 = (n: number) => {
  if (n === 0) return 0;
  const p = 10 ** (Math.floor(Math.log10(Math.abs(n))) - 1);
  return Math.round(n / p) * p;
};

/** "10,000 m³", "0.1 km³", "1,000 km³". */
export function formatVolume(m3: number): string {
  if (m3 < 1e8) return `${round2(m3).toLocaleString('en-US')} m³`;
  const km3 = m3 / 1e9;
  return `${km3 < 1 ? km3.toLocaleString('en-US', { maximumFractionDigits: 3 }) : round2(km3).toLocaleString('en-US')} km³`;
}

/** "a cube 215 m on each side", "a cube 2.2 km on each side". */
export function formatCube(m3: number): string {
  const e = cubeEdgeM(m3);
  if (e < 1000) return `${round2(e).toLocaleString('en-US')} m`;
  const km = e / 1000;
  return `${km < 10 ? km.toFixed(1).replace(/\.0$/, '') : Math.round(km).toLocaleString('en-US')} km`;
}

export function volumeRange(level: VeiLevel): string {
  if (level.maxM3 == null) return `over ${formatVolume(level.minM3)}`;
  if (level.minM3 === 0) return `under ${formatVolume(level.maxM3)}`;
  return `${formatVolume(level.minM3)} to ${formatVolume(level.maxM3)}`;
}

export function columnRange(level: VeiLevel): string {
  if (level.columnMaxKm == null) return `over ${level.columnMinKm} km`;
  if (level.columnMinKm === 0) return `under ${level.columnMaxKm * 1000} m`;
  if (level.columnMaxKm <= 1) return `${level.columnMinKm * 1000} m to ${level.columnMaxKm} km`;
  return `${level.columnMinKm} to ${level.columnMaxKm} km`;
}

/** A sentence that makes the level's volume range tangible. */
export function tangible(level: VeiLevel): string {
  if (level.vei === 0) return 'Less than about 4 Olympic swimming pools of ash and rock.';
  if (level.vei <= 3) {
    const lo = Math.round(pools(level.minM3));
    const hi = Math.round(pools(level.maxM3!));
    return `Enough to fill ${lo.toLocaleString('en-US')} to ${hi.toLocaleString('en-US')} Olympic swimming pools.`;
  }
  if (level.maxM3 == null)
    return `A pile of ash more than ${formatCube(level.minM3)} on each side, taller than jets fly.`;
  return `Enough to make a cube of ash ${formatCube(level.minM3)} to ${formatCube(level.maxM3)} on each side.`;
}

/**
 * Column height drawn in the scene, km. Inside the table's range; for VEI 5
 * and up the table only says "over 25 km", so those are drawn just above it,
 * with bigger ash clouds rather than taller columns.
 */
export const DRAWN_COLUMN_KM: Record<Vei, number> = {
  0: 0.06,
  1: 0.6,
  2: 3,
  3: 9,
  4: 18,
  5: 27,
  6: 31,
  7: 34,
  8: 36,
};

/** Real eruptions to mark on the volume scale (m³). */
export const VOLUME_MARKERS = [
  { label: 'La Soufrière 2021', m3: 0.1e9 },
  { label: 'Mount St. Helens 1980', m3: 1e9 },
  { label: 'Tambora 1815', m3: 150e9 },
  { label: 'Yellowstone, 2.1 million years ago', m3: 2450e9 },
] as const;

/** `5`, `VEI5`, `VEI 6`, or an example like `pinatubo`. Defaults to VEI 5. */
export function parseFocus(raw: string | undefined): Vei {
  const s = raw?.trim().toLowerCase() ?? '';
  const m = /^(?:vei\s*)?([0-8])$/.exec(s);
  if (m) return Number(m[1]) as Vei;
  if (/st\.?\s*helens|helens/.test(s)) return 5;
  if (/pinatubo|krakatau|krakatoa/.test(s)) return 6;
  if (/tambora/.test(s)) return 7;
  if (/yellowstone|super/.test(s)) return 8;
  if (/hawai|kilauea|kīlauea|lava/.test(s)) return 0;
  return 5;
}
