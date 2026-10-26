// Builds hermetic API fixtures for the web end to end tests. The real server runs against the
// recorded upstream payloads (no network), so the fixtures always match the live API shape and
// go through the same normalizers, merging, and de-duplication.
// Run: npx tsx scripts/build-e2e-fixtures.ts
import { writeFileSync } from 'node:fs';
import { buildApp } from '../apps/server/src/app';
import { loadEnv } from '../apps/server/src/env';
import { E2E_NOW, upstream } from '../apps/server/test/upstream';

const out = (name: string, data: unknown) =>
  writeFileSync(
    new URL(`../apps/web/e2e/fixtures/${name}`, import.meta.url),
    JSON.stringify(data) + '\n',
  );

const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });
const app = await buildApp({ env, fetch: upstream(), now: () => E2E_NOW, logger: false });

async function get(path: string) {
  const res = await app.inject(path);
  if (res.statusCode !== 200)
    throw new Error(`${path} answered ${res.statusCode}: ${res.body.slice(0, 200)}`);
  return res.json() as unknown;
}

const quakes = (await get('/api/events?hazard=earthquake&window=week&minMagnitude=2.5')) as {
  events: unknown[];
};
const live = (await get('/api/events/live?window=week')) as { events: Array<{ severity: number }> };

// The recorded tornado warning ended hours before E2E_NOW, so the server rightly drops it. Record it
// while it was in effect and shift its times so the e2e tests have a live warning to work with.
const WARNING_AT = Date.parse('2026-10-26T05:00:00Z');
const early = await buildApp({ env, fetch: upstream(), now: () => WARNING_AT, logger: false });
const earlyLive = (await early.inject('/api/events/live?window=week')).json() as {
  events: Array<{ severity: number; details: { kind: string; event?: string } }>;
};
await early.close();
const warning = earlyLive.events.find(
  (e) => e.details.kind === 'alert' && e.details.event === 'Tornado Warning',
);
if (!warning) throw new Error('The recorded alerts no longer include a tornado warning');
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const shift = (value: unknown): unknown =>
  typeof value === 'string' && ISO.test(value)
    ? new Date(Date.parse(value) + (E2E_NOW - WARNING_AT)).toISOString()
    : Array.isArray(value)
      ? value.map(shift)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shift(v)]))
        : value;
live.events.push(shift(warning) as (typeof live.events)[number]);
live.events.sort((a, b) => b.severity - a.severity);
out('events.json', quakes);
out('detail-us6000u43g.json', await get('/api/events/usgs%3Aus6000u43g'));
out('live.json', live);
out('fires.json', await get('/api/fires'));
out('outlook.json', await get('/api/outlooks/spc?day=1'));
out('mesoscale.json', await get('/api/mesoscale'));
out('geocode-tokyo.json', await get('/api/geocode?q=tokyo'));
// Last, so every source above has reported in.
out('status.json', await get('/api/status'));
await app.close();
console.log(
  `Wrote ${quakes.events.length} earthquakes and ${live.events.length} live events at ${new Date(E2E_NOW).toISOString()}`,
);
