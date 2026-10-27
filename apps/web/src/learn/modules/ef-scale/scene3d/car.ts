import * as THREE from 'three';
import type { Kit, Prop, Storm } from './kit';
import { LAYOUT } from './layout';
import { own } from './util';

/**
 * A midsize sedan, about 4.7 m long and 1.5 tonnes: a beveled body extruded
 * from its side profile, a glass cabin, and wheels in the arches. Cars are not
 * an EF damage indicator on their own, but how far one moves is a classic
 * clue, so its motion is scripted to land exactly in the state for each rating.
 */

const WHEEL_X = 1.42;
const WHEEL_R = 0.33;

function bodyShape() {
  const s = new THREE.Shape();
  s.moveTo(-2.22, 0.3);
  s.lineTo(-1.84, 0.3);
  s.absarc(-WHEEL_X, 0.33, 0.42, Math.PI, 0, true);
  s.lineTo(1.0, 0.3);
  s.absarc(WHEEL_X, 0.33, 0.42, Math.PI, 0, true);
  s.lineTo(2.22, 0.3);
  s.quadraticCurveTo(2.36, 0.33, 2.36, 0.5);
  s.lineTo(2.33, 0.66);
  s.quadraticCurveTo(2.28, 0.76, 2.1, 0.8);
  s.lineTo(1.1, 0.9);
  s.lineTo(-1.28, 0.93);
  s.lineTo(-2.08, 0.9);
  s.quadraticCurveTo(-2.3, 0.86, -2.34, 0.7);
  s.lineTo(-2.36, 0.48);
  s.quadraticCurveTo(-2.34, 0.32, -2.22, 0.3);
  return s;
}

function cabinShape() {
  const s = new THREE.Shape();
  s.moveTo(-1.3, 0.9);
  s.lineTo(1.12, 0.88);
  s.quadraticCurveTo(0.62, 1.22, 0.32, 1.38);
  s.quadraticCurveTo(-0.15, 1.44, -0.6, 1.38);
  s.quadraticCurveTo(-0.95, 1.2, -1.3, 0.9);
  return s;
}

/** Side windows, in two panes split by the B pillar. */
function windowShapes() {
  const front = new THREE.Shape();
  front.moveTo(-0.06, 0.97);
  front.lineTo(0.98, 0.95);
  front.quadraticCurveTo(0.6, 1.21, 0.3, 1.33);
  front.lineTo(-0.06, 1.36);
  front.closePath();
  const rear = new THREE.Shape();
  rear.moveTo(-1.12, 0.97);
  rear.lineTo(-0.16, 0.97);
  rear.lineTo(-0.16, 1.36);
  rear.quadraticCurveTo(-0.6, 1.34, -0.82, 1.2);
  rear.closePath();
  return [front, rear];
}

export function createCar(kit: Kit): Prop {
  const o = 'car';
  const paint = kit.std(
    o,
    'paint',
    () =>
      ({
        color: 0x6e1414,
        roughness: 0.3,
        metalness: 0.45,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.3,
      }) as THREE.MeshPhysicalMaterialParameters,
    true,
  );
  const glass = kit.std(o, 'glass', () => ({
    color: 0x0b1014,
    roughness: 0.04,
    metalness: 0.6,
    envMapIntensity: 1.6,
  }));
  const rubber = kit.std(o, 'rubber', () => ({ color: 0x141414, roughness: 0.85 }));
  const rim = kit.std(o, 'rim', () => ({ color: 0xa7aaad, roughness: 0.3, metalness: 0.9 }));
  const trim = kit.std(o, 'trim', () => ({ color: 0x18191b, roughness: 0.5 }));
  const lens = kit.std(o, 'lens', () => ({ color: 0xd8dde0, roughness: 0.1, metalness: 0.2 }));
  const tail = kit.std(o, 'tail', () => ({
    color: 0x5a0606,
    emissive: 0x6a0404,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  }));
  const plate = kit.std(o, 'plate', () => ({ color: 0xe8e6da, roughness: 0.5 }));

  const WIDTH = 1.62;
  const body = new THREE.Mesh(
    kit.geo('car:body', () => {
      const g = new THREE.ExtrudeGeometry(bodyShape(), {
        depth: WIDTH,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.06,
        bevelSegments: 4,
        curveSegments: 10,
      });
      g.translate(0, 0, -WIDTH / 2);
      return g;
    }),
    paint,
  );
  const CABIN = 1.34;
  const cabin = new THREE.Mesh(
    kit.geo('car:cabin', () => {
      const g = new THREE.ExtrudeGeometry(cabinShape(), {
        depth: CABIN,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.04,
        bevelSegments: 3,
        curveSegments: 10,
      });
      g.translate(0, 0, -CABIN / 2);
      return g;
    }),
    [paint, glass],
  );
  const car = new THREE.Group();
  const inner = new THREE.Group();
  car.add(inner);
  inner.add(body, cabin);
  const panes: THREE.Mesh[] = [];
  for (const shape of windowShapes()) {
    const g = kit.geo(`car:win:${panes.length}`, () => new THREE.ShapeGeometry(shape));
    for (const side of [-1, 1]) {
      const pane = new THREE.Mesh(g, glass);
      pane.position.z = side * (CABIN / 2 + 0.062);
      if (side < 0) pane.rotation.y = Math.PI;
      if (side < 0) pane.scale.x = -1;
      inner.add(pane);
      panes.push(pane);
    }
  }
  const tire = kit.geo('car:tire', () => {
    const g = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.23, 28);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const hub = kit.geo('car:rim', () => {
    const g = new THREE.CylinderGeometry(0.2, 0.2, 0.235, 14);
    g.rotateX(Math.PI / 2);
    return g;
  });
  for (const x of [-WHEEL_X, WHEEL_X])
    for (const z of [-0.79, 0.79]) {
      const t = new THREE.Mesh(tire, rubber);
      t.position.set(x, WHEEL_R, z);
      const h = new THREE.Mesh(hub, rim);
      h.position.copy(t.position);
      inner.add(t, h);
    }
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(
      kit.geo(`car:box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)),
      m,
    );
    mesh.position.set(x, y, z);
    inner.add(mesh);
    return mesh;
  };
  for (const z of [-0.6, 0.6]) {
    box(0.08, 0.1, 0.36, 2.33, 0.64, z, lens);
    box(0.08, 0.12, 0.32, -2.37, 0.72, z, tail);
  }
  box(0.06, 0.16, 0.9, 2.37, 0.47, 0, trim);
  box(0.03, 0.12, 0.32, -2.4, 0.52, 0, plate);
  box(0.04, 0.12, 0.32, 2.4, 0.4, 0, plate);
  for (const z of [-0.98, 0.98]) box(0.18, 0.1, 0.1, 0.88, 1.0, z, paint);
  inner.traverse((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
  });

  const root = new THREE.Group();
  root.add(car);
  const yaw0 = -Math.PI / 2 + 0.14;
  car.position.set(LAYOUT.car.x, 0, LAYOUT.car.z);
  car.rotation.order = 'YXZ';
  car.rotation.y = yaw0;
  // Soft contact shadow under the car, which follows it and fades as it leaves the ground.
  const aoMat = kit.other('car:ao', () => {
    return new THREE.MeshBasicMaterial({
      map: kit.tex.blob,
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    });
  });
  const ao = new THREE.Mesh(
    kit.geo('aoPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    aoMat,
  );
  ao.scale.set(5.4, 1, 2.6);
  ao.renderOrder = 1;
  root.add(ao);
  const placeShadow = () => {
    ao.position.set(car.position.x, 0.03, car.position.z);
    ao.rotation.y = car.rotation.y;
    aoMat.opacity = car.visible
      ? 0.7 * Math.max(0, 1 - Math.max(0, car.position.y - 0.05) / 1.8)
      : 0;
  };
  placeShadow();
  own(root, o);

  // Scripted motions, one per damage state: [dx, dz, peak height, yaw change, roll, seconds].
  const MOVES: Record<number, [number, number, number, number, number, number]> = {
    1: [0.9, 0.55, 0.05, 0.12, 0, 0.9],
    2: [6, 2.4, 2.2, 0.75, 0, 1.6],
    3: [9.5, 3.4, 2.6, 0.95, Math.PI, 1.9],
    4: [58, -16, 52, 3.4, 5.2 * Math.PI, 2.6],
  };
  let move: { t: number; m: (typeof MOVES)[number]; state: number } | null = null;
  const start = car.position.clone();

  const plan = (state: number, s: Storm) => {
    const m = MOVES[state];
    if (!m) return;
    s.at(LAYOUT.car.x - s.core * 0.75, () => {
      move = { t: 0, m, state };
      if (state >= 3) {
        const at = car.position.clone().setY(1.1);
        s.shatter(at, 18);
        for (const p of panes) p.visible = false;
      }
    });
  };

  const update = (dt: number) => {
    placeShadow();
    if (!move) return;
    move.t += dt;
    const [dx, dz, peak, yaw, roll, dur] = move.m;
    const t = Math.min(1, move.t / dur);
    if (move.state === 4) {
      // Thrown: drawn up into the debris cloud, then flung out of sight.
      const k = t * t;
      car.position.set(start.x + dx * k, peak * Math.pow(t, 1.6), start.z + dz * k);
      car.rotation.set(roll * t, yaw0 + yaw * t, Math.sin(t * 9) * 0.8);
      if (t >= 1) {
        car.visible = false;
        move = null;
      }
      return;
    }
    // Slides and arcs: eased travel, a parabolic hop, and a small bounce on landing.
    const e = 1 - Math.pow(1 - t, 2.2);
    const hop = 4 * peak * t * (1 - t);
    const bounce =
      t > 0.85 ? Math.sin(((t - 0.85) / 0.15) * Math.PI) * Math.min(0.12, peak * 0.05) : 0;
    const flipped = roll > 0 ? Math.min(1, t * 1.05) : 0;
    // When rolling onto its roof, the body pivots about its center, so lift it by its height.
    const rollLift = roll > 0 ? Math.sin(flipped * Math.PI) * 0.9 + flipped * 1.48 : 0;
    car.position.set(start.x + dx * e, hop + bounce + rollLift, start.z + dz * e);
    car.rotation.set(
      roll * flipped,
      yaw0 + yaw * e,
      Math.sin(t * Math.PI) * (peak > 1 ? 0.35 : 0.02),
    );
    if (roll > 0) car.position.y = Math.max(car.position.y, flipped > 0.98 ? 1.48 : 0);
    if (t >= 1) move = null;
  };

  return {
    id: o,
    root,
    mark: { x: LAYOUT.car.x, z: LAYOUT.car.z, r: 3.1 },
    plan,
    update,
  };
}
