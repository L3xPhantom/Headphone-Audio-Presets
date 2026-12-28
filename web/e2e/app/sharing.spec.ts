import type { BrowserContext, Page } from '@playwright/test';
import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { band, download, openApp, peakDb } from './helpers.ts';

test.beforeEach(async ({ page }) => openApp(page));

async function shareLink(page: Page): Promise<string> {
  await page.getByTestId(TEST_IDS.shareButton).click();
  const field = page.getByTestId(TEST_IDS.shareUrl);
  await expect(field).toHaveValue(/#p=/);
  return field.inputValue();
}

async function visit(context: BrowserContext, url: string): Promise<Page> {
  const page = await context.newPage();
  await openApp(page, url);
  return page;
}

async function openImport(page: Page): Promise<void> {
  await page.getByTestId(TEST_IDS.importButton).click();
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeVisible();
}

test.describe('share link', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('is copied, and applies only when the visitor asks', async ({ page, newVisitor }) => {
    await band(page, 4).fill('6');
    await page.getByTestId(TEST_IDS.presetNameInput).fill('From a friend');
    const link = await shareLink(page);
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    const other = await visit(await newVisitor(), link);
    await expect(other.getByTestId(TEST_IDS.sharedBanner)).toBeVisible();
    await expect(band(other, 4)).toHaveValue('0');
    await other.getByTestId(TEST_IDS.sharedApply).click();
    await expect(band(other, 4)).toHaveValue('6');
    await expect(other.getByTestId(TEST_IDS.presetNameInput)).toHaveValue('From a friend');
    await expect(other.getByTestId(TEST_IDS.sharedBanner)).toHaveCount(0);

    const third = await visit(await newVisitor(), link);
    await third.getByTestId(TEST_IDS.sharedDismiss).click();
    await expect(third.getByTestId(TEST_IDS.sharedBanner)).toHaveCount(0);
    await expect(band(third, 4)).toHaveValue('0');
  });
});

test('a damaged link gives a message and changes nothing', async ({ newVisitor }) => {
  const page = await visit(await newVisitor(), './#p=%%%not-a-preset');
  await expect(
    page
      .getByRole('alert')
      .or(page.getByTestId(TEST_IDS.toast))
      .or(page.getByTestId(TEST_IDS.sharedBanner))
      .filter({ hasText: /\S/ })
      .first(),
  ).toBeVisible();
  await expect(page.getByTestId(TEST_IDS.sharedApply)).toHaveCount(0);
  await expect(band(page, 4)).toHaveValue('0');
});

test('JSON export and import round trip', async ({ page, newVisitor }) => {
  await band(page, 6).fill('-4.5');
  await page.getByTestId(TEST_IDS.toneSlider('bass')).fill('3');
  await page.getByTestId(TEST_IDS.preampSlider).fill('-2');
  const file = await download(page, TEST_IDS.exportJsonButton);
  expect(file.name).toMatch(/\.json$/);
  expect(() => JSON.parse(file.text)).not.toThrow();

  const other = await visit(await newVisitor(), './');
  await openImport(other);
  await other.getByTestId(TEST_IDS.importFile).setInputFiles({
    name: file.name,
    mimeType: 'application/json',
    buffer: Buffer.from(file.text),
  });
  const submit = other.getByTestId(TEST_IDS.importSubmit);
  // Choosing a file may import at once or only fill the text field.
  if (await other.getByTestId(TEST_IDS.importDialog).isVisible()) await submit.click();
  await expect(other.getByTestId(TEST_IDS.importDialog)).toBeHidden();
  await expect(band(other, 6)).toHaveValue('-4.5');
  await expect(other.getByTestId(TEST_IDS.toneSlider('bass'))).toHaveValue('3');
  await expect(other.getByTestId(TEST_IDS.preampSlider)).toHaveValue('-2');
});

test('exports every custom preset at once', async ({ page }) => {
  for (const name of ['First', 'Second']) {
    await page.getByTestId(TEST_IDS.presetNameInput).fill(name);
    await page.getByTestId(TEST_IDS.savePresetButton).click();
    await expect(page.getByTestId(TEST_IDS.customPresetList)).toContainText(name);
  }
  const file = await download(page, TEST_IDS.exportAllButton);
  expect(file.text).toContain('First');
  expect(file.text).toContain('Second');
});

test('downloads an Equalizer APO configuration', async ({ page }) => {
  await band(page, 5).fill('6');
  await page.getByTestId(TEST_IDS.preampSlider).fill('-6');
  const file = await download(page, TEST_IDS.exportApoButton);
  expect(file.name).toMatch(/\.txt$/);
  expect(file.text).toMatch(/^Preamp:\s*-6(\.0+)?\s*dB\s*$/m);
  expect(file.text).toMatch(
    /^Filter(\s+\d+)?:\s*ON\s+PK\s+Fc\s+1000(\.0+)?\s*Hz\s+Gain\s+\+?6(\.0+)?\s*dB\s+Q\s+1\.41/m,
  );
});

test('imports AutoEQ parametric text', async ({ page }) => {
  await openImport(page);
  await page.getByTestId(TEST_IDS.importText).fill(
    [
      'Preamp: -6.5 dB',
      'Filter 1: ON LSC Fc 105 Hz Gain 5.0 dB Q 0.70',
      'Filter 2: ON PK Fc 3200 Hz Gain -3.0 dB Q 2.00',
      'Filter 3: ON HSC Fc 10000 Hz Gain 2.0 dB Q 0.70',
    ].join('\n'),
  );
  await page.getByTestId(TEST_IDS.importSubmit).click();
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeHidden();
  await expect(page.getByTestId(TEST_IDS.preampSlider)).toHaveValue('-6.5');
  await expect(page.getByTestId(TEST_IDS.filtersList)).toBeVisible();
  await expect.poll(() => peakDb(page)).toBeLessThan(0);

  await page.getByTestId(TEST_IDS.clearFiltersButton).click();
  await expect(page.getByTestId(TEST_IDS.filtersList)).toHaveCount(0);
});

test('explains why a text cannot be imported', async ({ page }) => {
  await openImport(page);
  await page.getByTestId(TEST_IDS.importText).fill('these are my shopping notes');
  await page.getByTestId(TEST_IDS.importSubmit).click();
  await expect(page.getByTestId(TEST_IDS.importError)).toHaveText(/\S/);
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(TEST_IDS.importDialog)).toBeHidden();
});
