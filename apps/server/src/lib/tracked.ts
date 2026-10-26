import type { SourceId } from '@terra/shared';
import type { SwrCache } from './cache';
import type { SourceHealthRegistry } from './health';

/** Wraps an upstream call so every success and failure lands in the source health registry. */
export function tracker(
  source: SourceId,
  health: SourceHealthRegistry,
  cache: SwrCache,
  now: () => number = Date.now,
) {
  return async <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const started = now();
    try {
      const value = await load();
      health.success(source, now() - started);
      return value;
    } catch (error) {
      health.failure(source, error, cache.has(key));
      throw error;
    }
  };
}

export type Tracked = ReturnType<typeof tracker>;

/** Timestamps from feeds without a zone (GDACS, IEM) are UTC. */
export function utcIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const withZone = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`;
  const t = Date.parse(withZone);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
