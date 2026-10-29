import type { SwrCache } from '../../lib/cache';
import type { FetchLike } from '../../lib/http';
import { capabilitiesTimes, describeDomainsTimes } from './frames';
import {
  capabilitiesUrl,
  IEM_OFFSETS,
  IEM_TMS,
  tileBbox,
  tileLayer,
  upstreamUrl,
  wmsUrl,
  type PrecipLayer,
  type TileLayer,
  type WmsLayer,
} from './catalog';
import { blur, clearArea, cloudsOnly, decodePng, paintPrecip, slice } from './raster';

/** Smoothed layers are rendered in blocks of up to 4 x 4 tiles, with a margin for the blur. */
const BLOCK = 4;
const MARGIN = 16;

export interface Frame {
  /** ISO time the frame shows. */
  time: string;
  /** What the tile URL takes for this frame. */
  key: string;
}

export interface TileSourceDeps {
  fetch: FetchLike;
  cache: SwrCache;
  userAgent: string;
  now?: () => number;
  /** Bytes of tile data held in memory. */
  maxBytes?: number;
}

/** A 1 x 1 transparent PNG, for tiles an upstream has no data for (ocean, outside coverage, missing slot). */
export const EMPTY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
  'base64',
);

/**
 * Weather tiles, proxied and cached: GIBS timed tiles are sent `no-store`, IEM
 * asks busy sites not to hit it directly, and WMS layers render a new image
 * for every pan, so every frame is fetched once and served from memory.
 */
export function createTileSource({
  fetch,
  cache,
  userAgent,
  now = Date.now,
  maxBytes = 256 * 1024 * 1024,
}: TileSourceDeps) {
  const tiles = new Map<string, { body: Buffer; type: string; expires: number }>();
  const inflight = new Map<string, Promise<{ body: Buffer; type: string }>>();
  const blocks = new Map<string, Promise<void>>();
  const slots = semaphore(4);
  let bytes = 0;

  const remember = (url: string, body: Buffer, type: string, ttl: number) => {
    tiles.set(url, { body, type, expires: now() + ttl * 1000 });
    bytes += body.length;
    // Oldest first: Map keeps insertion order.
    for (const [key, value] of tiles) {
      if (bytes <= maxBytes) break;
      tiles.delete(key);
      bytes -= value.body.length;
    }
  };

  async function upstream(url: string, accept: string): Promise<Response> {
    return fetch(url, {
      headers: { 'User-Agent': userAgent, Accept: accept },
      signal: AbortSignal.timeout(15_000),
    });
  }

  async function text(url: string): Promise<string> {
    const res = await upstream(url, '*/*');
    if (!res.ok) throw new Error(`Upstream responded ${res.status}`);
    return res.text();
  }

  async function tile(layerId: string, key: string, z: number, x: number, y: number) {
    const layer = tileLayer(layerId);
    if (!layer) throw new TileError(404, 'Unknown layer');
    if (z < 0 || z > layer.maxZoom || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z)
      throw new TileError(400, 'Tile out of range');
    if (layer.kind === 'precip' || (layer.kind === 'wms' && layer.smooth)) {
      return blockTile(layer, key, z, x, y);
    }
    const url = upstreamUrl(layer, key, z, x, y);
    const hit = tiles.get(url);
    if (hit && hit.expires > now()) return { body: hit.body, type: hit.type, ttl: layer.ttl };
    let pending = inflight.get(url);
    if (!pending) {
      pending = (async () => {
        const res = await upstream(url, 'image/png,image/*');
        const type = res.headers.get('content-type') ?? '';
        // Missing frames and empty areas come back as 404 or as XML errors from WMS servers.
        if (!res.ok || !type.startsWith('image/')) return { body: EMPTY_PNG, type: 'image/png' };
        return { body: Buffer.from(await res.arrayBuffer()), type };
      })().finally(() => inflight.delete(url));
      inflight.set(url, pending);
    }
    const { body, type } = await pending;
    remember(url, body, type, body === EMPTY_PNG ? 120 : layer.ttl);
    return { body, type, ttl: body === EMPTY_PNG ? 120 : layer.ttl };
  }

  /** An image from upstream, decoded, or null when there is none (missing frame, outside coverage). */
  /**
   * A block image from upstream, decoded. Retried twice: a missing piece of
   * radar reads as "no rain there", so a failure must not pass quietly. At
   * most four block requests run at once, so NCEP is never flooded.
   */
  async function image(url: string) {
    for (let attempt = 0; attempt < 3; attempt++) {
      await slots.take();
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': userAgent, Accept: 'image/png' },
          signal: AbortSignal.timeout(20_000),
        });
        const type = res.headers.get('content-type') ?? '';
        if (res.ok && type.startsWith('image/')) {
          const img = decodePng(Buffer.from(await res.arrayBuffer()));
          if (img) return img;
        }
      } catch {
        // Timed out or dropped: try again.
      } finally {
        slots.give();
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
    throw new Error('Block unavailable');
  }

  /**
   * One tile of a smoothed layer. Its whole block is fetched in one request
   * per product (with a margin, so the blur meets the neighbors without
   * seams), painted, blurred, cut, and cached tile by tile.
   */
  async function blockTile(
    layer: PrecipLayer | WmsLayer,
    key: string,
    z: number,
    x: number,
    y: number,
  ) {
    const tileKey = `${layer.id}/${key}/${z}/${x}/${y}`;
    let hit = tiles.get(tileKey);
    if (!hit || hit.expires <= now()) {
      const m = Math.min(BLOCK, 2 ** z);
      const bx = x - (x % m);
      const by = y - (y % m);
      const blockKey = `${layer.id}/${key}/${z}/${bx}/${by}`;
      let job = blocks.get(blockKey);
      if (!job) {
        job = renderBlock(layer, key, z, bx, by, m).finally(() => blocks.delete(blockKey));
        blocks.set(blockKey, job);
      }
      await job;
      hit = tiles.get(tileKey);
    }
    const body = hit?.body ?? EMPTY_PNG;
    return { body, type: 'image/png', ttl: body === EMPTY_PNG ? 15 : layer.ttl };
  }

  async function renderBlock(
    layer: PrecipLayer | WmsLayer,
    key: string,
    z: number,
    bx: number,
    by: number,
    m: number,
  ) {
    const first = tileBbox(z, bx, by);
    const last = tileBbox(z, bx + m - 1, by + m - 1);
    const px = (first[2] - first[0]) / 256;
    const box: [number, number, number, number] = [
      first[0] - MARGIN * px,
      last[1] - MARGIN * px,
      last[2] + MARGIN * px,
      first[3] + MARGIN * px,
    ];
    const size = m * 256 + MARGIN * 2;
    let painted = null;
    if (layer.kind === 'precip') {
      const [refKey = '', typeKey = 'none'] = key.split('~');
      const ref = tileLayer(layer.ref) as WmsLayer;
      const type = tileLayer(layer.type) as WmsLayer;
      const [refImg, typeImg] = await Promise.all([
        image(wmsUrl(ref, refKey, box, size, size)).catch(() => null),
        typeKey === 'none' ? null : image(wmsUrl(type, typeKey, box, size, size)).catch(() => null),
      ]);
      painted = refImg ? paintPrecip(refImg, typeImg) : null;
    } else {
      painted = await image(wmsUrl(layer, key, box, size, size)).catch(() => null);
      if (painted && layer.except) painted = clearArea(painted, box, layer.except);
      if (painted && layer.clouds) painted = cloudsOnly(painted);
    }
    const smooth = layer.smooth ?? 0;
    const parts = painted
      ? slice(smooth ? blur(painted, smooth) : painted, m, m, 256, MARGIN)
      : new Array<null>(m * m).fill(null);
    parts.forEach((body, i) => {
      const tx = bx + (i % m);
      const ty = by + Math.floor(i / m);
      // A failed block is tried again within seconds; an empty area of a good one is simply empty.
      remember(
        `${layer.id}/${key}/${z}/${tx}/${ty}`,
        body ?? EMPTY_PNG,
        'image/png',
        painted ? layer.ttl : 15,
      );
    });
  }

  async function loadFrames(layer: TileLayer, count: number): Promise<Frame[]> {
    if (layer.kind === 'precip') {
      // Each reflectivity scan with the precipitation type from the same few minutes.
      const [refs, types] = await Promise.all([
        frames(layer.ref, count),
        frames(layer.type, count + 6).catch(() => []),
      ]);
      return refs.map((r) => {
        const t = Date.parse(r.time);
        const match = types
          .filter(
            (f) => Date.parse(f.time) <= t + 5 * 60_000 && t - Date.parse(f.time) <= 10 * 60_000,
          )
          .at(-1);
        return { time: r.time, key: `${r.key}~${match?.key ?? 'none'}` };
      });
    }
    if (layer.kind === 'iem') {
      const tms = JSON.parse(await text(IEM_TMS)) as {
        services?: Array<{ id: string; utc_valid?: string }>;
      };
      const valid = Date.parse(tms.services?.find((s) => s.id.includes('n0q'))?.utc_valid ?? '');
      if (!Number.isFinite(valid)) throw new Error('No radar valid time');
      // Keyed by the scan's clock time, not "N minutes ago": a relative key changes
      // meaning every five minutes, so neighboring tiles could come from different scans.
      return IEM_OFFSETS.slice(-count).map((m) => {
        const t = new Date(valid - m * 60_000);
        return { time: t.toISOString().replace('.000Z', 'Z'), key: iemStamp(t) };
      });
    }
    if (layer.kind === 'wms') {
      const times = capabilitiesTimes(await text(capabilitiesUrl(layer)), count);
      return times.map((time) => ({ time, key: time }));
    }
    const end = new Date(now());
    const start = new Date(now() - layer.windowHours * 3_600_000);
    const fmt = (d: Date) =>
      layer.daily ? d.toISOString().slice(0, 10) : d.toISOString().replace(/\.\d+Z$/, 'Z');
    const url = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/${layer.layer}/default/${layer.matrixSet}/all/${fmt(start)}--${fmt(end)}.xml`;
    const times = describeDomainsTimes(await text(url), count + 3);
    const listed = times.map((time) => ({ time, key: layer.daily ? time.slice(0, 10) : time }));
    return (await dropUnpublished(layer, listed)).slice(-count);
  }

  /**
   * GIBS lists the newest slot a little before its tiles exist. Probe one tile
   * of the newest frames and drop the ones that are not there yet.
   */
  async function dropUnpublished(layer: TileLayer, list: Frame[]): Promise<Frame[]> {
    const out = [...list];
    for (let i = 0; i < 3 && out.length > 1; i++) {
      // A zoom 2 tile: GIBS fills the low zoom levels of a new slot last.
      const res = await upstream(upstreamUrl(layer, out.at(-1)!.key, 2, 1, 1), 'image/png').catch(
        () => null,
      );
      if (res?.ok && (res.headers.get('content-type') ?? '').startsWith('image/')) break;
      out.pop();
    }
    return out;
  }

  const warmed = new Set<string>();

  /**
   * Builds the national view of a smoothed layer ahead of time, so the map
   * paints at once: every frame of the loop at zoom 4 (two blocks each), and
   * the newest frame down to zoom 6. One block at a time, oldest work first.
   */
  async function prebuild(layer: PrecipLayer | WmsLayer, list: Frame[]) {
    // Where and how deep: the US for precipitation, northern Canada for its radar, and the
    // whole world (shallow) for clouds.
    const [w, s, e, n] =
      layer.kind === 'precip'
        ? [-127, 22, -65, 52]
        : layer.kind === 'wms' && layer.clouds
          ? [-180, -70, 179.9, 75]
          : [-141, 49, -52, 70];
    const deep = layer.kind === 'wms' && layer.clouds ? [2, 3, 4] : [3, 4, 5, 6];
    const loopZoom = layer.kind === 'wms' && layer.clouds ? 3 : 4;
    const jobs: Array<[string, number, number, number]> = [];
    const blocksAt = (key: string, z: number) => {
      const t = 2 ** z;
      const tx = (lon: number) => Math.floor(((lon + 180) / 360) * t);
      const ty = (lat: number) =>
        Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * t);
      const m = Math.min(BLOCK, t);
      for (let y = ty(n) - (ty(n) % m); y <= ty(s); y += m)
        for (let x = tx(w) - (tx(w) % m); x <= tx(e); x += m) jobs.push([key, z, x, y]);
    };
    // The frames the map's loop shows: twelve, every third scan for MRMS (one every
    // 6 minutes or so), matching apps/web/src/map/weatherCatalog.ts.
    const step = layer.kind === 'precip' ? 3 : 1;
    const loop = [...list]
      .reverse()
      .filter((_, i) => i % step === 0)
      .slice(0, 12);
    const newest = loop[0];
    if (newest) for (const z of deep) blocksAt(newest.key, z);
    for (const f of loop.slice(1)) blocksAt(f.key, loopZoom);
    for (const [key, z, x, y] of jobs) {
      const id = `${layer.id}/${key}/${z}/${x}/${y}`;
      if (warmed.has(id)) continue;
      warmed.add(id);
      if (warmed.size > 5000) warmed.delete(warmed.values().next().value!);
      await blockTile(layer, key, z, x, y).catch(() => undefined);
    }
  }

  /** The newest frames of a layer, oldest first. Cached for a few minutes. */
  async function frames(layerId: string, count = 12): Promise<Frame[]> {
    const layer = tileLayer(layerId);
    if (!layer) throw new TileError(404, 'Unknown layer');
    const ttl = layer.kind === 'gibs' && layer.daily ? 3600_000 : 120_000;
    const result = await cache.get(
      `frames:${layerId}:${count}`,
      { ttlMs: ttl, staleWhileRevalidateMs: ttl, maxStaleMs: 6 * 3600_000 },
      () => loadFrames(layer, count),
    );
    if (layer.kind === 'precip' || (layer.kind === 'wms' && layer.smooth && !layer.site)) {
      void prebuild(layer, result.value);
    }
    return result.value;
  }

  /** The WSR-88D network from the NWS API: id, name, and position of every radar. */
  async function radarSites(): Promise<RadarSite[]> {
    const result = await cache.get(
      'radar-sites',
      { ttlMs: 86_400_000, staleWhileRevalidateMs: 86_400_000, maxStaleMs: 30 * 86_400_000 },
      async () => {
        const res = await upstream(
          'https://api.weather.gov/radar/stations?stationType=WSR-88D',
          'application/geo+json',
        );
        if (!res.ok) throw new Error(`Upstream responded ${res.status}`);
        const body = (await res.json()) as {
          features?: Array<{
            properties?: { id?: string; name?: string };
            geometry?: { coordinates?: [number, number] };
          }>;
        };
        return (body.features ?? [])
          .map((f) => ({
            id: (f.properties?.id ?? '').toLowerCase(),
            name: f.properties?.name ?? '',
            lon: f.geometry?.coordinates?.[0] ?? NaN,
            lat: f.geometry?.coordinates?.[1] ?? NaN,
          }))
          .filter(
            (s) => /^[kpt][a-z]{3}$/.test(s.id) && Number.isFinite(s.lat) && Number.isFinite(s.lon),
          );
      },
    );
    return result.value;
  }

  return { tile, frames, radarSites };
}

export interface RadarSite {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export class TileError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type TileSource = ReturnType<typeof createTileSource>;

/** "202610282255": the composite's valid time in the form IEM's archive tiles use. */
export function iemStamp(t: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(t.getUTCMinutes())}`;
}

/** At most `n` holders at once; the rest wait in order. */
function semaphore(n: number) {
  let free = n;
  const waiting: Array<() => void> = [];
  return {
    take: () =>
      free > 0
        ? (free--, Promise.resolve())
        : new Promise<void>((resolve) => waiting.push(resolve)),
    give: () => {
      const next = waiting.shift();
      if (next) next();
      else free++;
    },
  };
}
