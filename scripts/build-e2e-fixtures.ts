// Builds hermetic API fixtures for the web end to end tests from the recorded USGS samples,
// using the real server normalizers so the fixtures always match the live API shape.
// Run: npx tsx scripts/build-e2e-fixtures.ts
import { writeFileSync } from 'node:fs';
import type { EventDetailResponse, EventsResponse, StatusResponse } from '@terra/shared';
import detail from '../apps/server/src/sources/usgs/fixtures/detail-us6000u43g.json';
import feed from '../apps/server/src/sources/usgs/fixtures/feed-sample.json';
import { normalizeDetail, normalizeFeed } from '../apps/server/src/sources/usgs/normalize';

const out = (name: string, data: unknown) =>
  writeFileSync(
    new URL(`../apps/web/e2e/fixtures/${name}`, import.meta.url),
    JSON.stringify(data, null, 1) + '\n',
  );

const fetchedAt = '2026-10-26T20:00:00.000Z';
const { events } = normalizeFeed(feed);

const list: EventsResponse = {
  events,
  meta: {
    source: 'usgs',
    fetchedAt,
    stale: false,
    count: events.length,
    window: 'week',
    minMagnitude: 2.5,
  },
};
const { event, extras } = normalizeDetail(detail);
const eventDetail: EventDetailResponse = { event, extras, fetchedAt };
const status: StatusResponse = {
  sources: [
    {
      id: 'usgs',
      state: 'ok',
      lastSuccessAt: fetchedAt,
      lastErrorAt: null,
      lastError: null,
      latencyMs: 180,
    },
  ],
  checkedAt: fetchedAt,
};

out('events.json', list);
out('detail-us6000u43g.json', eventDetail);
out('status.json', status);
console.log(`Wrote ${events.length} events`);
