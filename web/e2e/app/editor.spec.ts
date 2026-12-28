import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { band, curve, openApp, peakDb } from './helpers.ts';

test.beforeEach(async ({ page }) => openApp(page));

test('band, tone and preamp sliders change the curve and the shown values', async ({ page }) => {
  for (const slider of [
    band(page, 5),
    page.getByTestId(TEST_IDS.toneSlider('bass')),
    page.getByTestId(TEST_IDS.toneSlider('voice')),
    page.getByTestId(TEST_IDS.toneSlider('treble')),
    page.getByTestId(TEST_IDS.preampSlider),
  ]) {
    const before = await curve(page);
    await slider.fill('-7.5');
    await expect(slider).toHaveValue('-7.5');
    await expect.poll(() => curve(page)).not.toBe(before);
    // Typographic minus signs and decimal commas are both fine.
    await expect(page.locator('body')).toContainText(/[-−]7[.,]5/);
    await slider.fill('0');
  }
});

test('the peak gain follows the boost and auto preamp removes it', async ({ page }) => {
  expect(await peakDb(page)).toBeCloseTo(0, 1);
  await band(page, 5).fill('6');
  await expect.poll(() => peakDb(page)).toBeGreaterThan(5);
  await page.getByTestId(TEST_IDS.autoPreampButton).click();
  await expect.poll(() => peakDb(page)).toBeLessThanOrEqual(0.05);
  expect(Number(await page.getByTestId(TEST_IDS.preampSlider).inputValue())).toBeLessThanOrEqual(-5);
});

test('reset flattens the settings and can be undone', async ({ page }) => {
  await band(page, 2).fill('4');
  await page.getByTestId(TEST_IDS.toneSlider('treble')).fill('-3');
  await page.getByTestId(TEST_IDS.preampSlider).fill('-6');
  const changed = await curve(page);

  await page.getByTestId(TEST_IDS.resetButton).click();
  await expect(band(page, 2)).toHaveValue('0');
  await expect(page.getByTestId(TEST_IDS.toneSlider('treble'))).toHaveValue('0');
  await expect(page.getByTestId(TEST_IDS.preampSlider)).toHaveValue('0');

  await page.getByTestId(TEST_IDS.toastAction).click();
  await expect(band(page, 2)).toHaveValue('4');
  await expect(page.getByTestId(TEST_IDS.toneSlider('treble'))).toHaveValue('-3');
  await expect(page.getByTestId(TEST_IDS.preampSlider)).toHaveValue('-6');
  await expect.poll(() => curve(page)).toBe(changed);
});

test('A and B keep separate settings and one can be copied to the other', async ({ page }) => {
  const a = page.getByTestId(TEST_IDS.slotButton('A'));
  const b = page.getByTestId(TEST_IDS.slotButton('B'));
  await expect(a).toHaveAttribute('aria-pressed', 'true');
  await band(page, 0).fill('5');

  await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await expect(a).toHaveAttribute('aria-pressed', 'false');
  await expect(band(page, 0)).toHaveValue('0');
  await band(page, 0).fill('-4');

  await a.click();
  await expect(band(page, 0)).toHaveValue('5');
  await page.getByTestId(TEST_IDS.copySlotButton).click();
  await b.click();
  await expect(band(page, 0)).toHaveValue('5');
});

test('the settings are still there after a reload', async ({ page }) => {
  await band(page, 7).fill('3.5');
  await page.getByTestId(TEST_IDS.slotButton('B')).click();
  await band(page, 7).fill('-2');
  await page.reload();
  await expect(page.getByTestId(TEST_IDS.slotButton('B'))).toHaveAttribute('aria-pressed', 'true');
  await expect(band(page, 7)).toHaveValue('-2');
  await page.getByTestId(TEST_IDS.slotButton('A')).click();
  await expect(band(page, 7)).toHaveValue('3.5');
});
