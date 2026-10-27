import * as THREE from 'three';
import type { Kit, Prop, Storm } from './kit';
import { LAYOUT } from './layout';
import { tiled } from './textures';
import { own } from './util';

/**
 * Wooden distribution poles (about 11 m, class 4 southern pine) carrying
 * three conductors along the street, with a transformer and a service drop to
 * the house. Wires are catenaries rebuilt each frame between whatever the
 * insulators are attached to, so they sag, swing, and come down with a pole.
 */

const HEIGHT = 11;
const SNAP = 3.1;
const ARM = 1.05;

interface PoleParts {
  base: THREE.Group;
  upper: THREE.Group;
  /** Attachment points in the upper part's frame: three conductors, then the transformer tap. */
  taps: THREE.Vector3[];
}

function buildPole(kit: Kit, x: number, z: number, withTransformer: boolean): PoleParts {
  const o = 'pole';
  const wood = kit.std(o, 'wood', () => ({
    map: tiled(kit.bin, kit.tex.wood, 0.6, 2.4),
    color: 0xb9a58c,
    roughness: 0.9,
  }));
  const porcelain = kit.std(o, 'insulator', () => ({ color: 0x7e8f84, roughness: 0.2 }));
  const can = kit.std(o, 'can', () => ({ color: 0x8c9196, roughness: 0.45, metalness: 0.6 }));
  const base = new THREE.Group();
  base.position.set(x, 0, z);
  const lower = new THREE.Mesh(
    kit.geo('pole:lower', () => {
      const g = new THREE.CylinderGeometry(0.15, 0.165, SNAP, 12);
      g.translate(0, SNAP / 2, 0);
      return g;
    }),
    wood,
  );
  lower.castShadow = true;
  base.add(lower);
  const upper = new THREE.Group();
  upper.position.y = SNAP;
  base.add(upper);
  const shaft = new THREE.Mesh(
    kit.geo('pole:upper', () => {
      const g = new THREE.CylinderGeometry(0.11, 0.15, HEIGHT - SNAP, 12);
      g.translate(0, (HEIGHT - SNAP) / 2, 0);
      return g;
    }),
    wood,
  );
  shaft.castShadow = true;
  upper.add(shaft);
  const top = HEIGHT - SNAP;
  // Crossarm across the street direction, two pin insulators on it and one on the pole top.
  const arm = new THREE.Mesh(
    kit.geo('pole:arm', () => new THREE.BoxGeometry(0.1, 0.1, 2.4)),
    wood,
  );
  arm.position.set(0.14, top - 0.45, 0);
  arm.castShadow = true;
  upper.add(arm);
  const ins = kit.geo('pole:ins', () => new THREE.CylinderGeometry(0.05, 0.07, 0.18, 10));
  const taps: THREE.Vector3[] = [];
  for (const [iy, iz] of [
    [top - 0.31, -ARM],
    [top + 0.09, 0],
    [top - 0.31, ARM],
  ] as const) {
    const i = new THREE.Mesh(ins, porcelain);
    i.position.set(iz === 0 ? 0 : 0.14, iy, iz);
    upper.add(i);
    taps.push(new THREE.Vector3(i.position.x, iy + 0.1, iz));
  }
  if (withTransformer) {
    const t = new THREE.Mesh(
      kit.geo('pole:can', () => new THREE.CylinderGeometry(0.27, 0.27, 0.85, 16)),
      can,
    );
    t.position.set(0.12, top - 2.2, 0.36);
    t.castShadow = true;
    upper.add(t);
    taps.push(new THREE.Vector3(0.12, top - 1.9, 0.62));
  }
  return { base, upper, taps };
}

/** A conductor between two moving points: a catenary drawn as a thin tube. */
class Wire {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly seg: number;
  private static readonly SIDES = 4;
  constructor(
    material: THREE.Material,
    private readonly radius: number,
    seg = 28,
  ) {
    this.seg = seg;
    const sides = Wire.SIDES;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array((seg + 1) * sides * 3), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    const idx: number[] = [];
    for (let i = 0; i < seg; i++)
      for (let k = 0; k < sides; k++) {
        const a = i * sides + k;
        const b = i * sides + ((k + 1) % sides);
        idx.push(a, a + sides, b, b, a + sides, b + sides);
      }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** Rebuilds the tube from a to b with the given sag at midspan, resting on the ground where it reaches it. */
  set(a: THREE.Vector3, b: THREE.Vector3, sag: number, sway: number) {
    const sides = Wire.SIDES;
    const arr = this.pos.array as Float32Array;
    const p = new THREE.Vector3();
    const span = new THREE.Vector3().subVectors(b, a);
    const side = new THREE.Vector3(-span.z, 0, span.x).normalize();
    if (side.lengthSq() < 0.5) side.set(1, 0, 0);
    for (let i = 0; i <= this.seg; i++) {
      const t = i / this.seg;
      const bow = 4 * t * (1 - t);
      p.lerpVectors(a, b, t);
      p.y -= sag * bow;
      p.addScaledVector(side, sway * bow);
      if (p.y < this.radius + 0.02) p.y = this.radius + 0.02;
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const j = (i * sides + k) * 3;
        arr[j] = p.x + side.x * Math.cos(ang) * this.radius;
        arr[j + 1] = p.y + Math.sin(ang) * this.radius;
        arr[j + 2] = p.z + side.z * Math.cos(ang) * this.radius;
      }
    }
    this.pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export function createPoles(kit: Kit): Prop {
  const o = 'pole';
  const root = new THREE.Group();
  const p1 = buildPole(kit, LAYOUT.pole.x, LAYOUT.pole.z, true);
  const p2 = buildPole(kit, LAYOUT.pole2.x, LAYOUT.pole2.z, false);
  root.add(p1.base, p2.base);
  const cable = kit.std(o, 'cable', () => ({ color: 0x1a1b1d, roughness: 0.55, metalness: 0.3 }));
  // Fixed far ends: the poles beyond the frame on either side.
  const farL = LAYOUT.pole.x - 38;
  const farR = LAYOUT.pole2.x + 38;
  const far = (x: number, i: number) =>
    new THREE.Vector3(x, i === 1 ? HEIGHT + 0.19 : HEIGHT - 0.21, LAYOUT.pole.z + (i - 1) * ARM);
  const spans: Array<{
    wire: Wire;
    a: () => THREE.Vector3;
    b: () => THREE.Vector3;
    sag: number;
    phase: number;
  }> = [];
  const tap = (p: PoleParts, i: number) => () => p.upper.localToWorld(p.taps[i]!.clone());
  for (let i = 0; i < 3; i++) {
    const fl = far(farL, i);
    const fr = far(farR, i);
    for (const [a, b, sag] of [
      [() => fl, tap(p1, i), 0.9],
      [tap(p1, i), tap(p2, i), 1.4],
      [tap(p2, i), () => fr, 0.9],
    ] as const) {
      const wire = new Wire(cable, 0.03);
      spans.push({ wire, a, b, sag, phase: i * 1.7 + spans.length });
      root.add(wire.mesh);
    }
  }
  // Service drop: transformer to the house's front left eave.
  const dropEnd = new THREE.Vector3(LAYOUT.house.x - 5.4, 2.95, LAYOUT.house.z + 3.6);
  const drop = new Wire(cable, 0.022, 20);
  const dropSpan = { wire: drop, a: tap(p1, 3), b: () => dropEnd, sag: 0.5, phase: 0.4 };
  spans.push(dropSpan);
  root.add(drop.mesh);
  own(root, o);

  // Scripted motion per pole: lean (spring toward an angle) or snap (upper part topples and drops).
  interface Motion {
    t: number;
    lean: number;
    snapped: boolean;
  }
  const motions = new Map<PoleParts, Motion>();
  let dropCut = false;
  let time = 0;
  const axis = new THREE.Vector3(0, 0, 1);

  const plan = (state: number, s: Storm) => {
    for (const [p, x] of [
      [p1, LAYOUT.pole.x],
      [p2, LAYOUT.pole2.x],
    ] as const) {
      if (state === 0) continue;
      s.at(x - s.core * 0.75, () => {
        motions.set(p, { t: 0, lean: state === 1 ? 0.21 : 0.07, snapped: state >= 2 });
        if (state >= 2) {
          if (p === p1) {
            s.powerOut(p.upper.localToWorld(new THREE.Vector3(0, HEIGHT - SNAP - 0.4, 0)));
            dropCut = true;
          }
        }
      });
    }
  };

  const update = (dt: number, s: Storm) => {
    time += dt;
    for (const [p, m] of motions) {
      m.t += dt;
      // Base: a damped spring toward the lean angle, tipping downwind (+x).
      const lean = m.lean * (1 - Math.exp(-3 * m.t) * Math.cos(5 * m.t));
      p.base.quaternion.setFromAxisAngle(axis, -lean);
      if (m.snapped) {
        // Hinged at the break while it tips, then it drops flat onto the lawn.
        const t = m.t;
        const hinge = Math.min(1.05, 0.9 * t * t);
        p.upper.quaternion.setFromAxisAngle(axis, -hinge);
        p.upper.position.set(0, SNAP, 0);
        if (hinge >= 1.05) {
          const k = Math.min(1, (t - Math.sqrt(1.05 / 0.9)) / 0.45);
          const e = k * k;
          p.upper.quaternion.setFromAxisAngle(axis, -(1.05 + (Math.PI / 2 - 0.06 - 1.05) * e));
          p.upper.position.set(2.2 * e, SNAP - (SNAP - 0.16) * e, 0.2 * e);
        }
      }
    }
    // Wires: sway with the wind, and come down with a snapped pole.
    const tmp = new THREE.Vector3();
    for (const sp of spans) {
      if (sp === dropSpan && dropCut) {
        // The service drop tears free of the house and hangs from the pole.
        const a = sp.a();
        sp.wire.set(a, tmp.copy(a).add(new THREE.Vector3(1.2, -a.y + 0.05, 2.5)), 0.4, 0);
        continue;
      }
      const a = sp.a();
      const b = sp.b();
      const mid = tmp.lerpVectors(a, b, 0.5);
      const w = s.wind(mid, new THREE.Vector3());
      const sway =
        Math.sin(time * 1.7 + sp.phase) * 0.08 + Math.min(1.4, w.z * Math.abs(w.z) * 0.0016);
      sp.wire.set(a, b, sp.sag, sway);
    }
  };

  return {
    id: o,
    root,
    mark: { x: LAYOUT.pole.x, z: LAYOUT.pole.z, r: 1.6 },
    plan,
    update,
    dispose: () => spans.forEach((sp) => sp.wire.mesh.geometry.dispose()),
  };
}
