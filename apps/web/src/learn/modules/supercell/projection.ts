/**
 * A tiny perspective camera for the supercell scene. World units are roughly
 * kilometers: x points east, y north, z up. Points are projected into the
 * 960 by 540 SVG view box. Everything here is allocation free so the
 * animation loop can call it thousands of times a second.
 */

export type Vec3 = readonly [number, number, number];

export interface CameraSpec {
  pos: Vec3;
  target: Vec3;
  /** Focal length in view box pixels. */
  focal: number;
  /** Where the target lands on screen. */
  cx: number;
  cy: number;
}

export interface Camera {
  px: number;
  py: number;
  pz: number;
  /** Right, up, and forward axes. */
  r: Vec3;
  u: Vec3;
  f: Vec3;
  focal: number;
  cx: number;
  cy: number;
}

/** A reusable output slot: screen x, screen y, and depth along the view direction. */
export interface Projected {
  x: number;
  y: number;
  d: number;
}

const norm = (x: number, y: number, z: number): Vec3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

export function makeCamera(spec: CameraSpec): Camera {
  const [px, py, pz] = spec.pos;
  const f = norm(spec.target[0] - px, spec.target[1] - py, spec.target[2] - pz);
  // right = forward x world up
  const r = norm(f[1], -f[0], 0);
  // up = right x forward
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { px, py, pz, r, u, f, focal: spec.focal, cx: spec.cx, cy: spec.cy };
}

/** Closest depth we draw; anything nearer is clamped so it never flips behind the camera. */
export const NEAR = 0.6;

export function project(cam: Camera, x: number, y: number, z: number, out: Projected): Projected {
  const dx = x - cam.px;
  const dy = y - cam.py;
  const dz = z - cam.pz;
  const xc = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
  const yc = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
  const d = Math.max(NEAR, dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2]);
  out.x = cam.cx + (cam.focal * xc) / d;
  out.y = cam.cy - (cam.focal * yc) / d;
  out.d = d;
  return out;
}

/** Pixels per world unit at a given depth, for sizing things drawn at a point. */
export const scaleAt = (cam: Camera, depth: number) => cam.focal / Math.max(NEAR, depth);

/** Screen y of the horizon (the ground plane at infinity). */
export function horizonY(cam: Camera): number {
  // Any level direction works for a camera without roll; use the heading.
  const hx = cam.f[0];
  const hy = cam.f[1];
  const yc = hx * cam.u[0] + hy * cam.u[1];
  const d = hx * cam.f[0] + hy * cam.f[1];
  return cam.cy - (cam.focal * yc) / d;
}

/** Projects a point and returns it as a fixed precision "x,y" pair for path data. */
export function pt(cam: Camera, x: number, y: number, z: number, out: Projected): string {
  project(cam, x, y, z, out);
  return `${out.x.toFixed(1)},${out.y.toFixed(1)}`;
}
