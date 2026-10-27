import type { GlobeEngine } from './GlobeEngine';

/** What the map controls and shortcuts need from whichever surface is showing. */
export interface CameraControls {
  zoom: (direction: 1 | -1) => void;
  resetNorth: (animate?: boolean) => void;
  resetView: (target: { lon: number; lat: number }) => void;
  cameraState: () => { north: number; tilted: boolean };
}

/** The live globe engine, for UI controls outside the globe view (zoom buttons, keyboard shortcuts). */
export const globeController: { current: GlobeEngine | null } = { current: null };

/** The live map engine, once the map has been opened. */
export const mapController: { current: CameraControls | null } = { current: null };

/** The controls of the surface on screen. */
export const activeCamera = (surface: 'globe' | 'map'): CameraControls | null =>
  surface === 'map' ? mapController.current : globeController.current;
