import type { HazardGroup, LiveWindow } from '@terra/shared';
import type { LayerVisibility, ViewInfo } from '../globe/GlobeEngine';
import { create } from 'zustand';
import type { OverlayId } from '../map/weatherCatalog';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Mode = 'explorer' | 'meteorologist';
export type Theme = 'dark' | 'light';
export type SortKey = 'significance' | 'time' | 'magnitude';
/** The 3D globe, or the flat street level map. */
export type Surface = 'globe' | 'map';
export interface MapViewState {
  lat: number;
  lon: number;
  zoom: number;
}
export type ProLayer = Exclude<keyof LayerVisibility, 'groups'>;

export const DEFAULT_LAYERS: LayerVisibility = {
  groups: {
    earthquakes: true,
    tornadoes: true,
    fires: true,
    storms: true,
    volcanoes: true,
    floods: true,
    other: false,
  },
  warnings: true,
  watches: true,
  stormReports: true,
  detections: true,
  outlook: false,
  mesoscale: false,
};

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
  /** The open Learn module, if any, and the value it should start on. */
  learn: { moduleId: string; focus?: string } | null;
  learnHubOpen: boolean;
  layers: LayerVisibility;
  /** Where the camera is, for region detail requests. */
  view: ViewInfo | null;
  paletteOpen: boolean;
  /** Set the first time someone drags, scrolls, or pinches the globe. */
  globeTouched: boolean;
  setGlobeTouched: () => void;
  surface: Surface;
  /** Where the map opens (the globe's view at the moment of the switch). */
  mapView: MapViewState | null;
  setSurface: (surface: Surface, mapView?: MapViewState) => void;
  /** The map's base: the street map, or satellite imagery with names. */
  mapBase: 'streets' | 'satellite';
  setMapBase: (base: 'streets' | 'satellite') => void;
  /** The weather layer on the map, if any, and its timeline. */
  weather: string | null;
  weatherFrame: number;
  weatherPlaying: boolean;
  setWeather: (id: string | null) => void;
  setWeatherFrame: (frame: number) => void;
  setWeatherPlaying: (playing: boolean) => void;
  /** Layers stacked with the main one (clouds, lightning, wind). */
  overlays: OverlayId[];
  toggleOverlay: (id: OverlayId) => void;
  /** The weather bar folded down to a small pill (the layer stays on). */
  weatherBarCollapsed: boolean;
  setWeatherBarCollapsed: (collapsed: boolean) => void;
  /** The radar a storm radar layer shows; `radarPinned` false means "follow the map". */
  radarSite: string | null;
  radarPinned: boolean;
  setRadarSite: (id: string | null, pinned: boolean) => void;
  setMode: (mode: Mode) => void;
  setTheme: (theme: Theme) => void;
  setLiveWindow: (window: LiveWindow) => void;
  setMinMagnitude: (value: number) => void;
  setSortBy: (sort: SortKey) => void;
  /**
   * `fly: true` goes to the event at a sensible zoom (from the list or search);
   * `fly: 'center'` only brings it to the middle (a click on its marker). Neither zooms out.
   */
  select: (id: string | null, options?: { fly?: boolean | 'center' }) => void;
  flyMode: 'go' | 'center';
  highlight: (id: string | null) => void;
  setGlobeReady: () => void;
  setIntroDone: () => void;
  setGlobeError: (message: string) => void;
  openLearn: (moduleId: string, focus?: string) => void;
  closeLearn: () => void;
  setLearnHubOpen: (open: boolean) => void;
  toggleGroup: (group: HazardGroup, on?: boolean) => void;
  setLayer: (layer: ProLayer, on: boolean) => void;
  setView: (view: ViewInfo) => void;
  setPaletteOpen: (open: boolean) => void;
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

/** `?learn=ef-scale&focus=EF3` opens a Learn module directly (shareable, and handy in tests). */
function initialLearn(): AppState['learn'] {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  const moduleId = params.get('learn');
  if (!moduleId) return null;
  const focus = params.get('focus');
  return { moduleId, ...(focus ? { focus } : {}) };
}

/** `?event=<id>` opens an event (the panel's copy link button writes it). */
const initialEvent = (): string | null =>
  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('event');

const initialTheme = (): Theme =>
  document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      mode: 'explorer',
      theme: initialTheme(),
      liveWindow: 'week',
      minMagnitude: 2.5,
      sortBy: 'significance',
      selectedId: initialEvent(),
      highlightedId: null,
      flyNonce: initialEvent() ? 1 : 0,
      globeReady: false,
      introDone: false,
      globeError: null,
      learn: initialLearn(),
      learnHubOpen: false,
      layers: DEFAULT_LAYERS,
      view: null,
      paletteOpen: false,
      globeTouched: false,
      setGlobeTouched: () => set((s) => (s.globeTouched ? s : { globeTouched: true })),
      surface: 'globe',
      mapView: null,
      setSurface: (surface, mapView) => set((s) => ({ surface, mapView: mapView ?? s.mapView })),
      mapBase: 'streets',
      setMapBase: (mapBase) => set({ mapBase }),
      weather: null,
      weatherFrame: -1,
      weatherPlaying: false,
      // A new layer opens on its newest frame (-1 means "the last one").
      setWeather: (weather) => set({ weather, weatherFrame: -1, weatherPlaying: false }),
      setWeatherFrame: (weatherFrame) => set({ weatherFrame }),
      setWeatherPlaying: (weatherPlaying) => set({ weatherPlaying }),
      overlays: [],
      toggleOverlay: (id) =>
        set((s) => ({
          overlays: s.overlays.includes(id)
            ? s.overlays.filter((o) => o !== id)
            : [...s.overlays, id],
        })),
      weatherBarCollapsed: false,
      setWeatherBarCollapsed: (weatherBarCollapsed) => set({ weatherBarCollapsed }),
      radarSite: null,
      radarPinned: false,
      setRadarSite: (radarSite, radarPinned) =>
        set((s) =>
          s.radarSite === radarSite
            ? { radarPinned }
            : { radarSite, radarPinned, weatherFrame: -1 },
        ),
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
          flyMode: options?.fly === 'center' ? 'center' : 'go',
        })),
      flyMode: 'go',
      highlight: (highlightedId) => set({ highlightedId }),
      setGlobeReady: () => set({ globeReady: true }),
      setIntroDone: () => set({ introDone: true }),
      setGlobeError: (globeError) => set({ globeError, globeReady: true, introDone: true }),
      openLearn: (moduleId, focus) =>
        set({ learn: { moduleId, ...(focus ? { focus } : {}) }, learnHubOpen: false }),
      closeLearn: () => set({ learn: null }),
      // The library replaces an open lesson, so it is never hidden behind it.
      setLearnHubOpen: (learnHubOpen) =>
        set(learnHubOpen ? { learnHubOpen, learn: null } : { learnHubOpen }),
      toggleGroup: (group, on) =>
        set((s) => ({
          layers: {
            ...s.layers,
            groups: { ...s.layers.groups, [group]: on ?? !s.layers.groups[group] },
          },
        })),
      setLayer: (layer, on) => set((s) => ({ layers: { ...s.layers, [layer]: on } })),
      setView: (view) => set({ view }),
      setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
    }),
    {
      name: 'terra-watch:prefs',
      version: 2,
      storage: safeStorage,
      partialize: (s) => ({
        mode: s.mode,
        liveWindow: s.liveWindow,
        minMagnitude: s.minMagnitude,
        sortBy: s.sortBy,
        layers: s.layers,
        surface: s.surface,
        mapView: s.mapView,
        mapBase: s.mapBase,
        weather: s.weather,
        weatherBarCollapsed: s.weatherBarCollapsed,
        overlays: s.overlays,
      }),
      // Older saved preferences predate layers and the significance sort.
      migrate: (persisted) => ({
        ...(persisted as object),
        layers: DEFAULT_LAYERS,
        sortBy: 'significance',
      }),
    },
  ),
);
