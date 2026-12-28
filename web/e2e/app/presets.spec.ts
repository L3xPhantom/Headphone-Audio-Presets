import type { Page } from '@playwright/test';
import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { band, curve, openApp } from './helpers.ts';

const BUILT_IN = [
  'balanced',
  'deep-bass',
  'vocal-clarity',
  'gaming',
  'cinema',
  'warm',
  'jvc-ha-rx330',
  'razer-series',
];

test.beforeEach(async ({ page }) => openApp(page));

async function save(page: Page, name: string): Promise<void> {
  await page.getByTestId(TEST_IDS.presetNameInput).fill(name);
  await page.getByTestId(TEST_IDS.savePresetButton).click();
  await expect(page.getByTestId(TEST_IDS.customPresetList)).toContainText(name);
}

/** The button that applies the only custom preset. */
function customPreset(page: Page) {
  return page
    .getByTestId(TEST_IDS.customPresetList)
    .locator('button[data-testid^="preset-"]');
}

test('applies each built-in preset, one at a time', async ({ page }) => {
  const current = page.getByTestId(TEST_IDS.currentPreset);
  for (const id of BUILT_IN) {
    const button = page.getByTestId(TEST_IDS.preset(id));
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(current).toHaveAttribute('data-modified', 'false');
    // JVC and Razer have identical settings and must still not both be selected.
    for (const other of BUILT_IN.filter((candidate) => candidate !== id)) {
      await expect(page.getByTestId(TEST_IDS.preset(other))).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }
  }

  await band(page, 9).fill('7');
  await expect(current).toHaveAttribute('data-modified', 'true');
  await expect(page.getByTestId(TEST_IDS.preset('razer-series'))).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('saves, updates and renames a preset, which survives a reload', async ({ page }) => {
  await expect(page.getByTestId(TEST_IDS.customPresetsEmpty)).toBeVisible();
  await band(page, 1).fill('4');
  await save(page, 'My mix');
  await expect(page.getByTestId(TEST_IDS.customPresetsEmpty)).toHaveCount(0);
  const current = page.getByTestId(TEST_IDS.currentPreset);
  await expect(current).toContainText('My mix');
  await expect(current).toHaveAttribute('data-modified', 'false');

  await band(page, 1).fill('-5');
  await expect(current).toHaveAttribute('data-modified', 'true');
  const updated = await curve(page);
  await page.getByTestId(TEST_IDS.updatePresetButton).click();
  await expect(current).toHaveAttribute('data-modified', 'false');

  await page.getByTestId(TEST_IDS.renamePresetButton).click();
  await page.getByTestId(TEST_IDS.renamePresetInput).fill('Discarded');
  await page.getByTestId(TEST_IDS.renamePresetInput).press('Escape');
  await expect(page.getByTestId(TEST_IDS.renamePresetInput)).toHaveCount(0);
  await expect(page.getByTestId(TEST_IDS.customPresetList)).toContainText('My mix');

  await page.getByTestId(TEST_IDS.renamePresetButton).click();
  await page.getByTestId(TEST_IDS.renamePresetInput).fill('Evening');
  await page.getByTestId(TEST_IDS.renamePresetInput).press('Enter');
  await expect(page.getByTestId(TEST_IDS.customPresetList)).toContainText('Evening');

  await page.reload();
  await expect(page.getByTestId(TEST_IDS.customPresetList)).toContainText('Evening');
  await page.getByTestId(TEST_IDS.preset('balanced')).click();
  await customPreset(page).click();
  await expect(band(page, 1)).toHaveValue('-5');
  await expect(customPreset(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => curve(page)).toBe(updated);
});

test('deletes a preset and can undo it', async ({ page }) => {
  await band(page, 3).fill('2');
  await save(page, 'Short lived');

  await page.getByTestId(TEST_IDS.deletePresetButton).click();
  await expect(page.getByTestId(TEST_IDS.customPresetsEmpty)).toBeVisible();
  await page.getByTestId(TEST_IDS.toastAction).click();
  await expect(page.getByTestId(TEST_IDS.customPresetList)).toContainText('Short lived');

  await page.getByTestId(TEST_IDS.deletePresetButton).click();
  await expect(page.getByTestId(TEST_IDS.customPresetsEmpty)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId(TEST_IDS.customPresetsEmpty)).toBeVisible();
});
