import { readFileSync } from 'node:fs';

/** The moment the recorded upstream payloads describe. Tests and e2e fixtures run at this time. */
export const E2E_NOW = Date.parse('2026-10-26T21:30:00Z');

const fx = (p: string) => readFileSync(new URL(`../src/sources/${p}`, import.meta.url), 'utf8');

/**
 * A stand in for `fetch` that serves the recorded upstream payloads by URL,
 * so the whole server runs offline. `down` makes matching hosts fail.
 */
export function upstream(down: RegExp | null = null) {
  const routes: Array<[RegExp, () => string]> = [
    [/earthquake\.usgs\.gov\/.*\/summary\//, () => fx('usgs/fixtures/feed-sample.json')],
    [
      /earthquake\.usgs\.gov\/.*\/detail\/us6000u43g/,
      () => fx('usgs/fixtures/detail-us6000u43g.json'),
    ],
    [/eonet\.gsfc\.nasa\.gov/, () => fx('eonet/fixtures/events.json')],
    [/gdacsapi\/api\/events/, () => fx('gdacs/fixtures/events.json')],
    [/gdacsapi\/api\/polygons/, () => fx('gdacs/fixtures/tc-geometry.json')],
    [/CurrentStorms\.json/, () => fx('nhc/fixtures/current-storms.json')],
    [/MapServer\?f=json/, () => fx('nhc/fixtures/mapserver.json')],
    [/MapServer\/162\/query/, () => fx('nhc/fixtures/ep2-forecast-points.json')],
    [/MapServer\/164\/query/, () => fx('nhc/fixtures/ep2-forecast-cone.json')],
    [/MapServer\/167\/query/, () => fx('nhc/fixtures/ep2-past-points.json')],
    [/MapServer\/\d+\/query/, () => '{"features":[]}'],
    [/api\.weather\.gov\/alerts/, () => fx('nws/fixtures/alerts.json')],
    [/api\.weather\.gov\/zones/, () => fx('nws/fixtures/zone-NMC003.json')],
    [/climo\/reports\/\d+_rpts\.csv/, () => fx('spc/fixtures/reports-260518.csv')],
    [/spc_mcd\.geojson/, () => fx('spc/fixtures/mcd.json')],
    [/firms\.modaps/, () => fx('firms/fixtures/viirs-24h.csv')],
  ];
  return async (url: string) => {
    if (down?.test(url)) throw new Error('connect ECONNREFUSED');
    const outlook = /day1otlk_(\w+)\.nolyr/.exec(url);
    if (outlook) return new Response(fx(`spc/fixtures/day1otlk_${outlook[1]}.json`));
    const hit = routes.find(([re]) => re.test(url));
    return hit ? new Response(hit[1]()) : new Response('not found', { status: 404 });
  };
}
