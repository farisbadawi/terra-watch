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
