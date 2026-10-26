import type { FiresResponse } from '@terra/shared';

export const FIRMS_FILES = [
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Global_24h.csv',
] as const;

const CONFIDENCE: Record<string, number> = { l: 0, low: 0, n: 1, nominal: 1, h: 2, high: 2 };

export type FireColumns = Pick<
  FiresResponse,
  'lon' | 'lat' | 'frp' | 'confidence' | 'time' | 'day'
>;
export type FirePoints = FireColumns & { n: number[] };

export const emptyColumns = (): FireColumns => ({
  lon: [],
  lat: [],
  frp: [],
  confidence: [],
  time: [],
  day: [],
});

export type Bbox = [west: number, south: number, east: number, north: number];

const inBbox = (lon: number, lat: number, [w, s, e, n]: Bbox) =>
  lat >= s && lat <= n && (w <= e ? lon >= w && lon <= e : lon >= w || lon <= e);

/**
 * Aggregates detections into a square grid. Each cell is placed at the
 * fire power weighted center of its detections, sums their FRP, and keeps
 * the latest time and the highest confidence. `cellDeg` 0 returns raw points.
 */
export function binFires(cols: FireColumns, cellDeg: number, bbox?: Bbox): FirePoints {
  const out: FirePoints = { ...emptyColumns(), n: [] };
  if (cellDeg <= 0) {
    for (let i = 0; i < cols.lat.length; i++) {
      if (bbox && !inBbox(cols.lon[i]!, cols.lat[i]!, bbox)) continue;
      out.lon.push(cols.lon[i]!);
      out.lat.push(cols.lat[i]!);
      out.frp.push(cols.frp[i]!);
      out.confidence.push(cols.confidence[i]!);
      out.time.push(cols.time[i]!);
      out.day.push(cols.day[i]!);
      out.n.push(1);
    }
    return out;
  }
  const cells = new Map<
    number,
    {
      w: number;
      lon: number;
      lat: number;
      frp: number;
      n: number;
      conf: number;
      time: number;
      day: number;
    }
  >();
  const cols360 = Math.ceil(360 / cellDeg);
  for (let i = 0; i < cols.lat.length; i++) {
    const lon = cols.lon[i]!;
    const lat = cols.lat[i]!;
    if (bbox && !inBbox(lon, lat, bbox)) continue;
    const key = Math.floor((lat + 90) / cellDeg) * cols360 + Math.floor((lon + 180) / cellDeg);
    const frp = cols.frp[i]!;
    const w = frp + 0.5;
    const c = cells.get(key);
    if (!c) {
      cells.set(key, {
        w,
        lon: lon * w,
        lat: lat * w,
        frp,
        n: 1,
        conf: cols.confidence[i]!,
        time: cols.time[i]!,
        day: cols.day[i]!,
      });
    } else {
      c.w += w;
      c.lon += lon * w;
      c.lat += lat * w;
      c.frp += frp;
      c.n += 1;
      c.conf = Math.max(c.conf, cols.confidence[i]!);
      c.time = Math.max(c.time, cols.time[i]!);
      c.day += cols.day[i]!;
    }
  }
  for (const c of cells.values()) {
    out.lon.push(Math.round((c.lon / c.w) * 1000) / 1000);
    out.lat.push(Math.round((c.lat / c.w) * 1000) / 1000);
    out.frp.push(Math.round(c.frp * 10) / 10);
    out.confidence.push(c.conf);
    out.time.push(c.time);
    out.day.push(c.day * 2 >= c.n ? 1 : 0);
    out.n.push(c.n);
  }
  return out;
}

/**
 * Parses a FIRMS VIIRS CSV into compact columns. Coordinates are rounded to
 * 0.001 degrees (about 100 m, finer than the 375 m pixels).
 */
export function parseFirmsCsv(csv: string, into: FireColumns = emptyColumns()): FireColumns {
  const lines = csv.split('\n');
  const header = (lines[0] ?? '').trim().split(',');
  const col = (name: string) => header.indexOf(name);
  const iLat = col('latitude');
  const iLon = col('longitude');
  const iFrp = col('frp');
  const iConf = col('confidence');
  const iDate = col('acq_date');
  const iTime = col('acq_time');
  const iDn = col('daynight');
  if (iLat < 0 || iLon < 0) return into;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const c = line.split(',');
    const lat = Number(c[iLat]);
    const lon = Number(c[iLon]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const t = String(c[iTime] ?? '0').padStart(4, '0');
    const ms = Date.parse(`${c[iDate]}T${t.slice(0, 2)}:${t.slice(2, 4)}:00Z`);
    into.lat.push(Math.round(lat * 1000) / 1000);
    into.lon.push(Math.round(lon * 1000) / 1000);
    into.frp.push(Math.round(Number(c[iFrp] ?? 0) * 10) / 10);
    into.confidence.push(
      CONFIDENCE[
        String(c[iConf] ?? '')
          .trim()
          .toLowerCase()
      ] ?? 1,
    );
    into.time.push(Number.isFinite(ms) ? Math.round(ms / 60000) : 0);
    into.day.push(String(c[iDn] ?? '').trim() === 'D' ? 1 : 0);
  }
  return into;
}
