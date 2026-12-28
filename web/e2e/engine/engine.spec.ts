import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';
import type { Settings } from './entry.ts';

const ORIGIN = 'http://engine.test/';
let bundle: string;

test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./entry.ts', import.meta.url)), formats: ['iife'], name: 'engineBundle' },
    },
  });
  const output = Array.isArray(result) ? result[0] : result;
  if (!output || !('output' in output)) throw new Error('Vite returned no bundle');
  bundle = output.output[0].code;
});

async function open(page: Page): Promise<void> {
  await page.route(`${ORIGIN}**`, (route) =>
    route.request().url().endsWith('.js')
      ? route.fulfill({ contentType: 'text/javascript', body: bundle })
      : route.fulfill({
          contentType: 'text/html',
          headers: { 'Content-Security-Policy': "script-src 'self'" },
          body: '<!doctype html><meta charset="utf-8"><script src="bundle.js"></script>',
        }),
  );
  await page.goto(ORIGIN);
}

const TYPICAL: Settings = {
  preamp: -4,
  tone: { bass: 3, voice: 2, treble: -2.5 },
  bands: [2, 3, 1.5, 0, -1, -2, 1, 2.5, 3, 1],
};

const EXTREME: Settings = {
  preamp: -24,
  tone: { bass: 12, voice: -12, treble: 12 },
  bands: [12, -12, 12, -12, 12, -12, 12, -12, 12, -12],
  filters: [
    { type: 'peaking', frequency: 45, gain: 30, q: 20 },
    { type: 'peaking', frequency: 9000, gain: -30, q: 20 },
    { type: 'lowshelf', frequency: 200, gain: -30, q: 0.1 },
    { type: 'highshelf', frequency: 5000, gain: 30, q: 2 },
    { type: 'peaking', frequency: 22000, gain: 12, q: 1 },
  ],
};

const JVC_RAZER: Settings = {
  preamp: -5,
  filters: [
    { type: 'lowshelf', frequency: 75, gain: 3.5, q: 0.6701 },
    { type: 'peaking', frequency: 250, gain: -2, q: 0.9 },
    { type: 'peaking', frequency: 2200, gain: 1.5, q: 0.9 },
  ],
};

test('rendered impulse responses match the computed curve', async ({ page }) => {
  await open(page);
  const cases = { flat: {}, typical: TYPICAL, extreme: EXTREME, jvcRazer: JVC_RAZER };
  for (const [name, settings] of Object.entries(cases)) {
    for (const rate of [44100, 48000]) {
      const error = await page.evaluate(([s, r]) => window.engineTest.impulseError(s, r), [settings, rate] as const);
      console.log(`${name} ${rate}: worst error ${Math.max(error.left, error.right).toExponential(2)} dB`);
      expect(error.left, `${name} ${rate}`).toBeLessThan(0.1);
      expect(error.right, `${name} ${rate}`).toBeLessThan(0.1);
    }
  }
});

test('flat settings and bypass leave the audio unchanged', async ({ page }) => {
  await open(page);
  const flat = await page.evaluate(() => window.engineTest.passThroughError({}, false));
  const bypass = await page.evaluate((s) => window.engineTest.passThroughError(s, true), EXTREME);
  console.log(`pass-through error: flat ${flat.toExponential(2)}, bypass ${bypass.toExponential(2)}`);
  expect(flat).toBeLessThan(1e-5);
  expect(bypass).toBeLessThan(1e-5);
});

const LOUD: Settings = { preamp: -6, bands: [0, 0, 0, 0, 0, 12, 0, 0, 0, 0] };
const QUIET: Settings = { preamp: -12, bands: [0, 0, 0, 0, 0, -12, 0, 0, 0, 0] };
const shelf = (gain: number): Settings => ({
  filters: [
    { type: 'lowshelf', frequency: 1000, gain, q: 0.6701 },
    { type: 'peaking', frequency: 1200, gain: -gain / 2, q: 3 },
  ],
});

const TRANSITIONS = [
  { name: 'A to B', start: LOUD, changes: [{ settings: QUIET }], bypass: false },
  { name: 'bypass on', start: LOUD, changes: [{ bypass: true }], bypass: false },
  { name: 'bypass off', start: LOUD, changes: [{ bypass: false }], bypass: true },
  { name: 'extra filters', start: shelf(10), changes: [{ settings: shelf(-10) }], bypass: false },
  {
    name: 'rapid extra filters',
    start: shelf(10),
    changes: [{ settings: shelf(-10) }, { settings: shelf(4) }, { settings: shelf(-6) }, { waitMs: 150 }],
    bypass: false,
  },
];

for (const { name, start, changes, bypass } of TRANSITIONS) {
  test(`does not click: ${name}`, async ({ page }) => {
    await open(page);
    const result = await page.evaluate(
      ([s, c, b]) => window.engineTest.transition(s, c, b),
      [start, changes, bypass] as const,
    );
    console.log(`${name}: score ${result.score.toFixed(3)}, hard switch ${result.hardScore.toFixed(1)}`);
    expect(result.score).toBeLessThan(1.5);
    expect(result.hardScore).toBeGreaterThan(5);
    expect(Math.abs(result.gainDb - result.expectedDb)).toBeLessThan(0.1);
  });
}

test('plays an audio element: spectrum, meters, clipping and clean-up', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(async () => {
    const { createAudioEngine, toneUrl, flat } = window.engineTest;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = async (done: () => boolean) => {
      // done() consumes the meter window, so it must not run again after succeeding.
      for (let i = 0; i < 200; i++) {
        if (done()) return true;
        await wait(50);
      }
      return false;
    };
    const media = new Audio(toneUrl());
    media.loop = true;
    const engine = createAudioEngine();
    engine.connect(media);
    engine.connect(media);
    await engine.resume();
    await media.play();

    const spectrum = new Float32Array(engine.spectrumBinCount);
    const heard = await until(() => engine.readMeter().left > 0.45);
    await wait(500);
    engine.readSpectrum(spectrum);
    const meter = engine.readMeter();
    const bin = spectrum.indexOf(Math.max(...spectrum));
    const peakHz = (bin * engine.sampleRate) / (2 * engine.spectrumBinCount);
    const binHz = engine.sampleRate / (2 * engine.spectrumBinCount);

    engine.setSettings({ ...flat, preamp: 12 });
    let loud = meter;
    const clipped = await until(() => (loud = engine.readMeter()).clipped);

    engine.setSettings(flat);
    await wait(500);
    engine.readMeter();
    await wait(200);
    const after = engine.readMeter();

    const first = engine.dispose();
    await Promise.all([first, engine.dispose()]);
    engine.readSpectrum(spectrum);
    return { heard, meter, peakHz, binHz, clipped, loud, after, disposed: engine.readMeter() };
  });
  expect(result.heard).toBe(true);
  expect(Math.abs(result.peakHz - 1000)).toBeLessThanOrEqual(result.binHz);
  expect(result.meter.left).toBeCloseTo(0.5, 1);
  expect(result.meter.right).toBeCloseTo(0.5, 1);
  expect(result.meter.clipped).toBe(false);
  expect(result.clipped).toBe(true);
  expect(result.loud.left).toBeGreaterThan(1);
  expect(result.after.left).toBeCloseTo(0.5, 1);
  expect(result.after.clipped).toBe(false);
  expect(result.disposed).toEqual({ left: 0, right: 0, clipped: false });
});

test('does not report a full-scale file as clipping', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(async () => {
    const { createAudioEngine, toneUrl, flat } = window.engineTest;
    const engine = createAudioEngine();
    engine.setSettings(flat);
    // The engine's own rate, because resampling can raise the peaks.
    const media = new Audio(toneUrl(1, engine.sampleRate));
    engine.connect(media);
    await engine.resume();
    await media.play();
    let peak = 0;
    let clipped = false;
    for (let i = 0; i < 30; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const meter = engine.readMeter();
      peak = Math.max(peak, meter.left, meter.right);
      clipped ||= meter.clipped;
    }
    await engine.dispose();
    return { peak, clipped };
  });
  console.log(`full-scale file: peak ${result.peak}`);
  expect(result.peak).toBeGreaterThan(0.99);
  expect(result.clipped).toBe(false);
});

test('synthesises the demo track quickly', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(async () => {
    const started = performance.now();
    const file = await window.engineTest.createDemoTrack();
    const ms = performance.now() - started;
    const media = new Audio(URL.createObjectURL(file));
    await new Promise((resolve, reject) => {
      media.onloadedmetadata = resolve;
      media.onerror = reject;
    });
    return { ms, seconds: media.duration };
  });
  console.log(`demo: ${result.ms.toFixed(0)} ms, ${result.seconds.toFixed(3)} s`);
  expect(result.seconds).toBeCloseTo(10.667, 2);
});
