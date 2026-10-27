import * as THREE from 'three';
import type { TextureSet } from './textures';
import type { Bin, Rand } from './util';

/**
 * Shared building blocks for the props. Geometries and materials are created
 * once and cached, so rebuilding the block for each pass of the tornado only
 * allocates plain scene graph objects.
 */
export class Kit {
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly mats = new Map<string, THREE.Material>();
  private readonly owned = new Map<string, Set<THREE.Material>>();

  constructor(
    readonly bin: Bin,
    readonly tex: TextureSet,
  ) {}

  geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
    let g = this.geos.get(key);
    if (!g) {
      g = this.bin.add(make());
      this.geos.set(key, g);
    }
    return g as T;
  }

  /**
   * A physically based material that belongs to one damage indicator. Its
   * emissive map mirrors the color map, so a highlight can brighten the object
   * without flattening its texture.
   */
  std(
    owner: string,
    key: string,
    params: () => THREE.MeshStandardMaterialParameters,
    physical = false,
  ): THREE.MeshStandardMaterial {
    const id = `${owner}:${key}`;
    let m = this.mats.get(id) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      const p = params();
      m = this.bin.add(
        physical ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p),
      );
      if (m.map && !m.emissiveMap) m.emissiveMap = m.map;
      this.mats.set(id, m);
      let set = this.owned.get(owner);
      if (!set) this.owned.set(owner, (set = new Set()));
      set.add(m);
    }
    return m;
  }

  /** Any other cached material (shaders, glows). */
  other<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.mats.get(key);
    if (!m) {
      m = this.bin.add(make());
      this.mats.set(key, m);
    }
    return m as T;
  }

  materialsOf(owner: string): THREE.Material[] {
    return [...(this.owned.get(owner) ?? [])];
  }
}

export interface ReleaseOpts {
  /** Initial velocity, m/s. Defaults to a share of the local wind plus a kick upward. */
  velocity?: THREE.Vector3;
  /** Extra random speed added in every direction. */
  kick?: number;
  /** How quickly the piece takes up the wind, per second. Light, flat pieces are high. */
  drag?: number;
  /** Tumble rate, radians per second. */
  spin?: number;
  /** Lie flat when it lands (boards, sheets, shingles). */
  flat?: boolean;
  /** Branchy and see through (limbs, crowns, shrubs): it settles well into its bounding box. */
  sparse?: boolean;
  /** Wind speed, m/s, needed to pick the piece up again once it lands. */
  pickup?: number;
  /** Stop simulating once out of sight instead of letting it land. */
  vanish?: boolean;
}

/** What a prop can ask of the storm while it plans and plays out its damage. */
export interface Storm {
  readonly rand: Rand;
  readonly rating: number;
  /** Funnel center x right now. */
  readonly x: number;
  /** Radius of the damaging core, meters. */
  readonly core: number;
  /** Runs `fn` once the funnel center reaches `x`. */
  at(x: number, fn: () => void): void;
  /** Hands a piece to the debris simulation, keeping its world transform. */
  release(obj: THREE.Object3D, opts?: ReleaseOpts): void;
  /** Small shards of glass at a world position. */
  shatter(at: THREE.Vector3, count: number): void;
  /** Wind velocity at a world position. */
  wind(at: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  /** The power goes out (lights fail), with a bright arc flash at the given point. */
  powerOut(at: THREE.Vector3): void;
}

export interface Prop {
  /** Damage indicator id, also the material owner. */
  readonly id: string;
  readonly root: THREE.Object3D;
  /** Footprint for the highlight ring: center and radius, meters. */
  readonly mark: { x: number; z: number; r: number };
  /** Schedules this object's damage for the coming pass. */
  plan(state: number, storm: Storm): void;
  /** Scripted motion, once per simulation step. */
  update?(dt: number, storm: Storm): void;
  /** Frees anything the prop allocated for this pass alone. */
  dispose?(): void;
}
