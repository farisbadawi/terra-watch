/**
 * Where everything stands on the block, in meters. x runs left to right along
 * the street (the tornado travels toward +x), z points toward the camera, and
 * y is up. The funnel tracks along TRACK_Z, just behind the house's midline.
 */
export const TRACK_Z = -6;

export const LAYOUT = {
  house: { x: -2, z: -3 },
  tree: { x: -21.5, z: -0.5 },
  smallTrees: [
    { x: -11, z: -10.5, scale: 0.62 },
    { x: 10.5, z: -11, scale: 0.55 },
  ],
  pole: { x: -13, z: 6.7 },
  /** The next pole down the line, past the mobile home. */
  pole2: { x: 29, z: 6.7 },
  car: { x: 6.3, z: 2.6 },
  mobileHome: { x: 19.5, z: -3.4 },
  road: { z: 11, width: 7 },
  driveway: { x0: 4.5, x1: 8.1, z0: -1.4 },
  mailbox: { x: 3.7, z: 7.05 },
  fence: { z: -16, x0: -38, x1: 42 },
} as const;
