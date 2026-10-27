// Builds apps/server/data/marine.json from Natural Earth 1:50m marine areas (public domain,
// https://www.naturalearthdata.com/), so the gateway can say "over the East China Sea".
// Run: node scripts/build-marine.mjs   (needs network)
import { writeFileSync } from 'node:fs';

const SOURCE =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_geography_marine_polys.geojson';
const res = await fetch(SOURCE, { headers: { 'User-Agent': 'TerraWatch build script' } });
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const data = await res.json();

// Natural Earth writes a few names in capitals ("INDIAN OCEAN").
const title = (s) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s;
const round = (n) => Math.round(n * 100) / 100;

const areas = [];
for (const f of data.features) {
  const name = f.properties.name;
  if (!name || / River$/.test(name)) continue;
  const g = f.geometry;
  const polygons =
    g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  const rings = polygons.map((p) => p[0].map(([x, y]) => [round(x), round(y)]));
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const ring of rings)
    for (const [x, y] of ring) {
      w = Math.min(w, x);
      e = Math.max(e, x);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
  areas.push({ name: title(name), bbox: [w, s, e, n], rings });
}
// Smallest first, so a sea wins over the ocean around it.
areas.sort(
  (a, b) =>
    (a.bbox[2] - a.bbox[0]) * (a.bbox[3] - a.bbox[1]) -
    (b.bbox[2] - b.bbox[0]) * (b.bbox[3] - b.bbox[1]),
);
const out = new URL('../apps/server/data/marine.json', import.meta.url);
writeFileSync(
  out,
  JSON.stringify({
    attribution: 'Natural Earth (public domain)',
    generated: new Date().toISOString().slice(0, 10),
    areas,
  }),
);
console.log(`Wrote ${areas.length} marine areas`);
