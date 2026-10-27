// Builds apps/server/data/places.json from GeoNames (CC BY 4.0, https://www.geonames.org/).
// Cities with population over 15,000 (cities15000) plus countries, for offline place search.
// Run: node scripts/build-places.mjs   (needs network and the `unzip` command)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = 'https://download.geonames.org/export/dump';
const dir = mkdtempSync(path.join(tmpdir(), 'geonames-'));

async function download(name) {
  const res = await fetch(`${BASE}/${name}`, {
    headers: { 'User-Agent': 'TerraWatch build script' },
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const file = path.join(dir, name);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

const zip = await download('cities15000.zip');
execFileSync('unzip', ['-o', '-q', zip, '-d', dir]);
const admin1 = readFileSync(await download('admin1CodesASCII.txt'), 'utf8');
const countryInfo = readFileSync(await download('countryInfo.txt'), 'utf8');

const adminNames = new Map();
for (const line of admin1.split('\n')) {
  const [code, name] = line.split('\t');
  if (code && name) adminNames.set(code, name);
}

const countries = new Map();
for (const line of countryInfo.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const c = line.split('\t');
  countries.set(c[0], { name: c[4], population: Number(c[7]) || 0 });
}

const cities = [];
const byCountry = new Map();
for (const line of readFileSync(path.join(dir, 'cities15000.txt'), 'utf8').split('\n')) {
  if (!line) continue;
  const c = line.split('\t');
  const [name, ascii, lat, lon, cc, a1, pop] = [
    c[1],
    c[2],
    Number(c[4]),
    Number(c[5]),
    c[8],
    c[10],
    Number(c[14]) || 0,
  ];
  const admin = adminNames.get(`${cc}.${a1}`) ?? null;
  // Seat of government rank: 3 national capital, 2 first level (state), 1 second level, 0 other.
  const rank = { PPLC: 3, PPLA: 2, PPLA2: 1 }[c[7]] ?? 0;
  cities.push([
    name,
    ascii === name ? 0 : ascii,
    cc,
    admin,
    Number(lat.toFixed(3)),
    Number(lon.toFixed(3)),
    pop,
    rank,
  ]);
  if (!byCountry.has(cc)) byCountry.set(cc, []);
  byCountry.get(cc).push({ lat, lon, pop });
}

// Country view: population weighted center of its cities, extent from the middle 90% of them.
const quantile = (sorted, q) =>
  sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
const countryRows = [];
for (const [cc, list] of byCountry) {
  const info = countries.get(cc);
  if (!info) continue;
  const total = list.reduce((a, c) => a + c.pop, 0) || 1;
  const lat = list.reduce((a, c) => a + c.lat * c.pop, 0) / total;
  const lon = list.reduce((a, c) => a + c.lon * c.pop, 0) / total;
  const lats = list.map((c) => c.lat).sort((a, b) => a - b);
  const lons = list.map((c) => c.lon).sort((a, b) => a - b);
  const spanLat = quantile(lats, 0.95) - quantile(lats, 0.05);
  const spanLon = (quantile(lons, 0.95) - quantile(lons, 0.05)) * Math.cos((lat * Math.PI) / 180);
  const extent = Math.max(2, Math.min(60, Math.max(spanLat, spanLon) * 1.3));
  countryRows.push([
    info.name,
    cc,
    Number(lat.toFixed(2)),
    Number(lon.toFixed(2)),
    info.population,
    Number(extent.toFixed(1)),
  ]);
}

const countryNames = Object.fromEntries([...countries].map(([cc, v]) => [cc, v.name]));
const out = new URL('../apps/server/data/places.json', import.meta.url);
writeFileSync(
  out,
  JSON.stringify({
    attribution: 'GeoNames (geonames.org), CC BY 4.0',
    generated: new Date().toISOString().slice(0, 10),
    columns: {
      cities: [
        'name',
        'asciiName or 0',
        'countryCode',
        'admin1',
        'lat',
        'lon',
        'population',
        'rank',
      ],
      countries: ['name', 'code', 'lat', 'lon', 'population', 'extentDeg'],
    },
    countryNames,
    cities,
    countries: countryRows,
  }),
);
console.log(`Wrote ${cities.length} cities and ${countryRows.length} countries to ${out.pathname}`);
