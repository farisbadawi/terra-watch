import type { Place } from '@terra/shared';

type CityRow = [
  name: string,
  ascii: string | 0,
  cc: string,
  admin1: string | null,
  lat: number,
  lon: number,
  pop: number,
  /** Seat of government: 3 national capital, 2 state or province, 1 county or district, 0 other. */
  rank?: number,
];
type CountryRow = [name: string, cc: string, lat: number, lon: number, pop: number, extent: number];

export interface PlacesData {
  countryNames: Record<string, string>;
  cities: CityRow[];
  countries: CountryRow[];
}

/** Lowercase, accents removed, punctuation collapsed: "São Paulo" and "sao paulo" match. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

interface Entry {
  place: Place;
  keys: string[];
  /** Folded country and region names, for "Paris, France" style queries. */
  context: string;
  weight: number;
}

export function buildIndex(data: PlacesData): Entry[] {
  const entries: Entry[] = [];
  for (const [name, cc, lat, lon, pop, extent] of data.countries) {
    entries.push({
      place: {
        name,
        admin1: null,
        country: name,
        countryCode: cc,
        lat,
        lon,
        population: pop,
        kind: 'country',
        extentDeg: extent,
      },
      keys: [fold(name), cc.toLowerCase()],
      context: '',
      // Countries outrank cities of the same name ("Georgia", "Jordan").
      weight: Math.log10(Math.max(10, pop)) + 3,
    });
  }
  for (const [name, ascii, cc, admin1, lat, lon, pop] of data.cities) {
    const country = data.countryNames[cc] ?? cc;
    entries.push({
      place: {
        name,
        admin1,
        country,
        countryCode: cc,
        lat,
        lon,
        population: pop,
        kind: 'city',
        extentDeg: null,
      },
      keys: [fold(name), ...(ascii ? [fold(ascii)] : [])],
      context: fold(`${admin1 ?? ''} ${country} ${cc}`),
      weight: Math.log10(Math.max(10, pop)),
    });
  }
  return entries;
}

function matchScore(key: string, q: string): number {
  if (key === q) return 100;
  if (key.startsWith(q)) return 70;
  if (key.split(' ').some((w) => w.startsWith(q))) return 45;
  return 0;
}

/** Ranked place search. "paris" finds Paris, France first; "paris, tx" finds Paris, Texas. */
export function searchPlaces(index: Entry[], query: string, limit = 8): Place[] {
  const [main = '', ...rest] = query.split(',');
  const q = fold(main);
  const ctx = fold(rest.join(' '));
  if (q.length < 2) return [];
  const scored: Array<{ e: Entry; score: number }> = [];
  for (const e of index) {
    let best = 0;
    for (const k of e.keys) best = Math.max(best, matchScore(k, q));
    if (!best) continue;
    if (ctx) {
      if (!e.context.split(' ').some((w) => w.startsWith(ctx)) && !e.context.includes(ctx))
        continue;
      best += 20;
    }
    scored.push({ e, score: best + e.weight * 4 });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.e.place);
}
