import type { Page } from '@playwright/test';
import detail from './fixtures/detail-us6000u43g.json' with { type: 'json' };
import events from './fixtures/events.json' with { type: 'json' };
import status from './fixtures/status.json' with { type: 'json' };

export const fixtures = { events, detail, status };

/** Serves the API from fixtures. Optionally blocks imagery so tests are fully offline. */
export async function mockApi(page: Page, { offlineImagery = false } = {}) {
  await page.route('**/api/events?**', (route) => route.fulfill({ json: events }));
  await page.route('**/api/events/*', (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    return id === detail.event.id
      ? route.fulfill({ json: detail })
      : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
  await page.route('**/api/status', (route) => route.fulfill({ json: status }));
  if (offlineImagery) {
    await page.route(/gibs\.earthdata\.nasa\.gov|tiles\.maps\.eox\.at/, (route) => route.abort());
  }
}

/** Waits for the engine, then for the intro flight to settle (marker stops moving on screen). */
export async function waitForGlobe(page: Page, eventId: string) {
  await page.waitForFunction(() => window.__terra != null);
  let last = '';
  for (let i = 0; i < 40; i++) {
    const pos = await page.evaluate((id) => window.__terra?.project(id) ?? null, eventId);
    const key = pos ? `${Math.round(pos.x)},${Math.round(pos.y)}` : 'none';
    if (pos && key === last) return pos;
    last = key;
    await page.waitForTimeout(250);
  }
  throw new Error(`Globe did not settle on ${eventId}`);
}
