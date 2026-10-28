import { weatherLayer } from '../map/weatherCatalog';
import { useAppStore } from '../state/store';

/**
 * `?weather=radar&at=38.5,-96&z=4` opens the map with a weather layer on, at
 * an optional place and zoom (shareable, and handy for "show me the radar").
 */
export function applyWeatherLink(search = location.search) {
  const params = new URLSearchParams(search);
  const def = weatherLayer(params.get('weather'));
  if (!def) return;
  const s = useAppStore.getState();
  const [lat, lon] = (params.get('at') ?? '').split(',').map(Number);
  const zoom = Number(params.get('z'));
  const view =
    lat != null && lon != null && Number.isFinite(lat) && Number.isFinite(lon) && params.has('at')
      ? { lat, lon, zoom: Number.isFinite(zoom) && zoom > 0 ? zoom : 4.5 }
      : (s.mapView ?? { lat: 38.5, lon: -96, zoom: 3.9 });
  s.setWeather(def.id);
  s.setSurface('map', view);
}
