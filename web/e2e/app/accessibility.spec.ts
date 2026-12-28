import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { band, openApp, seconds } from './helpers.ts';

async function violations(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return result.violations.map(({ id, nodes }) => ({
    id,
    targets: nodes.slice(0, 5).map((node) => node.target.join(' ')),
  }));
}

/** Moves the focus forward with Tab until it reaches the element. */
async function tabTo(page: Page, testId: string): Promise<void> {
  for (let i = 0; i < 150; i++) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    if (focused === testId) return;
  }
  throw new Error(`"${testId}" cannot be reached with the keyboard`);
}

// Colour transitions would otherwise be measured half-way.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeEach(async ({ page }) => openApp(page));

test('the main page has no WCAG A or AA violations', async ({ page }) => {
  expect(await violations(page)).toEqual([]);
});

test('the page with a saved preset, a share link and a toast has none', async ({ page }) => {
  await page.getByTestId(TEST_IDS.presetNameInput).fill('Mine');
  await page.getByTestId(TEST_IDS.savePresetButton).click();
  await page.getByTestId(TEST_IDS.shareButton).click();
  await expect(page.getByTestId(TEST_IDS.shareUrl)).toBeVisible();
  await page.getByTestId(TEST_IDS.resetButton).click();
  await expect(page.getByTestId(TEST_IDS.toastAction)).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test('the import dialog, also with an error, has none', async ({ page }) => {
  await page.getByTestId(TEST_IDS.importButton).click();
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.getByTestId(TEST_IDS.importText).fill('nothing useful');
  await page.getByTestId(TEST_IDS.importSubmit).click();
  await expect(page.getByTestId(TEST_IDS.importError)).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test('the main flow works with the keyboard only', async ({ page }) => {
  await tabTo(page, TEST_IDS.demoButton);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(TEST_IDS.trackName)).toHaveText(/\S/);

  await tabTo(page, TEST_IDS.playButton);
  const button = page.getByTestId(TEST_IDS.playButton);
  if ((await button.getAttribute('data-playing')) !== 'true') await page.keyboard.press('Space');
  await expect(button).toHaveAttribute('data-playing', 'true');
  await expect.poll(() => seconds(page)).toBeGreaterThan(0.3);

  await tabTo(page, TEST_IDS.preset('gaming'));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(TEST_IDS.preset('gaming'))).toHaveAttribute('aria-pressed', 'true');

  await tabTo(page, TEST_IDS.bandSlider(5));
  const before = Number(await band(page, 5).inputValue());
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => Number(await band(page, 5).inputValue())).toBe(before + 1);

  await tabTo(page, TEST_IDS.importButton);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeHidden();
  await expect(page.getByTestId(TEST_IDS.importButton)).toBeFocused();
});
