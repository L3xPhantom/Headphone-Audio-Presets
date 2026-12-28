import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { TEST_IDS } from '../../src/testIds.ts';
import { expect } from './fixtures.ts';

const SAMPLE_RATE = 48_000;

/** A mono 16-bit PCM sine wave, so no audio file has to be stored in the repository. */
export function sineWav(frequency: number, seconds = 8, amplitude = 0.2): Buffer {
  const frames = Math.round(SAMPLE_RATE * seconds);
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + frames * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const sample = Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE) * amplitude;
    wav.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return wav;
}

export async function openApp(page: Page, path = './'): Promise<void> {
  await page.goto(path);
  await expect(page.getByTestId(TEST_IDS.playButton)).toBeVisible();
}

export async function loadTone(
  page: Page,
  frequency: number,
  seconds?: number,
  amplitude?: number,
): Promise<string> {
  const name = `tone-${frequency}.wav`;
  await page.getByTestId(TEST_IDS.fileInput).setInputFiles({
    name,
    mimeType: 'audio/wav',
    buffer: sineWav(frequency, seconds, amplitude),
  });
  await expect(page.getByTestId(TEST_IDS.trackName)).toContainText(`tone-${frequency}`);
  return name;
}

/** Starts playback, unless the player already started it by itself. */
export async function play(page: Page): Promise<void> {
  const button = page.getByTestId(TEST_IDS.playButton);
  await expect(button).toBeEnabled();
  if ((await button.getAttribute('data-playing')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('data-playing', 'true');
}

export async function seconds(page: Page): Promise<number> {
  return Number(await page.getByTestId(TEST_IDS.seekSlider).inputValue());
}

export function band(page: Page, index: number): Locator {
  return page.getByTestId(TEST_IDS.bandSlider(index));
}

export async function curve(page: Page): Promise<string> {
  return (await page.getByTestId(TEST_IDS.eqCurve).getAttribute('d')) ?? '';
}

export async function peakDb(page: Page): Promise<number> {
  return Number(await page.getByTestId(TEST_IDS.peakGain).getAttribute('data-db'));
}

/** Clicks the trigger and returns the text of the file it downloads. */
export async function download(
  page: Page,
  testId: string,
): Promise<{ name: string; text: string }> {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId(testId).click(),
  ]);
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
}
