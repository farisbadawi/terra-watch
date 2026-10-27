import * as THREE from 'three';
import type { Kit, Prop, Storm } from './kit';
import { tiled } from './textures';
import { own, rng, type Rand } from './util';

/**
 * Broadleaf hardwoods: a flared trunk that forks into heavy limbs, each with
 * smaller branches carrying clusters of leaf cards. The parts are the ones the
 * EF scale's tree indicator names: small branches, large limbs, the trunk,
 * and the bark.
 */

const UP = new THREE.Vector3(0, 1, 0);

/** A tapered, slightly irregular branch segment with its base at the origin, growing along +y. */
function branchGeo(kit: Kit, len: number, r0: number, r1: number, seed: number) {
  return kit.geo(`branch:${len.toFixed(2)}:${r0.toFixed(3)}:${r1.toFixed(3)}:${seed}`, () => {
    const g = new THREE.CylinderGeometry(r1, r0, len, 9, 4, false);
    g.translate(0, len / 2, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    const r = rng(seed);
    const a = r() * 6;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / len;
      // Gentle bend and knobbly bark.
      const bend = Math.sin(y * 2.6 + a) * len * 0.035;
      const n = 1 + 0.08 * Math.sin(p.getX(i) * 40 + p.getZ(i) * 31 + y * 9);
      p.setXYZ(i, p.getX(i) * n + bend, p.getY(i), p.getZ(i) * n);
    }
    g.computeVertexNormals();
    return g;
  });
}

interface Cluster {
  mesh: THREE.InstancedMesh;
}

function leafCluster(
  kit: Kit,
  mat: THREE.Material,
  r: Rand,
  count: number,
  radius: number,
): Cluster {
  const mesh = new THREE.InstancedMesh(
    kit.geo('leafCard', () => new THREE.PlaneGeometry(1, 1)),
    mat,
    count,
  );
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // Fill an ellipsoid, denser toward the outside where leaves catch the light.
    const u = Math.cbrt(0.25 + r() * 0.75);
    const th = r() * Math.PI * 2;
    const ph = Math.acos(2 * r() - 1);
    p.set(
      Math.sin(ph) * Math.cos(th),
      Math.cos(ph) * 0.72,
      Math.sin(ph) * Math.sin(th),
    ).multiplyScalar(radius * u);
    e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI);
    q.setFromEuler(e);
    const s = radius * (0.55 + r() * 0.4);
    m.compose(p, q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m);
    // Self shadowing: cards low in the cluster and near its middle are darker.
    const lit = 0.55 + 0.3 * (p.y / radius + 0.7) * u + r() * 0.15;
    mesh.setColorAt(i, c.setRGB(lit, lit * 1.02, lit * 0.95));
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh };
}

export interface TreeOptions {
  owner: string;
  x: number;
  z: number;
  scale: number;
  seed: number;
}

export function createTree(kit: Kit, o: TreeOptions): Prop {
  const { tex, bin } = kit;
  const s = o.scale;
  const r = rng(o.seed);
  const bark = kit.std(o.owner, 'bark', () => ({
    map: tiled(bin, tex.bark, 0.5, 1.5),
    bumpMap: tiled(bin, tex.barkBump, 0.5, 1.5),
    bumpScale: 3,
    roughness: 0.95,
  }));
  const sap = kit.std(o.owner, 'sapwood', () => ({
    map: tiled(bin, tex.sapwood, 0.5, 1.5),
    color: 0xa39a88,
    roughness: 0.92,
  }));
  const leaves = kit.std(o.owner, 'leaves', () => ({
    map: tex.leaves,
    alphaTest: 0.45,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.85,
    color: 0xc4ccb0,
  }));

  const root = new THREE.Group();
  root.position.set(o.x, 0, o.z);
  root.rotation.y = r() * Math.PI * 2;

  const snapH = 2.7 * s;
  const forkH = 4.4 * s;
  const stump = new THREE.Mesh(branchGeo(kit, snapH, 0.56 * s, 0.4 * s, o.seed), bark);
  stump.castShadow = stump.receiveShadow = true;
  root.add(stump);
  // Root flare at the base.
  const flare = new THREE.Mesh(
    kit.geo(`flare:${s}`, () => {
      const g = new THREE.CylinderGeometry(0.52 * s, 0.72 * s, 0.45 * s, 12, 1);
      g.translate(0, 0.2 * s, 0);
      return g;
    }),
    bark,
  );
  flare.castShadow = true;
  root.add(flare);
  // Splintered top of the stump, shown once the trunk snaps.
  const splinters = new THREE.Group();
  splinters.visible = false;
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Mesh(
      kit.geo(`splinter:${s}`, () => new THREE.ConeGeometry(0.1 * s, 0.7 * s, 4)),
      sap,
    );
    const a = (i / 7) * Math.PI * 2;
    sp.position.set(Math.cos(a) * 0.24 * s, snapH + 0.2 * s, Math.sin(a) * 0.24 * s);
    sp.rotation.set((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
    sp.scale.y = 0.6 + r() * 0.8;
    splinters.add(sp);
  }
  root.add(splinters);

  // Everything above the snap point: the upper trunk and the crown.
  const crown = new THREE.Group();
  crown.position.y = snapH;
  root.add(crown);
  const upper = new THREE.Mesh(
    branchGeo(kit, forkH - snapH + 0.4 * s, 0.4 * s, 0.3 * s, o.seed + 1),
    bark,
  );
  upper.castShadow = true;
  crown.add(upper);

  const limbs: THREE.Object3D[] = [];
  const twigs: THREE.Object3D[] = [];
  const nLimbs = s > 0.8 ? 6 : 4;
  const tmpQ = new THREE.Quaternion();
  for (let i = 0; i < nLimbs; i++) {
    const a = (i / nLimbs) * Math.PI * 2 + r() * 0.6;
    const out = 0.45 + r() * 0.35;
    const dir = new THREE.Vector3(Math.cos(a) * out, 1, Math.sin(a) * out).normalize();
    const len = (4.6 + r() * 1.8) * s;
    const limb = new THREE.Mesh(branchGeo(kit, len, 0.22 * s, 0.07 * s, o.seed * 10 + i), bark);
    limb.position.set(0, forkH - snapH + (r() - 0.3) * 0.6 * s, 0);
    limb.quaternion.setFromUnitVectors(UP, dir);
    limb.castShadow = true;
    crown.add(limb);
    limbs.push(limb);
    const end = leafCluster(kit, leaves, r, Math.round(46 * s + 12), (2.1 + r() * 0.5) * s);
    end.mesh.position.y = len;
    limb.add(end.mesh);
    // Smaller branches off each limb, angled outward and up.
    const nTwigs = 3;
    for (let j = 0; j < nTwigs; j++) {
      const tl = (2 + r() * 1.4) * s;
      const twig = new THREE.Mesh(
        branchGeo(kit, tl, 0.075 * s, 0.025 * s, o.seed * 100 + i * 7 + j),
        bark,
      );
      twig.position.y = len * (0.38 + j * 0.2);
      const ta = r() * Math.PI * 2;
      const tdir = new THREE.Vector3(Math.cos(ta), 0.5 + r() * 0.6, Math.sin(ta)).normalize();
      twig.quaternion.copy(tmpQ.setFromUnitVectors(UP, tdir));
      twig.castShadow = true;
      const cl = leafCluster(kit, leaves, r, Math.round(34 * s + 8), (1.5 + r() * 0.5) * s);
      cl.mesh.position.y = tl;
      twig.add(cl.mesh);
      limb.add(twig);
      twigs.push(twig);
    }
  }
  own(root, o.owner);

  // Scripted motion: sway in the wind, and the crown toppling once the trunk snaps.
  let fallT = -1;
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const inv = root.quaternion.clone().invert();
  /** World +z in the tree's own frame: turning about it tips the crown toward +x, downwind. */
  const fallAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(inv);
  let time = r() * 10;

  const plan = (state: number, storm: Storm) => {
    root.updateMatrixWorld(true);
    const when = (obj: THREE.Object3D) =>
      obj.getWorldPosition(v).x - storm.core * (0.7 + storm.rand() * 0.5);
    if (state >= 1) {
      // Small branches: the outer third at EF0, all of them once limbs go.
      twigs.forEach((t, k) => {
        if (state === 1 && k % 3 !== 0) return;
        if (state >= 3 && k % 2 === 0) return;
        storm.at(when(t), () =>
          storm.release(t, { drag: 1.6, spin: 4, kick: 2, pickup: 16, sparse: true }),
        );
      });
    }
    if (state === 2) {
      limbs.forEach((l, k) => {
        if (k % 3 === 1) return;
        if (k % 2 === 0 || nLimbs <= 4) {
          storm.at(when(l), () =>
            storm.release(l, { drag: 0.7, spin: 2.2, kick: 1.5, pickup: 30, sparse: true }),
          );
        }
      });
    }
    if (state === 3) {
      // Snapped: the crown breaks off a few meters up and falls downwind.
      storm.at(when(crown), () => {
        splinters.visible = true;
        fallT = 0;
      });
    }
    if (state >= 4) {
      // Stripped to a debarked stump: limbs and the upper trunk are carried off.
      storm.at(when(crown), () => {
        splinters.visible = true;
        for (const l of limbs)
          storm.release(l, { drag: 0.9, spin: 2, kick: 2, vanish: true, sparse: true });
        storm.release(crown, { drag: 0.5, spin: 1.2, kick: 1.5, vanish: true, sparse: true });
      });
      storm.at(when(stump) + storm.core * 0.3, () => {
        stump.material = sap;
        flare.material = sap;
      });
    }
  };

  const update = (dt: number, storm: Storm) => {
    time += dt;
    if (fallT >= 0) {
      // Hinged at the break, accelerating like a falling pole, until it rests on its branches.
      if (fallT >= 1.6) return;
      fallT = Math.min(1.6, fallT + dt);
      const t = fallT / 1.6;
      crown.quaternion.setFromAxisAngle(fallAxis, -1.36 * t * t);
      return;
    }
    if (crown.parent !== root) return;
    // Lean with the wind (in proportion to its pressure, capped) plus gusty flutter.
    crown.getWorldPosition(v);
    v.y += 4 * s;
    storm.wind(v, w);
    const speed = Math.hypot(w.x, w.z);
    const lean = Math.min(0.16, speed * speed * 0.00012);
    const gust = Math.sin(time * 2.3) * 0.012 + Math.sin(time * 5.1) * 0.006 * (1 + speed * 0.05);
    w.y = 0;
    if (speed > 0.01) w.normalize();
    else w.set(1, 0, 0);
    w.applyQuaternion(inv);
    crown.rotation.set(w.z * (lean + gust), 0, -w.x * (lean + gust));
  };

  return {
    id: o.owner,
    root,
    mark: { x: o.x, z: o.z, r: 2.2 * s + 1.4 },
    plan,
    update,
  };
}
