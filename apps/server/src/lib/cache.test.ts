import { describe, expect, it, vi } from 'vitest';
import { SwrCache } from './cache';

const policy = { ttlMs: 1000, staleWhileRevalidateMs: 1000, maxStaleMs: 10_000 };

describe('SwrCache', () => {
  it('serves fresh values without reloading', async () => {
    let now = 0;
    const cache = new SwrCache(10, () => now);
    const load = vi.fn().mockResolvedValue('a');
    await cache.get('k', policy, load);
    now = 500;
    const result = await cache.get('k', policy, load);
    expect(result).toMatchObject({ value: 'a', stale: false });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('serves the old value while revalidating in the background', async () => {
    let now = 0;
    const cache = new SwrCache(10, () => now);
    await cache.get('k', policy, async () => 'a');
    now = 1500;
    const load = vi.fn().mockResolvedValue('b');
    expect((await cache.get('k', policy, load)).value).toBe('a');
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
    expect((await cache.get('k', policy, load)).value).toBe('b');
  });

  it('falls back to the last good value, flagged stale, when the upstream fails', async () => {
    let now = 0;
    const cache = new SwrCache(10, () => now);
    await cache.get('k', policy, async () => 'a');
    now = 5000;
    const result = await cache.get('k', policy, () => Promise.reject(new Error('down')));
    expect(result).toMatchObject({ value: 'a', stale: true });
  });

  it('serves an old value at once, flagged stale, while it refreshes', async () => {
    let now = 0;
    const cache = new SwrCache(10, () => now);
    await cache.get('k', policy, async () => 'a');
    now = 5000;
    let release: (v: string) => void = () => undefined;
    const slow = new Promise<string>((r) => (release = r));
    // A slow upstream does not hold the caller up.
    expect(await cache.get('k', policy, () => slow)).toMatchObject({ value: 'a', stale: true });
    release('b');
    await slow;
    await Promise.resolve();
    expect(await cache.get('k', policy, async () => 'c')).toMatchObject({
      value: 'b',
      stale: false,
    });
  });

  it('does not retry a load that just failed, then tries again later', async () => {
    let now = 0;
    const cache = new SwrCache(10, () => now);
    let calls = 0;
    const failing = () => {
      calls++;
      return Promise.reject(new Error('down'));
    };
    await expect(cache.get('k', policy, failing)).rejects.toThrow('down');
    await expect(cache.get('k', policy, failing)).rejects.toThrow('down');
    expect(calls).toBe(1);
    now = cache.retryAfterMs + 1;
    await expect(cache.get('k', policy, failing)).rejects.toThrow('down');
    expect(calls).toBe(2);
  });

  it('throws when the upstream fails and nothing usable is cached', async () => {
    let now = 0;
    const cache = new SwrCache(10, () => now);
    await cache.get('k', policy, async () => 'a');
    now = 20_000;
    await expect(cache.get('k', policy, () => Promise.reject(new Error('down')))).rejects.toThrow(
      'down',
    );
    await expect(
      cache.get('other', policy, () => Promise.reject(new Error('down'))),
    ).rejects.toThrow('down');
  });

  it('shares one in-flight request between concurrent callers', async () => {
    const cache = new SwrCache();
    const load = vi.fn(() => new Promise<string>((resolve) => setTimeout(() => resolve('a'), 10)));
    const [a, b] = await Promise.all([cache.get('k', policy, load), cache.get('k', policy, load)]);
    expect(a.value).toBe('a');
    expect(b.value).toBe('a');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('evicts the oldest entries past the size limit', async () => {
    const cache = new SwrCache(2);
    await cache.get('a', policy, async () => 1);
    await cache.get('b', policy, async () => 2);
    await cache.get('c', policy, async () => 3);
    expect(cache.has('a')).toBe(false);
    expect(cache.has('c')).toBe(true);
  });
});
