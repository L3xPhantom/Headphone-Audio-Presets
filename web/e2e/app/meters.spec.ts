import type { Page } from '@playwright/test';
import { TEST_IDS } from '../../src/testIds.ts';
import { SPECTRUM_FLOOR_DB } from '../../src/ui/graph/geometry.ts';
import { expect, test } from './fixtures.ts';
import { band, loadTone, openApp, play } from './helpers.ts';

test.beforeEach(async ({ page }) => openApp(page));

/** True when every pixel of the spectrum canvas has the same colour. */
async function isBlank(page: Page): Promise<boolean> {
  return page.getByTestId(TEST_IDS.spectrum).evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    const pixels = new Uint32Array(data.buffer);
    return pixels.every((pixel) => pixel === pixels[0]);
  });
}

/**
 * Finds the highest drawn point of the spectrum, which works for bars, areas and lines,
 * and converts its column to a frequency on the 20 Hz..20 kHz log scale.
 */
async function spectrumPeak(page: Page): Promise<{ frequency: number; height: number }> {
  return page.getByTestId(TEST_IDS.spectrum).evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const { width, height } = canvas;
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    const pixels = new Uint32Array(data.buffer);
    const background = pixels[0];
    let top = height;
    let columns: number[] = [];
    for (let x = 0; x < width; x++) {
      let y = 0;
      while (y <= top + 1 && y < height && pixels[y * width + x] === background) y++;
      if (y >= height || y > top + 1) continue;
      if (y < top - 1) columns = [];
      top = Math.min(top, y);
      columns.push(x);
    }
    const x = columns[Math.floor(columns.length / 2)];
    return {
      frequency: x === undefined ? 0 : 20 * 1000 ** ((x + 0.5) / width),
      height: (height - top) / height,
    };
  });
}

/** Distance between the spectrum peak and a frequency, in octaves. */
async function octavesFrom(page: Page, frequency: number): Promise<number> {
  const peak = await spectrumPeak(page);
  return peak.frequency ? Math.abs(Math.log2(peak.frequency / frequency)) : Infinity;
}

/** Level of the spectrum peak in dB, read from its drawn height. */
async function peakLevel(page: Page): Promise<number> {
  return SPECTRUM_FLOOR_DB * (1 - (await spectrumPeak(page)).height);
}

test('the spectrum follows the played tone and is blank when nothing plays', async ({ page }) => {
  await expect.poll(() => isBlank(page)).toBe(true);

  for (const frequency of [1000, 5000]) {
    await loadTone(page, frequency);
    await play(page);
    await expect.poll(() => octavesFrom(page, frequency)).toBeLessThan(1 / 3);
    await page.getByTestId(TEST_IDS.playButton).click();
    await expect.poll(() => isBlank(page), { timeout: 8000 }).toBe(true);
  }
});

test('bypass removes the EQ from the signal', async ({ page }) => {
  const reduction = 12;
  await page.getByTestId(TEST_IDS.preampSlider).fill(String(-reduction));
  await loadTone(page, 1000, 20);
  await play(page);
  await expect.poll(async () => (await spectrumPeak(page)).height).toBeGreaterThan(0.05);
  // The analyser smooths the level over about 30 drawn frames, so a reading taken now is too low.
  await page.evaluate(async () => {
    for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame);
  });
  const processed = await peakLevel(page);
  const distanceFrom = async (level: number) => Math.abs((await peakLevel(page)) - level);

  const bypass = page.getByTestId(TEST_IDS.bypassButton);
  await bypass.click();
  await expect(bypass).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => distanceFrom(processed + reduction)).toBeLessThan(1);

  await bypass.click();
  await expect(bypass).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => distanceFrom(processed)).toBeLessThan(1);
});

test('the clip indicator stays off for a quiet tone and reacts to a boosted loud one', async ({
  page,
}) => {
  const clip = page.getByTestId(TEST_IDS.clipIndicator);
  await loadTone(page, 1000, 8, 0.1);
  await play(page);
  // Proving that it never lights up needs some real playback.
  await page.waitForTimeout(1000);
  await expect(clip).toHaveAttribute('data-clipped', 'false');

  await band(page, 5).fill('12');
  await loadTone(page, 1000, 8, 0.9);
  await play(page);
  await expect(clip).toHaveAttribute('data-clipped', 'true');
});
