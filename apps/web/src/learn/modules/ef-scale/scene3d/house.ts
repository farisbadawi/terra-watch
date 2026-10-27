import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Kit, Prop, Storm } from './kit';
import { LAYOUT } from './layout';
import { tiled } from './textures';
import { between, boxGeo, boxMesh, own, rng } from './util';

/**
 * A one story wood frame house on a slab: lap siding, a 6 in 12 gable roof of
 * three tab shingles over strand board, a brick chimney, a porch, gutters,
 * and a furnished interior. It is built from the pieces that fail
 * separately in a real tornado, so each damage state removes exactly what
 * surveyors describe for it.
 */

const Y0 = 0.35; // top of the slab
const Y1 = 3.1; // top of the walls
const T = 0.16; // wall thickness
const HW = 5.5; // half width along the street
const HD = 4; // half depth
const PITCH = Math.atan(0.5);
const RIDGE = Y1 + HD * 0.5;
/** Six shingle courses of 0.84 m tiles from ridge to eave, including the overhang. */
const SLOPE = 5.04;
const COURSE_TILE = 0.84;
const SECTIONS = [-4, 0, 4];

type Side = 'front' | 'back' | 'left' | 'right';
interface Opening {
  a: number;
  b: number;
  y0: number;
  y1: number;
  door?: boolean;
  shutters?: boolean;
}

const OPENINGS: Record<Side, Opening[]> = {
  front: [
    { a: -4.4, b: -3.2, y0: 1.2, y1: 2.6, shutters: true },
    { a: -1.5, b: -0.5, y0: Y0, y1: 2.4, door: true },
    { a: 0.9, b: 2.1, y0: 1.2, y1: 2.6, shutters: true },
    { a: 3.1, b: 4.3, y0: 1.2, y1: 2.6, shutters: true },
  ],
  back: [
    { a: -3.6, b: -2.4, y0: 1.2, y1: 2.6 },
    { a: 1.4, b: 2.2, y0: 1.6, y1: 2.5 },
  ],
  left: [{ a: -1.2, b: 0.2, y0: 1.2, y1: 2.6 }],
  right: [{ a: 0.9, b: 2.1, y0: 1.2, y1: 2.6 }],
};

function materials(kit: Kit) {
  const { tex, bin } = kit;
  const o = 'house';
  return {
    siding: kit.std(o, 'siding', () => ({
      map: tiled(bin, tex.siding, 2.56),
      bumpMap: tiled(bin, tex.sidingBump, 2.56),
      bumpScale: 1.6,
      roughness: 0.8,
    })),
    trim: kit.std(o, 'trim', () => ({ color: 0xe4e0d6, roughness: 0.55 })),
    drywall: kit.std(o, 'drywall', () => ({ color: 0xcfc8bb, roughness: 0.95 })),
    framing: kit.std(o, 'framing', () => ({
      map: tiled(bin, tex.wood, 0.5, 2),
      color: 0xe8cfa6,
      roughness: 0.85,
    })),
    shingle: kit.std(o, 'shingle', () => ({
      map: tiled(bin, tex.shingles, 1, COURSE_TILE),
      bumpMap: tiled(bin, tex.shinglesBump, 1, COURSE_TILE),
      bumpScale: 2.4,
      roughness: 0.9,
    })),
    osb: kit.std(o, 'osb', () => ({
      map: tiled(bin, tex.osb, 2.44),
      color: 0xb0aa9c,
      roughness: 0.88,
    })),
    glass: kit.std(o, 'glass', () => ({
      color: 0x10171c,
      roughness: 0.05,
      metalness: 0.2,
      transparent: true,
      opacity: 0.38,
      envMapIntensity: 1.8,
    })),
    door: kit.std(o, 'door', () => ({ color: 0x55241c, roughness: 0.42 })),
    shutter: kit.std(o, 'shutter', () => ({ color: 0x2a3431, roughness: 0.55 })),
    brick: kit.std(o, 'brick', () => ({ map: tiled(bin, tex.brick, 1), roughness: 0.9 })),
    concrete: kit.std(o, 'concrete', () => ({ map: tiled(bin, tex.concrete, 2), roughness: 0.95 })),
    floor: kit.std(o, 'floor', () => ({ map: tiled(bin, tex.floor, 2), roughness: 0.55 })),
    metal: kit.std(o, 'metal', () => ({ color: 0xd9d6cc, roughness: 0.35, metalness: 0.5 })),
    fabric: kit.std(o, 'fabric', () => ({ color: 0x4f5266, roughness: 0.95 })),
    bedding: kit.std(o, 'bedding', () => ({ color: 0xc9c1b2, roughness: 0.95 })),
    wood: kit.std(o, 'wood', () => ({ color: 0x5b3d28, roughness: 0.55 })),
    counter: kit.std(o, 'counter', () => ({ color: 0x2c2a28, roughness: 0.3 })),
    porcelain: kit.std(o, 'porcelain', () => ({ color: 0xefede7, roughness: 0.22 })),
    pvc: kit.std(o, 'pvc', () => ({ color: 0xe9e8e2, roughness: 0.5 })),
    copper: kit.std(o, 'copper', () => ({ color: 0xb87333, roughness: 0.35, metalness: 0.9 })),
    steel: kit.std(o, 'steel', () => ({ color: 0x7d8084, roughness: 0.45, metalness: 0.8 })),
    hedge: kit.std(o, 'hedge', () => ({ color: 0x26331f, roughness: 1 })),
    leaves: kit.std(o, 'leaves', () => ({
      map: tex.leaves,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.9,
      color: 0xb0b8a0,
    })),
    room: kit.other('house:room', () => {
      const m = new THREE.MeshBasicMaterial({
        map: tex.room,
        color: new THREE.Color().setScalar(1.5),
      });
      m.userData.light = 1.5;
      return m;
    }),
    lamp: kit.other('house:lamp', () => {
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(4),
      });
      m.userData.light = 4;
      return m;
    }),
    glow: kit.other('house:glow', () => {
      const m = new THREE.SpriteMaterial({
        map: tex.glow,
        color: 0xffc27a,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.55,
      });
      m.userData.light = 0.55;
      return m;
    }),
  };
}
type Mats = ReturnType<typeof materials>;

/** Box face materials for a wall piece: siding outside, drywall inside, framing on the cuts. */
function wallFaces(side: Side, m: Mats): THREE.Material[] {
  const e = m.framing;
  switch (side) {
    case 'front':
      return [e, e, e, e, m.siding, m.drywall];
    case 'back':
      return [e, e, e, e, m.drywall, m.siding];
    case 'left':
      return [m.drywall, m.siding, e, e, e, e];
    case 'right':
      return [m.siding, m.drywall, e, e, e, e];
  }
}

/** Where a side's wall sits and how a window group on it is turned. */
function sideFrame(side: Side) {
  switch (side) {
    case 'front':
      return { along: 'x' as const, fixed: HD - T / 2, face: HD, rot: 0 };
    case 'back':
      return { along: 'x' as const, fixed: -HD + T / 2, face: -HD, rot: Math.PI };
    case 'left':
      return { along: 'z' as const, fixed: -HW + T / 2, face: -HW, rot: -Math.PI / 2 };
    case 'right':
      return { along: 'z' as const, fixed: HW - T / 2, face: HW, rot: Math.PI / 2 };
  }
}

function wallPieces(kit: Kit, side: Side, m: Mats): THREE.Mesh[] {
  const f = sideFrame(side);
  const from = f.along === 'x' ? -HW : -HD + T;
  const to = f.along === 'x' ? HW : HD - T;
  const faces = wallFaces(side, m);
  const out: THREE.Mesh[] = [];
  const piece = (a: number, b: number, y0: number, y1: number) => {
    if (b - a < 0.02 || y1 - y0 < 0.02) return;
    const c = (a + b) / 2;
    const cy = (y0 + y1) / 2;
    const at = f.along === 'x' ? { x: c, y: cy, z: f.fixed } : { x: f.fixed, y: cy, z: c };
    const w = f.along === 'x' ? b - a : T;
    const d = f.along === 'x' ? T : b - a;
    const mesh = boxMesh(kit.bin, w, y1 - y0, d, at, faces);
    mesh.userData.side = side;
    out.push(mesh);
  };
  // Long stretches of wall come apart in sections of about 1.6 m.
  const pier = (a: number, b: number) => {
    const n = Math.max(1, Math.round((b - a) / 1.6));
    for (let i = 0; i < n; i++) piece(a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, Y0, Y1);
  };
  let cur = from;
  for (const op of [...OPENINGS[side]].sort((p, q) => p.a - q.a)) {
    pier(cur, op.a);
    piece(op.a, op.b, Y0, op.y0);
    piece(op.a, op.b, op.y1, Y1);
    cur = op.b;
  }
  pier(cur, to);
  return out;
}

interface WindowUnit {
  group: THREE.Group;
  glass: THREE.Mesh | null;
  room: THREE.Mesh;
  shutters: THREE.Mesh[];
  door: THREE.Mesh | null;
}

/** Trim, glass, a lit room behind, and shutters, built facing +z, then turned onto its wall. */
function windowUnit(kit: Kit, side: Side, op: Opening, m: Mats): WindowUnit {
  const f = sideFrame(side);
  const w = op.b - op.a;
  const h = op.y1 - op.y0;
  const key = `win:${w.toFixed(2)}:${h.toFixed(2)}:${op.door ? 1 : 0}`;
  const trimGeo = kit.geo(key, () => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (bw: number, bh: number, bd: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(bw, bh, bd);
      g.translate(x, y, z);
      parts.push(g);
    };
    const t = 0.09;
    add(w + 2 * t, t, 0.05, 0, h / 2 + t / 2, 0.02);
    add(t, h + (op.door ? t / 2 : 0), 0.05, -w / 2 - t / 2, op.door ? t / 4 : 0, 0.02);
    add(t, h + (op.door ? t / 2 : 0), 0.05, w / 2 + t / 2, op.door ? t / 4 : 0, 0.02);
    if (!op.door) {
      add(w + 0.26, 0.06, 0.13, 0, -h / 2 - 0.03, 0.05);
      // Muntins: one vertical and one horizontal bar across the sash.
      add(0.035, h, 0.03, 0, 0, -0.05);
      add(w, 0.035, 0.03, 0, 0.08, -0.05);
    }
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
  });
  const group = new THREE.Group();
  const cx = (op.a + op.b) / 2;
  const cy = (op.y0 + op.y1) / 2;
  if (f.along === 'x') group.position.set(cx, cy, f.face);
  else group.position.set(f.face, cy, cx);
  group.rotation.y = f.rot;
  const trim = new THREE.Mesh(trimGeo, m.trim);
  group.add(trim);

  const plane = kit.geo(
    `plane:${w.toFixed(2)}:${h.toFixed(2)}`,
    () => new THREE.PlaneGeometry(w, h),
  );
  const room = new THREE.Mesh(plane, m.room);
  room.position.z = -0.42;
  room.userData.room = true;
  group.add(room);

  let glass: THREE.Mesh | null = null;
  let door: THREE.Mesh | null = null;
  const shutters: THREE.Mesh[] = [];
  if (op.door) {
    door = new THREE.Mesh(
      kit.geo('door', () => new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.05)),
      m.door,
    );
    door.position.z = -0.05;
    door.castShadow = true;
    const knob = new THREE.Mesh(
      kit.geo('knob', () => new THREE.SphereGeometry(0.035, 10, 8)),
      m.metal,
    );
    knob.position.set(w / 2 - 0.12, -0.08, 0.04);
    door.add(knob);
    group.add(door);
    room.visible = false;
  } else {
    glass = new THREE.Mesh(plane, m.glass);
    glass.position.z = -0.06;
    group.add(glass);
  }
  if (op.shutters) {
    const g = kit.geo(
      `shutter:${h.toFixed(2)}`,
      () => new THREE.BoxGeometry(0.42, h + 0.05, 0.035),
    );
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(g, m.shutter);
      sh.position.set(s * (w / 2 + 0.33), 0, 0.03);
      group.add(sh);
      shutters.push(sh);
    }
  }
  return { group, glass, room, shutters, door };
}

/** A shrub: a dark core inside a shell of leaf cards. */
function shrub(kit: Kit, m: Mats, seed: number): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    kit.geo('shrubCore', () => new THREE.IcosahedronGeometry(0.45, 1)),
    m.hedge,
  );
  core.scale.set(1.1, 0.75, 0.9);
  core.position.y = 0.45;
  core.castShadow = true;
  g.add(core);
  const cards = new THREE.InstancedMesh(
    kit.geo('leafCard', () => new THREE.PlaneGeometry(1, 1)),
    m.leaves,
    34,
  );
  const r = rng(seed);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    const rad = 0.35 + r() * 0.4;
    e.set(r() * Math.PI, r() * Math.PI, r() * Math.PI);
    q.setFromEuler(e);
    const s = 0.55 + r() * 0.35;
    mtx.compose(
      new THREE.Vector3(Math.cos(a) * rad * 1.2, 0.3 + r() * 0.55, Math.sin(a) * rad),
      q,
      new THREE.Vector3(s, s, s),
    );
    cards.setMatrixAt(i, mtx);
  }
  cards.castShadow = true;
  g.add(cards);
  return g;
}

export function createHouse(kit: Kit): Prop {
  const m = materials(kit);
  const { bin } = kit;
  const root = new THREE.Group();
  root.position.set(LAYOUT.house.x, 0, LAYOUT.house.z);

  // Slab with anchor bolts and plumbing stubs: what is left after an EF5.
  const slab = boxMesh(bin, 11.3, Y0, 8.3, { x: 0, y: Y0 / 2, z: 0 }, m.concrete);
  root.add(slab);
  // Anchor bolts around the slab edge, merged into one mesh: they never move.
  const bolts = kit.geo('bolts', () => {
    const parts: THREE.BufferGeometry[] = [];
    const perim = 2 * (2 * HW + 2 * HD);
    for (let i = 0; i < 22; i++) {
      let d = (i / 22) * perim;
      let x: number;
      let z: number;
      if (d < 2 * HW) [x, z] = [-HW + d, HD - T / 2];
      else if ((d -= 2 * HW) < 2 * HD) [x, z] = [HW - T / 2, HD - d];
      else if ((d -= 2 * HD) < 2 * HW) [x, z] = [HW - d, -HD + T / 2];
      else [x, z] = [-HW + T / 2, -HD + (d - 2 * HW)];
      parts.push(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6).translate(x, Y0 + 0.07, z));
    }
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
  });
  root.add(new THREE.Mesh(bolts, m.steel));
  const stubs: Array<[number, number, THREE.Material, number]> = [
    [1.1, -1.2, m.pvc, 0.05],
    [1.5, -1.25, m.pvc, 0.035],
    [2.3, -0.2, m.copper, 0.012],
    [2.45, -0.2, m.copper, 0.012],
  ];
  for (const [x, z, mat, rad] of stubs) {
    const p = new THREE.Mesh(
      kit.geo(`stub:${rad}`, () => new THREE.CylinderGeometry(rad, rad, 0.4, 10)),
      mat,
    );
    p.position.set(x, Y0 + 0.2, z);
    root.add(p);
  }

  // Floor covering, in four panels so an EF5 can strip it.
  const floors: THREE.Mesh[] = [];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const f = boxMesh(
      bin,
      HW - T,
      0.02,
      HD - T,
      { x: (sx * (HW - T)) / 2, y: Y0 + 0.01, z: (sz * (HD - T)) / 2 },
      m.floor,
      { cast: false },
    );
    floors.push(f);
    root.add(f);
  }

  // Exterior walls, windows, and the front door.
  const walls: THREE.Mesh[] = [];
  const units: WindowUnit[] = [];
  for (const side of ['front', 'back', 'left', 'right'] as const) {
    for (const w of wallPieces(kit, side, m)) {
      walls.push(w);
      root.add(w);
    }
    for (const op of OPENINGS[side]) {
      const u = windowUnit(kit, side, op, m);
      units.push(u);
      root.add(u.group);
    }
  }

  // Interior: the small center room (a bathroom) that survives an EF3, plus partitions and furniture.
  const IT = 0.12;
  const interiorFaces = [m.drywall, m.drywall, m.framing, m.framing, m.drywall, m.drywall];
  const iwall = (w: number, d: number, x: number, z: number) =>
    boxMesh(bin, w, Y1 - Y0 - 0.02, d, { x, y: (Y0 + Y1) / 2 - 0.01, z }, interiorFaces);
  const safeRoom = [
    iwall(2.4, IT, 1.6, 0.4),
    iwall(2.4, IT, 1.6, -1.8),
    iwall(IT, 2.2 - IT, 2.8, -0.7),
    iwall(IT, 0.9, 0.4, 0.4 - IT / 2 - 0.45),
    iwall(IT, 0.5, 0.4, -1.8 + IT / 2 + 0.25),
  ];
  const tub = boxMesh(bin, 0.75, 0.52, 1.6, { x: 2.3, y: Y0 + 0.26, z: -0.85 }, m.porcelain);
  safeRoom.push(tub);
  const partitions = [
    iwall(HW - T - 0.4 + HW - T, IT, (-HW + T + 0.4 - T) / 2, 0.9),
    iwall(IT, HD - T + 0.9, -2.2, (-HD + T + 0.9) / 2),
    iwall(IT, HD - T - 0.9 - 0.9, 3.2, (HD - T + 0.9 + 0.9) / 2 - 0.45),
  ];
  const furniture = [
    boxMesh(bin, 1.6, 0.45, 2.0, { x: -3.9, y: Y0 + 0.225, z: -2.6 }, m.bedding),
    boxMesh(bin, 1.6, 0.9, 0.12, { x: -3.9, y: Y0 + 0.45, z: -3.62 }, m.wood),
    boxMesh(bin, 2.1, 0.42, 0.9, { x: -3.6, y: Y0 + 0.21, z: 3.1 }, m.fabric),
    boxMesh(bin, 2.1, 0.5, 0.25, { x: -3.6, y: Y0 + 0.55, z: 3.45 }, m.fabric),
    boxMesh(bin, 2.6, 0.92, 0.62, { x: 4.0, y: Y0 + 0.46, z: -3.5 }, [
      m.wood,
      m.wood,
      m.counter,
      m.wood,
      m.wood,
      m.wood,
    ]),
    boxMesh(bin, 1.2, 0.76, 0.9, { x: 1.4, y: Y0 + 0.38, z: 2.6 }, m.wood),
  ];
  for (const o of [...safeRoom, ...partitions, ...furniture]) root.add(o);

  // Chimney, in three courses of brick that topple separately.
  const chimney = [
    boxMesh(bin, 0.9, Y1 - Y0, 0.7, { x: 4.3, y: (Y0 + Y1) / 2, z: -1.6 }, m.brick),
    boxMesh(bin, 0.9, 1.5, 0.7, { x: 4.3, y: Y1 + 0.75, z: -1.6 }, m.brick),
    boxMesh(bin, 0.9, 1.45, 0.7, { x: 4.3, y: Y1 + 2.225, z: -1.6 }, m.brick),
  ];
  const cap = boxMesh(bin, 1.04, 0.1, 0.84, { x: 0, y: 0.775, z: 0 }, m.concrete);
  chimney[2]!.add(cap);
  for (const c of chimney) root.add(c);

  // Roof: two slopes of strand board decking in three sections each, shingles on top.
  const roof = new THREE.Group();
  root.add(roof);
  const patchGeo = boxGeo(bin, 1, 0.025, COURSE_TILE);
  const deckGeo = boxGeo(bin, 4, 0.03, SLOPE);
  const rakeGeo = boxGeo(bin, 0.05, 0.2, SLOPE);
  interface Section {
    group: THREE.Group;
    shingles: THREE.InstancedMesh;
    alive: boolean[];
  }
  const sections: Section[] = [];
  const shade = rng(7);
  for (const back of [false, true]) {
    const turn = new THREE.Group();
    turn.rotation.y = back ? Math.PI : 0;
    const slope = new THREE.Group();
    slope.position.y = RIDGE;
    slope.rotation.x = PITCH;
    turn.add(slope);
    roof.add(turn);
    for (const cx of SECTIONS) {
      const group = new THREE.Group();
      group.position.x = cx;
      slope.add(group);
      const deck = new THREE.Mesh(deckGeo, m.osb);
      deck.position.set(0, -0.015, SLOPE / 2);
      deck.castShadow = deck.receiveShadow = true;
      group.add(deck);
      const shingles = new THREE.InstancedMesh(patchGeo, m.shingle, 24);
      shingles.castShadow = shingles.receiveShadow = true;
      const mtx = new THREE.Matrix4();
      const col = new THREE.Color();
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 4; i++) {
          mtx.makeTranslation(i - 1.5, 0.0125, COURSE_TILE / 2 + j * COURSE_TILE);
          shingles.setMatrixAt(j * 4 + i, mtx);
          shingles.setColorAt(j * 4 + i, col.setScalar(0.9 + shade() * 0.16));
        }
      group.add(shingles);
      if (Math.abs(cx) === 4) {
        const rake = new THREE.Mesh(rakeGeo, m.trim);
        rake.position.set(Math.sign(cx) * 2.02, -0.07, SLOPE / 2);
        group.add(rake);
      }
      sections.push({ group, shingles, alive: Array.from({ length: 24 }, () => true) });
    }
  }
  const ridge = boxMesh(bin, 12, 0.05, 0.36, { x: 0, y: RIDGE + 0.03, z: 0 }, m.shingle);
  roof.add(ridge);
  const gableGeo = kit.geo('gable', () => {
    const s = new THREE.Shape();
    s.moveTo(-HD, Y1);
    s.lineTo(HD, Y1);
    s.lineTo(0, RIDGE);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.computeBoundingBox();
    const c = new THREE.Vector3();
    g.boundingBox!.getCenter(c);
    g.translate(-c.x, -c.y, -c.z);
    g.userData.center = c;
    return g;
  });
  const gableCenter = gableGeo.userData.center as THREE.Vector3;
  const gables = [-1, 1].map((s) => {
    const g = new THREE.Mesh(gableGeo, [m.siding, m.framing]);
    g.position.set(s * (HW - T / 2), gableCenter.y, gableCenter.z);
    g.castShadow = true;
    roof.add(g);
    return g;
  });
  // Eaves: soffit, fascia, and gutters front and back. Gutters come in two runs per side.
  const eaves: THREE.Mesh[] = [];
  const gutters: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const edgeY = RIDGE - SLOPE * Math.sin(PITCH);
    const edgeZ = SLOPE * Math.cos(PITCH);
    eaves.push(
      boxMesh(
        bin,
        12,
        0.02,
        edgeZ - HD,
        { x: 0, y: edgeY + 0.02, z: (s * (HD + edgeZ)) / 2 },
        m.trim,
      ),
      boxMesh(bin, 12, 0.2, 0.03, { x: 0, y: edgeY - 0.08, z: s * (edgeZ + 0.015) }, m.trim),
    );
    for (const half of [-1, 1]) {
      // Pivot at the outer end, so a run torn loose at one end swings down and hangs.
      const g = new THREE.Group();
      g.position.set(half * 6, edgeY - 0.14, s * (edgeZ + 0.09));
      const run = boxMesh(bin, 6, 0.11, 0.12, { x: -half * 3, y: 0, z: 0 }, m.metal);
      g.add(run);
      // Downspout down the wall corner.
      const drop = edgeY - 0.14 - Y0;
      g.add(
        boxMesh(bin, 0.07, drop, 0.07, { x: -half * 0.55, y: -drop / 2, z: -s * 0.5 }, m.metal),
      );
      gutters.push(g);
      roof.add(g);
    }
  }
  for (const e of eaves) roof.add(e);

  // Porch: stoop and steps, two posts, a shed roof, and a lamp by the door.
  const porch = new THREE.Group();
  root.add(porch);
  porch.add(
    boxMesh(bin, 3.4, Y0, 1.9, { x: -1, y: Y0 / 2, z: HD + 0.95 }, m.concrete),
    boxMesh(bin, 1.5, 0.17, 0.34, { x: -1, y: 0.085, z: HD + 2.07 }, m.concrete),
  );
  const posts = [-2.55, 0.55].map((x) => {
    const p = boxMesh(bin, 0.14, 2.32, 0.14, { x, y: Y0 + 1.16, z: HD + 1.72 }, m.trim);
    porch.add(p);
    return p;
  });
  const porchRoofFaces = [m.trim, m.trim, m.shingle, m.trim, m.trim, m.trim];
  const porchRoof = boxMesh(bin, 3.7, 0.12, 2.15, { x: 0, y: 0, z: 0 }, porchRoofFaces);
  porchRoof.position.set(-1, 2.8, HD + 0.98);
  porchRoof.rotation.x = 0.2;
  porch.add(porchRoof);
  const lamp = new THREE.Mesh(
    kit.geo('lamp', () => new THREE.BoxGeometry(0.12, 0.2, 0.1)),
    m.lamp,
  );
  lamp.position.set(0.05, 2.05, HD + 0.06);
  const glow = new THREE.Sprite(m.glow);
  glow.scale.setScalar(1.3);
  glow.position.set(0.05, 2.05, HD + 0.2);
  glow.userData.glow = true;
  porch.add(lamp, glow);

  const shrubs = [
    [-4.6, HD + 0.75, 1],
    [2.9, HD + 0.8, 2],
    [4.9, HD + 0.7, 3],
  ].map(([x, z, seed]) => {
    const s = shrub(kit, m, seed!);
    s.position.set(x!, 0, z!);
    s.scale.setScalar(0.9 + (seed! % 2) * 0.25);
    root.add(s);
    return s;
  });

  // The debris pile an EF4 leaves on the slab, hidden until the house is leveled.
  const rubble = new THREE.Group();
  rubble.visible = false;
  root.add(rubble);
  const pile: Array<{ mesh: THREE.InstancedMesh; target: THREE.Matrix4[]; delay: number[] }> = [];
  {
    const r = rng(17);
    const kinds: Array<[THREE.BufferGeometry, THREE.Material, number]> = [
      [boxGeo(bin, 2.4, 0.05, 0.15), m.framing, 70],
      [boxGeo(bin, 1.3, 0.03, 0.7), m.siding, 34],
      [boxGeo(bin, 1.1, 0.03, 0.8), m.drywall, 26],
      [boxGeo(bin, 1.0, 0.03, 0.84), m.shingle, 22],
      [boxGeo(bin, 1.2, 0.03, 1.0), m.osb, 18],
    ];
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (const [geo, mat, count] of kinds) {
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.castShadow = mesh.receiveShadow = true;
      const target: THREE.Matrix4[] = [];
      const delay: number[] = [];
      for (let i = 0; i < count; i++) {
        const x = between(r, -HW + 0.3, HW - 0.3);
        const z = between(r, -HD + 0.3, HD - 0.3);
        const mound = 1.5 * (1 - (x / HW) ** 2) * (1 - (z / HD) ** 2);
        e.set((r() - 0.5) * 1.6, r() * Math.PI, (r() - 0.5) * 1.6);
        q.setFromEuler(e);
        const s = 0.7 + r() * 0.6;
        const mtx = new THREE.Matrix4().compose(
          new THREE.Vector3(x, Y0 + 0.1 + r() * mound, z),
          q,
          new THREE.Vector3(s, 1, s),
        );
        target.push(mtx);
        delay.push(((x + HW) / (2 * HW)) * 0.6 + r() * 0.5);
        mesh.setMatrixAt(i, mtx);
      }
      rubble.add(mesh);
      pile.push({ mesh, target, delay });
    }
  }
  let rubbleT = -1;

  own(root, 'house');

  // Scripted pieces: a gutter run that swings down and hangs by one end.
  let hanging: { g: THREE.Group; t: number } | null = null;
  const tmp = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const tabGeo = boxGeo(bin, 0.34, 0.012, 0.3);

  const peel = (sec: Section, i: number, storm: Storm, pieces: number) => {
    if (!sec.alive[i]) return;
    sec.alive[i] = false;
    sec.group.updateWorldMatrix(true, true);
    const local = new THREE.Matrix4();
    sec.shingles.getMatrixAt(i, local);
    sec.shingles.setMatrixAt(i, zero);
    sec.shingles.instanceMatrix.needsUpdate = true;
    const world = new THREE.Matrix4().multiplyMatrices(sec.shingles.matrixWorld, local);
    for (let k = 0; k < pieces; k++) {
      const tab = new THREE.Mesh(tabGeo, m.shingle);
      world.decompose(tab.position, tab.quaternion, tab.scale);
      tab.position.x += (k - (pieces - 1) / 2) * 0.34;
      tab.castShadow = true;
      storm.release(tab, { drag: 2.6, spin: 10, flat: true, kick: 3, pickup: 12 });
    }
  };

  const plan = (state: number, s: Storm) => {
    root.updateMatrixWorld(true);
    const wx = (o: THREE.Object3D) => o.getWorldPosition(tmp).x;
    const when = (o: THREE.Object3D, spread = 0.35) => wx(o) - s.core * (0.7 + s.rand() * spread);
    const fly = (o: THREE.Object3D, opts: Parameters<Storm['release']>[1] = {}, spread?: number) =>
      s.at(when(o, spread), () => s.release(o, opts));

    // Shingles. EF0 takes scattered tabs, mostly along the edges; EF1 strips them all.
    if (state === 1 || state === 2) {
      sections.forEach((sec, si) => {
        const end = si % 3 === 0 ? 0 : si % 3 === 2 ? 3 : -1;
        for (let i = 0; i < 24; i++) {
          const col = i % 4;
          const row = (i / 4) | 0;
          const edge = row === 5 || row === 0 || col === end;
          // EF1 strips nearly all of it; a few patches always hang on.
          const p = state === 2 ? (edge ? 1 : 0.86) : edge ? 0.42 : 0.07;
          if (s.rand() > p) continue;
          const local = new THREE.Matrix4();
          sec.shingles.getMatrixAt(i, local);
          const x = tmp.setFromMatrixPosition(local).applyMatrix4(sec.shingles.matrixWorld).x;
          s.at(x - s.core * (0.6 + s.rand() * 0.6), () => peel(sec, i, s, state === 1 ? 2 : 1));
        }
      });
    }
    if (state === 1) {
      // One front gutter run blows away, the other tears loose at one end and hangs.
      fly(gutters[2]!, { drag: 1.6, spin: 4 });
      s.at(when(gutters[3]!), () => {
        hanging = { g: gutters[3]!, t: 0 };
      });
    }
    if (state >= 2) {
      for (const g of gutters) fly(g, { drag: 1.6, spin: 4 });
      for (const u of units) {
        if (u.glass) {
          const glass = u.glass;
          s.at(when(u.group), () => {
            glass.getWorldPosition(tmp);
            glass.removeFromParent();
            s.shatter(tmp.clone(), 12);
          });
        }
        if (u.door) {
          // Blown in: the door goes into the house.
          fly(u.door, { velocity: new THREE.Vector3(1.5, 1, -6), drag: 0.4, spin: 3, flat: true });
        }
        u.shutters.forEach((sh, k) => {
          if (state >= 3 || k % 2 === 0) fly(sh, { drag: 1.8, spin: 6, flat: true });
        });
      }
      if (state === 2) {
        s.at(when(porchRoof), () => {
          porchRoof.material = [m.trim, m.trim, m.osb, m.trim, m.trim, m.trim];
        });
      }
    }
    if (state >= 3) {
      // The whole roof structure goes: decking sections lift off with their shingles.
      const lift = state >= 5 ? 14 : 10;
      for (const sec of sections) {
        fly(sec.group, {
          velocity: new THREE.Vector3(4, lift, 2),
          drag: 0.8,
          spin: 2.5,
          flat: true,
        });
      }
      for (const o of [...eaves, ridge, ...gables]) fly(o, { drag: 1.1, spin: 3, flat: true });
      fly(porchRoof, { velocity: new THREE.Vector3(3, 7, 3), drag: 0.9, spin: 3, flat: true });
      // With the roof gone the rooms are open to the sky; nothing glows behind the windows.
      s.at(wx(root) - s.core * 0.8, () => {
        for (const u of units) u.room.visible = false;
      });
      for (const sh of shrubs) fly(sh, { drag: 2, spin: 6, kick: 2, sparse: true, vanish: true });
    }
    // Walls: at EF3 they fall outward, at EF4 they collapse in place onto the slab,
    // at EF5 the wind carries everything away.
    const heavy = state === 5 ? 0.08 : state === 6 ? 0.8 : 0.12;
    if (state >= 4) {
      const out = state === 5 ? 1.2 : 2.5;
      for (const w of walls) {
        const side = w.userData.side as Side;
        const n = sideFrame(side);
        const dir =
          n.along === 'x'
            ? new THREE.Vector3(0, 0, Math.sign(n.fixed))
            : new THREE.Vector3(Math.sign(n.fixed), 0, 0);
        const v = dir.multiplyScalar(out).add(new THREE.Vector3(2, state === 6 ? 8 : 1.5, 0));
        fly(w, { velocity: v, drag: heavy, spin: 1.3, flat: true, vanish: state === 6, kick: 1 });
      }
      for (const u of units)
        fly(u.group, { drag: heavy + 0.5, spin: 3, flat: true, vanish: state === 6 });
      for (const c of chimney)
        fly(c, { velocity: new THREE.Vector3(2, 0.5, 0.5), drag: 0.1, spin: 1.5 });
      for (const o of [...partitions, ...furniture, ...posts])
        fly(o, { drag: heavy + 0.2, spin: 2.5, flat: true, vanish: state === 6 });
      fly(lamp, { drag: 1.5, spin: 5 });
      glow.visible = false;
    }
    if (state >= 5) {
      for (const o of safeRoom) fly(o, { drag: heavy, spin: 2, flat: true, vanish: state === 6 });
      if (state === 5) {
        s.at(wx(root) - s.core * 0.4, () => {
          rubble.visible = true;
          rubbleT = 0;
        });
      }
    }
    if (state >= 6) {
      for (const f of floors) fly(f, { drag: 1.2, spin: 3, flat: true, vanish: true }, 0.2);
    }
  };

  const update = (dt: number) => {
    if (hanging) {
      // A damped swing down until the loose end rests on the ground.
      hanging.t += dt;
      const t = hanging.t;
      // The run hangs from its outer end, so the free inner end drops toward the middle.
      const target = Math.sign(hanging.g.position.x) * 0.42;
      hanging.g.rotation.z = target + (0 - target) * Math.exp(-2.2 * t) * Math.cos(6 * t);
      if (t > 6) hanging = null;
    }
    if (rubbleT >= 0 && rubbleT < 2) {
      rubbleT += dt;
      const mtx = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      for (const { mesh, target, delay } of pile) {
        target.forEach((t, i) => {
          const k = Math.min(1, Math.max(0, (rubbleT - delay[i]!) / 0.5));
          t.decompose(p, q, sc);
          p.y += (1 - k * k) * 2.5;
          sc.multiplyScalar(k > 0 ? 1 : 0);
          mtx.compose(p, q, sc);
          mesh.setMatrixAt(i, mtx);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };

  return {
    id: 'house',
    root,
    mark: { x: LAYOUT.house.x, z: LAYOUT.house.z, r: 7.4 },
    plan,
    update,
  };
}
