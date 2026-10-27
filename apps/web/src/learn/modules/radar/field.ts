/**
 * The simulated radar. Data lives on a polar grid exactly like a WSR-88D
 * sweep (0.5 degree radials, 250 m gates), so storms come out beam shaped and
 * blocky the way real radar does, never as smooth blobs.
 *
 * Storms are built from simple pieces in storm relative coordinates (forward
 * along the motion, left of it): an elliptical core, a forward flank, a
 * spiral hook around the mesocyclone, a debris ball. Fractal noise warps
 * their edges and roughens their insides, each gate adds its own error, and
 * the radar only measures the part of the wind along its beam.
 *
 * Coordinates are km east (x) and north (y) of the radar. Azimuths are
 * clockwise from north. Velocities are stored in knots, positive away.
 */

import { hashSigned, noiseTex, type NoiseTex } from './noise';
import { AZ_STEP_DEG, GATE_KM, KT_PER_MS, rankine, smoothstep } from './science';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PolarField {
  readonly nAz: number;
  readonly nR: number;
  readonly gateKm: number;
  readonly azStepDeg: number;
  readonly dbz: Float32Array;
  readonly vel: Float32Array;
  readonly cc: Float32Array;
  /** Increments whenever the data changes, so views know to redraw. */
  version: number;
}

const DEG = Math.PI / 180;
const N_AZ = Math.round(360 / AZ_STEP_DEG);
const SIN = new Float64Array(N_AZ);
const COS = new Float64Array(N_AZ);
for (let a = 0; a < N_AZ; a++) {
  const az = (a + 0.5) * AZ_STEP_DEG * DEG;
  SIN[a] = Math.sin(az);
  COS[a] = Math.cos(az);
}

export function createField(maxRangeKm: number): PolarField {
  const nR = Math.ceil(maxRangeKm / GATE_KM);
  const size = N_AZ * nR;
  return {
    nAz: N_AZ,
    nR,
    gateKm: GATE_KM,
    azStepDeg: AZ_STEP_DEG,
    dbz: new Float32Array(size).fill(Number.NaN),
    vel: new Float32Array(size).fill(Number.NaN),
    cc: new Float32Array(size).fill(Number.NaN),
    version: 0,
  };
}

/** Index of the gate holding a point, or -1 beyond the last gate. */
export function gateIndex(field: PolarField, x: number, y: number): number {
  const r = Math.hypot(x, y);
  const ri = Math.floor(r / field.gateKm);
  if (ri >= field.nR) return -1;
  let az = Math.atan2(x, y) / DEG;
  if (az < 0) az += 360;
  const ai = Math.floor(az / field.azStepDeg) % field.nAz;
  return ai * field.nR + ri;
}

export interface Sample {
  dbz: number;
  vel: number;
  cc: number;
}

export interface SceneModel {
  /** Where this scene can have echo, in radar coordinates. */
  readonly bounds: Box;
  /** Smaller boxes to sweep instead of the whole bounds, when echo is in separate places. */
  readonly regions?: readonly Box[];
  /**
   * Echo fixed to the radar (bugs, clutter) that only changes once per scan.
   * It is swept once, cached, and copied in before the scene's own regions.
   */
  readonly backdrop?: Backdrop;
  /**
   * Fill `out` for the gate centered at (x, y), `range` km from the radar.
   * `gi` and `scan` seed the gate's own random error. Return false for no
   * echo, or null to keep the backdrop's value at this gate.
   */
  sample(
    x: number,
    y: number,
    range: number,
    gi: number,
    scan: number,
    out: Sample,
  ): boolean | null;
}

const wrapPi = (a: number) => {
  let v = a % (2 * Math.PI);
  if (v > Math.PI) v -= 2 * Math.PI;
  if (v < -Math.PI) v += 2 * Math.PI;
  return v;
};

/** The radials and gates that can intersect a box. */
export function polarSpan(
  box: Box,
  field: Pick<PolarField, 'nR' | 'gateKm' | 'azStepDeg' | 'nAz'>,
): { a0: number; a1: number; r0: number; r1: number } {
  const corners: Array<[number, number]> = [
    [box.x0, box.y0],
    [box.x1, box.y0],
    [box.x0, box.y1],
    [box.x1, box.y1],
  ];
  const far = Math.max(...corners.map(([x, y]) => Math.hypot(x, y)));
  const r1 = Math.min(field.nR - 1, Math.ceil(far / field.gateKm));
  const inside = box.x0 <= 0 && box.x1 >= 0 && box.y0 <= 0 && box.y1 >= 0;
  if (inside) return { a0: 0, a1: field.nAz - 1, r0: 0, r1 };
  const nx = Math.max(box.x0, Math.min(0, box.x1));
  const ny = Math.max(box.y0, Math.min(0, box.y1));
  const near = Math.hypot(nx, ny);
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const center = Math.atan2(cx, cy);
  let lo = 0;
  let hi = 0;
  for (const [x, y] of corners) {
    const rel = wrapPi(Math.atan2(x, y) - center);
    lo = Math.min(lo, rel);
    hi = Math.max(hi, rel);
  }
  const step = field.azStepDeg * DEG;
  return {
    a0: Math.floor((center + lo) / step) - 1,
    a1: Math.ceil((center + hi) / step) + 1,
    r0: Math.max(0, Math.floor(near / field.gateKm) - 1),
    r1,
  };
}

const scratch: Sample = { dbz: 0, vel: 0, cc: 0 };

export interface Backdrop {
  key: string;
  model: SceneModel;
}

const backdrops = new Map<string, Pick<PolarField, 'dbz' | 'vel' | 'cc'>>();

function backdropData(field: PolarField, b: Backdrop, scan: number) {
  const key = `${b.key}:${scan}:${field.nR}`;
  let data = backdrops.get(key);
  if (!data) {
    const tmp = createField(field.nR * field.gateKm);
    sweep(tmp, b.model, scan);
    data = { dbz: tmp.dbz, vel: tmp.vel, cc: tmp.cc };
    // A handful of scans is plenty: a playing loop only ever needs the next one.
    if (backdrops.size >= 6) backdrops.delete(backdrops.keys().next().value!);
    backdrops.set(key, data);
  }
  return data;
}

/** Sweep the radar: evaluate the scene at every gate that can see it. */
export function sweep(field: PolarField, model: SceneModel, scan = 0): void {
  const { dbz, vel, cc, nR, nAz, gateKm } = field;
  if (model.backdrop) {
    const bg = backdropData(field, model.backdrop, scan);
    dbz.set(bg.dbz);
    vel.set(bg.vel);
    cc.set(bg.cc);
  } else {
    dbz.fill(Number.NaN);
    vel.fill(Number.NaN);
    cc.fill(Number.NaN);
  }
  const regions = model.regions ?? [model.bounds];
  for (let q = 0; q < regions.length; q++) {
    const b = regions[q]!;
    const span = polarSpan(b, field);
    for (let k = span.a0; k <= span.a1; k++) {
      const a = ((k % nAz) + nAz) % nAz;
      const s = SIN[a]!;
      const c = COS[a]!;
      const base = a * nR;
      for (let r = span.r0; r <= span.r1; r++) {
        const range = (r + 0.5) * gateKm;
        const x = range * s;
        const y = range * c;
        if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
        const gi = base + r;
        const hit = model.sample(x, y, range, gi, scan, scratch);
        if (hit) {
          dbz[gi] = scratch.dbz;
          vel[gi] = scratch.vel;
          cc[gi] = scratch.cc;
        } else if (hit === false && model.backdrop) {
          dbz[gi] = Number.NaN;
          vel[gi] = Number.NaN;
          cc[gi] = Number.NaN;
        }
      }
    }
  }
  field.version++;
}

export interface CoupletReading {
  /** Strongest wind toward the radar, knots (negative). */
  inbound: number;
  /** Strongest wind away from the radar, knots (positive). */
  outbound: number;
  inAt: [number, number];
  outAt: [number, number];
  /** Distance between the two peaks, km. */
  separationKm: number;
}

/** What a forecaster reads off the screen: the velocity extremes near a point. */
export function measureCouplet(
  field: PolarField,
  cx: number,
  cy: number,
  radiusKm: number,
): CoupletReading {
  const box = { x0: cx - radiusKm, y0: cy - radiusKm, x1: cx + radiusKm, y1: cy + radiusKm };
  const span = polarSpan(box, field);
  let vin = 0;
  let vout = 0;
  let inAt: [number, number] = [cx, cy];
  let outAt: [number, number] = [cx, cy];
  const r2 = radiusKm * radiusKm;
  for (let k = span.a0; k <= span.a1; k++) {
    const a = ((k % field.nAz) + field.nAz) % field.nAz;
    for (let r = span.r0; r <= span.r1; r++) {
      const range = (r + 0.5) * field.gateKm;
      const x = range * SIN[a]!;
      const y = range * COS[a]!;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      const v = field.vel[a * field.nR + r]!;
      if (!Number.isFinite(v)) continue;
      if (v < vin) {
        vin = v;
        inAt = [x, y];
      }
      if (v > vout) {
        vout = v;
        outAt = [x, y];
      }
    }
  }
  return {
    inbound: vin,
    outbound: vout,
    inAt,
    outAt,
    separationKm: Math.hypot(inAt[0] - outAt[0], inAt[1] - outAt[1]),
  };
}

/** The extremes of a product within a radius, for tests and readouts. */
export function extremes(
  field: PolarField,
  product: 'dbz' | 'vel' | 'cc',
  cx: number,
  cy: number,
  radiusKm: number,
  /** Only count gates with at least this much reflectivity. */
  minDbz = -Infinity,
): { min: number; max: number; count: number } {
  const data = field[product];
  const box = { x0: cx - radiusKm, y0: cy - radiusKm, x1: cx + radiusKm, y1: cy + radiusKm };
  const span = polarSpan(box, field);
  let min = Infinity;
  let max = -Infinity;
  let count = 0;
  const r2 = radiusKm * radiusKm;
  for (let k = span.a0; k <= span.a1; k++) {
    const a = ((k % field.nAz) + field.nAz) % field.nAz;
    for (let r = span.r0; r <= span.r1; r++) {
      const range = (r + 0.5) * field.gateKm;
      const dx = range * SIN[a]! - cx;
      const dy = range * COS[a]! - cy;
      if (dx * dx + dy * dy > r2) continue;
      const v = data[a * field.nR + r]!;
      if (!Number.isFinite(v)) continue;
      if (minDbz > -Infinity && !(field.dbz[a * field.nR + r]! >= minDbz)) continue;
      count++;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  return { min, max, count };
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** How far from the radar bugs and clutter can show. */
const ENV_KM = 35;

const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

const db = (z: number) => 10 * Math.log10(z);
const lin = (dbz: number) => Math.exp(dbz * 0.23025850929940458);

/** Storm axes: forward along the motion and to its left. */
export interface Frame {
  ox: number;
  oy: number;
  hx: number;
  hy: number;
}

export function frame(ox: number, oy: number, headingDeg: number): Frame {
  return { ox, oy, hx: Math.sin(headingDeg * DEG), hy: Math.cos(headingDeg * DEG) };
}

/** Storm coordinates (forward, left) to radar coordinates. */
export function toWorld(f: Frame, fwd: number, left: number): [number, number] {
  return [f.ox + fwd * f.hx - left * f.hy, f.oy + fwd * f.hy + left * f.hx];
}

const radialKt = (u: number, v: number, x: number, y: number, range: number) =>
  ((u * x + v * y) / range) * KT_PER_MS;

/** Rain is uniform (high CC); edges with little signal get noisy and dip. */
function rainCc(dbz: number, n: number, g: number): number {
  let cc = 0.991 + 0.004 * n + 0.006 * g;
  if (dbz < 22) cc -= (22 - dbz) * 0.003 * (1 + 1.6 * Math.abs(g));
  return cc;
}

/**
 * Things near the radar every forecaster learns to ignore: speckles of bugs
 * and birds in clear air (low CC) and ground clutter right around the site.
 */
class Environment {
  private readonly bugs: NoiseTex;
  private readonly clutter: NoiseTex;
  constructor(
    seed: number,
    private readonly bugsKm = ENV_KM - 1,
  ) {
    this.bugs = noiseTex(seed + 71, 2.2, 3);
    this.clutter = noiseTex(seed + 113, 0.9, 2);
  }

  /** Linear Z from clear air echo at a gate (0 beyond its reach). */
  bugsZ(x: number, y: number, range: number, g: number): number {
    if (range > this.bugsKm) return 0;
    const d = 3 + 12 * this.bugs.sample(x, y) + 5 * g - 0.46 * range;
    return d > 2 ? lin(d) : 0;
  }

  /** Ground clutter: returns dBZ or NaN. */
  clutterDbz(x: number, y: number, range: number, g: number): number {
    if (range > 9 || range < 0.6) return Number.NaN;
    const n = this.clutter.sample(x * 1.4, y * 1.4);
    if (n < 0.38 + range * 0.03) return Number.NaN;
    return 24 + 30 * (n - 0.38) + 6 * g;
  }
}

/** Bugs and clutter on their own, swept once per scan as a backdrop. */
class EnvironmentModel implements SceneModel {
  readonly bounds: Box;
  constructor(
    private readonly env: Environment,
    km: number,
  ) {
    this.bounds = { x0: -km, y0: -km, x1: km, y1: km };
  }

  sample(x: number, y: number, range: number, gi: number, scan: number, out: Sample): boolean {
    return envSample(this.env, x, y, range, gi, scan, out);
  }
}

function envSample(
  env: Environment,
  x: number,
  y: number,
  range: number,
  gi: number,
  scan: number,
  out: Sample,
): boolean {
  const g1 = hashSigned(gi, scan, 1);
  const g2 = hashSigned(gi, scan, 2);
  const g3 = hashSigned(gi, scan, 3);
  const clutter = env.clutterDbz(x, y, range, g1);
  if (Number.isFinite(clutter)) {
    out.dbz = clutter;
    out.vel = 1.5 * g2;
    out.cc = 0.62 + 0.18 * g3;
    return true;
  }
  const z = env.bugsZ(x, y, range, g1);
  if (z <= 0) return false;
  out.dbz = db(z);
  if (out.dbz < 5) return false;
  out.vel = radialKt(-3, 5, x, y, range) + 3 * g2;
  out.cc = 0.42 + 0.22 * g3;
  return true;
}

/** Bugs and clutter belong to the radar site, not the storm, so every scene shares them. */
const ENV_SEED = 5;

function envBackdrop(_seed: number, km = ENV_KM): { env: Environment; backdrop: Backdrop } {
  const env = new Environment(ENV_SEED, km - 1);
  return { env, backdrop: { key: `env:${km}`, model: new EnvironmentModel(env, km) } };
}

// ---------------------------------------------------------------------------
// Supercell
// ---------------------------------------------------------------------------

export type SupercellVariant = 'auto' | 'broad' | 'tornadic';

export interface SupercellSpec {
  /** Mesocyclone position at minute 0, km east and north of the radar. */
  start: [number, number];
  /** Direction of motion, degrees clockwise from north. */
  headingDeg: number;
  /** km per simulated minute. */
  speed: number;
  minute: number;
  seed: number;
  variant?: SupercellVariant;
  /** Bugs, birds, and clutter near the radar. */
  environment?: boolean;
}

export interface SupercellState {
  grow: number;
  mature: number;
  hail: number;
  flank: number;
  anvil: number;
  notch: number;
  /** How far the hook has wrapped, degrees. */
  sweep: number;
  hook: number;
  rfd: number;
  debris: number;
  mesoR: number;
  mesoV: number;
  tightR: number;
  tightV: number;
  torR: number;
  torV: number;
  inflow: number;
  rearFlank: number;
}

/** How developed each part of the storm is at a minute (0 to 40). */
export function supercellState(minute: number, variant: SupercellVariant = 'auto'): SupercellState {
  const t = minute;
  const pendant = smoothstep(24, 31, t);
  const hook = smoothstep(29, 36, t);
  const s: SupercellState = {
    grow: smoothstep(0, 9, t),
    mature: smoothstep(5, 18, t),
    hail: smoothstep(10, 15, t),
    flank: smoothstep(11, 21, t),
    anvil: smoothstep(13, 26, t),
    notch: smoothstep(17, 24, t),
    sweep: 80 * pendant + 145 * hook,
    hook: Math.max(pendant * 0.75, hook),
    rfd: hook,
    debris: smoothstep(37.4, 39.6, t),
    mesoR: 4.8 - 1.8 * smoothstep(20, 35, t),
    mesoV: 14 * smoothstep(15, 25, t) + 2 * smoothstep(27, 36, t),
    tightR: 0.9,
    tightV: 26 * smoothstep(31, 36, t),
    torR: 0.2,
    torV: 76 * smoothstep(35.4, 38.4, t),
    inflow: smoothstep(15, 24, t),
    rearFlank: smoothstep(19, 28, t),
  };
  if (variant === 'broad') {
    s.mesoR = 4.4;
    s.mesoV = 17;
    s.tightV = 0;
    s.torV = 0;
    s.debris = 0;
  }
  if (variant === 'tornadic') {
    s.debris = 1;
    s.torV = 76;
  }
  return s;
}

/** The hook's center, where the tornado forms, in storm coordinates. */
export const TORNADO_AT: readonly [number, number] = [0.5, -0.3];

const HOOK_FROM = 110;
const HOOK_SPAN = 225;
/** Hook arm radius (km from the tornado point) and half width along the arm. */
const armRadius = (s: number) => 5.6 - 4.5 * Math.pow(s, 0.85);
const armWidth = (s: number) => 1.9 - 1.15 * s;

/** A point along the hook arm, 0 at its root and 1 at its tip, in storm coordinates. */
export function hookPoint(s: number): [number, number] {
  const theta = (HOOK_FROM + HOOK_SPAN * s) * DEG;
  const r = armRadius(s);
  return [TORNADO_AT[0] + r * Math.cos(theta), TORNADO_AT[1] + r * Math.sin(theta)];
}

export interface SupercellFeatures {
  meso: [number, number];
  core: [number, number];
  hail: [number, number];
  flank: [number, number];
  notch: [number, number];
  pendant: [number, number];
  hookTip: [number, number];
  tornado: [number, number];
  frame: Frame;
}

export function supercellPosition(spec: SupercellSpec): Frame {
  const h = frame(0, 0, spec.headingDeg);
  const d = spec.speed * spec.minute;
  return frame(spec.start[0] + h.hx * d, spec.start[1] + h.hy * d, spec.headingDeg);
}

/** Where each part of the storm is, in radar coordinates, for labels and tests. */
export function supercellFeatures(spec: SupercellSpec): SupercellFeatures {
  const f = supercellPosition(spec);
  const st = supercellState(spec.minute, spec.variant);
  const tipS = Math.min(1, st.sweep / HOOK_SPAN);
  return {
    frame: f,
    meso: [f.ox, f.oy],
    core: toWorld(f, 0.2 + 1.6 * st.mature, 1.6 + 3 * st.mature),
    hail: toWorld(f, 0.8, 3),
    flank: toWorld(f, 15, 7.5),
    notch: toWorld(f, 3.6, -1.8),
    pendant: toWorld(f, ...hookPoint(Math.min(tipS, 0.42))),
    hookTip: toWorld(f, ...hookPoint(Math.max(0.05, tipS - 0.04))),
    tornado: toWorld(f, TORNADO_AT[0], TORNADO_AT[1]),
  };
}

/** Beam smoothing: offsets across the beam (degrees) and their weights. */
const BEAM_OFFSETS = [-0.55, -0.28, 0, 0.28, 0.55].map((d) => d * DEG);
const BEAM_WEIGHTS = [0.1, 0.22, 0.36, 0.22, 0.1];

export class SupercellModel implements SceneModel {
  readonly bounds: Box;
  readonly st: SupercellState;
  readonly f: Frame;
  private readonly warpA: NoiseTex;
  private readonly warpB: NoiseTex;
  private readonly detail: NoiseTex;
  private readonly mid: NoiseTex;
  private readonly fine: NoiseTex;
  private readonly streak: NoiseTex;
  private readonly turbU: NoiseTex;
  private readonly turbV: NoiseTex;
  private readonly turbF: NoiseTex;
  private readonly env: Environment | null;
  private readonly tor: [number, number];

  constructor(spec: SupercellSpec) {
    this.st = supercellState(spec.minute, spec.variant);
    this.f = supercellPosition(spec);
    const s = spec.seed;
    this.warpA = noiseTex(s + 1, 5, 3);
    this.warpB = noiseTex(s + 2, 5, 3);
    this.detail = noiseTex(s + 3, 2.4, 4);
    this.mid = noiseTex(s + 7, 6, 3);
    this.fine = noiseTex(s + 8, 1.1, 2);
    this.streak = noiseTex(s + 4, 3.5, 4);
    this.turbU = noiseTex(s + 5, 2.6, 4);
    this.turbV = noiseTex(s + 6, 2.6, 4);
    this.turbF = noiseTex(s + 9, 1.2, 2);
    const bd = spec.environment ? envBackdrop(s) : null;
    this.env = bd?.env ?? null;
    this.backdrop = bd?.backdrop;
    this.tor = toWorld(this.f, TORNADO_AT[0], TORNADO_AT[1]);
    // The storm spans about 12 km behind to 46 km ahead, 14 km right to 22 km left.
    const pts = [
      toWorld(this.f, -12, -14),
      toWorld(this.f, -12, 22),
      toWorld(this.f, 46, -14),
      toWorld(this.f, 46, 22),
    ];
    const storm: Box = {
      x0: Math.min(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])),
      x1: Math.max(...pts.map((p) => p[0])),
      y1: Math.max(...pts.map((p) => p[1])),
    };
    const near: Box = { x0: -ENV_KM, y0: -ENV_KM, x1: ENV_KM, y1: ENV_KM };
    this.regions = [storm];
    this.bounds = this.env ? union(storm, near) : storm;
  }

  readonly regions: readonly Box[];
  readonly backdrop?: Backdrop;

  /** Small vortices are narrower than the beam: average them across it. */
  private smallVortexKt(x: number, y: number, range: number): number {
    const st = this.st;
    if (st.tightV <= 0 && st.torV <= 0) return 0;
    const dx0 = x - this.tor[0];
    const dy0 = y - this.tor[1];
    const reach = 6 + range * 0.02;
    if (dx0 * dx0 + dy0 * dy0 > reach * reach) return 0;
    const { hx, hy } = this.f;
    let sum = 0;
    for (let i = 0; i < BEAM_OFFSETS.length; i++) {
      const o = BEAM_OFFSETS[i]!;
      const c = Math.cos(o);
      const s = Math.sin(o);
      // Rotate the gate about the radar by the offset: a point elsewhere in the beam.
      const px = x * c + y * s;
      const py = -x * s + y * c;
      const ddx = px - this.tor[0];
      const ddy = py - this.tor[1];
      // Into storm axes, spin, back out.
      const fwd = ddx * hx + ddy * hy;
      const left = -ddx * hy + ddy * hx;
      const [a1, b1] = rankine(fwd, left, st.tightR, st.tightV, true, 1.8);
      const [a2, b2] = rankine(fwd, left, st.torR, st.torV, true, 2);
      const uf = a1 + a2;
      const ul = b1 + b2;
      const u = uf * hx - ul * hy;
      const v = uf * hy + ul * hx;
      sum += ((u * px + v * py) / range) * BEAM_WEIGHTS[i]!;
    }
    return sum * KT_PER_MS;
  }

  /** Could any part of the storm reach this point? A cheap test before the real work. */
  private reaches(f: number, l: number): boolean {
    const st = this.st;
    const m = st.mature;
    const grow = 0.8 + 0.2 * st.grow;
    const sx = (2.8 + 3.6 * m) * grow + 2.8;
    const sy = (2.6 + 1.7 * m) * grow + 2.8;
    if (((f - 0.2 - 1.6 * m) / sx) ** 2 + ((l - 1.6 - 3 * m) / sy) ** 2 < 2.4) return true;
    if (st.flank > 0 && f > -4 && f < 33 && l > -2.5 && l < 17) return true;
    if (st.anvil > 0 && ((f - 23) / 22) ** 2 + ((l - 9) / 12.5) ** 2 < 1.7) return true;
    if (st.rearFlank > 0 && ((f + 2.4) / 7.2) ** 2 + ((l + 2.4) / 6) ** 2 < 2.2) return true;
    if (st.hook > 0 || st.debris > 0) return (f - 0.5) ** 2 + (l + 0.3) ** 2 < 72;
    return false;
  }

  sample(
    x: number,
    y: number,
    range: number,
    gi: number,
    scan: number,
    out: Sample,
  ): boolean | null {
    const st = this.st;
    const { ox, oy, hx, hy } = this.f;
    const dx = x - ox;
    const dy = y - oy;
    const f0 = dx * hx + dy * hy;
    const l0 = -dx * hy + dy * hx;
    // Away from the storm, keep whatever the backdrop has (bugs, clutter, or nothing).
    if (!this.reaches(f0, l0)) return this.backdrop ? null : false;
    const g1 = hashSigned(gi, scan, 1);
    const g2 = hashSigned(gi, scan, 2);
    const g3 = hashSigned(gi, scan, 3);

    // Ragged edges: warp the storm's coordinates by fractal noise.
    const det = this.detail.sample(f0, l0);
    const mid = this.mid.sample(f0, l0);
    const fine = this.fine.sample(f0, l0);
    const f = f0 + 1.9 * this.warpA.sample(f0 + 11, l0 - 5) + 0.5 * det;
    const l = l0 + 1.9 * this.warpB.sample(f0 - 7, l0 + 13) - 0.5 * fine;

    let zw = 0;
    let zh = 0;
    let zn = 0;
    let debrisZ = 0;

    // Inflow notch and clear slot: carve the core and flank, not the hook.
    let carve = 0;
    if (st.notch > 0) {
      const edge = 0.9 + 0.11 * Math.max(f, 0);
      carve +=
        44 *
        st.notch *
        smoothstep(-2.8, 0.4, f) *
        smoothstep(30, 9, f) *
        smoothstep(0.5, -1.5, l - edge);
    }

    // The hook arm, in polar coordinates around the tornado point.
    const tf = f - TORNADO_AT[0];
    const tl = l - TORNADO_AT[1];
    const rho = Math.hypot(tf, tl);
    let phi = Math.atan2(tl, tf) / DEG;
    if (phi < 0) phi += 360;
    const theta = phi < 60 ? phi + 360 : phi;
    if (st.hook > 0) {
      const end = HOOK_FROM + st.sweep;
      if (theta >= HOOK_FROM - 25 && theta <= end + 12) {
        const s = Math.max(0, Math.min(1, (theta - HOOK_FROM) / HOOK_SPAN));
        const rr = armRadius(s);
        const ww = armWidth(s) * (1 + 0.25 * mid);
        const d = (rho - rr) / ww;
        const taper =
          smoothstep(end + 12, end - 10, theta) * smoothstep(HOOK_FROM - 25, HOOK_FROM + 5, theta);
        if (taper > 0 && d * d < 9) {
          zw += st.hook * taper * lin(49 - 9 * s + 4 * det + 3 * mid - 14 * d * d);
        }
        if (st.rfd > 0 && theta > 140 && rho < rr - 0.4 * ww) {
          carve +=
            20 *
            st.rfd *
            smoothstep(rr - 0.4 * ww, rr - 1.3 * ww, rho) *
            smoothstep(140, 175, theta);
        }
      }
    }

    // The core: a young cell that grows, stretches, and drifts left of the updraft.
    {
      const m = st.mature;
      const cx = 0.2 + 1.6 * m;
      const cy = 1.6 + 3 * m;
      const sx = (2.8 + 3.6 * m) * (0.8 + 0.2 * st.grow);
      const sy = (2.6 + 1.7 * m) * (0.8 + 0.2 * st.grow);
      const d2 = ((f - cx) / sx) ** 2 + ((l - cy) / sy) ** 2;
      if (d2 < 4) zw += lin(33 + 21 * st.grow + 4 * m + 5 * mid + 3.5 * det - 27 * d2 - carve);
    }
    if (st.hail > 0) {
      const d2 = ((f - 0.8) / 2.1) ** 2 + ((l - 3) / 1.7) ** 2;
      if (d2 < 4) zh += st.hail * lin(68 + 3 * det + 2.5 * fine - 21 * d2 - carve);
    }
    if (st.rearFlank > 0) {
      // Light rain under the rear flank, where the outbound side of the rotation is.
      const d2 = ((f + 2.4) / 4.4) ** 2 + ((l + 2.4) / 3.2) ** 2;
      if (d2 < 4) zw += st.rearFlank * lin(19 + 6 * mid + 4 * det - 12 * d2);
    }
    if (st.flank > 0) {
      // Forward flank, angled a little to the left as it runs downwind.
      const a = -10 * DEG;
      const ff = f - 12;
      const fl = l - 6.8;
      const u = ff * Math.cos(a) - fl * Math.sin(a);
      const w = ff * Math.sin(a) + fl * Math.cos(a);
      const d2 = (u / 13) ** 2 + (w / 5.4) ** 2;
      if (d2 < 4) zw += st.flank * lin(41 + 6 * mid + 5 * det - 21 * d2 - carve);
    }
    if (st.anvil > 0) {
      const d2 = ((f - 23) / 19) ** 2 + ((l - 9) / 9.5) ** 2;
      if (d2 < 4) {
        const streaks = this.streak.sample(f0 * 0.32, l0 * 1.25);
        zw += st.anvil * lin(30 + 8 * streaks + 3 * det - 24 * d2 - carve * 0.6);
      }
    }
    if (st.debris > 0) {
      const d2 = (rho / 0.85) ** 2;
      if (d2 < 4) {
        debrisZ = st.debris * lin(55 + 2 * det - 26 * d2);
        zn += debrisZ;
      }
    }

    let bugs = 0;
    if (this.env) {
      const clutter = this.env.clutterDbz(x, y, range, g1);
      if (Number.isFinite(clutter)) {
        out.dbz = clutter;
        out.vel = 1.5 * g2;
        out.cc = 0.62 + 0.18 * g3;
        return true;
      }
      bugs = this.env.bugsZ(x, y, range, g1);
      zn += bugs;
    }

    const z = zw + zh + zn;
    if (z <= 0) return false;
    const dbz = db(z) + 1.9 * g1 + 1.6 * fine;
    if (dbz < 5) return false;

    // CC: rain is uniform, hail lowers it, bugs and debris crush it.
    const fn = zn / z;
    const fh = zh / z;
    let cc = rainCc(dbz, 0.6 * det + 0.6 * fine, g2) - fh * (0.035 + 0.03 * (det + 1) + 0.025 * g3);
    if (fn > 0) {
      const target = debrisZ > bugs ? 0.53 + 0.13 * g3 + 0.05 * det : 0.42 + 0.22 * g3;
      cc = cc * (1 - fn) + target * fn;
    }

    // Wind, storm relative, in storm axes: mesocyclone, inflow, a light breeze, turbulence.
    const [mu, mv] = rankine(f0, l0, st.mesoR, st.mesoV, true, 1.7);
    const tq = this.turbF.sample(f0, l0);
    let uf = mu - 2 + 4.2 * this.turbU.sample(f0, l0) + 2 * tq + 1.6 * g3;
    let ul = mv + 3 + 4.2 * this.turbV.sample(f0, l0) - 2 * tq + 1.6 * g2;
    if (st.inflow > 0) {
      const w = Math.exp(-(((f0 - 5) / 8) ** 2) - ((l0 + 6) / 6) ** 2) * 11 * st.inflow;
      uf += -0.3 * w;
      ul += 0.95 * w;
    }
    const u = uf * hx - ul * hy;
    const v = uf * hy + ul * hx;
    let vel = radialKt(u, v, x, y, range) + this.smallVortexKt(x, y, range);
    // Debris and bugs are carried by the same air, so they share the wind.
    if (fn > 0.6 && debrisZ === 0) vel = vel * 0.8 + 3 * g1;

    out.dbz = dbz;
    out.vel = vel;
    out.cc = cc;
    return true;
  }
}

// ---------------------------------------------------------------------------
// Velocity toy: one vortex inside a patch of rain
// ---------------------------------------------------------------------------

export type VortexSize = 'broad' | 'tight';

export interface VortexSpec {
  at: [number, number];
  size: VortexSize;
  ccw: boolean;
  seed: number;
}

export const VORTEX = {
  broad: { coreKm: 3.4, vmax: 26 },
  tight: { coreKm: 0.32, vmax: 58 },
} as const;

export class VortexModel implements SceneModel {
  readonly bounds: Box;
  private readonly detail: NoiseTex;
  private readonly warp: NoiseTex;
  private readonly turbU: NoiseTex;
  private readonly turbV: NoiseTex;

  constructor(private readonly spec: VortexSpec) {
    const [px, py] = spec.at;
    this.bounds = { x0: px - 13, y0: py - 13, x1: px + 13, y1: py + 13 };
    this.detail = noiseTex(spec.seed + 21, 2.6, 4);
    this.warp = noiseTex(spec.seed + 22, 5, 3);
    this.turbU = noiseTex(spec.seed + 23, 2, 3);
    this.turbV = noiseTex(spec.seed + 24, 2, 3);
  }

  private wind(dx: number, dy: number): [number, number] {
    const { size, ccw } = this.spec;
    const v = VORTEX[size];
    const [a, b] = rankine(dx, dy, v.coreKm, v.vmax, ccw);
    if (size === 'broad') return [a, b];
    // A tight vortex still sits inside weaker, broader rotation.
    const [c, d] = rankine(dx, dy, 3, 9, ccw);
    return [a + c, b + d];
  }

  sample(x: number, y: number, range: number, gi: number, scan: number, out: Sample): boolean {
    const [px, py] = this.spec.at;
    const dx = x - px;
    const dy = y - py;
    const det = this.detail.sample(dx, dy);
    const w = this.warp.sample(dx * 0.8 + 9, dy * 0.8 - 4);
    const rho = Math.hypot(dx, dy) / (1 + 0.22 * w);
    const g1 = hashSigned(gi, scan, 1);
    const g2 = hashSigned(gi, scan, 2);
    const dbz = 43 - 27 * (rho / 9.8) ** 2 + 8 * det + 1.6 * g1;
    if (dbz < 5) return false;
    let vel = 0;
    if (this.spec.size === 'tight' && dx * dx + dy * dy < 49) {
      // Average across the beam: the radar cannot see detail finer than its beam.
      for (let i = 0; i < BEAM_OFFSETS.length; i++) {
        const o = BEAM_OFFSETS[i]!;
        const c = Math.cos(o);
        const s = Math.sin(o);
        const qx = x * c + y * s;
        const qy = -x * s + y * c;
        const [u, v] = this.wind(qx - px, qy - py);
        vel += ((u * qx + v * qy) / range) * BEAM_WEIGHTS[i]!;
      }
      vel *= KT_PER_MS;
    } else {
      const [u, v] = this.wind(dx, dy);
      vel = radialKt(u, v, x, y, range);
    }
    const tu = 3.2 * this.turbU.sample(dx, dy);
    const tv = 3.2 * this.turbV.sample(dx, dy);
    vel += radialKt(tu, tv, x, y, range) + 1.6 * g2;
    out.dbz = dbz;
    out.vel = vel;
    out.cc = rainCc(dbz, det, hashSigned(gi, scan, 3));
    return true;
  }
}

/** Where the strongest winds of a vortex sit, as the radar would see them. */
export function vortexSearchRadius(size: VortexSize): number {
  return size === 'broad' ? VORTEX.broad.coreKm * 2.2 : 2.4;
}

// ---------------------------------------------------------------------------
// Game scenes
// ---------------------------------------------------------------------------

export interface SceneSpec {
  /** Storm center, km east and north of the radar. */
  at: [number, number];
  headingDeg: number;
  seed: number;
}

/** A cluster of ordinary showers: heavy rain, no rotation. */
export class ShowerModel implements SceneModel {
  readonly bounds: Box;
  private readonly f: Frame;
  private readonly warpA: NoiseTex;
  private readonly warpB: NoiseTex;
  private readonly detail: NoiseTex;
  private readonly turbU: NoiseTex;
  private readonly turbV: NoiseTex;
  private readonly mid: NoiseTex;
  private readonly env: Environment;
  /** Cells of a multicell cluster: position, size along and across, tilt, and peak. */
  private static readonly CELLS = [
    { f: 0, l: 0, a: 3.6, b: 2.5, tilt: 0.5, peak: 52 },
    { f: 6.5, l: -5.5, a: 2.8, b: 2, tilt: -0.3, peak: 47 },
    { f: -6, l: 4.5, a: 2.6, b: 1.7, tilt: 0.9, peak: 44 },
    { f: 8.5, l: 5.5, a: 2, b: 1.5, tilt: 0.2, peak: 40 },
    { f: -2, l: -7, a: 1.6, b: 1.2, tilt: -0.6, peak: 36 },
  ];

  constructor(spec: SceneSpec) {
    this.f = frame(spec.at[0], spec.at[1], spec.headingDeg);
    this.warpA = noiseTex(spec.seed + 31, 4.5, 3);
    this.warpB = noiseTex(spec.seed + 32, 4.5, 3);
    this.detail = noiseTex(spec.seed + 33, 2.2, 4);
    this.turbU = noiseTex(spec.seed + 34, 2.4, 3);
    this.turbV = noiseTex(spec.seed + 35, 2.4, 3);
    this.mid = noiseTex(spec.seed + 36, 5.5, 3);
    const bd = envBackdrop(spec.seed);
    this.env = bd.env;
    this.backdrop = bd.backdrop;
    const [x, y] = spec.at;
    const storm = { x0: x - 24, y0: y - 24, x1: x + 24, y1: y + 24 };
    this.regions = [storm];
    this.bounds = union(storm, bd.backdrop.model.bounds);
  }

  readonly regions: readonly Box[];
  readonly backdrop: Backdrop;

  sample(x: number, y: number, range: number, gi: number, scan: number, out: Sample): boolean {
    const { ox, oy, hx, hy } = this.f;
    const dx = x - ox;
    const dy = y - oy;
    const f0 = dx * hx + dy * hy;
    const l0 = -dx * hy + dy * hx;
    const g1 = hashSigned(gi, scan, 1);
    const g2 = hashSigned(gi, scan, 2);
    const g3 = hashSigned(gi, scan, 3);
    const clutter = this.env.clutterDbz(x, y, range, g1);
    if (Number.isFinite(clutter)) {
      out.dbz = clutter;
      out.vel = 1.5 * g2;
      out.cc = 0.62 + 0.18 * g3;
      return true;
    }
    const det = this.detail.sample(f0, l0);
    const mid = this.mid.sample(f0, l0);
    const f = f0 + 2.4 * this.warpA.sample(f0, l0) + 0.7 * det;
    const l = l0 + 2.4 * this.warpB.sample(f0 + 17, l0 - 3) - 0.7 * mid;
    let zw = 0;
    let outflowF = 0;
    let outflowL = 0;
    for (const c of ShowerModel.CELLS) {
      const df = f - c.f;
      const dl = l - c.l;
      const ca = Math.cos(c.tilt);
      const sa = Math.sin(c.tilt);
      const u = (df * ca + dl * sa) / c.a;
      const w = (-df * sa + dl * ca) / c.b;
      const d2 = u * u + w * w;
      if (d2 < 6) zw += lin(c.peak + 5 * mid + 4 * det - 17 * d2);
      // Gentle outflow spreading from each rain core.
      const wt = Math.exp(-d2 * 0.5) * 4;
      const rr = Math.sqrt(df * df + dl * dl) + 0.01;
      outflowF += (df / rr) * wt * Math.min(1, rr / c.a);
      outflowL += (dl / rr) * wt * Math.min(1, rr / c.a);
    }
    {
      // Lighter rain between and behind the cells: patchy, never a clean disk.
      const d2 = ((f - 0.5) / 12) ** 2 + ((l + 0.5) / 8.5) ** 2;
      if (d2 < 3) zw += lin(24 + 11 * mid + 5 * det - 15 * d2);
    }
    const bugs = this.env.bugsZ(x, y, range, g1);
    const z = zw + bugs;
    if (z <= 0) return false;
    const dbz = db(z) + 1.6 * g1 + 1.2 * det;
    if (dbz < 5) return false;
    const fn = bugs / z;
    let cc = rainCc(dbz, det, g2);
    if (fn > 0) cc = cc * (1 - fn) + (0.42 + 0.22 * g3) * fn;
    // Ground relative: the showers drift with a 20 knot breeze.
    const uf = 10 + outflowF + 2.2 * this.turbU.sample(f0, l0);
    const ul = outflowL + 2.2 * this.turbV.sample(f0, l0);
    const u = uf * hx - ul * hy;
    const v = uf * hy + ul * hx;
    out.dbz = dbz;
    out.vel = radialKt(u, v, x, y, range) + 1.4 * g3;
    out.cc = cc;
    return true;
  }
}

/** One intense storm with a hail core and a three body scatter spike behind it. */
export class HailModel implements SceneModel {
  readonly bounds: Box;
  readonly hailAt: [number, number];
  private readonly f: Frame;
  private readonly warpA: NoiseTex;
  private readonly warpB: NoiseTex;
  private readonly detail: NoiseTex;
  private readonly streak: NoiseTex;
  private readonly turbU: NoiseTex;
  private readonly turbV: NoiseTex;
  private readonly env: Environment;
  private readonly hailRange: number;
  private readonly hailAz: number;

  constructor(spec: SceneSpec) {
    this.f = frame(spec.at[0], spec.at[1], spec.headingDeg);
    this.warpA = noiseTex(spec.seed + 41, 4.5, 3);
    this.warpB = noiseTex(spec.seed + 42, 4.5, 3);
    this.detail = noiseTex(spec.seed + 43, 2.2, 4);
    this.streak = noiseTex(spec.seed + 44, 3.5, 4);
    this.turbU = noiseTex(spec.seed + 45, 2.4, 3);
    this.turbV = noiseTex(spec.seed + 46, 2.4, 3);
    const bd = envBackdrop(spec.seed);
    this.env = bd.env;
    this.backdrop = bd.backdrop;
    this.hailAt = toWorld(this.f, 0.6, 1.2);
    this.hailRange = Math.hypot(...this.hailAt);
    this.hailAz = Math.atan2(this.hailAt[0], this.hailAt[1]);
    const [x, y] = spec.at;
    const spikeEnd: [number, number] = [
      (this.hailAt[0] / this.hailRange) * (this.hailRange + 30),
      (this.hailAt[1] / this.hailRange) * (this.hailRange + 30),
    ];
    const storm = {
      x0: Math.min(x - 26, spikeEnd[0] - 4),
      y0: Math.min(y - 26, spikeEnd[1] - 4),
      x1: Math.max(x + 34, spikeEnd[0] + 4),
      y1: Math.max(y + 34, spikeEnd[1] + 4),
    };
    this.regions = [storm];
    this.bounds = union(storm, bd.backdrop.model.bounds);
  }

  readonly regions: readonly Box[];
  readonly backdrop: Backdrop;

  sample(x: number, y: number, range: number, gi: number, scan: number, out: Sample): boolean {
    const { ox, oy, hx, hy } = this.f;
    const dx = x - ox;
    const dy = y - oy;
    const f0 = dx * hx + dy * hy;
    const l0 = -dx * hy + dy * hx;
    const g1 = hashSigned(gi, scan, 1);
    const g2 = hashSigned(gi, scan, 2);
    const g3 = hashSigned(gi, scan, 3);
    const clutter = this.env.clutterDbz(x, y, range, g1);
    if (Number.isFinite(clutter)) {
      out.dbz = clutter;
      out.vel = 1.5 * g2;
      out.cc = 0.62 + 0.18 * g3;
      return true;
    }
    const det = this.detail.sample(f0, l0);
    const streak0 = this.streak.sample(f0 * 0.6, l0 * 0.6);
    const f = f0 + 2.1 * this.warpA.sample(f0, l0) + 0.6 * det;
    const l = l0 + 2.1 * this.warpB.sample(f0 + 17, l0 - 3) - 0.5 * streak0;
    let zw = 0;
    let zh = 0;
    let zs = 0;
    {
      const d2 = ((f - 0.5) / 5.4) ** 2 + ((l - 0.5) / 4.4) ** 2;
      if (d2 < 4) zw += lin(56 + 4 * streak0 + 3.5 * det - 25 * d2);
    }
    {
      const d2 = ((f - 0.6) / 2.4) ** 2 + ((l - 1.2) / 2) ** 2;
      if (d2 < 4) zh += lin(73 + 2 * det - 19 * d2);
    }
    {
      const d2 = ((f - 13) / 14) ** 2 + ((l - 3) / 7) ** 2;
      if (d2 < 4) {
        const streaks = this.streak.sample(f0 * 0.3, l0 * 1.2);
        zw += lin(34 + 7 * streaks - 22 * d2);
      }
    }
    // Three body scatter spike: a faint ray straight downrange of the hail core.
    const daz = wrapPi(Math.atan2(x, y) - this.hailAz) / DEG;
    const along = range - (this.hailRange + 3.5);
    // WDTD: typically 10 to 30 km long and under 25 dBZ.
    if (along > 0 && along < 20 && Math.abs(daz) < 1.3) {
      const width = 0.5 + along * 0.01;
      const d = Math.abs(daz) / width;
      zs = lin(20 - 0.8 * along - 9 * d * d + 5 * g2 + 3 * det);
    }
    const bugs = this.env.bugsZ(x, y, range, g1);
    const z = zw + zh + zs + bugs;
    if (z <= 0) return false;
    const dbz = db(z) + 1.6 * g1 + 1.2 * det;
    if (dbz < 5) return false;
    let cc = rainCc(dbz, det, g2) - 0.13 * (zh / z);
    const fs = zs / z;
    if (fs > 0) cc = cc * (1 - fs) + (0.3 + 0.18 * g3) * fs;
    const fn = bugs / z;
    if (fn > 0) cc = cc * (1 - fn) + (0.42 + 0.22 * g3) * fn;
    // Storm relative winds: weak, a little divergence under the core, no spin.
    const rr = Math.hypot(f0 - 0.5, l0 - 0.5) + 0.01;
    const div = Math.exp(-((rr / 5) ** 2)) * 7 * Math.min(1, rr / 2);
    const uf = -2 + ((f0 - 0.5) / rr) * div + 2.4 * this.turbU.sample(f0, l0);
    const ul = 3 + ((l0 - 0.5) / rr) * div + 2.4 * this.turbV.sample(f0, l0);
    const u = uf * hx - ul * hy;
    const v = uf * hy + ul * hx;
    let vel = radialKt(u, v, x, y, range) + 1.4 * g3;
    if (fs > 0.5) vel = 3 * g1;
    out.dbz = dbz;
    out.vel = vel;
    out.cc = cc;
    return true;
  }
}

/** A bow echo: a bulging line with a rear inflow jet behind its apex. */
export class BowModel implements SceneModel {
  readonly bounds: Box;
  readonly apex: [number, number];
  private readonly f: Frame;
  private readonly warpA: NoiseTex;
  private readonly warpB: NoiseTex;
  private readonly detail: NoiseTex;
  private readonly cells: NoiseTex;
  private readonly streak: NoiseTex;
  private readonly turbU: NoiseTex;
  private readonly turbV: NoiseTex;
  private readonly env: Environment;

  constructor(spec: SceneSpec) {
    this.f = frame(spec.at[0], spec.at[1], spec.headingDeg);
    this.warpA = noiseTex(spec.seed + 51, 4, 3);
    this.warpB = noiseTex(spec.seed + 52, 4, 3);
    this.detail = noiseTex(spec.seed + 53, 2.2, 4);
    this.cells = noiseTex(spec.seed + 54, 3, 3);
    this.streak = noiseTex(spec.seed + 55, 3.5, 4);
    this.turbU = noiseTex(spec.seed + 56, 2.4, 3);
    this.turbV = noiseTex(spec.seed + 57, 2.4, 3);
    const bd = envBackdrop(spec.seed);
    this.env = bd.env;
    this.backdrop = bd.backdrop;
    this.apex = toWorld(this.f, BowModel.arc(0), 0);
    const pts = [
      toWorld(this.f, -38, -42),
      toWorld(this.f, -38, 42),
      toWorld(this.f, 16, -42),
      toWorld(this.f, 16, 42),
    ];
    const storm = {
      x0: Math.min(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])),
      x1: Math.max(...pts.map((p) => p[0])),
      y1: Math.max(...pts.map((p) => p[1])),
    };
    this.regions = [storm];
    this.bounds = union(storm, bd.backdrop.model.bounds);
  }

  readonly regions: readonly Box[];
  readonly backdrop: Backdrop;

  /** Leading edge position (forward) at a distance across the line. */
  static arc(l: number): number {
    return 10 * Math.exp(-((l / 13) ** 2)) - 0.0042 * l * l;
  }

  sample(x: number, y: number, range: number, gi: number, scan: number, out: Sample): boolean {
    const { ox, oy, hx, hy } = this.f;
    const dx = x - ox;
    const dy = y - oy;
    const f0 = dx * hx + dy * hy;
    const l0 = -dx * hy + dy * hx;
    const g1 = hashSigned(gi, scan, 1);
    const g2 = hashSigned(gi, scan, 2);
    const g3 = hashSigned(gi, scan, 3);
    const clutter = this.env.clutterDbz(x, y, range, g1);
    if (Number.isFinite(clutter)) {
      out.dbz = clutter;
      out.vel = 1.5 * g2;
      out.cc = 0.62 + 0.18 * g3;
      return true;
    }
    const f = f0 + 1 * this.warpA.sample(f0, l0);
    const l = l0 + 1 * this.warpB.sample(f0 + 17, l0 - 3);
    const det = this.detail.sample(f0, l0);
    const d = f - BowModel.arc(l);
    const endFade = smoothstep(40, 30, Math.abs(l));
    let zw = 0;
    if (endFade > 0) {
      // Leading convective line, lumpy with cells along it.
      const cellsN = this.cells.sample(f0 * 0.6, l0 * 0.9);
      const lineD = (d + 1.4) / 1.6;
      zw += endFade * lin(52 + 8 * cellsN + 3 * det - 10 * lineD * lineD);
      // Transition zone and trailing stratiform rain.
      if (d < 0 && d > -40) {
        const streaks = this.streak.sample(f0 * 1.1, l0 * 0.35);
        let strat = 33 + 6 * streaks - 16 * ((d + 19) / 13) ** 2;
        // Rear inflow notch: the jet dries out a channel behind the apex.
        strat -= 12 * Math.exp(-((l / 5.5) ** 2)) * smoothstep(-30, -13, d) * smoothstep(-2, -6, d);
        zw += endFade * lin(strat);
      }
    }
    const bugs = this.env.bugsZ(x, y, range, g1);
    const z = zw + bugs;
    if (z <= 0) return false;
    const dbz = db(z) + 1.6 * g1 + 1.2 * det;
    if (dbz < 5) return false;
    const fn = bugs / z;
    let cc = rainCc(dbz, det, g2);
    if (fn > 0) cc = cc * (1 - fn) + (0.42 + 0.22 * g3) * fn;
    // Ground relative: the line races forward, fastest in the jet behind the apex.
    const jet = Math.exp(-((l0 / 11) ** 2) - ((f0 - BowModel.arc(0) + 7) / 9) ** 2);
    const uf = 17 + 17 * jet + 4 * this.turbU.sample(f0, l0) + 1.5 * g2;
    const ul = -0.04 * l0 * (1 - jet) + 4 * this.turbV.sample(f0, l0) + 1.5 * g1;
    const u = uf * hx - ul * hy;
    const v = uf * hy + ul * hx;
    out.dbz = dbz;
    out.vel = radialKt(u, v, x, y, range) + 1.6 * g3;
    out.cc = cc;
    return true;
  }
}

/** A roost ring: birds leaving a roost at dawn, spreading out in every direction. */
export class BirdsModel implements SceneModel {
  readonly bounds: Box;
  private readonly detail: NoiseTex;
  private readonly env: Environment;

  constructor(private readonly spec: SceneSpec & { ringKm: number }) {
    this.detail = noiseTex(spec.seed + 61, 1.8, 3);
    const bd = envBackdrop(spec.seed, 27);
    this.env = bd.env;
    this.backdrop = bd.backdrop;
    const [x, y] = spec.at;
    const r = spec.ringKm + 6;
    const storm = { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    this.regions = [storm];
    this.bounds = union(storm, bd.backdrop.model.bounds);
  }

  readonly regions: readonly Box[];
  readonly backdrop: Backdrop;

  sample(x: number, y: number, range: number, gi: number, scan: number, out: Sample): boolean {
    const g1 = hashSigned(gi, scan, 1);
    const g2 = hashSigned(gi, scan, 2);
    const g3 = hashSigned(gi, scan, 3);
    const clutter = this.env.clutterDbz(x, y, range, g1);
    if (Number.isFinite(clutter)) {
      out.dbz = clutter;
      out.vel = 1.5 * g2;
      out.cc = 0.62 + 0.18 * g3;
      return true;
    }
    const [px, py] = this.spec.at;
    const dx = x - px;
    const dy = y - py;
    const rho = Math.hypot(dx, dy) + 0.01;
    const det = this.detail.sample(dx, dy);
    const ring = (rho - this.spec.ringKm) / 1.9;
    // Birds thin out as the ring spreads: a fainter trailing edge inside it.
    const birds = 16 + 6 * det + 5 * g1 - 9 * ring * ring - (ring < 0 ? 3 : 0);
    const zb = birds > 0 ? lin(birds) : 0;
    const bugs = this.env.bugsZ(x, y, range, g1);
    const z = zb + bugs;
    if (z <= 0) return false;
    const dbz = db(z);
    if (dbz < 5) return false;
    // Flying outward from the roost at about 25 knots.
    const speed = 12 * smoothstep(0, 4, rho);
    const u = (dx / rho) * speed;
    const v = (dy / rho) * speed;
    const vel =
      zb > bugs ? radialKt(u, v, x, y, range) + 5 * g2 : radialKt(-3, 5, x, y, range) + 3 * g2;
    out.dbz = dbz;
    out.vel = vel;
    out.cc = 0.36 + 0.2 * det + 0.2 * g3;
    return true;
  }
}

// ---------------------------------------------------------------------------
// Several storms in one scan
// ---------------------------------------------------------------------------

const inBox = (b: Box, x: number, y: number) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

/** Storms side by side: echoes add up, and the strongest one sets velocity and CC. */
export class CompositeModel implements SceneModel {
  readonly bounds: Box;
  readonly regions: readonly Box[];
  readonly backdrop?: Backdrop;
  private readonly tmp: Sample = { dbz: 0, vel: 0, cc: 0 };

  constructor(private readonly parts: readonly SceneModel[]) {
    this.regions = parts.flatMap((p) => p.regions ?? [p.bounds]);
    this.bounds = parts.map((p) => p.bounds).reduce(union);
    this.backdrop = parts.find((p) => p.backdrop)?.backdrop;
  }

  sample(
    x: number,
    y: number,
    range: number,
    gi: number,
    scan: number,
    out: Sample,
  ): boolean | null {
    let z = 0;
    let best = -Infinity;
    let keep = false;
    for (const p of this.parts) {
      const rs = p.regions ?? [p.bounds];
      if (!rs.some((b) => inBox(b, x, y))) continue;
      const hit = p.sample(x, y, range, gi, scan, this.tmp);
      if (hit === null) keep = true;
      if (!hit) continue;
      z += lin(this.tmp.dbz);
      if (this.tmp.dbz > best) {
        best = this.tmp.dbz;
        out.vel = this.tmp.vel;
        out.cc = this.tmp.cc;
      }
    }
    if (z > 0) {
      out.dbz = db(z);
      return true;
    }
    return keep ? null : false;
  }
}
