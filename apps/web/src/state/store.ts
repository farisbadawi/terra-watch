import type { LiveWindow } from '@terra/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Mode = 'explorer' | 'meteorologist';
export type Theme = 'dark' | 'light';
export type SortKey = 'time' | 'magnitude';

interface AppState {
  mode: Mode;
  theme: Theme;
  liveWindow: LiveWindow;
  minMagnitude: number;
  sortBy: SortKey;
  selectedId: string | null;
  /** Hover that originates in the UI (list rows), mirrored on the globe. */
  highlightedId: string | null;
  /** Incremented when the camera should fly to the selection (user initiated selections). */
  flyNonce: number;
  globeReady: boolean;
  introDone: boolean;
  /** Set when WebGL or the renderer fails. The rest of the app keeps working. */
  globeError: string | null;
  setMode: (mode: Mode) => void;
  setTheme: (theme: Theme) => void;
  setLiveWindow: (window: LiveWindow) => void;
  setMinMagnitude: (value: number) => void;
  setSortBy: (sort: SortKey) => void;
  select: (id: string | null, options?: { fly?: boolean }) => void;
  highlight: (id: string | null) => void;
  setGlobeReady: () => void;
  setIntroDone: () => void;
  setGlobeError: (message: string) => void;
}

/** Storage that never throws (private windows and blocked storage just skip persistence). */
const safeStorage = createJSONStorage(() => ({
  getItem: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
}));

const initialTheme = (): Theme =>
  document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      mode: 'explorer',
      theme: initialTheme(),
      liveWindow: 'week',
      minMagnitude: 2.5,
      sortBy: 'time',
      selectedId: null,
      highlightedId: null,
      flyNonce: 0,
      globeReady: false,
      introDone: false,
      globeError: null,
      setMode: (mode) => set({ mode }),
      setTheme: (theme) => {
        document.documentElement.dataset.theme = theme;
        try {
          localStorage.setItem('terra-watch:theme', theme);
        } catch {
          /* ignore */
        }
        set({ theme });
      },
      setLiveWindow: (liveWindow) => set({ liveWindow }),
      setMinMagnitude: (minMagnitude) => set({ minMagnitude }),
      setSortBy: (sortBy) => set({ sortBy }),
      select: (selectedId, options) =>
        set((s) => ({
          selectedId,
          flyNonce: options?.fly && selectedId ? s.flyNonce + 1 : s.flyNonce,
        })),
      highlight: (highlightedId) => set({ highlightedId }),
      setGlobeReady: () => set({ globeReady: true }),
      setIntroDone: () => set({ introDone: true }),
      setGlobeError: (globeError) => set({ globeError, globeReady: true, introDone: true }),
    }),
    {
      name: 'terra-watch:prefs',
      version: 1,
      storage: safeStorage,
      partialize: (s) => ({
        mode: s.mode,
        liveWindow: s.liveWindow,
        minMagnitude: s.minMagnitude,
        sortBy: s.sortBy,
      }),
    },
  ),
);
