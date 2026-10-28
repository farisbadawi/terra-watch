import type { WeatherLayerDef } from './weatherCatalog';

/** One WSR-88D radar of the NWS network. */
export interface RadarSite {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

const R = 6371;
const rad = Math.PI / 180;

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Radars ordered by distance from a point, each with its distance in km. */
export function sitesNear(sites: readonly RadarSite[], lat: number, lon: number, n = 8) {
  return sites
    .map((s) => ({ ...s, km: distanceKm(lat, lon, s.lat, s.lon) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

/** Beyond this, a radar's lowest beam is too high to see much near the ground. */
export const RADAR_REACH_KM = 400;

/** The nearest radar that can see a point, or null outside the network. */
export function nearestSite(
  sites: readonly RadarSite[],
  lat: number,
  lon: number,
): RadarSite | null {
  const best = sitesNear(sites, lat, lon, 1)[0];
  return best && best.km <= RADAR_REACH_KM ? best : null;
}

/** Range rings around a radar (geodesic circles), for judging distance from the site. */
export function rangeRings(
  site: RadarSite,
  radiiKm = [50, 100, 150, 230],
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: radiiKm.map((r) => {
      const d = r / R;
      const lat1 = site.lat * rad;
      const lon1 = site.lon * rad;
      const coords: [number, number][] = [];
      for (let i = 0; i <= 96; i++) {
        const b = (i / 96) * 2 * Math.PI;
        const lat2 = Math.asin(
          Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b),
        );
        const lon2 =
          lon1 +
          Math.atan2(
            Math.sin(b) * Math.sin(d) * Math.cos(lat1),
            Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
          );
        coords.push([lon2 / rad, lat2 / rad]);
      }
      return {
        type: 'Feature',
        properties: { km: r },
        geometry: { type: 'LineString', coordinates: coords },
      };
    }),
  };
}

/** A single site layer bound to one radar: its gateway tile layer and the area that radar covers. */
export function siteLayerDef(def: WeatherLayerDef, site: RadarSite): WeatherLayerDef {
  if (!def.site) return def;
  // Reflectivity reaches farther than velocity.
  const reachDeg = def.site === 'bref' ? 4.2 : 2.8;
  const lonDeg = reachDeg / Math.max(0.3, Math.cos(site.lat * rad));
  return {
    ...def,
    sources: [
      {
        tile: `nexrad-${site.id}-${def.site}`,
        // Super resolution gates are 250 m; zoom 10 tiles hold them, the map smooths beyond.
        maxZoom: 10,
        smooth: 1.2,
        bounds: [site.lon - lonDeg, site.lat - reachDeg, site.lon + lonDeg, site.lat + reachDeg],
      },
    ],
  };
}
