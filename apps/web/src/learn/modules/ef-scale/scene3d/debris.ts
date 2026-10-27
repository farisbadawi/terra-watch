import * as THREE from 'three';
import type { Kit, ReleaseOpts } from './kit';
import { LAYOUT } from './layout';
import { between, disposeInstances, type Rand } from './util';

/**
 * Flying debris without a physics engine. Each piece is pushed toward the
 * local wind by drag (light, flat pieces quickly, heavy ones slowly), pulled
 * down by gravity, and tumbles at a rate set by how hard the wind hits it.
 * On the ground it bounces, slides to a stop, and lies flat, and a strong
 * enough gust picks it up again. Small chips (glass, splinters, insulation)
 * use the same rules in one instanced mesh.
 */

type Wind = (p: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3;

const G = 9.81;
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

interface Body {
  obj: THREE.Object3D;
  v: THREE.Vector3;
  w: THREE.Vector3;
  drag: number;
  spin: number;
  flat: boolean;
  pickup: number;
  vanish: boolean;
  half: THREE.Vector3;
  center: THREE.Vector3;
  thin: THREE.Vector3;
  resting: boolean;
}

/** Height of whatever a piece lands on: the slab inside the house footprint, otherwise the ground. */
function groundAt(x: number, z: number) {
  const hx = LAYOUT.house.x;
  const hz = LAYOUT.house.z;
  return Math.abs(x - hx) < 5.65 && Math.abs(z - hz) < 4.15 ? 0.35 : 0;
}

const tmpV = new THREE.Vector3();
const tmpW = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();
const box = new THREE.Box3();

export class Debris {
  readonly root = new THREE.Group();
  private bodies: Body[] = [];
  private readonly chips: Chips;
  private readonly shards: Chips;

  constructor(
    kit: Kit,
    private readonly wind: Wind,
    private readonly rand: Rand,
  ) {
    const chipMat = kit.std('debris', 'chip', () => ({ color: 0xffffff, roughness: 0.85 }));
    const glassMat = kit.std('debris', 'glass', () => ({
      color: 0x9fb2bb,
      roughness: 0.05,
      metalness: 0.9,
      envMapIntensity: 2,
    }));
    this.chips = new Chips(
      kit.geo('chip', () => new THREE.BoxGeometry(1, 0.06, 0.7)),
      chipMat,
      900,
      0.07,
    );
    this.shards = new Chips(
      kit.geo('shard', () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([0, 0, -0.5, 0.5, 0, 0.4, -0.45, 0, 0.3], 3),
        );
        g.computeVertexNormals();
        return g;
      }),
      glassMat,
      500,
      0.01,
    );
    this.shards.mesh.material = glassMat;
    (glassMat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    this.root.add(this.chips.mesh, this.shards.mesh);
  }

  get count() {
    return this.bodies.length;
  }

  release(obj: THREE.Object3D, o: ReleaseOpts = {}) {
    if (obj.parent) obj.parent.updateWorldMatrix(true, false);
    this.root.attach(obj);
    // Local extents, measured with the piece momentarily unrotated at the origin.
    const p = obj.position.clone();
    const q = obj.quaternion.clone();
    obj.position.set(0, 0, 0);
    obj.quaternion.identity();
    obj.updateMatrixWorld(true);
    const mesh = obj as THREE.Mesh;
    if (o.sparse && mesh.isMesh) {
      // A branch rests on its own wood, not on the leaves around it.
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox!);
    } else box.setFromObject(obj);
    obj.position.copy(p);
    obj.quaternion.copy(q);
    const half = box
      .getSize(new THREE.Vector3())
      .multiplyScalar(o.sparse && !mesh.isMesh ? 0.25 : 0.5);
    const center = box.getCenter(new THREE.Vector3());
    if (!isFinite(half.x)) half.set(0.2, 0.2, 0.2);
    const thin =
      half.x <= half.y && half.x <= half.z
        ? new THREE.Vector3(1, 0, 0)
        : half.y <= half.z
          ? new THREE.Vector3(0, 1, 0)
          : new THREE.Vector3(0, 0, 1);
    const r = this.rand;
    const v = o.velocity
      ? o.velocity.clone()
      : this.wind(obj.position, new THREE.Vector3())
          .multiplyScalar(0.35)
          .add(new THREE.Vector3(0, 2 + r() * 3, 0));
    const kick = o.kick ?? 1.5;
    v.x += (r() - 0.5) * 2 * kick;
    v.y += r() * kick;
    v.z += (r() - 0.5) * 2 * kick;
    const spin = o.spin ?? 3;
    const w = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5)
      .normalize()
      .multiplyScalar(spin * (0.5 + r()));
    obj.traverse((m) => {
      m.castShadow = (m as THREE.Mesh).isMesh || m.castShadow;
    });
    this.bodies.push({
      obj,
      v,
      w,
      drag: o.drag ?? 1,
      spin,
      // Long, thin pieces (gutters, boards, posts) always come to rest lying down.
      flat: o.flat ?? Math.max(half.x, half.y, half.z) > 2.5 * Math.min(half.x, half.y, half.z),
      pickup: o.pickup ?? 26,
      vanish: o.vanish ?? false,
      half,
      center,
      thin,
      resting: false,
    });
    // Branches shed a spray of leaves; big pieces shed splinters and bits of insulation.
    const size = half.x + half.y + half.z;
    if (o.sparse) {
      for (let i = 0; i < 10; i++) this.chip(obj.position, v, 'leaf');
    } else if (size > 1.2) {
      const n = Math.min(6, Math.round(size * 1.5));
      for (let i = 0; i < n; i++)
        this.chip(obj.position, v, r() < 0.3 ? 'insulation' : r() < 0.6 ? 'wood' : 'dust');
    }
  }

  chip(at: THREE.Vector3, v: THREE.Vector3, kind: 'wood' | 'insulation' | 'dust' | 'leaf') {
    const r = this.rand;
    const c =
      kind === 'wood'
        ? [0.3, 0.22, 0.14]
        : kind === 'insulation'
          ? [0.5, 0.4, 0.36]
          : kind === 'leaf'
            ? [0.12, 0.16, 0.07]
            : [0.32, 0.3, 0.28];
    const s = between(r, 0.1, 0.32);
    this.chips.add(
      at,
      tmpV.set(v.x + (r() - 0.5) * 8, v.y + r() * 5, v.z + (r() - 0.5) * 8),
      s,
      new THREE.Color(c[0]!, c[1]!, c[2]!).multiplyScalar(between(r, 0.7, 1.2)),
      r,
    );
  }

  shatter(at: THREE.Vector3, n: number) {
    const r = this.rand;
    const wind = this.wind(at, tmpW);
    for (let i = 0; i < n; i++) {
      const v = tmpV.set(wind.x * 0.3 + (r() - 0.5) * 6, r() * 3, wind.z * 0.3 + (r() - 0.5) * 6);
      this.shards.add(at, v, between(r, 0.08, 0.2), null, r);
    }
  }

  clear() {
    for (const b of this.bodies) {
      b.obj.removeFromParent();
      disposeInstances(b.obj);
    }
    this.bodies = [];
    this.chips.clear();
    this.shards.clear();
  }

  step(dt: number) {
    for (const b of this.bodies) this.stepBody(b, dt);
    this.chips.step(dt, this.wind);
    this.shards.step(dt, this.wind);
  }

  private stepBody(b: Body, dt: number) {
    const o = b.obj;
    if (!o.visible) return;
    const wind = this.wind(o.position, tmpW);
    if (b.resting) {
      const gust = Math.hypot(wind.x, wind.y, wind.z);
      if (gust < b.pickup) {
        if (b.flat) this.layFlat(b, dt);
        return;
      }
      b.resting = false;
      b.v.addScaledVector(wind, 0.25).y += 2;
    }
    // Drag toward the wind, gravity, and a little lift on flat plates in a fast relative flow.
    const k = Math.min(1, b.drag * dt);
    const rel = tmpV.subVectors(wind, b.v);
    const relSpeed = rel.length();
    b.v.addScaledVector(rel, k);
    b.v.y -= G * dt;
    if (b.flat) b.v.y += Math.min(4, relSpeed * 0.06) * dt * b.drag;
    o.position.addScaledVector(b.v, dt);
    // Tumble: spin up with the relative wind, spin down otherwise.
    const target = b.spin * Math.min(1.6, 0.25 + relSpeed / 20);
    const cur = b.w.length();
    if (cur > 1e-4) b.w.multiplyScalar(1 + (target / cur - 1) * Math.min(1, dt * 1.5));
    const ang = b.w.length() * dt;
    if (ang > 1e-5) {
      tmpQ.setFromAxisAngle(tmpV.copy(b.w).divideScalar(b.w.length()), ang);
      o.quaternion.premultiply(tmpQ);
    }
    // Pieces carried off for good, and anything blown past the camera, leave the shot.
    if (b.vanish && (o.position.y > 34 || Math.abs(o.position.x) > 110 || o.position.z > 16)) {
      o.visible = false;
      return;
    }
    if (
      o.position.y > 90 ||
      Math.abs(o.position.x) > 260 ||
      o.position.z > 24 ||
      o.position.z < -200
    ) {
      o.visible = false;
      return;
    }
    // Ground contact: lowest corner of the rotated box.
    tmpM.makeRotationFromQuaternion(o.quaternion);
    const e = tmpM.elements;
    const halfUp =
      Math.abs(e[1]!) * b.half.x + Math.abs(e[5]!) * b.half.y + Math.abs(e[9]!) * b.half.z;
    const cy = o.position.y + e[1]! * b.center.x + e[5]! * b.center.y + e[9]! * b.center.z;
    const floor = groundAt(o.position.x, o.position.z);
    const pen = floor - (cy - halfUp);
    if (pen > 0) {
      o.position.y += pen;
      if (b.v.y < 0) b.v.y *= -0.22;
      const f = Math.max(0, 1 - 7 * dt);
      b.v.x *= f;
      b.v.z *= f;
      b.w.multiplyScalar(Math.max(0, 1 - 6 * dt));
      if (b.v.lengthSq() < 0.5 && Math.hypot(wind.x, wind.z) < b.pickup) b.resting = true;
    }
  }

  /** Eases a resting piece onto its broadest face. */
  private layFlat(b: Body, dt: number) {
    const o = b.obj;
    const axis = tmpV.copy(b.thin).applyQuaternion(o.quaternion);
    const to = axis.y >= 0 ? UP : DOWN;
    if (Math.abs(axis.y) > 0.995) return;
    tmpQ.setFromUnitVectors(axis, to);
    const target = tmpQ.multiply(o.quaternion);
    o.quaternion.slerp(target, Math.min(1, dt * 6));
    tmpM.makeRotationFromQuaternion(o.quaternion);
    const e = tmpM.elements;
    const halfUp =
      Math.abs(e[1]!) * b.half.x + Math.abs(e[5]!) * b.half.y + Math.abs(e[9]!) * b.half.z;
    const cy = e[1]! * b.center.x + e[5]! * b.center.y + e[9]! * b.center.z;
    o.position.y = groundAt(o.position.x, o.position.z) + halfUp - cy;
  }
}

/** Many small pieces in one instanced mesh, with the same drag, gravity, and landing rules. */
class Chips {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly p: Float32Array;
  private readonly v: Float32Array;
  private readonly q: Float32Array;
  private readonly w: Float32Array;
  private readonly s: Float32Array;
  private readonly rest: Uint8Array;
  private readonly qa = new THREE.Quaternion();
  private readonly qb = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();
  private readonly pv = new THREE.Vector3();
  private readonly wv = new THREE.Vector3();
  private readonly sv = new THREE.Vector3();

  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    private readonly max: number,
    private readonly thick: number,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.p = new Float32Array(max * 3);
    this.v = new Float32Array(max * 3);
    this.q = new Float32Array(max * 4);
    this.w = new Float32Array(max * 3);
    this.s = new Float32Array(max);
    this.rest = new Uint8Array(max);
  }

  add(at: THREE.Vector3, v: THREE.Vector3, size: number, color: THREE.Color | null, r: Rand) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.p.set([at.x + (r() - 0.5), at.y + (r() - 0.5), at.z + (r() - 0.5)], i * 3);
    this.v.set([v.x, v.y, v.z], i * 3);
    this.qa.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6));
    this.q.set([this.qa.x, this.qa.y, this.qa.z, this.qa.w], i * 4);
    this.w.set([(r() - 0.5) * 24, (r() - 0.5) * 24, (r() - 0.5) * 24], i * 3);
    this.s[i] = size;
    this.rest[i] = 0;
    if (color) this.mesh.setColorAt(i, color);
    this.mesh.count = this.n;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.n = 0;
    this.mesh.count = 0;
  }

  step(dt: number, wind: Wind) {
    if (this.n === 0) return;
    const { p, v, q, w, s } = this;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      this.pv.set(p[j]!, p[j + 1]!, p[j + 2]!);
      if (this.rest[i]) {
        const g = wind(this.pv, this.wv);
        if (Math.hypot(g.x, g.z) < 14) continue;
        this.rest[i] = 0;
      }
      const g = wind(this.pv, this.wv);
      const k = Math.min(1, 2.2 * dt);
      v[j] = v[j]! + (g.x - v[j]!) * k;
      v[j + 1] = v[j + 1]! + (g.y - v[j + 1]!) * k - G * dt;
      v[j + 2] = v[j + 2]! + (g.z - v[j + 2]!) * k;
      p[j] = p[j]! + v[j]! * dt;
      p[j + 1] = p[j + 1]! + v[j + 1]! * dt;
      p[j + 2] = p[j + 2]! + v[j + 2]! * dt;
      const floor = groundAt(p[j]!, p[j + 2]!) + this.thick;
      this.qa.set(q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!);
      if (p[j + 1]! <= floor) {
        p[j + 1] = floor;
        v[j] = v[j]! * 0.5;
        v[j + 1] = 0;
        v[j + 2] = v[j + 2]! * 0.5;
        if (Math.hypot(v[j]!, v[j + 2]!) < 0.6) {
          // Settle flat, keeping only the heading.
          this.rest[i] = 1;
          this.qb.setFromAxisAngle(UP, Math.atan2(q[i * 4 + 1]!, q[i * 4 + 3]!) * 2);
          this.qa.copy(this.qb);
        }
      } else {
        const a = Math.hypot(w[j]!, w[j + 1]!, w[j + 2]!) * dt;
        this.qb.setFromAxisAngle(this.sv.set(w[j]!, w[j + 1]!, w[j + 2]!).normalize(), a);
        this.qa.premultiply(this.qb);
      }
      q.set([this.qa.x, this.qa.y, this.qa.z, this.qa.w], i * 4);
      if (p[j + 1]! > 80) p[j + 1] = -50;
    }
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      this.qa.set(q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!);
      this.sv.setScalar(s[i]!);
      this.m.compose(this.pv.set(p[j]!, p[j + 1]!, p[j + 2]!), this.qa, this.sv);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
