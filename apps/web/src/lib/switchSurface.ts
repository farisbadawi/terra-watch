import { globeController } from '../globe/controller';
import type { MapEngine } from '../map/MapEngine';
import { useAppStore, type Surface } from '../state/store';
import { globeHeightForZoom, zoomForGlobeHeight } from './surfaceView';

/** The live map engine, for the handoff (the controller only exposes camera controls). */
export const mapEngineRef: { current: MapEngine | null } = { current: null };

let switching = false;

/**
 * Switches between the globe and the map without moving the view. The surface
 * you open first jumps to the same center and scale and loads what is in view
 * while still hidden; only then do the two crossfade, so the switch never
 * shows a half drawn map or a blurry globe.
 */
export async function switchSurface(
  target: Surface,
  toView?: { lat: number; lon: number; zoom: number },
) {
  const s = useAppStore.getState();
  if (s.surface === target || switching) return;
  switching = true;
  try {
    const width = window.innerWidth;
    if (target === 'map') {
      const g = globeController.current?.centerState();
      const view =
        toView ??
        (g
          ? {
              lat: g.lat,
              lon: g.lon,
              zoom: Math.min(17, Math.max(1.8, zoomForGlobeHeight(g.height, g.lat, width))),
            }
          : undefined);
      const map = mapEngineRef.current;
      if (map && view) {
        map.jumpTo(view);
        await map.whenIdle(900);
      }
      useAppStore.getState().setSurface('map', view);
    } else {
      const m = mapEngineRef.current?.view() ?? s.mapView;
      const globe = globeController.current;
      if (globe && m) {
        globe.jumpTo(m.lat, m.lon, Math.max(2_500, globeHeightForZoom(m.zoom, m.lat, width)));
        await globe.whenSettled(900);
      }
      useAppStore.getState().setSurface('globe');
    }
  } finally {
    switching = false;
  }
}

/** Crossfade styles for a surface: fade in at once, fade out and only then hide, so no frame pops. */
export function surfaceStyle(active: boolean): React.CSSProperties {
  return active
    ? {
        opacity: 1,
        visibility: 'visible',
        transition: 'opacity 450ms cubic-bezier(0.2, 0, 0, 1), visibility 0s',
      }
    : {
        opacity: 0,
        visibility: 'hidden',
        pointerEvents: 'none',
        transition: 'opacity 450ms cubic-bezier(0.2, 0, 0, 1), visibility 0s linear 450ms',
      };
}

/** Shows a place on the map: flies there if the map is open, otherwise switches to it already in place. */
export async function showOnMap(view: { lat: number; lon: number; zoom: number }) {
  if (useAppStore.getState().surface === 'map')
    mapEngineRef.current?.flyTo(view.lat, view.lon, view.zoom);
  else await switchSurface('map', view);
}
