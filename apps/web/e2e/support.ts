import type { Page } from '@playwright/test';
import detail from './fixtures/detail-us6000u43g.json' with { type: 'json' };
import events from './fixtures/events.json' with { type: 'json' };
import fires from './fixtures/fires.json' with { type: 'json' };
import geocode from './fixtures/geocode-tokyo.json' with { type: 'json' };
import live from './fixtures/live.json' with { type: 'json' };
import mesoscale from './fixtures/mesoscale.json' with { type: 'json' };
import outlook from './fixtures/outlook.json' with { type: 'json' };
import status from './fixtures/status.json' with { type: 'json' };

export const fixtures = { events, detail, live, fires, outlook, mesoscale, geocode, status };

/** The moment the fixtures were recorded. Tests pin the browser clock here so "expires in" and ages are stable. */
export const RECORDED_AT = new Date(live.meta.fetchedAt);

/** The strongest earthquake in the fixtures (the M7.0 on the Tibetan Plateau). */
export const strongestQuake = [...events.events].sort(
  (a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0),
)[0]!;

const ROUTES: Record<string, unknown> = {
  '/api/events': events,
  '/api/events/live': live,
  '/api/fires': fires,
  '/api/outlooks/spc': outlook,
  '/api/mesoscale': mesoscale,
  '/api/status': status,
};

/**
 * Serves the whole API from fixtures and pins the clock to the recording.
 * `down` makes matching API paths answer 502. Optionally blocks imagery so tests are fully offline.
 */
export async function mockApi(
  page: Page,
  { offlineImagery = false, down = null as RegExp | null } = {},
) {
  await page.clock.setFixedTime(RECORDED_AT);
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (down?.test(path))
      return route.fulfill({
        status: 502,
        json: { error: 'Upstream is temporarily unavailable.' },
      });
    if (path === '/api/geocode') {
      const q = new URL(route.request().url()).searchParams.get('q') ?? '';
      return route.fulfill({ json: /^tok/i.test(q) ? geocode : { query: q, places: [] } });
    }
    if (path.startsWith('/api/events/') && path !== '/api/events/live') {
      const id = decodeURIComponent(path.split('/').pop() ?? '');
      return id === detail.event.id
        ? route.fulfill({ json: detail })
        : route.fulfill({ status: 404, json: { error: 'Not found' } });
    }
    const body = ROUTES[path];
    return body
      ? route.fulfill({ json: body })
      : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
  if (offlineImagery) {
    await page.route(/gibs\.earthdata\.nasa\.gov|tiles\.maps\.eox\.at/, (route) => route.abort());
    // The map's vector style, replaced by a plain background so the suite never touches the network.
    await page.route(/tiles\.openfreemap\.org/, (route) =>
      route.request().url().includes('/styles/')
        ? route.fulfill({
            json: {
              version: 8,
              sources: {},
              layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#1b2130' } }],
            },
          })
        : route.abort(),
    );
  }
}

/** The event panel: a side panel on desktop, the bottom sheet on mobile. */
export const detailPanel = (page: Page) => page.locator('[aria-label="Event details"]');

/** Opens the command palette, searches, and runs the first result. */
export async function runCommand(page: Page, query: string) {
  await page.keyboard.press('/');
  const input = page.getByRole('combobox');
  await input.fill(query);
  await page.getByRole('option').first().waitFor();
  await input.press('Enter');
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
