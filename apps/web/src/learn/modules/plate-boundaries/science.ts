import { earthquakeScience } from '@terra/shared';

/**
 * Plate boundary facts for the explainer. All from USGS unless noted:
 * - Boundary definitions and rates: This Dynamic Earth, "Understanding plate motions".
 * - Depths: "Where earthquakes occur" (spreading zones within 30 km; transform
 *   faults shallow; subduction zones shallow to deep) and the FAQ "At what depth
 *   do earthquakes occur?" (to about 700 km in subducting slabs, the
 *   Wadati-Benioff zones; the San Andreas active to about 20 km).
 * - Volcanoes: General Interest Publication 19, "Volcanism in a plate tectonics
 *   perspective" (pressure release melting under ridges; water from the
 *   sinking plate melts the mantle; arc volcanoes sit above where the slab
 *   passes about 100 km depth). NOAA JetStream: at transform boundaries
 *   volcanoes are rare.
 * - Examples: USGS event page for the 2011 Tohoku earthquake; USGS "The San
 *   Andreas Fault"; FAQ "Where do earthquakes occur?" (81 percent figure).
 */

export type BoundaryKind = 'divergent' | 'convergent' | 'transform';

export interface Boundary {
  kind: BoundaryKind;
  name: string;
  tagline: string;
  /** USGS This Dynamic Earth wording, lightly shortened. */
  definition: string;
  motion: string;
  quakes: string;
  volcanoes: string;
  /** Deepest earthquakes typical of this boundary, km. */
  deepestKm: number;
  example: {
    name: string;
    where: string;
    facts: string[];
  };
}

export const BOUNDARIES: Record<BoundaryKind, Boundary> = {
  divergent: {
    kind: 'divergent',
    name: 'Divergent',
    tagline: 'Plates pull apart',
    definition: 'New crust is made as the plates pull away from each other.',
    motion:
      'The two plates move apart. Hot rock from the mantle rises into the gap and becomes new sea floor.',
    quakes: 'Shallow ones, usually within 30 km of the surface, along the ridge.',
    volcanoes:
      'Yes. As mantle rock rises, the pressure on it drops and part of it melts. This pressure release melting makes most of the magma on Earth.',
    deepestKm: 30,
    example: {
      name: 'Mid-Atlantic Ridge',
      where: 'Down the middle of the Atlantic Ocean, through Iceland',
      facts: [
        'Spreads at an average of about 2.5 cm a year, or 25 km in a million years.',
        'Iceland is splitting along it, between the North American and Eurasian Plates.',
      ],
    },
  },
  convergent: {
    kind: 'convergent',
    name: 'Convergent',
    tagline: 'One plate dives under another',
    definition: 'Crust is destroyed as one plate dives under another.',
    motion:
      'The denser ocean plate bends down at a trench and sinks into the mantle beneath the other plate. This is a subduction zone.',
    quakes:
      'Shallow to deep. The deepest, down to about 700 km, happen inside the sinking slab and trace it out as a Wadati-Benioff zone.',
    volcanoes:
      'Yes, in a line above where the slab reaches about 100 km deep. Water released from the sinking plate partly melts the hot mantle above it.',
    deepestKm: 700,
    example: {
      name: 'Japan Trench',
      where: 'Off the northeast coast of Japan, on the Pacific Ring of Fire',
      facts: [
        'Here the Pacific Plate moves roughly westward relative to the North America Plate at about 83 mm a year and descends beneath Japan.',
        'The magnitude 9.1 Tohoku earthquake of March 11, 2011, was shallow thrust faulting on this plate boundary.',
      ],
    },
  },
  transform: {
    kind: 'transform',
    name: 'Transform',
    tagline: 'Plates slide past each other',
    definition:
      'Crust is neither made nor destroyed as the plates slide horizontally past each other.',
    motion:
      'The plates grind sideways past each other. Stuck sections build up strain until the fault suddenly slips.',
    quakes:
      'Shallow ones. The San Andreas is active only to about 20 km, yet transform faults can still make great earthquakes.',
    volcanoes:
      'Rare. The plates neither sink into the mantle nor pull apart, so the rock below is not made to melt.',
    deepestKm: 20,
    example: {
      name: 'San Andreas Fault',
      where: 'Through California',
      facts: [
        'About 1,300 km long. The Pacific Plate, on the west, moves northwest relative to the North American Plate.',
        'The plates have been grinding past each other for about 10 million years, at an average of about 5 cm a year.',
      ],
    },
  },
};

export const KINDS: readonly BoundaryKind[] = ['divergent', 'convergent', 'transform'];

/** USGS: the circum-Pacific belt hosts about 81 percent of the largest earthquakes. */
export const RING_OF_FIRE_SHARE = 81;
/** USGS GIP 19: arc volcanoes sit above where the slab passes about this depth. */
export const ARC_SLAB_DEPTH_KM = 100;
export const MAX_QUAKE_DEPTH_KM = 700;

export const depthClass = earthquakeScience.depthClass;

/** Three steps of the earthquake amber, light to dark: shallow, intermediate, deep. */
export const DEPTH_COLORS = {
  shallow: '#ffc070',
  intermediate: '#e08a1c',
  deep: '#a8621f',
} as const;

/* ---------------------------------------------------------------- *
 * Geometry of the sinking slab, in km: x from the trench toward    *
 * the overriding plate, z down from the surface. It starts gently  *
 * and steepens with depth.                                         *
 * ---------------------------------------------------------------- */

export interface SlabPoint {
  x: number;
  z: number;
  /** Dip in radians. */
  dip: number;
}

export function slabPath(maxDepthKm = 720, stepKm = 10): SlabPoint[] {
  const pts: SlabPoint[] = [{ x: 0, z: 0, dip: (12 * Math.PI) / 180 }];
  let s = 0;
  while (pts[pts.length - 1]!.z < maxDepthKm) {
    s += stepKm;
    const dip = ((12 + 44 * (1 - Math.exp(-s / 190))) * Math.PI) / 180;
    const last = pts[pts.length - 1]!;
    pts.push({ x: last.x + Math.cos(dip) * stepKm, z: last.z + Math.sin(dip) * stepKm, dip });
  }
  return pts;
}

/** Horizontal distance from the trench (km) where the slab top reaches `depthKm`. */
export function slabXAtDepth(depthKm: number, path = slabPath()): number {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    if (b.z >= depthKm) return a.x + ((depthKm - a.z) / (b.z - a.z)) * (b.x - a.x);
  }
  return path[path.length - 1]!.x;
}

/** Deterministic pseudo-random numbers, so the scene looks the same every time. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Hypocenter {
  /** km from the boundary (the ridge, fault, or trench), positive to the right. */
  x: number;
  /** km below the surface. */
  depth: number;
}

/**
 * Illustrative earthquake locations for each boundary, placed where USGS
 * says they occur. Not a catalog: the pattern matters, not the dots.
 */
export function hypocenters(kind: BoundaryKind, count = 64): Hypocenter[] {
  const rand = mulberry32(kind === 'divergent' ? 11 : kind === 'transform' ? 23 : 37);
  const out: Hypocenter[] = [];
  if (kind === 'divergent') {
    for (let i = 0; i < count * 0.6; i++)
      out.push({ x: (rand() - 0.5) * 60, depth: 2 + rand() ** 1.3 * 26 });
    return out;
  }
  if (kind === 'transform') {
    for (let i = 0; i < count * 0.55; i++)
      out.push({ x: (rand() - 0.5) * 12, depth: 1 + rand() ** 1.2 * 18 });
    return out;
  }
  const path = slabPath();
  const along = (depth: number) => slabXAtDepth(depth, path);
  for (let i = 0; i < count; i++) {
    const r = rand();
    let depth: number;
    // Most are shallow, fewer at middle depths, and a deep cluster near the bottom of the slab.
    if (r < 0.5) depth = 5 + rand() * 60;
    else if (r < 0.78) depth = 70 + rand() * 230;
    else depth = 380 + rand() * 300;
    // Inside the slab: a little below its top surface.
    const below = 4 + rand() * 26;
    out.push({
      x: along(depth) + (rand() - 0.5) * 18,
      depth: Math.min(MAX_QUAKE_DEPTH_KM - 5, depth + below * 0.6),
    });
  }
  // A few in the crust of the overriding plate.
  for (let i = 0; i < 6; i++) out.push({ x: 60 + rand() * 320, depth: 4 + rand() * 22 });
  return out;
}

/** `divergent`, `convergent`, `subduction`, `transform`, or an example such as `san-andreas`. */
export function parseFocus(raw: string | undefined): BoundaryKind {
  const s =
    raw
      ?.trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-') ?? '';
  if (/^(divergent|spreading|ridge|mid-atlantic|mid-atlantic-ridge|iceland|rift)$/.test(s))
    return 'divergent';
  if (/^(transform|strike-slip|san-andreas|san-andreas-fault|fault)$/.test(s)) return 'transform';
  if (
    /^(convergent|subduction|trench|japan|japan-trench|ring-of-fire|tohoku|wadati-benioff|deep)$/.test(
      s,
    )
  )
    return 'convergent';
  return 'convergent';
}
