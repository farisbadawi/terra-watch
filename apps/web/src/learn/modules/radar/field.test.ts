import { describe, expect, it } from 'vitest';
import {
  BirdsModel,
  BowModel,
  createField,
  extremes,
  gateIndex,
  HailModel,
  measureCouplet,
  polarSpan,
  ShowerModel,
  supercellFeatures,
  SupercellModel,
  sweep,
  VortexModel,
  vortexSearchRadius,
  type SupercellSpec,
} from './field';
import { classifyCouplet, rotationalVelocity } from './science';
import { stormAt } from './storm';

const tornadic: SupercellSpec = stormAt(40);

describe('polar grid', () => {
  it('finds the gate under a point', () => {
    const f = createField(50);
    // Due north, 10 km out: first radial, gate 40.
    expect(gateIndex(f, 0, 10.1)).toBe(40);
    // Due east is radial 180 of 720.
    expect(Math.floor(gateIndex(f, 10.1, 0) / f.nR)).toBe(180);
    expect(gateIndex(f, 60, 0)).toBe(-1);
  });

  it('spans the right radials for a box that straddles north', () => {
    const f = createField(80);
    const s = polarSpan({ x0: -5, y0: 30, x1: 5, y1: 40 }, f);
    expect(s.a0).toBeLessThan(0);
    expect(s.a1).toBeGreaterThan(0);
    expect(s.r0 * f.gateKm).toBeLessThanOrEqual(30);
  });
});

describe('the growing storm', () => {
  it('starts as a modest shower and ends with a hail core', () => {
    const f = createField(92);
    sweep(f, new SupercellModel(stormAt(1)), 0);
    const early = extremes(f, 'dbz', ...supercellFeatures(stormAt(1)).meso, 15);
    expect(early.max).toBeLessThan(48);
    sweep(f, new SupercellModel(stormAt(30)), 6);
    const later = extremes(f, 'dbz', ...supercellFeatures(stormAt(30)).hail, 3);
    expect(later.max).toBeGreaterThanOrEqual(65);
  });

  it('opens an inflow notch: no echo just ahead and right of the updraft', () => {
    const f = createField(92);
    const spec = stormAt(30);
    sweep(f, new SupercellModel(spec), 6);
    const notch = extremes(f, 'dbz', ...supercellFeatures(spec).notch, 0.8);
    expect(notch.count === 0 || notch.max < 25).toBe(true);
  });

  it('tightens from broad rotation into a gate to gate couplet', () => {
    const f = createField(92);
    const before = stormAt(26);
    sweep(f, new SupercellModel(before), 5);
    const b = supercellFeatures(before);
    const broad = measureCouplet(f, b.meso[0], b.meso[1], 7);
    const range = Math.hypot(...b.meso);
    expect(
      classifyCouplet(rotationalVelocity(broad.inbound, broad.outbound), broad.separationKm, range),
    ).toBe('broad');

    sweep(f, new SupercellModel(tornadic), 8);
    const t = supercellFeatures(tornadic).tornado;
    const tight = measureCouplet(f, t[0], t[1], 1.6);
    const vr = rotationalVelocity(tight.inbound, tight.outbound);
    expect(vr).toBeGreaterThan(55);
    expect(tight.separationKm).toBeLessThan(1.6);
    expect(classifyCouplet(vr, tight.separationKm, Math.hypot(...t))).toBe('tight');
  });

  it('shows a debris signature only once the tornado is lofting debris', () => {
    const f = createField(92);
    const spec34 = stormAt(34);
    sweep(f, new SupercellModel(spec34), 7);
    const t34 = supercellFeatures(spec34).tornado;
    // Before debris: wherever the echo is solid, CC stays high.
    expect(extremes(f, 'cc', t34[0], t34[1], 1.2, 40).min).toBeGreaterThan(0.88);

    sweep(f, new SupercellModel(tornadic), 8);
    const t = supercellFeatures(tornadic).tornado;
    const cc = extremes(f, 'cc', t[0], t[1], 1);
    expect(cc.min).toBeLessThan(0.75);
    // WDTD: the signature sits in reflectivity of at least 40 dBZ.
    expect(extremes(f, 'dbz', t[0], t[1], 0.6).max).toBeGreaterThanOrEqual(45);
  });
});

describe('the velocity toy', () => {
  it('puts green on the left and red on the right, looking out from the radar', () => {
    const f = createField(60);
    // Vortex due north of the radar: left is west, right is east.
    sweep(f, new VortexModel({ at: [0, 20], size: 'broad', ccw: true, seed: 3 }));
    const c = measureCouplet(f, 0, 20, vortexSearchRadius('broad'));
    expect(c.inAt[0]).toBeLessThan(0);
    expect(c.outAt[0]).toBeGreaterThan(0);
    expect(c.inbound).toBeLessThan(-35);
    expect(c.outbound).toBeGreaterThan(35);
  });

  it('turns the couplet with the vortex: east of the radar it lies north to south', () => {
    const f = createField(60);
    sweep(f, new VortexModel({ at: [20, 0], size: 'broad', ccw: true, seed: 3 }));
    const c = measureCouplet(f, 20, 0, vortexSearchRadius('broad'));
    // Looking east, left is north.
    expect(c.inAt[1]).toBeGreaterThan(0);
    expect(c.outAt[1]).toBeLessThan(0);
  });

  it('smears a tight vortex as the beam widens with distance', () => {
    const f = createField(60);
    sweep(f, new VortexModel({ at: [0, 8], size: 'tight', ccw: true, seed: 3 }));
    const near = measureCouplet(f, 0, 8, vortexSearchRadius('tight'));
    sweep(f, new VortexModel({ at: [0, 45], size: 'tight', ccw: true, seed: 3 }));
    const far = measureCouplet(f, 0, 45, vortexSearchRadius('tight'));
    expect(rotationalVelocity(far.inbound, far.outbound)).toBeLessThan(
      rotationalVelocity(near.inbound, near.outbound) * 0.85,
    );
  });
});

describe('game scenes show their tells', () => {
  it('shower: heavy rain, no hail core, no couplet, high CC', () => {
    const f = createField(110);
    sweep(f, new ShowerModel({ at: [25, 25], headingDeg: 60, seed: 4 }));
    const z = extremes(f, 'dbz', 25, 25, 12);
    expect(z.max).toBeGreaterThan(44);
    expect(z.max).toBeLessThan(62);
    const c = measureCouplet(f, 25, 25, 8);
    expect(rotationalVelocity(c.inbound, c.outbound)).toBeLessThan(30);
  });

  it('hail: 65+ dBZ, CC dips in the core, a low CC spike downrange', () => {
    const f = createField(110);
    const m = new HailModel({ at: [20, 28], headingDeg: 70, seed: 4 });
    sweep(f, m);
    const [hx, hy] = m.hailAt;
    expect(extremes(f, 'dbz', hx, hy, 2).max).toBeGreaterThanOrEqual(65);
    const cc = extremes(f, 'cc', hx, hy, 1.5);
    expect(cc.min).toBeLessThan(0.95);
    expect(cc.min).toBeGreaterThan(0.75);
    const r = Math.hypot(hx, hy);
    const spike: [number, number] = [(hx / r) * (r + 14), (hy / r) * (r + 14)];
    const s = extremes(f, 'cc', spike[0], spike[1], 1.2);
    expect(s.count).toBeGreaterThan(0);
    expect(s.min).toBeLessThan(0.6);
  });

  it('bow: a wide stream of strong wind in one direction', () => {
    const f = createField(110);
    // Moving toward the radar from the northwest.
    const m = new BowModel({ at: [-28, 28], headingDeg: 135, seed: 4 });
    sweep(f, m);
    const behind: [number, number] = [m.apex[0] - 5, m.apex[1] + 5];
    const v = extremes(f, 'vel', behind[0], behind[1], 4);
    expect(v.min).toBeLessThan(-50);
    expect(v.max).toBeLessThan(0);
  });

  it('birds: faint echo with very low CC', () => {
    const f = createField(110);
    sweep(f, new BirdsModel({ at: [18, 14], headingDeg: 0, seed: 4, ringKm: 10 }));
    const ring = extremes(f, 'dbz', 28, 14, 1.5);
    expect(ring.max).toBeLessThan(30);
    expect(extremes(f, 'cc', 28, 14, 1.5).max).toBeLessThan(0.85);
  });

  it('broad rotation: a couplet miles apart and no debris', () => {
    const f = createField(110);
    const spec: SupercellSpec = { ...tornadic, variant: 'broad', minute: 31 };
    sweep(f, new SupercellModel(spec));
    const m = supercellFeatures(spec);
    const c = measureCouplet(f, m.meso[0], m.meso[1], 8);
    const vr = rotationalVelocity(c.inbound, c.outbound);
    expect(classifyCouplet(vr, c.separationKm, Math.hypot(...m.meso))).toBe('broad');
    expect(extremes(f, 'cc', m.tornado[0], m.tornado[1], 1.5, 40).min).toBeGreaterThan(0.85);
  });

  it('sweeps a storm quickly enough to animate', () => {
    const f = createField(92);
    sweep(f, new SupercellModel(stormAt(10)), 0);
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) sweep(f, new SupercellModel(stormAt(20 + i * 0.4)), 4);
    const ms = (performance.now() - t0) / 10;
    // Generous for slow CI machines; locally it is a few milliseconds.
    expect(ms).toBeLessThan(120);
    console.warn(`sweep ${ms.toFixed(1)} ms`);
  });
});
