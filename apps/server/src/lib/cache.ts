/**
 * In-memory cache with stale-while-revalidate and request de-duplication.
 *
 * Fresh entries are served directly. Entries past their TTL but inside the
 * stale window are served immediately while a background refresh runs. Older
 * entries, up to `maxStaleMs`, are also served at once (flagged stale) while
 * the refresh runs, so nobody waits on a slow agency when we have something
 * to show; only an empty cache waits for the upstream. A failing upstream
 * never blanks the globe.
 */

interface Entry<T> {
  value: T;
  fetchedAt: number;
}

export interface CacheResult<T> {
  value: T;
  fetchedAt: Date;
  /** True when the value is older than its TTL because the upstream is failing. */
  stale: boolean;
}

export interface CachePolicy {
  ttlMs: number;
  /** Serve-and-refresh window after the TTL expires. */
  staleWhileRevalidateMs: number;
  /** How long a last good value may be served while the upstream keeps failing. */
  maxStaleMs: number;
}

export class SwrCache {
  private entries = new Map<string, Entry<unknown>>();
  private inflight = new Map<string, Promise<Entry<unknown>>>();
  private failing = new Set<string>();
  /** Recent failures of keys with nothing cached: not retried on every request. */
  private failures = new Map<string, { at: number; error: unknown }>();
  /** How long a failed load with nothing cached is remembered before trying again. */
  retryAfterMs = 60_000;

  constructor(
    private readonly maxEntries = 256,
    private readonly now: () => number = Date.now,
  ) {}

  has(key: string): boolean {
    return this.entries.has(key);
  }

  /** Puts a value fetched earlier (for example read back from disk) into the cache. */
  seed<T>(key: string, value: T, fetchedAt: number) {
    if (this.entries.has(key)) return;
    this.entries.set(key, { value, fetchedAt });
    this.evict();
  }

  async get<T>(key: string, policy: CachePolicy, load: () => Promise<T>): Promise<CacheResult<T>> {
    const entry = this.entries.get(key) as Entry<T> | undefined;
    const age = entry ? this.now() - entry.fetchedAt : Infinity;

    if (entry && age <= policy.ttlMs) return this.result(entry, false);

    if (entry && age <= policy.ttlMs + policy.staleWhileRevalidateMs) {
      void this.refresh(key, load).catch(() => undefined);
      return this.result(entry, this.failing.has(key));
    }

    if (entry && age <= policy.maxStaleMs) {
      void this.refresh(key, load).catch(() => undefined);
      return this.result(entry, true);
    }

    // Nothing usable, and this failed moments ago: answer at once instead of waiting
    // on the same timeout again. The next try happens after `retryAfterMs`.
    const failed = this.failures.get(key);
    if (!entry && failed && this.now() - failed.at < this.retryAfterMs) throw failed.error;

    try {
      return this.result(await this.refresh(key, load), false);
    } catch (error) {
      if (entry && age <= policy.maxStaleMs) return this.result(entry, true);
      throw error;
    }
  }

  private refresh<T>(key: string, load: () => Promise<T>): Promise<Entry<T>> {
    const pending = this.inflight.get(key) as Promise<Entry<T>> | undefined;
    if (pending) return pending;
    const promise = load()
      .then((value) => {
        const entry: Entry<T> = { value, fetchedAt: this.now() };
        this.entries.delete(key);
        this.entries.set(key, entry);
        this.failing.delete(key);
        this.failures.delete(key);
        this.evict();
        return entry;
      })
      .catch((error: unknown) => {
        this.failing.add(key);
        this.failures.set(key, { at: this.now(), error });
        if (this.failures.size > this.maxEntries)
          this.failures.delete(this.failures.keys().next().value!);
        throw error;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, promise as Promise<Entry<unknown>>);
    return promise;
  }

  private evict() {
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  private result<T>(entry: Entry<T>, stale: boolean): CacheResult<T> {
    return { value: entry.value, fetchedAt: new Date(entry.fetchedAt), stale };
  }
}
