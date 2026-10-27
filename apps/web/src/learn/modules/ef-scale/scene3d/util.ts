import * as THREE from 'three';

export type Rand = () => number;

/** Seeded PRNG (mulberry32), so every pass of the tornado plays out the same way. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r();

/** Collects GPU resources so the scene can release every one of them on unmount. */
export class Bin {
  private readonly items = new Set<{ dispose(): void }>();
  add<T extends { dispose(): void }>(item: T): T {
    this.items.add(item);
    return item;
  }
  dispose() {
    for (const item of this.items) item.dispose();
    this.items.clear();
  }
}

/** Material slot order of a BoxGeometry. */
export type BoxFaces<T> = [px: T, nx: T, py: T, ny: T, pz: T, nz: T];

const geoCache = new WeakMap<Bin, Map<string, THREE.BufferGeometry>>();

/**
 * A box centered on its own origin whose UVs are planar projections of where
 * it sits in its parent, in meters. Siding laps, shingle rows, and bricks then
 * line up across separate pieces, which is what lets a wall break apart
 * without visible seams beforehand.
 */
export function boxGeo(
  bin: Bin,
  w: number,
  h: number,
  d: number,
  at: THREE.Vector3Like = { x: 0, y: 0, z: 0 },
): THREE.BufferGeometry {
  const key = [w, h, d, at.x, at.y, at.z].map((n) => n.toFixed(3)).join(',');
  let cache = geoCache.get(bin);
  if (!cache) geoCache.set(bin, (cache = new Map()));
  const hit = cache.get(key);
  if (hit) return hit;
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + at.x;
    const y = pos.getY(i) + at.y;
    const z = pos.getZ(i) + at.z;
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    if (Math.abs(nx) > 0.5) uv.setXY(i, nx > 0 ? -z : z, y);
    else if (Math.abs(ny) > 0.5) uv.setXY(i, x, ny > 0 ? -z : z);
    else uv.setXY(i, nz > 0 ? x : -x, y);
  }
  cache.set(key, g);
  return bin.add(g);
}

/** A mesh made from boxGeo, placed at `at` so its pivot is its own center. */
export function boxMesh(
  bin: Bin,
  w: number,
  h: number,
  d: number,
  at: THREE.Vector3Like,
  material: THREE.Material | THREE.Material[],
  opts: { cast?: boolean; receive?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(boxGeo(bin, w, h, d, at), material);
  m.position.set(at.x, at.y, at.z);
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  return m;
}

/** Tags an object (and its descendants) with the damage indicator it belongs to. */
export function own<T extends THREE.Object3D>(obj: T, owner: string): T {
  obj.traverse((o) => {
    o.userData.owner = owner;
  });
  return obj;
}

/** Releases the per instance buffers of every instanced mesh under an object. */
export function disposeInstances(root: THREE.Object3D) {
  root.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Pulls one instance out of an instanced mesh as its own mesh, at the same
 * place in the world, so it can fly off as debris while the rest stay batched.
 */
export function detachInstance(mesh: THREE.InstancedMesh, i: number): THREE.Mesh {
  mesh.updateWorldMatrix(true, false);
  const local = new THREE.Matrix4();
  mesh.getMatrixAt(i, local);
  mesh.setMatrixAt(i, ZERO);
  mesh.instanceMatrix.needsUpdate = true;
  const piece = new THREE.Mesh(mesh.geometry, mesh.material);
  new THREE.Matrix4()
    .multiplyMatrices(mesh.matrixWorld, local)
    .decompose(piece.position, piece.quaternion, piece.scale);
  piece.castShadow = true;
  piece.receiveShadow = true;
  piece.userData.owner = mesh.userData.owner;
  return piece;
}

/** World x of one instance, for timing its damage. */
export function instanceX(mesh: THREE.InstancedMesh, i: number): number {
  mesh.updateWorldMatrix(true, false);
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld).x;
}
