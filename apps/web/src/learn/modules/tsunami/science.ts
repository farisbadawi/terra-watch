/**
 * Tsunami physics for the shoaling explainer.
 *
 * A tsunami is so long compared with the ocean's depth that it behaves as a
 * shallow water wave everywhere: its speed depends only on depth,
 *   c = sqrt(g * d)
 * (tsunami.gov FAQ; NOAA JetStream: in 4,600 m of water, almost 765 km/h).
 * As it slows, the energy bunches up. For a wave that keeps its period, the
 * wavelength shrinks with the speed (L = c * T, so L grows with sqrt(d)) and
 * the height grows by Green's law, H * d^(1/4) = constant (JMA tsunami
 * technical notes; Didenkulova, Pelinovsky and Soomere 2009, JGR Oceans).
 */

export const G = 9.81;

export const DEPTH_RANGE = { min: 10, max: 7000 } as const;
/** Heights and lengths are compared with this open ocean depth. */
export const REFERENCE_DEPTH = 4000;

export const speedMs = (depthM: number): number => Math.sqrt(G * Math.max(0, depthM));
export const msToKmh = (ms: number): number => ms * 3.6;
export const msToMph = (ms: number): number => (ms * 3600) / 1609.344;
export const speedKmh = (depthM: number): number => msToKmh(speedMs(depthM));
export const speedMph = (depthM: number): number => msToMph(speedMs(depthM));

/** Green's law: how many times taller the wave is at `depthM` than at `fromDepthM`. */
export const heightFactor = (depthM: number, fromDepthM = REFERENCE_DEPTH): number =>
  (fromDepthM / depthM) ** 0.25;

/** Wavelength at `depthM` relative to `fromDepthM`, for a wave of fixed period. */
export const wavelengthFactor = (depthM: number, fromDepthM = REFERENCE_DEPTH): number =>
  Math.sqrt(depthM / fromDepthM);

/** Hours to cross `distanceKm` of ocean at a steady depth. */
export const crossingHours = (distanceKm: number, depthM: number): number =>
  distanceKm / speedKmh(depthM);

/* The depth slider is logarithmic: 10 m to 7,000 m. */
export const depthFromSlider = (p: number): number => {
  const t = Math.max(0, Math.min(1, p));
  const d = DEPTH_RANGE.min * (DEPTH_RANGE.max / DEPTH_RANGE.min) ** t;
  const step = d < 100 ? 5 : d < 1000 ? 10 : 100;
  return Math.max(DEPTH_RANGE.min, Math.min(DEPTH_RANGE.max, Math.round(d / step) * step));
};
export const sliderFromDepth = (d: number): number =>
  Math.log(Math.max(DEPTH_RANGE.min, Math.min(DEPTH_RANGE.max, d)) / DEPTH_RANGE.min) /
  Math.log(DEPTH_RANGE.max / DEPTH_RANGE.min);

export interface Comparison {
  id: 'jet' | 'car' | 'sprinter';
  label: string;
  detail: string;
  kmh: number;
}

/**
 * Familiar speeds. The jet is the Boeing 747 cruising speed in NASA Glenn's
 * velocity data sheet. The sprinter is the average speed of the 100 m world
 * record (9.58 s, World Athletics). The car is a round highway speed.
 */
export const COMPARISONS: readonly Comparison[] = [
  { id: 'jet', label: 'Jetliner', detail: 'Boeing 747 cruising', kmh: 985 },
  { id: 'car', label: 'Car', detail: 'on the highway', kmh: 100 },
  {
    id: 'sprinter',
    label: 'Sprinter',
    detail: 'fastest 100 m ever, on average',
    kmh: (100 / 9.58) * 3.6,
  },
];

export const kmhToMph = (kmh: number) => kmh / 1.609344;

/** A sentence placing the tsunami among the familiar speeds. */
export function speedVerdict(depthM: number): string {
  const v = speedKmh(depthM);
  const [jet, car, sprinter] = COMPARISONS as [Comparison, Comparison, Comparison];
  if (v >= jet.kmh * 0.7) return 'About as fast as a jetliner.';
  if (v >= car.kmh * 1.5)
    return `Far faster than highway traffic: about ${Math.round(v / car.kmh)} times highway speed.`;
  if (v >= car.kmh * 0.8) return 'About the speed of a car on the highway.';
  if (v > sprinter.kmh)
    return 'Slower than a car, but still faster than the fastest sprinter alive could run.';
  return 'About as fast as an elite sprinter. You cannot outrun it once it is close, so leave before it arrives.';
}

/** 1960 Chile (magnitude 9.5): hours after the earthquake (USGS Hawaiian Volcano Observatory). */
export const CHILE_1960 = {
  magnitude: 9.5,
  date: 'May 22, 1960',
  arrivals: [
    { place: 'Hilo, Hawaii', hours: 15 },
    { place: 'Japan', hours: 22 },
  ],
  hawaiiDeaths: 61,
} as const;

export interface Focus {
  depthM?: number;
}

/** `4000`, `4000m`, `4,000 m` set the depth; `shore` and `deep` jump to the ends. */
export function parseFocus(raw: string | undefined): Focus {
  const s = raw?.trim().toLowerCase().replace(/,/g, '');
  if (!s) return {};
  if (s === 'shore' || s === 'coast' || s === 'shallow') return { depthM: 10 };
  if (s === 'deep' || s === 'ocean' || s === 'open-ocean') return { depthM: 4000 };
  const m = /^(\d+(?:\.\d+)?)\s*(m|km)?$/.exec(s);
  if (!m) return {};
  const value = Number(m[1]) * (m[2] === 'km' ? 1000 : 1);
  return { depthM: Math.max(DEPTH_RANGE.min, Math.min(DEPTH_RANGE.max, value)) };
}

/* ---------------------------------------------------------------- *
 * The scene's sea floor: open ocean, continental slope, shelf, and *
 * shore. Depth falls on a log scale so every depth has room.       *
 * ---------------------------------------------------------------- */

/** Water depth at the shoreline in the scene: where NOAA's 30 km/h shore speed is reached. */
export const SHORE_DEPTH = 7;

/**
 * Share of the log depth drop (0 to 1) at fraction `u` of the way to shore:
 * a wide open ocean, a steep continental slope, then a narrow shelf. The
 * shelf is narrow on screen because the wave crawls there.
 */
function shallowing(u: number): number {
  const x = Math.max(0, Math.min(1, u));
  if (x < 0.62) return 0.075 * (x / 0.62);
  if (x < 0.85) {
    const t = (x - 0.62) / 0.23;
    return 0.075 + 0.469 * (t * t * (3 - 2 * t));
  }
  return 0.544 + 0.456 * ((x - 0.85) / 0.15);
}

/** Depth in meters at fraction `u` of the way from the open ocean (0) to the shoreline (1). */
export const profileDepth = (u: number): number =>
  DEPTH_RANGE.max * (SHORE_DEPTH / DEPTH_RANGE.max) ** shallowing(u);

/** Where along the profile the sea is `depthM` deep. */
export function profilePosition(depthM: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (profileDepth(mid) > depthM) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
