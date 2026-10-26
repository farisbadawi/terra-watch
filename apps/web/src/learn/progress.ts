import { useSyncExternalStore } from 'react';

/**
 * Per viewer learning progress, kept in this browser only. It is a
 * convenience: if storage is unavailable, nothing breaks, it just is not remembered.
 */
interface Progress {
  visited: string[];
  quiz: Record<string, boolean>;
}

const KEY = 'terra-watch:learn-progress';
const listeners = new Set<() => void>();
let cache: Progress | null = null;

function read(): Progress {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Progress) : { visited: [], quiz: {} };
  } catch {
    cache = { visited: [], quiz: {} };
  }
  return cache;
}

function write(next: Progress) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* not remembered, still works */
  }
  for (const l of listeners) l();
}

export function markVisited(id: string) {
  const p = read();
  if (!p.visited.includes(id)) write({ ...p, visited: [...p.visited, id] });
}

export function recordQuiz(id: string, correct: boolean) {
  const p = read();
  write({ ...p, quiz: { ...p.quiz, [id]: p.quiz[id] || correct } });
}

export function useLearnProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    read,
  );
}
