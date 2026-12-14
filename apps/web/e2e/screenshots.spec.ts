import { test, type Page } from '@playwright/test';
import { mockApi, runCommand, strongestQuake, waitForGlobe } from './support';

/**
 * Design review screenshots (real imagery, fixture data) for every phase's
 * visual critique. Output: e2e/__screenshots__/<project>-<name>.png
 */
const shot = (name: string, project: string) => ({
  path: `e2e/__screenshots__/${project}-${name}.png`,
});

async function open(page: Page, at = '25,125') {
  await mockApi(page);
  await page.goto(`/?at=${at}`);
  await waitForGlobe(page, strongestQuake.id);
  await page.waitForTimeout(1500);
}

test('explorer overview', async ({ page }, info) => {
  await open(page);
  // The panels fade in after the opening flight; wait for them to settle.
  await page.waitForTimeout(2500);
  await page.screenshot(shot('explorer', info.project.name));
});

test('meteorologist overview', async ({ page }, info) => {
  await open(page, '35,-100');
  await page.keyboard.press('2');
  await runCommand(page, 'day 1 outlook');
  await page.waitForTimeout(2000);
  await page.screenshot(shot('meteorologist', info.project.name));
});

test('earthquake detail, explorer and meteorologist', async ({ page }, info) => {
  await open(page);
  await runCommand(page, 'Nagqu');
  await page.waitForTimeout(3000);
  await page.screenshot(shot('detail-explorer', info.project.name));
  await page.keyboard.press('2');
  await page.waitForTimeout(800);
  await page.screenshot(shot('detail-meteorologist', info.project.name));
});

test('cyclone detail', async ({ page }, info) => {
  await open(page);
  await runCommand(page, 'Vance');
  await page.waitForTimeout(3500);
  await page.screenshot(shot('cyclone', info.project.name));
});

test('tornado warning detail', async ({ page }, info) => {
  await open(page);
  await runCommand(page, 'Tornado Warning');
  await page.waitForTimeout(3500);
  await page.screenshot(shot('tornado-warning', info.project.name));
});

test('command palette', async ({ page }, info) => {
  await open(page);
  await page.keyboard.press('/');
  await page.waitForTimeout(500);
  await page.screenshot(shot('palette', info.project.name));
});

test('light theme', async ({ page }, info) => {
  await open(page);
  await page.keyboard.press('t');
  await page.waitForTimeout(1200);
  await page.screenshot(shot('light', info.project.name));
});
