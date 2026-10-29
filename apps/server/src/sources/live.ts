import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  isAlert,
  isCyclone,
  type AreaGeometry,
  type FiresResponse,
  type HazardEvent,
  liveEventsResponseSchema,
  type LiveEventsResponse,
  type LiveWindow,
  type MesoscaleResponse,
  type SourceId,
  type SpcOutlookResponse,
  type AlertEvent,
} from '@terra/shared';
import { z } from 'zod';
import type { CachePolicy, SwrCache } from '../lib/cache';
import { haversineKm, mergeAreas, simplifyArea } from '../lib/geo';
import type { SourceHealthRegistry } from '../lib/health';
import type { HttpClient } from '../lib/http';
import { tracker } from '../lib/tracked';
import { normalizeEonet } from './eonet/normalize';
import { binFires, emptyColumns, FIRMS_FILES, parseFirmsCsv, type Bbox } from './firms/parse';
import {
  normalizeGdacsFeature,
  parseCycloneGeometry,
  parseGdacsFeatures,
  stormName,
} from './gdacs/normalize';
import { layerIds, normalizeNhcStorm, parseCurrentStorms } from './nhc/normalize';
import { normalizeNwsAlert, NWS_EVENTS, parseNwsAlerts, zoneIds } from './nws/normalize';
import { MCD_URL, parseMesoscale } from './spc/mesoscale';
import {
  buildOutlook,
  outlookFiles,
  outlookUrl,
  type OutlookDay,
  type OutlookFile,
} from './spc/outlook';
import { currentSpcDay, parseReports, reportsUrl } from './spc/reports';

const minutes = (m: number) => m * 60_000;
const policy = (ttlMin: number, swrMin = ttlMin, maxStaleHours = 6): CachePolicy => ({
  ttlMs: minutes(ttlMin),
  staleWhileRevalidateMs: minutes(swrMin),
  maxStaleMs: maxStaleHours * 3_600_000,
});

const WINDOW_DAYS: Record<LiveWindow, number> = { day: 2, week: 7, month: 30 };

const NHC_MAPSERVER =
  'https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer';

export interface LiveDeps {
  http: HttpClient;
  cache: SwrCache;
  health: SourceHealthRegistry;
  now?: () => number;
  /** Where NWS zone shapes are kept between restarts. Omit to keep them in memory only. */
  cacheDir?: string;
}

interface SourceResult<T> {
  value: T;
  fetchedAt: Date;
  stale: boolean;
}

/**
 * The live response, kept whole: served at once and rebuilt in the background,
 * so a page load never waits on the slowest agency. Kept for a day if every
 * agency fails, and on disk between restarts.
 */
const LIVE_POLICY: CachePolicy = {
  ttlMs: 60_000,
  staleWhileRevalidateMs: 10 * 60_000,
  maxStaleMs: 24 * 3_600_000,
};

/** How long one agency may hold up building the response; it keeps loading for next time. */
const SOURCE_DEADLINE_MS = 6_000;
const TRACK_DEADLINE_MS = 4_000;

/** The promise's value, or a rejection after `ms`. The work itself carries on and fills the cache. */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Still loading after ${ms} ms`)), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** Runs `tasks` with at most `limit` in flight. */
async function pool<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'fulfilled', value: await task(items[i]!) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

const fulfilled = <R>(r: PromiseSettledResult<R>[]) =>
  r.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));

export function createLiveSources({ http, cache, health, now = Date.now, cacheDir }: LiveDeps) {
  const track = (source: SourceId) => tracker(source, health, cache, now);
  const get = <T>(source: SourceId, key: string, p: CachePolicy, load: () => Promise<T>) =>
    cache.get(key, p, () => track(source)(key, load));

  /* ------------------------------------------------------------ EONET */
  async function eonet(window: LiveWindow): Promise<SourceResult<HazardEvent[]>> {
    const url = `https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=${WINDOW_DAYS[window]}`;
    return get('eonet', url, policy(10), async () => normalizeEonet(await http.json(url)).events);
  }

  /* ------------------------------------------------------------ GDACS */
  async function gdacs(
    window: LiveWindow,
    skipCycloneNames: Set<string>,
    knownCyclones: readonly HazardEvent[] = [],
  ): Promise<SourceResult<HazardEvent[]>> {
    const to = new Date(now());
    const from = new Date(now() - WINDOW_DAYS[window] * 86_400_000);
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const url = `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;FL;VO;DR;WF&fromDate=${day(from)}&toDate=${day(to)}&alertlevel=Green;Orange;Red&pageSize=200`;
    const list = await get('gdacs', url, policy(10), async () =>
      parseGdacsFeatures(await http.json(url)),
    );
    const features = list.value.filter(
      (f) => f.properties.iscurrent !== 'false' || window !== 'day',
    );

    // A GDACS cyclone duplicates an NHC storm if the name matches or it sits on top of it
    // (GDACS can still use the depression number, for example THREE-C for NHC's Olana).
    const duplicate = (f: (typeof features)[number]) =>
      skipCycloneNames.has(stormName(f.properties.eventname, f.properties.name).toLowerCase()) ||
      knownCyclones.some((c) => haversineKm(c.anchor, f.geometry.coordinates) < 400);
    // Track geometry only for cyclones no other agency covers better.
    const cyclones = features.filter((f) => f.properties.eventtype === 'TC' && !duplicate(f));
    const geometries = new Map<number, ReturnType<typeof parseCycloneGeometry>>();
    await pool(cyclones, 3, async (f) => {
      const geoUrl = f.properties.url.geometry;
      if (!geoUrl) return;
      const g = await within(
        get('gdacs', geoUrl, policy(30), async () => parseCycloneGeometry(await http.json(geoUrl))),
        TRACK_DEADLINE_MS,
      );
      geometries.set(f.properties.eventid, g.value);
    });

    const events = features
      .filter((f) => f.properties.eventtype !== 'TC' || !duplicate(f))
      .map((f) => normalizeGdacsFeature(f, geometries.get(f.properties.eventid)))
      .filter((e): e is HazardEvent => e != null);
    return { ...list, value: events };
  }

  /* ------------------------------------------------------------ NHC */
  async function nhc(): Promise<SourceResult<HazardEvent[]>> {
    const url = 'https://www.nhc.noaa.gov/CurrentStorms.json';
    const list = await get('nhc', url, policy(5), async () =>
      parseCurrentStorms(await http.json(url)),
    );
    if (list.value.length === 0) return { ...list, value: [] };
    const index = await get('nhc', `${NHC_MAPSERVER}?f=json`, policy(24 * 60, 24 * 60, 72), () =>
      http.json(`${NHC_MAPSERVER}?f=json`),
    ).catch(() => null);
    const query = (id: number | undefined) => {
      if (id == null) return Promise.resolve(undefined);
      const q = `${NHC_MAPSERVER}/${id}/query?where=1%3D1&outFields=*&f=geojson`;
      return get('nhc', q, policy(10), () => http.json(q))
        .then((r) => r.value)
        .catch(() => undefined);
    };
    const events = await Promise.all(
      list.value.map(async (s) => {
        const ids = index ? layerIds(index.value, s.binNumber) : {};
        const [forecastPoints, cone, pastPoints] = await Promise.all([
          query(ids['Forecast Points']),
          query(ids['Forecast Cone']),
          query(ids['Past Points']),
        ]);
        return normalizeNhcStorm(s, { forecastPoints, cone, pastPoints });
      }),
    );
    return { ...list, value: events };
  }

  /* ------------------------------------------------------------ NWS */
  const zoneMemory = new Map<string, AreaGeometry | null>();
  const zoneSchema = z.object({ geometry: z.unknown() });

  async function zoneGeometry(type: string, id: string): Promise<AreaGeometry | null> {
    const key = `${type}/${id}`;
    if (zoneMemory.has(key)) return zoneMemory.get(key) ?? null;
    const file = cacheDir ? path.join(cacheDir, 'nws-zones', `${type}-${id}.json`) : null;
    if (file) {
      try {
        const cached = JSON.parse(await readFile(file, 'utf8')) as AreaGeometry | null;
        zoneMemory.set(key, cached);
        return cached;
      } catch {
        /* not cached yet */
      }
    }
    const url = `https://api.weather.gov/zones/${type}/${id}`;
    const raw = zoneSchema.parse(await http.json(url));
    const area = raw.geometry
      ? mergeAreas(
          [raw.geometry as AreaGeometry].filter(
            (g) => g.type === 'Polygon' || g.type === 'MultiPolygon',
          ),
        )
      : null;
    // Zones are detailed coastlines and borders; a watch outline does not need that much detail.
    const simplified = area ? simplifyArea(area, 0.01, 3) : null;
    zoneMemory.set(key, simplified);
    if (file) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(simplified));
    }
    return simplified;
  }

  async function nws(): Promise<SourceResult<HazardEvent[]>> {
    const url = `https://api.weather.gov/alerts/active?status=actual&event=${NWS_EVENTS.map(encodeURIComponent).join(',')}`;
    return get('nws', url, policy(1, 1, 1), async () => {
      const features = parseNwsAlerts(await http.json(url));
      const events = await Promise.all(
        features.map(async (f) => {
          if (f.geometry) return normalizeNwsAlert(f);
          // Zone based products (watches): build the area from county zones.
          const zones = zoneIds(f).slice(0, 80);
          const shapes = fulfilled(await pool(zones, 4, (z) => zoneGeometry(z.type, z.id))).filter(
            (g): g is AreaGeometry => g != null,
          );
          return normalizeNwsAlert(f, mergeAreas(shapes));
        }),
      );
      return events.filter((e): e is NonNullable<typeof e> => e != null);
    });
  }

  /* ------------------------------------------------------------ SPC storm reports */
  async function stormReports(window: LiveWindow): Promise<SourceResult<HazardEvent[]>> {
    const today = currentSpcDay(new Date(now()));
    const days = Array.from({ length: window === 'day' ? 2 : WINDOW_DAYS[window] }, (_, i) => {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      return d;
    });
    const settled = await pool(days, 6, (day) => {
      const url = reportsUrl(day);
      const age = Math.round((today.getTime() - day.getTime()) / 86_400_000);
      // Today's file keeps growing; older days only get occasional corrections.
      const p = age === 0 ? policy(5) : age === 1 ? policy(30) : policy(12 * 60, 12 * 60, 72);
      return get('spc', url, p, async () => parseReports(await http.text(url), day));
    });
    const ok = fulfilled(settled);
    if (ok.length === 0) throw new Error('SPC storm reports unavailable');
    const cutoff = window === 'day' ? now() - 86_400_000 : 0;
    return {
      value: ok.flatMap((r) => r.value).filter((e) => Date.parse(e.startTime) >= cutoff),
      fetchedAt: ok[0]!.fetchedAt,
      stale: ok.some((r) => r.stale),
    };
  }

  /* ------------------------------------------------------------ Merge */
  const inEffect = (e: AlertEvent, at: number) =>
    Date.parse(e.details.ends ?? e.details.expires) > at;

  const snapshotFile = (window: LiveWindow) =>
    cacheDir ? path.join(cacheDir, 'live', `${window}.json`) : null;

  async function readSnapshot(window: LiveWindow) {
    const file = snapshotFile(window);
    if (!file) return;
    try {
      const body = liveEventsResponseSchema.parse(JSON.parse(await readFile(file, 'utf8')));
      cache.seed(`live-response:${window}`, body, Date.parse(body.meta.fetchedAt));
    } catch {
      // No snapshot yet, or an unreadable one: build from scratch.
    }
  }

  async function writeSnapshot(window: LiveWindow, body: LiveEventsResponse) {
    const file = snapshotFile(window);
    if (!file) return;
    try {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(`${file}.tmp`, JSON.stringify(body));
      await rename(`${file}.tmp`, file);
    } catch {
      // A failed snapshot only costs speed after the next restart.
    }
  }

  /** Every live event for a window: served from the kept response, rebuilt behind it. */
  async function live(window: LiveWindow): Promise<LiveEventsResponse> {
    const key = `live-response:${window}`;
    if (!cache.has(key)) await readSnapshot(window);
    const kept = await cache.get(key, LIVE_POLICY, async () => {
      const body = await assemble(window);
      void writeSnapshot(window, body);
      return body;
    });
    const t = now();
    // Checked when served, not when built: a kept copy must never show a warning that has ended.
    return {
      ...kept.value,
      events: kept.value.events.filter((e) => !isAlert(e) || inEffect(e, t)),
    };
  }

  async function assemble(window: LiveWindow): Promise<LiveEventsResponse> {
    const [nhcR, eonetR, nwsR, reportsR] = await Promise.allSettled([
      within(nhc(), SOURCE_DEADLINE_MS),
      within(eonet(window), SOURCE_DEADLINE_MS),
      within(nws(), SOURCE_DEADLINE_MS),
      within(stormReports(window), SOURCE_DEADLINE_MS),
    ]);
    const nhcEvents = nhcR.status === 'fulfilled' ? nhcR.value.value : [];
    const nhcNames = new Set(nhcEvents.filter(isCyclone).map((e) => e.details.name.toLowerCase()));
    const gdacsR = await within(gdacs(window, nhcNames, nhcEvents), SOURCE_DEADLINE_MS).then(
      (value) => ({ status: 'fulfilled' as const, value }),
      (reason: unknown) => ({ status: 'rejected' as const, reason }),
    );
    const gdacsEvents = gdacsR.status === 'fulfilled' ? gdacsR.value.value : [];
    const eonetEvents = eonetR.status === 'fulfilled' ? eonetR.value.value : [];

    // Cyclones: NHC first, then GDACS. EONET copies of the same storm are dropped by name.
    const cycloneNames = new Set([
      ...nhcNames,
      ...gdacsEvents.filter(isCyclone).map((e) => e.details.name.toLowerCase()),
    ]);
    const near = (a: HazardEvent, b: HazardEvent, km: number) =>
      a.hazardType === b.hazardType && haversineKm(a.anchor, b.anchor) < km;
    const keptEonet = eonetEvents.filter((e) => {
      if (isCyclone(e)) return !cycloneNames.has(e.details.name.toLowerCase());
      // GDACS and EONET often list the same fire, flood, or eruption.
      return !gdacsEvents.some((g) => near(g, e, e.hazardType === 'wildfire' ? 40 : 120));
    });

    const events = [
      ...nhcEvents,
      ...gdacsEvents,
      ...keptEonet,
      // Checked at request time, not when cached: a stale copy served while NWS is down must never
      // show a warning that has already ended.
      ...(nwsR.status === 'fulfilled'
        ? nwsR.value.value.filter((e) => !isAlert(e) || inEffect(e, now()))
        : []),
      ...(reportsR.status === 'fulfilled' ? reportsR.value.value : []),
    ].sort((a, b) => b.severity - a.severity || b.startTime.localeCompare(a.startTime));

    const meta = (
      id: SourceId,
      r:
        | PromiseSettledResult<SourceResult<HazardEvent[]>>
        | { status: 'fulfilled'; value: SourceResult<HazardEvent[]> }
        | { status: 'rejected'; reason: unknown },
      count?: number,
    ) =>
      r.status === 'fulfilled'
        ? {
            id,
            ok: true,
            stale: r.value.stale,
            count: count ?? r.value.value.length,
            fetchedAt: r.value.fetchedAt.toISOString(),
          }
        : { id, ok: false, stale: false, count: 0, fetchedAt: null };

    return {
      events,
      meta: {
        fetchedAt: new Date(now()).toISOString(),
        window,
        sources: [
          meta('nhc', nhcR),
          meta('gdacs', gdacsR),
          meta('eonet', eonetR, keptEonet.length),
          meta('nws', nwsR),
          meta('spc', reportsR),
        ],
      },
    };
  }

  /* ------------------------------------------------------------ Fires */
  /** Raw detections merged across satellites, cached for the binning requests below. */
  async function fireColumns() {
    const settled = await Promise.allSettled(
      FIRMS_FILES.map((url) =>
        get('firms', url, policy(30, 30, 12), async () => parseFirmsCsv(await http.text(url))),
      ),
    );
    const ok = fulfilled(settled);
    if (ok.length === 0) throw new Error('FIRMS fire data unavailable');
    const merged = emptyColumns();
    // Tens of thousands of points: append in a loop (spreading into push would overflow the stack).
    for (const r of ok) {
      for (const k of Object.keys(merged) as (keyof typeof merged)[]) {
        const target = merged[k];
        for (const v of r.value[k]) target.push(v);
      }
    }
    return {
      merged,
      fetchedAt: ok[0]!.fetchedAt,
      stale: ok.length < FIRMS_FILES.length || ok.some((r) => r.stale),
    };
  }

  /**
   * Fire detections for the last 24 hours. The whole planet is binned
   * (`cellDeg`), and a `bbox` returns raw detections for a region, falling
   * back to a fine grid if a region is too dense to send raw.
   */
  async function fires(options: { cellDeg?: number; bbox?: Bbox } = {}): Promise<FiresResponse> {
    const { merged, fetchedAt, stale } = await fireColumns();
    let cellDeg = options.cellDeg ?? (options.bbox ? 0 : 0.25);
    let points = binFires(merged, cellDeg, options.bbox);
    if (cellDeg === 0 && points.lat.length > 40_000) {
      cellDeg = 0.02;
      points = binFires(merged, cellDeg, options.bbox);
    }
    return {
      fetchedAt: fetchedAt.toISOString(),
      stale,
      hours: 24,
      cellDeg,
      detections: points.n.reduce((a, b) => a + b, 0),
      count: points.lat.length,
      ...points,
    };
  }

  /* ------------------------------------------------------------ SPC outlook and discussions */
  async function outlook(day: OutlookDay): Promise<SpcOutlookResponse> {
    const names = outlookFiles(day);
    const files = await Promise.allSettled(
      names.map((f) =>
        get('spc', outlookUrl(day, f), policy(5), () => http.json(outlookUrl(day, f))),
      ),
    );
    const got: Partial<Record<OutlookFile, unknown>> = {};
    let stale = false;
    let fetchedAt = new Date(now());
    files.forEach((r, i) => {
      if (r.status !== 'fulfilled') return;
      got[names[i]!] = r.value.value;
      stale ||= r.value.stale;
      fetchedAt = r.value.fetchedAt;
    });
    if (!got.cat) throw new Error('SPC outlook unavailable');
    return buildOutlook(day, got, fetchedAt.toISOString(), stale);
  }

  async function mesoscale(): Promise<MesoscaleResponse> {
    const r = await get('iem', MCD_URL, policy(3), () => http.json(MCD_URL));
    return {
      discussions: parseMesoscale(r.value, now()),
      fetchedAt: r.fetchedAt.toISOString(),
      stale: r.stale,
    };
  }

  /** Fills the caches in the background so the first visitor does not wait on every agency at once. */
  async function warm() {
    await Promise.allSettled([live('week'), fires(), outlook(1), mesoscale()]);
  }

  return { live, fires, outlook, mesoscale, warm, nwsAlerts: nws };
}

export type LiveSources = ReturnType<typeof createLiveSources>;
