import type { SwrCache } from '../../lib/cache';
import type { FetchLike } from '../../lib/http';
import { capabilitiesTimes, describeDomainsTimes } from './frames';
import {
  capabilitiesUrl,
  IEM_OFFSETS,
  IEM_TMS,
  tileLayer,
  upstreamUrl,
  type TileLayer,
} from './catalog';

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

  async function loadFrames(layer: TileLayer, count: number): Promise<Frame[]> {
    if (layer.kind === 'iem') {
      const tms = JSON.parse(await text(IEM_TMS)) as {
        services?: Array<{ id: string; utc_valid?: string }>;
      };
      const valid = Date.parse(tms.services?.find((s) => s.id.includes('n0q'))?.utc_valid ?? '');
      if (!Number.isFinite(valid)) throw new Error('No radar valid time');
      return IEM_OFFSETS.slice(-count).map((m) => ({
        time: new Date(valid - m * 60_000).toISOString().replace('.000Z', 'Z'),
        key: `m${String(m).padStart(2, '0')}m`,
      }));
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
