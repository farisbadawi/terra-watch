import * as THREE from 'three';
import type { Kit, Prop, Storm } from './kit';
import { LAYOUT } from './layout';
import { tiled } from './textures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boxGeo, boxMesh, detachInstance, instanceX, own } from './util';

/**
 * A single wide manufactured home, 14.6 m by 4.3 m, set on dry stacked block
 * piers with vinyl skirting and no tie downs: the weakest building on the
 * block. Its steel chassis, floor, wall panels, and roof come apart as the
 * EF scale's manufactured home indicator describes.
 */

const L = 14.6;
const W = 4.3;
const FLOOR = 0.97;
const WALL0 = 1.17;
const WALL1 = 3.55;
/** The body rolls about its middle. */
const PIVOT = 2.25;
const PANEL = L / 4;

export function createMobileHome(kit: Kit): Prop {
  const o = 'mobileHome';
  const { tex, bin } = kit;
  const siding = kit.std(o, 'siding', () => ({
    map: tiled(bin, tex.metal, 1),
    roughness: 0.42,
    metalness: 0.35,
    envMapIntensity: 0.8,
  }));
  const panel = kit.std(o, 'panel', () => ({ color: 0xbdb39f, roughness: 0.85 }));
  const stripe = kit.std(o, 'stripe', () => ({ color: 0x3d5566, roughness: 0.4, metalness: 0.3 }));
  const roofMat = kit.std(o, 'roof', () => ({ color: 0xbfc1bd, roughness: 0.55, metalness: 0.45 }));
  const belly = kit.std(o, 'belly', () => ({ color: 0x1d1e1f, roughness: 0.9 }));
  const steel = kit.std(o, 'steel', () => ({ color: 0x3c3a37, roughness: 0.6, metalness: 0.7 }));
  const block = kit.std(o, 'block', () => ({
    map: tiled(bin, tex.concrete, 1.2),
    color: 0xb8b4aa,
    roughness: 0.95,
  }));
  const skirt = kit.std(o, 'skirting', () => ({
    map: tiled(bin, tex.skirting, 1),
    roughness: 0.7,
  }));
  const wood = kit.std(o, 'wood', () => ({
    map: tiled(bin, tex.wood, 0.5, 2),
    color: 0xc9b08a,
    roughness: 0.85,
  }));
  const alu = kit.std(o, 'alu', () => ({ color: 0xc8cacb, roughness: 0.3, metalness: 0.85 }));
  const glass = kit.std(o, 'glass', () => ({
    color: 0x0f1519,
    roughness: 0.05,
    metalness: 0.2,
    transparent: true,
    opacity: 0.45,
    envMapIntensity: 1.6,
  }));
  const room = kit.other('mobileHome:room', () => {
    const m = new THREE.MeshBasicMaterial({
      map: tex.room,
      color: new THREE.Color().setScalar(1.25),
    });
    m.userData.light = 1.25;
    return m;
  });
  const ao = kit.other(
    'ao',
    () =>
      new THREE.MeshBasicMaterial({
        map: tex.blob,
        transparent: true,
        depthWrite: false,
        opacity: 0.75,
        color: 0x000000,
      }),
  );

  const root = new THREE.Group();
  root.position.set(LAYOUT.mobileHome.x, 0, LAYOUT.mobileHome.z);

  // Ambient occlusion under the home.
  const shade = new THREE.Mesh(
    kit.geo('aoPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    ao,
  );
  shade.scale.set(L + 2, 1, W + 2.4);
  shade.position.y = 0.02;
  shade.renderOrder = 1;
  root.add(shade);

  // Piers: stacked concrete block with wood shims, two rows under the chassis beams, in one batch.
  const pierGeo = kit.geo('mh:pier', () => {
    const a = new THREE.BoxGeometry(0.4, 0.7, 0.4).translate(0, 0.35, 0);
    const b = new THREE.BoxGeometry(0.42, 0.04, 0.3).translate(0, 0.72, 0);
    // Shim faces use the second material.
    const merged = mergeGeometries([a, b], true);
    a.dispose();
    b.dispose();
    return merged;
  });
  const pierXZ: Array<[number, number]> = [];
  for (const x of [-6, -3, 0, 3, 6]) for (const z of [-1.3, 1.3]) pierXZ.push([x, z]);
  const piers = new THREE.InstancedMesh(pierGeo, [block, wood], pierXZ.length);
  pierXZ.forEach(([x, z], i) => piers.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)));
  piers.castShadow = piers.receiveShadow = true;
  root.add(piers);

  // The body: chassis, floor, walls, and roof, all turning about one pivot when it rolls.
  const body = new THREE.Group();
  body.position.y = PIVOT;
  root.add(body);
  const B = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: THREE.Material | THREE.Material[],
  ) => boxMesh(bin, w, h, d, { x, y: y - PIVOT, z }, m);
  const chassis = new THREE.Group();
  body.add(chassis);
  for (const z of [-1.3, 1.3]) chassis.add(B(L - 0.4, 0.25, 0.1, 0, 0.845, z, steel));
  for (const x of [-6.6, -4, -1.3, 1.3, 4, 6.6]) chassis.add(B(0.08, 0.14, 2.7, x, 0.86, 0, steel));
  // Towing tongue at the left end.
  for (const s of [-1, 1]) {
    const t = B(2.1, 0.12, 0.1, -L / 2 - 0.65, 0.84, s * 0.65, steel);
    t.rotation.y = s * 0.55;
    chassis.add(t);
  }
  const floor = B(L, 0.2, W, 0, FLOOR + 0.1, 0, [belly, belly, panel, belly, belly, belly]);
  chassis.add(floor);

  const wallH = WALL1 - WALL0;
  const wallY = (WALL0 + WALL1) / 2;
  const panels: THREE.Object3D[] = [];
  const winGeo = kit.geo('mh:win', () => new THREE.PlaneGeometry(1.1, 0.95));
  const frameGeo = kit.geo('mh:frame', () => new THREE.BoxGeometry(1.22, 1.07, 0.03));
  const windows: THREE.Mesh[] = [];
  const rooms: THREE.Mesh[] = [];
  const addWindow = (parent: THREE.Object3D, x: number, side: number) => {
    const f = new THREE.Mesh(frameGeo, alu);
    f.position.set(x, 0.25, side * 0.045);
    const r = new THREE.Mesh(winGeo, room);
    r.position.set(x, 0.25, side * 0.062);
    const g = new THREE.Mesh(winGeo, glass);
    g.position.set(x, 0.25, side * 0.068);
    if (side < 0) {
      r.rotation.y = Math.PI;
      g.rotation.y = Math.PI;
    }
    parent.add(f, r, g);
    windows.push(g);
    rooms.push(r);
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = -L / 2 + PANEL * (i + 0.5);
      const faces =
        side > 0
          ? [siding, siding, siding, siding, siding, panel]
          : [siding, siding, siding, siding, panel, siding];
      const p = B(PANEL, wallH, 0.08, x, wallY, side * (W / 2 - 0.04), faces);
      p.add(boxMesh(bin, PANEL, 0.16, 0.02, { x: 0, y: 0.62, z: side * 0.05 }, stripe));
      if (side > 0 || i % 2 === 0) addWindow(p, i === 1 ? 0.6 : 0, side);
      if (side > 0 && i === 1) {
        // Front door.
        p.add(boxMesh(bin, 0.86, 1.95, 0.04, { x: -0.95, y: -0.2, z: 0.05 }, panel));
      }
      body.add(p);
      panels.push(p);
    }
  }
  for (const s of [-1, 1]) {
    const e = B(0.08, wallH, W - 0.16, s * (L / 2 - 0.04), wallY, 0, siding);
    e.add(boxMesh(bin, 0.02, 0.16, W - 0.16, { x: s * 0.05, y: 0.62, z: 0 }, stripe));
    body.add(e);
    panels.push(e);
  }
  // Low crowned metal roof in four sections.
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      const r = B(
        PANEL,
        0.06,
        W / 2 + 0.12,
        -L / 2 + PANEL * (i + 0.5),
        WALL1 + 0.12,
        (s * (W / 2 + 0.12)) / 2,
        roofMat,
      );
      r.rotation.x = s * 0.1;
      body.add(r);
      panels.push(r);
    }
  }

  // Skirting around the base: long runs on the sides, short ones on the ends, each batched.
  const sk = FLOOR;
  const sideSkirt = new THREE.InstancedMesh(boxGeo(bin, L / 8, sk, 0.02), skirt, 16);
  const endSkirt = new THREE.InstancedMesh(boxGeo(bin, 0.02, sk, W / 2), skirt, 4);
  for (const [k, s] of [-1, 1].entries()) {
    for (let i = 0; i < 8; i++)
      sideSkirt.setMatrixAt(
        k * 8 + i,
        new THREE.Matrix4().makeTranslation(
          -L / 2 + (L / 8) * (i + 0.5),
          sk / 2,
          s * (W / 2 - 0.02),
        ),
      );
    for (let i = 0; i < 2; i++)
      endSkirt.setMatrixAt(
        k * 2 + i,
        new THREE.Matrix4().makeTranslation(s * (L / 2 - 0.02), sk / 2, -W / 4 + (W / 2) * i),
      );
  }
  const skirting: Array<[THREE.InstancedMesh, number]> = [];
  for (const m of [sideSkirt, endSkirt]) {
    m.receiveShadow = true;
    root.add(m);
    for (let i = 0; i < m.count; i++) skirting.push([m, i]);
  }

  // Wooden steps at the door, and an air conditioner on a pad.
  const steps = new THREE.Group();
  steps.add(
    boxMesh(bin, 1.3, 0.9, 1.1, { x: -3.6, y: 0.45, z: W / 2 + 0.6 }, wood),
    boxMesh(bin, 1.3, 0.3, 0.4, { x: -3.6, y: 0.15, z: W / 2 + 1.35 }, wood),
    boxMesh(bin, 1.3, 0.6, 0.4, { x: -3.6, y: 0.3, z: W / 2 + 1.0 }, wood),
  );
  root.add(steps);
  const ac = boxMesh(bin, 0.85, 0.75, 0.85, { x: 5.6, y: 0.42, z: W / 2 + 1.1 }, alu);
  root.add(ac);
  root.add(boxMesh(bin, 1.1, 0.05, 1.1, { x: 5.6, y: 0.025, z: W / 2 + 1.1 }, block));
  own(root, o);

  let roll: { t: number; destroy: boolean; released: boolean; s: Storm } | null = null;
  const v = new THREE.Vector3();

  const plan = (state: number, s: Storm) => {
    root.updateMatrixWorld(true);
    const when = (obj: THREE.Object3D) =>
      obj.getWorldPosition(v).x - s.core * (0.7 + s.rand() * 0.4);
    const tear = ([m, i]: [THREE.InstancedMesh, number], kick: number) =>
      s.at(instanceX(m, i) - s.core * (0.7 + s.rand() * 0.4), () =>
        s.release(detachInstance(m, i), { drag: 2, spin: 6, flat: true, kick, pickup: 15 }),
      );
    if (state === 1) skirting.forEach((p, i) => i % 5 !== 1 && i % 5 !== 3 && tear(p, 2));
    if (state >= 2) {
      for (const p of skirting) tear(p, 3);
      s.at(LAYOUT.mobileHome.x - s.core * 0.8 - 3, () => {
        roll = { t: 0, destroy: state >= 3, released: false, s };
        // Torn from its service connection as it goes over.
        for (const r of rooms) r.visible = false;
        for (const w of windows) {
          w.getWorldPosition(v);
          w.visible = false;
          s.shatter(v.clone(), 6);
        }
        shade.visible = false;
        for (let i = 0; i < piers.count; i++) {
          if (state >= 3 || i % 3 === 0)
            s.release(detachInstance(piers, i), { drag: 0.3, spin: 2, kick: 1.5 });
        }
      });
    }
    if (state >= 3) {
      s.at(when(steps), () => s.release(steps, { drag: 0.8, spin: 3, kick: 2 }));
      s.at(when(ac), () => s.release(ac, { drag: 0.8, spin: 4, kick: 2 }));
    }
  };

  const update = (dt: number) => {
    if (!roll) return;
    roll.t += dt;
    const dur = roll.destroy ? 1.5 : 1.7;
    const t = Math.min(1, roll.t / dur);
    const e = t * t * (3 - 2 * t);
    // Rolls toward the street onto its roof: about 1.45 m from the roof to the pivot.
    body.rotation.x = Math.PI * e * (roll.destroy ? 1.02 : 1);
    // Upside down, intact it rests on its roof; stripped to the chassis it rests on its floor.
    const rest = roll.destroy ? -1.06 : 1.45;
    body.position.set(
      (roll.destroy ? 4 : 1.4) * e,
      PIVOT + (rest - PIVOT) * e + Math.sin(t * Math.PI) * (roll.destroy ? 3.2 : 1.6),
      (roll.destroy ? 7.5 : 4.8) * e,
    );
    if (roll.destroy && !roll.released && t > 0.28) {
      // The shell comes apart in the air; the chassis and floor carry on and land upside down.
      roll.released = true;
      body.updateMatrixWorld(true);
      for (const p of panels) roll.s.release(p, { drag: 1.1, spin: 4, kick: 6, flat: true });
    }
    if (t >= 1) roll = null;
  };

  return {
    id: o,
    root,
    mark: { x: LAYOUT.mobileHome.x, z: LAYOUT.mobileHome.z, r: 8.2 },
    plan,
    update,
  };
}
