import type { Page } from '@playwright/test';
import { LANGUAGES } from '../../src/contracts.ts';
import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { loadTone, openApp } from './helpers.ts';

/** Pixels by which the page is wider than the window. */
function overflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

for (const width of [360, 390]) {
  test(`no horizontal scroll at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openApp(page);
    await loadTone(page, 440, 1);
    // Long unbroken names and the share link are the usual causes of overflow.
    await page.getByTestId(TEST_IDS.presetNameInput).fill('W'.repeat(60));
    await page.getByTestId(TEST_IDS.savePresetButton).click();
    await page.getByTestId(TEST_IDS.shareButton).click();
    await expect(page.getByTestId(TEST_IDS.shareUrl)).toBeVisible();

    for (const language of LANGUAGES) {
      await page.getByTestId(TEST_IDS.languageSelect).selectOption(language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      expect(await overflow(page), language).toBeLessThanOrEqual(0);
    }

    await page.getByTestId(TEST_IDS.importButton).click();
    await expect(page.getByTestId(TEST_IDS.importDialog)).toBeInViewport({ ratio: 0.9 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}
