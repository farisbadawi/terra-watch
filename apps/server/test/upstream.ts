import { readFileSync } from 'node:fs';

/** The moment the recorded upstream payloads describe. Tests and e2e fixtures run at this time. */
export const E2E_NOW = Date.parse('2026-10-26T21:30:00Z');

const fx = (p: string) => readFileSync(new URL(`../src/sources/${p}`, import.meta.url), 'utf8');

/** The GFS run the recorded GRIB messages come from. Other runs answer 404, as if not posted yet. */
export const GFS_RUN = '2026102618';
const GFS_URL =
  /noaa-gfs-bdp-pds\.s3\.amazonaws\.com\/gfs\.(\d{8})\/(\d\d)\/atmos\/gfs\.t\d\dz\.pgrb2\.1p00\.f(\d{3})(\.idx)?$/;

/**
 * One GFS file of the recorded run, built from the f000 fixture messages: a
 * filler message, then the fields the gateway reads, with an inventory whose
 * descriptors match the hour. After hour 0 an instantaneous PRATE entry comes
 * first and holds a TMP message, so picking it over the average would fail.
 */
function gfsFile(hour: number) {
  const grib = (name: string) =>
    new Uint8Array(
      readFileSync(
        new URL(`../src/sources/gfs/fixtures/${GFS_RUN}-f000-${name}.grib2`, import.meta.url),
      ),
    );
  const fcst = hour === 0 ? 'anl' : `${hour} hour fcst`;
  // GFS averages over 3 or 6 hours, restarting every 6: 0-3, 0-6, 6-9, 6-12, ...
  const average = `${hour % 6 === 0 ? hour - 6 : hour - 3}-${hour} hour ave fcst`;
  const messages: Array<[string, string, string, Uint8Array]> = [
    ['PRMSL', 'mean sea level', fcst, new Uint8Array(512)],
    ['SNOD', 'surface', fcst, grib('snod')],
    ['TMP', '2 m above ground', fcst, grib('tmp')],
    ['UGRD', '10 m above ground', fcst, grib('ugrd')],
    ['VGRD', '10 m above ground', fcst, grib('vgrd')],
    ['PRATE', 'surface', fcst, grib(hour === 0 ? 'prate' : 'tmp')],
  ];
  if (hour > 0) messages.push(['PRATE', 'surface', average, grib('prate')]);
  const bytes = new Uint8Array(messages.reduce((n, m) => n + m[3].length, 0));
  const idx: string[] = [];
  let offset = 0;
  messages.forEach(([variable, level, forecast, data], i) => {
    idx.push(`${i + 1}:${offset}:d=${GFS_RUN}:${variable}:${level}:${forecast}:`);
    bytes.set(data, offset);
    offset += data.length;
  });
  return { bytes, idx: `${idx.join('\n')}\n` };
}

/** Serves the recorded GFS run like S3: HEAD, the inventory, and byte ranges of the GRIB file. */
function gfsResponse(match: RegExpExecArray, init?: RequestInit): Response {
  const [, day, hh, fff, isIdx] = match;
  const hour = Number(fff);
  if (`${day}${hh}` !== GFS_RUN || hour > 48 || hour % 3 !== 0)
    return new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
  if (init?.method === 'HEAD') return new Response(null, { status: 200 });
  const file = gfsFile(hour);
  if (isIdx) return new Response(file.idx);
  const range = /^bytes=(\d+)-(\d*)$/.exec(new Headers(init?.headers).get('range') ?? '');
  if (!range) return new Response(file.bytes);
  const start = Number(range[1]);
  const end = range[2] ? Number(range[2]) : file.bytes.length - 1;
  return new Response(file.bytes.slice(start, end + 1), {
    status: 206,
    headers: { 'Content-Range': `bytes ${start}-${end}/${file.bytes.length}` },
  });
}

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
  return async (url: string, init?: RequestInit) => {
    if (down?.test(url)) throw new Error('connect ECONNREFUSED');
    const gfs = GFS_URL.exec(url);
    if (gfs) return gfsResponse(gfs, init);
    const outlook = /day1otlk_(\w+)\.nolyr/.exec(url);
    if (outlook) return new Response(fx(`spc/fixtures/day1otlk_${outlook[1]}.json`));
    const hit = routes.find(([re]) => re.test(url));
    return hit ? new Response(hit[1]()) : new Response('not found', { status: 404 });
  };
}
