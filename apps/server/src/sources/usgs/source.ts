import type { EarthquakeEvent, EarthquakeExtras, LiveWindow } from '@terra/shared';
import type { SwrCache } from '../../lib/cache';
import type { SourceHealthRegistry } from '../../lib/health';
import type { HttpClient } from '../../lib/http';
import { normalizeDetail, normalizeFeed } from './normalize';

const SUMMARY_BASE = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary';
const DETAIL_BASE = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail';

/** USGS regenerates the summary feeds every minute; their CDN caches for 60 seconds. */
const FEED_POLICY = { ttlMs: 60_000, staleWhileRevalidateMs: 60_000, maxStaleMs: 6 * 3_600_000 };
const DETAIL_POLICY = {
  ttlMs: 120_000,
  staleWhileRevalidateMs: 300_000,
  maxStaleMs: 24 * 3_600_000,
};

const FEED_LEVELS = [4.5, 2.5, 1.0] as const;

/** Picks the smallest summary feed that still contains every quake at or above `minMagnitude`. */
export function feedUrl(window: LiveWindow, minMagnitude: number | null): string {
  const level = minMagnitude == null ? undefined : FEED_LEVELS.find((l) => minMagnitude >= l);
  return `${SUMMARY_BASE}/${level == null ? 'all' : level.toFixed(1)}_${window}.geojson`;
}

export const detailUrl = (eventId: string) =>
  `${DETAIL_BASE}/${encodeURIComponent(eventId)}.geojson`;

export interface UsgsSourceDeps {
  http: HttpClient;
  cache: SwrCache;
  health: SourceHealthRegistry;
  now?: () => number;
}

export function createUsgsSource({ http, cache, health, now = Date.now }: UsgsSourceDeps) {
  const tracked = async <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const started = now();
    try {
      const value = await load();
      health.success('usgs', now() - started);
      return value;
    } catch (error) {
      health.failure('usgs', error, cache.has(key));
      throw error;
    }
  };

  return {
    async feed(window: LiveWindow, minMagnitude: number | null) {
      const url = feedUrl(window, minMagnitude);
      const result = await cache.get(url, FEED_POLICY, () =>
        tracked(url, async () => normalizeFeed(await http.json(url)).events),
      );
      const events: EarthquakeEvent[] =
        minMagnitude == null
          ? result.value
          : result.value.filter((e) => (e.magnitude ?? -Infinity) >= minMagnitude);
      return { events, fetchedAt: result.fetchedAt, stale: result.stale };
    },

    async detail(
      eventId: string,
    ): Promise<{ event: EarthquakeEvent; extras: EarthquakeExtras; fetchedAt: Date }> {
      const url = detailUrl(eventId);
      const result = await cache.get(url, DETAIL_POLICY, () =>
        tracked(url, async () => normalizeDetail(await http.json(url))),
      );
      return { ...result.value, fetchedAt: result.fetchedAt };
    },
  };
}

export type UsgsSource = ReturnType<typeof createUsgsSource>;
