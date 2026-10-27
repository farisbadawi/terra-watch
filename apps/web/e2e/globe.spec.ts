import { expect, test } from '@playwright/test';
import {
  detailPanel,
  fixtures,
  mockApi,
  runCommand,
  strongestQuake,
  waitForGlobe,
} from './support';

test.beforeEach(async ({ page }) => {
  await mockApi(page, { offlineImagery: true });
  await page.goto('/?at=20,140');
});

test('loads the globe with every hazard and the disclaimer', async ({ page }) => {
  await expect(page.getByRole('application', { name: /Globe showing \d+ events/ })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('[data-event-id]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Earthquakes/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Not an official warning service.').first()).toBeVisible();
});

test('opens an earthquake by clicking its marker on the globe', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Marker picking is covered on desktop; mobile uses the list below.');
  const pos = await waitForGlobe(page, strongestQuake.id);
  await page.mouse.click(pos.x, pos.y);

  const panel = page.getByRole('complementary', { name: 'Event details' });
  await expect(panel.getByRole('heading', { name: strongestQuake.title })).toBeVisible();
  await expect(panel.getByText('PAGER orange.')).toBeVisible();
  // Detail extras arrive from the per event endpoint.
  await expect(panel.getByText(/Tibetan Plateau/)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('finds an earthquake with the command palette and switches to Meteorologist detail', async ({
  page,
}) => {
  await runCommand(page, 'Nagqu');
  await expect(page.getByRole('heading', { name: strongestQuake.title })).toBeVisible();
  await expect(page.getByText('What happened')).toBeVisible();

  await page.getByRole('button', { name: /Change mode/ }).click();
  await page.getByRole('menuitemradio', { name: /Meteorologist/ }).click();
  await expect(page.getByText('Origin time')).toBeVisible();
  await expect(page.getByText('Focal mechanism')).toBeVisible();
});

test('hazard toggles hide and show a whole group', async ({ page }) => {
  const severe = page.getByRole('button', { name: /severe storms/i });
  const count = page.getByText(/^\d[\d,]* events$/).first();
  const before = await count.textContent();
  await severe.click();
  await expect(severe).toHaveAttribute('aria-pressed', 'false');
  await expect(count).not.toHaveText(before ?? '');
  await severe.click();
  await expect(count).toHaveText(before ?? '');
});

test('a tornado warning raises the banner and opens its countdown', async ({ page }) => {
  const banner = page.getByRole('status').filter({ hasText: /tornado warning in effect/ });
  await expect(banner).toBeVisible();
  await banner.getByRole('button').click();
  const panel = detailPanel(page);
  await expect(panel.getByRole('heading', { name: /Tornado Warning: Hudspeth, TX/ })).toBeVisible();
  await expect(panel.getByText('Warning ends in')).toBeVisible();
  await expect(panel.getByText(/not an official warning service/)).toBeVisible();
});

test('shows a cyclone with its track and intensity', async ({ page }) => {
  await runCommand(page, 'Vance');
  const panel = detailPanel(page);
  await expect(panel.getByRole('heading', { name: 'Tropical Storm Vance' })).toBeVisible();
  await expect(panel.getByText('Sustained wind', { exact: true }).first()).toBeVisible();
  await expect(panel.getByRole('img', { name: /Wind speed over time/ })).toBeVisible();
});

test('the palette searches places', async ({ page }) => {
  await page.keyboard.press('/');
  await page.getByRole('combobox').fill('tokyo');
  await expect(
    page.getByRole('group', { name: 'Places' }).getByRole('option').first(),
  ).toContainText(fixtures.geocode.places[0]!.name);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox')).toBeHidden();
});

test('keeps working when the API is down', async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockApi(page, { offlineImagery: true, down: /^\/api\/(events|fires|outlooks|mesoscale)/ });
  await page.reload();
  await expect(page.getByText('Live data is unavailable')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('switches to the street map and back, keeping events and selection', async ({ page }) => {
  await page.getByRole('application', { name: /Globe showing/ }).waitFor();
  await page.keyboard.press('m');
  const map = page.getByRole('application', { name: /Map showing/ });
  await expect(map).toBeVisible();
  const marker = page.locator(`.tw-m[aria-label="${strongestQuake.title}"]`).first();
  await expect(marker).toBeAttached();
  await runCommand(page, 'Nagqu');
  await expect(
    detailPanel(page).getByRole('heading', { name: strongestQuake.title }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  await expect(page.getByRole('application', { name: /Globe showing/ })).toBeVisible();
});
