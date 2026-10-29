import { create } from 'zustand';

/** The place a storm check is for. `name` is null until it is known (a raw point is named by reverse lookup). */
export interface StormPlace {
  lat: number;
  lon: number;
  name: string | null;
  /** State or country, for the line under the name. */
  region: string | null;
}

const KEY = 'terra-watch:storm-check';

/** The viewer's place, kept in this browser only. Private windows and blocked storage just forget it. */
function readPlace(): StormPlace | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<StormPlace>;
    if (typeof p.lat !== 'number' || typeof p.lon !== 'number') return null;
    if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return null;
    return { lat: p.lat, lon: p.lon, name: p.name ?? null, region: p.region ?? null };
  } catch {
    return null;
  }
}

function writePlace(place: StormPlace | null) {
  try {
    if (place) localStorage.setItem(KEY, JSON.stringify(place));
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** `?storm=lat,lon` opens a storm check for that point (shareable, and handy in tests). */
function linkedPlace(): StormPlace | null {
  if (typeof location === 'undefined') return null;
  const [lat, lon] = (new URLSearchParams(location.search).get('storm') ?? '')
    .split(',')
    .map(Number);
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, name: null, region: null };
}

interface StormCheckState {
  open: boolean;
  place: StormPlace | null;
  /** True while the place picker is showing over a chosen place ("Change"). */
  picking: boolean;
  setOpen: (open: boolean) => void;
  setPlace: (place: StormPlace) => void;
  setPicking: (picking: boolean) => void;
}

const linked = linkedPlace();

export const useStormCheck = create<StormCheckState>()((set) => ({
  open: linked != null,
  place: linked ?? readPlace(),
  picking: false,
  setOpen: (open) => set({ open, picking: false }),
  setPlace: (place) => {
    writePlace(place);
    set({ place, picking: false });
  },
  setPicking: (picking) => set({ picking }),
}));

export const openStormCheck = () => useStormCheck.getState().setOpen(true);
