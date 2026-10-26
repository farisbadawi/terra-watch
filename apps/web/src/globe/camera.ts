import {
  BoundingSphere,
  Cartesian3,
  EasingFunction,
  HeadingPitchRange,
  Math as CesiumMath,
  Matrix4,
  type Camera,
  type PerspectiveFrustum,
} from 'cesium';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

const EARTH_CIRCUMFERENCE = 40_075_016;

/**
 * Approximate web map zoom level for the current camera height, used to pick
 * a clustering resolution. Matches ground resolution at the screen center.
 */
export function zoomForHeight(height: number, viewportWidth: number): number {
  const visibleWidth = Math.max(1, height) * 1.15;
  const z = Math.log2((EARTH_CIRCUMFERENCE * viewportWidth) / (256 * visibleWidth));
  return Math.max(0, Math.min(18, z - 1));
}

export function heightForZoom(zoom: number, viewportWidth: number): number {
  return (EARTH_CIRCUMFERENCE * viewportWidth) / (256 * 2 ** (zoom + 1) * 1.15);
}

export interface CameraPose {
  destination: Cartesian3;
  direction: Cartesian3;
  up: Cartesian3;
}

/**
 * Computes a pose that looks at `target` from `range` meters with the given
 * pitch, then rotates the view so the target lands in the center of the area
 * not covered by panels (insets in CSS pixels). The live camera is restored.
 */
export function framedPose(
  camera: Camera,
  target: Cartesian3,
  range: number,
  pitch: number,
  insets: Insets,
  viewport: { width: number; height: number },
  heading = 0,
): CameraPose {
  const saved = {
    position: Cartesian3.clone(camera.position),
    direction: Cartesian3.clone(camera.direction),
    up: Cartesian3.clone(camera.up),
    right: Cartesian3.clone(camera.right),
    transform: Matrix4.clone(camera.transform),
  };

  camera.lookAt(target, new HeadingPitchRange(heading, pitch, range));
  camera.lookAtTransform(Matrix4.IDENTITY);

  const frustum = camera.frustum as PerspectiveFrustum;
  const fovy = frustum.fovy ?? CesiumMath.toRadians(60);
  const aspect = viewport.width / Math.max(1, viewport.height);
  const tanHalfV = Math.tan(fovy / 2);
  const tanHalfH = tanHalfV * aspect;

  const shiftX = (insets.left - insets.right) / 2;
  const shiftY = (insets.bottom - insets.top) / 2;
  if (shiftX !== 0) camera.lookRight(-Math.atan((shiftX / (viewport.width / 2)) * tanHalfH));
  if (shiftY !== 0) camera.lookDown(Math.atan((shiftY / (viewport.height / 2)) * tanHalfV));

  const pose = {
    destination: Cartesian3.clone(camera.position),
    direction: Cartesian3.clone(camera.direction),
    up: Cartesian3.clone(camera.up),
  };

  camera.setView({
    destination: saved.position,
    orientation: { direction: saved.direction, up: saved.up },
  });
  return pose;
}

export interface FlyOptions {
  duration: number;
  reducedMotion: boolean;
  complete?: () => void;
}

export function flyToPose(
  camera: Camera,
  pose: CameraPose,
  { duration, reducedMotion, complete }: FlyOptions,
) {
  camera.cancelFlight();
  if (reducedMotion) {
    camera.setView({
      destination: pose.destination,
      orientation: { direction: pose.direction, up: pose.up },
    });
    complete?.();
    return;
  }
  camera.flyTo({
    destination: pose.destination,
    orientation: { direction: pose.direction, up: pose.up },
    duration,
    easingFunction: EasingFunction.QUARTIC_IN_OUT,
    ...(complete ? { complete } : {}),
  });
}

/** Distance based flight time: short hops are quick, cross globe flights take longer. */
export function flightDuration(from: Cartesian3, to: Cartesian3): number {
  const km = Cartesian3.distance(from, to) / 1000;
  return Math.max(1.1, Math.min(2.6, 0.9 + Math.log10(1 + km) * 0.42));
}

export { BoundingSphere };
