import { TEST_IDS } from '../../src/testIds.ts';
import { expect, test } from './fixtures.ts';
import { loadTone, openApp, play, seconds, sineWav } from './helpers.ts';

test.beforeEach(async ({ page }) => openApp(page));

test('loads a file, plays, pauses and seeks, and shows the time', async ({ page }) => {
  await loadTone(page, 440, 8);
  await expect(page.getByText(/\b0?0:08\b/).first()).toBeVisible();

  await play(page);
  await expect.poll(() => seconds(page)).toBeGreaterThan(0.5);

  const button = page.getByTestId(TEST_IDS.playButton);
  await button.click();
  await expect(button).toHaveAttribute('data-playing', 'false');
  const paused = await seconds(page);
  // Proving that nothing moves needs a real pause.
  await page.waitForTimeout(600);
  expect(Math.abs((await seconds(page)) - paused)).toBeLessThan(0.15);

  await page.getByTestId(TEST_IDS.seekSlider).fill('5');
  await expect.poll(() => seconds(page)).toBeCloseTo(5, 0);
  await expect(page.getByText(/\b0?0:05\b/).first()).toBeVisible();
});

test('loop starts the track again, without loop playback stops at the end', async ({ page }) => {
  await loadTone(page, 440, 2);
  const loop = page.getByTestId(TEST_IDS.loopButton);
  const button = page.getByTestId(TEST_IDS.playButton);

  if ((await loop.getAttribute('aria-pressed')) !== 'true') await loop.click();
  await expect(loop).toHaveAttribute('aria-pressed', 'true');
  await play(page);
  await expect.poll(() => seconds(page), { intervals: [100] }).toBeGreaterThan(1.2);
  await expect.poll(() => seconds(page), { intervals: [100] }).toBeLessThan(0.8);
  await expect(button).toHaveAttribute('data-playing', 'true');

  await loop.click();
  await expect(loop).toHaveAttribute('aria-pressed', 'false');
  await expect(button).toHaveAttribute('data-playing', 'false', { timeout: 6000 });
});

test('accepts a dropped file', async ({ page }) => {
  const data = sineWav(440, 1).toString('base64');
  const transfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([bytes], 'dropped.wav', { type: 'audio/wav' }));
    return dataTransfer;
  }, data);
  const zone = page.getByTestId(TEST_IDS.dropZone);
  for (const type of ['dragenter', 'dragover', 'drop']) {
    await zone.dispatchEvent(type, { dataTransfer: transfer });
  }
  await expect(page.getByTestId(TEST_IDS.trackName)).toContainText('dropped');
});

for (const file of [
  { name: 'notes.txt', mimeType: 'text/plain' },
  { name: 'broken.wav', mimeType: 'audio/wav' },
]) {
  test(`a file that is not audio (${file.name}) gives a message`, async ({ page }) => {
    await page.getByTestId(TEST_IDS.fileInput).setInputFiles({
      ...file,
      buffer: Buffer.from('this is not audio'),
    });
    await expect(page.getByTestId(TEST_IDS.playerError)).toHaveText(/\S/);

    // The player still works afterwards.
    await loadTone(page, 440, 2);
    await expect(page.getByTestId(TEST_IDS.playerError)).toHaveCount(0);
    await play(page);
  });
}

test('plays the built-in demo loop', async ({ page }) => {
  await page.getByTestId(TEST_IDS.demoButton).click();
  await expect(page.getByTestId(TEST_IDS.trackName)).toHaveText(/\S/);
  await play(page);
  await expect.poll(() => seconds(page)).toBeGreaterThan(0.3);
});
