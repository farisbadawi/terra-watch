import { DEPTH_RANGE, profileDepth, profilePosition, SHORE_DEPTH } from './science';

/** Scene layout shared by the tsunami scene and its overlay labels, in view box units. */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const SEA_Y = 214;
export const SHORE_X = 820;
export const DEPTH_PX = 290;

/** Depths are compressed (power 0.4) so the shelf and the abyss both fit. */
export const depthY = (d: number) => SEA_Y + DEPTH_PX * (Math.max(0, d) / DEPTH_RANGE.max) ** 0.4;
export const xForDepth = (d: number) => profilePosition(d) * SHORE_X;

/** Sea floor and land height (SVG y) at x. */
export function groundY(x: number): number {
  if (x <= SHORE_X) {
    const u = Math.max(0, x) / SHORE_X;
    // A few gentle abyssal hills so the deep floor is not a ruler line.
    const hills = u < 0.6 ? Math.sin(u * 31) * 5 + Math.sin(u * 13 + 1) * 4 : 0;
    return depthY(profileDepth(u)) + hills * (1 - u / 0.6);
  }
  // Beach rises from the last bit of shelf to a low coastal plain.
  const t = (x - SHORE_X) / (VIEW_W - SHORE_X);
  const shoreY = depthY(SHORE_DEPTH);
  return shoreY - (shoreY - (SEA_Y - 46)) * Math.min(1, t ** 0.85 * 1.15);
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/** Where the drawback caption sits: over the rock just below the beach. */
export const DRAWBACK_ANCHOR = { left: pct(SHORE_X - 60, VIEW_W), top: pct(SEA_Y + 34, VIEW_H) };

/** Where the probe's depth label sits: at the sea floor under the probe. */
export const probeAnchor = (depthM: number) => {
  const x = xForDepth(depthM);
  return { left: pct(x, VIEW_W), top: pct(groundY(x), VIEW_H) };
};
