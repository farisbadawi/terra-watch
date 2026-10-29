/**
 * Reading NOAA MRMS tiles back into numbers, and painting precipitation the
 * way weather apps do: rain green to red, snow in blues, hail in magenta.
 *
 * Reflectivity tiles (conus_bref_qcd) use NCEP's continuous dBZ color scale;
 * this table was sampled from its legend (GetLegendGraphic), one entry per
 * dBZ. Precipitation type tiles (conus_pcpn_typ) use seven flat colors.
 */
const BREF_SCALE: Array<[number, number]> = [
  [-25, 0x928a65],
  [-24, 0x948d5d],
  [-23, 0x959053],
  [-22, 0x9b975b],
  [-21, 0xa09d65],
  [-20, 0xa6a46f],
  [-19, 0xabaa78],
  [-18, 0xb1b182],
  [-17, 0xb7b88b],
  [-16, 0xbebf95],
  [-15, 0xc4c59f],
  [-14, 0xcbcca9],
  [-13, 0xd1d3b3],
  [-12, 0xccceb4],
  [-11, 0xc5c8b4],
  [-10, 0xbec2b4],
  [-9, 0xb7bcb4],
  [-8, 0xb0b6b4],
  [-7, 0xaab1b4],
  [-6, 0xa5acb4],
  [-5, 0x9fa6b4],
  [-4, 0x9aa1b5],
  [-3, 0x949bb5],
  [-2, 0x8b94b2],
  [-1, 0x818db0],
  [0, 0x7785ad],
  [1, 0x6d7eaa],
  [2, 0x6477a8],
  [3, 0x5d71a6],
  [4, 0x576da4],
  [5, 0x5068a2],
  [6, 0x4a63a1],
  [7, 0x435e9f],
  [8, 0x486ca7],
  [9, 0x4d7cb1],
  [10, 0x528cbb],
  [11, 0x589bc4],
  [12, 0x5dabce],
  [13, 0x5bb4c6],
  [14, 0x59bcbe],
  [15, 0x57c4b4],
  [16, 0x54cdac],
  [17, 0x52d5a2],
  [18, 0x46d688],
  [19, 0x38d66c],
  [20, 0x2ad64f],
  [21, 0x1cd633],
  [22, 0x0fd617],
  [23, 0x0dc813],
  [24, 0x0db812],
  [25, 0x0ca811],
  [26, 0x0b9910],
  [27, 0x0b890f],
  [28, 0x0a800e],
  [29, 0x0a780c],
  [30, 0x0a6f0b],
  [31, 0x09670a],
  [32, 0x095f09],
  [33, 0x357507],
  [34, 0x669005],
  [35, 0x97aa03],
  [36, 0xc9c502],
  [37, 0xfadf00],
  [38, 0xfbd908],
  [39, 0xf7d011],
  [40, 0xf3c71b],
  [41, 0xeebd23],
  [42, 0xeab42d],
  [43, 0xedb225],
  [44, 0xf2b21c],
  [45, 0xf6b113],
  [46, 0xfab10a],
  [47, 0xfeb101],
  [48, 0xee0303],
  [49, 0xdb0606],
  [50, 0xc9090a],
  [51, 0xb60c0d],
  [52, 0xa41010],
  [53, 0xa40d0d],
  [54, 0xa70a0a],
  [55, 0xaa0607],
  [56, 0xae0304],
  [57, 0xb00000],
  [58, 0xfae6fe],
  [59, 0xf4cafd],
  [60, 0xefaefd],
  [61, 0xe992fc],
  [62, 0xe377fc],
  [63, 0xe874fc],
  [64, 0xed74fd],
  [65, 0xf374fd],
  [66, 0xf975fe],
  [67, 0xfe75ff],
  [68, 0x9d00f4],
  [69, 0x8c00ec],
  [70, 0x7c00e3],
  [71, 0x6b00db],
  [72, 0x5a00d3],
];

/** Nearest scale entry for every color at 5 bits per channel, built once (32,768 entries). */
let dbzTable: Int8Array | null = null;
function table(): Int8Array {
  if (dbzTable) return dbzTable;
  const t = new Int8Array(32768);
  const rgb = BREF_SCALE.map(([v, c]) => [v, (c >> 16) & 255, (c >> 8) & 255, c & 255] as const);
  for (let i = 0; i < 32768; i++) {
    const r = ((i >> 10) & 31) * 8 + 4;
    const g = ((i >> 5) & 31) * 8 + 4;
    const b = (i & 31) * 8 + 4;
    let best = 0;
    let bestD = Infinity;
    for (const [v, cr, cg, cb] of rgb) {
      const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    t[i] = best;
  }
  dbzTable = t;
  return t;
}

export function decodeDbz(r: number, g: number, b: number): number {
  return table()[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)]!;
}

export const PTYPE = { rain: 0, snow: 1, hail: 2 } as const;
export type Ptype = (typeof PTYPE)[keyof typeof PTYPE];

/** MRMS precipitation type colors (legend): every rain kind reads as rain, then snow and hail. */
const PTYPE_COLORS: Array<[number, Ptype]> = [
  [0x0450a4, PTYPE.rain], // warm stratiform rain
  [0xc8c8c8, PTYPE.snow], // snow
  [0xff3232, PTYPE.rain], // convective rain
  [0x960096, PTYPE.hail], // hail
  [0x6effff, PTYPE.rain], // cool stratiform rain
  [0x00f900, PTYPE.rain], // tropical stratiform rain
  [0x009700, PTYPE.rain], // tropical convective rain
];

export function decodePtype(r: number, g: number, b: number): Ptype {
  let best: Ptype = PTYPE.rain;
  let bestD = Infinity;
  for (const [c, kind] of PTYPE_COLORS) {
    const d = (r - ((c >> 16) & 255)) ** 2 + (g - ((c >> 8) & 255)) ** 2 + (b - (c & 255)) ** 2;
    if (d < bestD) {
      bestD = d;
      best = kind;
    }
  }
  return best;
}

type Rgba = [number, number, number, number];
type Ramp = Array<[number, Rgba]>;

const hex = (c: number, a: number): Rgba => [(c >> 16) & 255, (c >> 8) & 255, c & 255, a];

export const RAIN_RAMP: Ramp = [
  [8, hex(0x5fd3a0, 0)],
  [12, hex(0x5fd3a0, 120)],
  [20, hex(0x2fbf5a, 185)],
  [28, hex(0x1f9e3a, 215)],
  [34, hex(0xa8d530, 230)],
  [40, hex(0xffd60a, 240)],
  [45, hex(0xff9f0a, 245)],
  [50, hex(0xff453a, 250)],
  [55, hex(0xd70015, 255)],
  [60, hex(0xd63ccf, 255)],
  [66, hex(0x8a3ffc, 255)],
];

export const SNOW_RAMP: Ramp = [
  [5, hex(0xc9e6ff, 0)],
  [8, hex(0xc9e6ff, 130)],
  [15, hex(0x9fd0ff, 190)],
  [22, hex(0x63a9ff, 220)],
  [30, hex(0x2f7cf0, 240)],
  [38, hex(0x2a45c8, 250)],
];

export const HAIL_RAMP: Ramp = [
  [30, hex(0xff5fd2, 230)],
  [50, hex(0xff2fb4, 250)],
  [60, hex(0xffe0f6, 255)],
];

function rampAt(ramp: Ramp, v: number): Rgba {
  if (v <= ramp[0]![0]) return ramp[0]![1];
  for (let i = 1; i < ramp.length; i++) {
    const [v1, c1] = ramp[i]!;
    if (v <= v1) {
      const [v0, c0] = ramp[i - 1]!;
      const t = (v - v0) / (v1 - v0);
      return [
        c0[0] + (c1[0] - c0[0]) * t,
        c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t,
        c0[3] + (c1[3] - c0[3]) * t,
      ];
    }
  }
  return ramp[ramp.length - 1]![1];
}

export function precipColor(kind: Ptype, dbz: number): Rgba {
  return rampAt(kind === PTYPE.snow ? SNOW_RAMP : kind === PTYPE.hail ? HAIL_RAMP : RAIN_RAMP, dbz);
}

/** Legend stops (opaque, light to heavy) for the weather bar. */
export const legendStops = (ramp: Ramp) =>
  ramp
    .filter(([, c]) => c[3] > 0)
    .map(([, c]) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`);
