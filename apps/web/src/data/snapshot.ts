/**
 * The last answer of a query, kept in this browser so a reload paints at once
 * with what the viewer saw last, then refreshes. A per viewer convenience: it
 * can be missing (private windows, cleared storage) and the app works without it.
 */
const PREFIX = 'terra-watch:snapshot:';
/** Older than this, a snapshot would mislead more than help. */
const MAX_AGE_MS = 6 * 3_600_000;

interface Stored<T> {
  savedAt: number;
  data: T;
}

export function readSnapshot<T>(key: string): { data: T; savedAt: number } | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    const stored = JSON.parse(raw) as Stored<T>;
    if (!stored.savedAt || Date.now() - stored.savedAt > MAX_AGE_MS) return undefined;
    return stored;
  } catch {
    return undefined;
  }
}

export function writeSnapshot<T>(key: string, data: T) {
  try {
    localStorage.setItem(
      PREFIX + key,
      JSON.stringify({ savedAt: Date.now(), data } satisfies Stored<T>),
    );
  } catch {
    // Storage full or blocked: the next reload just waits for the network.
  }
}
