import { expect, test } from '@playwright/test';
import { fixtures, mockApi, waitForGlobe } from './support';

const strongest = [...fixtures.events.events].sort(
  (a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0),
)[0]!;

test.beforeEach(async ({ page }) => {
  await mockApi(page, { offlineImagery: true });
  await page.goto('/?at=20,140');
});

test('loads the globe and lists live earthquakes', async ({ page }) => {
  await expect(
    page.getByRole('application', { name: /Globe showing 9 earthquakes/ }),
  ).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('[data-event-id]')).toHaveCount(fixtures.events.events.length);
  await expect(page.getByRole('button', { name: /Live/ })).toBeVisible();
  await expect(page.getByText('Not an official warning system.')).toBeVisible();
});

test('opens an event by clicking its marker on the globe', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Marker picking is covered on desktop; mobile uses the list below.');
  const pos = await waitForGlobe(page, strongest.id);
  await page.mouse.click(pos.x, pos.y);

  const panel = page.getByRole('complementary', { name: 'Event details' });
  await expect(panel.getByRole('heading', { name: strongest.title })).toBeVisible();
  await expect(panel.getByText('PAGER orange.')).toBeVisible();
  // Detail extras arrive from the per event endpoint.
  await expect(panel.getByText(/Tibetan Plateau/)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('opens an event from the list and switches to Meteorologist detail', async ({ page }) => {
  await page.locator(`[data-event-id="${strongest.id}"]`).click();
  await expect(page.getByRole('heading', { name: strongest.title })).toBeVisible();
  await expect(page.getByText('What happened')).toBeVisible();

  await page.getByRole('radio', { name: 'Meteorologist mode' }).click();
  await expect(page.getByText('Origin time')).toBeVisible();
  await expect(page.getByText('Focal mechanism')).toBeVisible();
  await expect(page.getByText(/Normal: the crust was stretched/)).toBeVisible();
});

test('keeps working when the API is down', async ({ page }) => {
  await page.unroute('**/api/events?**');
  await page.route('**/api/events?**', (route) =>
    route.fulfill({ status: 502, json: { error: 'Earthquake data is temporarily unavailable.' } }),
  );
  await page.reload();
  await expect(page.getByText('Earthquake data is unavailable')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
