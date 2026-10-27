import { globeController, mapController } from '../globe/controller';
import type { MapEngine } from '../map/MapEngine';
import { useAppStore, type Surface } from '../state/store';
import { globeHeightForZoom, zoomForGlobeHeight } from './surfaceView';

/** The live map engine, for the handoff (the controller only exposes camera controls). */
export const mapEngineRef: { current: MapEngine | null } = { current: null };

/**
 * Switches between the globe and the map without moving the view: the
 * surface you leave hands its center and scale to the one you open.
 */
export function switchSurface(target: Surface) {
  const s = useAppStore.getState();
  if (s.surface === target) return;
  const width = window.innerWidth;
  if (target === 'map') {
    const g = globeController.current?.centerState();
    const view = g
      ? {
          lat: g.lat,
          lon: g.lon,
          zoom: Math.min(17, Math.max(1.8, zoomForGlobeHeight(g.height, g.lat, width))),
        }
      : undefined;
    if (view) mapEngineRef.current?.jumpTo(view);
    s.setSurface('map', view);
  } else {
    const m = mapEngineRef.current?.view() ?? s.mapView;
    if (m)
      globeController.current?.jumpTo(
        m.lat,
        m.lon,
        Math.max(2_500, globeHeightForZoom(m.zoom, m.lat, width)),
      );
    s.setSurface('globe');
  }
  void mapController;
}
