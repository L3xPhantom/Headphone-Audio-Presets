import { describe, expect, it } from 'vitest';
import type { EqSettings } from '../contracts.ts';
import { logFrequencies, totalResponseDb } from '../dsp/index.ts';
import { BUILT_IN_PRESETS, exportEqualizerApo, importAutoEq } from '../presets/index.ts';
import { randomSettings } from '../presets/testSupport.ts';

/*
 * The graph and the exported file must describe the same sound. The file is read here on its own:
 * the filters are computed from their analog prototypes and not with the code in src/dsp.
 */

const SAMPLE_RATE = 48000;
const FREQUENCIES = logFrequencies(200);

/** |c2·s² + c1·s + c0|² at s = jx. */
const power = (c2: number, c1: number, c0: number, x: number) => (c0 - c2 * x * x) ** 2 + (c1 * x) ** 2;

function filterDb(type: string, centre: number, gain: number, q: number, frequency: number): number {
  const a = 10 ** (gain / 40);
  const k = Math.sqrt(a) / q;
  // Bilinear transform, matched at the centre frequency.
  const x = Math.tan((Math.PI * frequency) / SAMPLE_RATE) / Math.tan((Math.PI * centre) / SAMPLE_RATE);
  if (type === 'PK') return 10 * Math.log10(power(1, a / q, 1, x) / power(1, 1 / (a * q), 1, x));
  if (type === 'LSC') return 10 * Math.log10((a * a * power(1, k, a, x)) / power(a, k, 1, x));
  return 10 * Math.log10((a * a * power(a, k, 1, x)) / power(1, k, a, x));
}

function responseOfFile(text: string): number[] {
  const total = new Array<number>(FREQUENCIES.length).fill(0);
  for (const line of text.split(/\r?\n/)) {
    if (line === '' || line.startsWith('#')) continue;
    const preamp = /^Preamp: (-?[\d.]+) dB$/.exec(line);
    const filter = /^Filter \d+: ON (PK|LSC|HSC) Fc ([\d.]+) Hz Gain (-?[\d.]+) dB Q ([\d.]+)$/.exec(line);
    if (!preamp && !filter) throw new Error(`Unexpected line: ${line}`);
    FREQUENCIES.forEach((frequency, i) => {
      total[i]! += preamp
        ? Number(preamp[1])
        : filterDb(filter![1]!, Number(filter![2]), Number(filter![3]), Number(filter![4]), frequency);
    });
  }
  return total;
}

function largestDifference(settings: EqSettings, text: string): number {
  const shown = totalResponseDb(settings, FREQUENCIES, SAMPLE_RATE);
  return Math.max(...responseOfFile(text).map((db, i) => Math.abs(db - shown[i]!)));
}

describe('Equalizer APO files and the frequency response graph', () => {
  it.each(BUILT_IN_PRESETS.map((preset) => [preset.id, preset] as const))('agree for %s', (_, preset) => {
    const text = exportEqualizerApo({ name: preset.id, settings: preset.settings });
    expect(largestDifference(preset.settings, text)).toBeLessThan(0.01);
  });

  it('agree for random settings with every kind of filter', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const settings = randomSettings(seed);
      const text = exportEqualizerApo({ name: `Random ${seed}`, settings });
      expect(largestDifference(settings, text), `seed ${seed}`).toBeLessThan(0.01);
    }
  });

  it('agree for an imported AutoEQ text', () => {
    const text = [
      'Preamp: -6.2 dB',
      'Filter 1: ON LSC Fc 105 Hz Gain 5.6 dB Q 0.70',
      'Filter 2: ON PK Fc 184 Hz Gain -3.3 dB Q 0.55',
      'Filter 3: ON PK Fc 2417 Hz Gain 4.1 dB Q 1.87',
      'Filter 4: ON PK Fc 5890 Hz Gain -4.7 dB Q 4.92',
      'Filter 5: ON HSC Fc 10000 Hz Gain -2.4 dB Q 0.70',
    ].join('\n');
    const result = importAutoEq(text);
    if (!result.ok) throw new Error(`Import failed: ${JSON.stringify(result.error)}`);
    expect(result.warnings).toEqual([]);
    expect(largestDifference(result.value.settings, text)).toBeLessThan(0.01);
  });
});
