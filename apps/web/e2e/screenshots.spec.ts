import { test } from '@playwright/test';
import { fixtures, mockApi, waitForGlobe } from './support';

/**
 * Design review screenshots (real imagery, fixture data) for every phase's
 * visual critique. Output: e2e/__screenshots__/<project>-<name>.png
 */
const strongest = [...fixtures.events.events].sort(
  (a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0),
)[0]!;

const shot = (name: string, project: string) => ({
  path: `e2e/__screenshots__/${project}-${name}.png`,
});

test('explorer overview', async ({ page }, info) => {
  await mockApi(page);
  await page.goto('/?at=25,125');
  await waitForGlobe(page, strongest.id);
  await page.waitForTimeout(1500);
  await page.screenshot(shot('explorer', info.project.name));
});

test('event detail, explorer and meteorologist', async ({ page }, info) => {
  await mockApi(page);
  await page.goto('/?at=25,125');
  await waitForGlobe(page, strongest.id);
  await page.locator(`[data-event-id="${strongest.id}"]`).click();
  await page.waitForTimeout(3000);
  await page.screenshot(shot('detail-explorer', info.project.name));
  await page.keyboard.press('2');
  await page.waitForTimeout(800);
  await page.screenshot(shot('detail-meteorologist', info.project.name));
});

test('light theme', async ({ page }, info) => {
  await mockApi(page);
  await page.goto('/?at=25,125');
  await waitForGlobe(page, strongest.id);
  await page.keyboard.press('t');
  await page.waitForTimeout(1200);
  await page.screenshot(shot('light', info.project.name));
});
