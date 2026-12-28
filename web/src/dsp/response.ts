import {
  BAND_FREQUENCIES,
  BAND_Q,
  LIMITS,
  TONE_FILTERS,
  type EqSettings,
  type ParametricFilter,
  type ToneKey,
} from '../contracts.ts';
import { biquadCoefficients, magnitudeDb, type Biquad } from './biquad.ts';

export const DEFAULT_SAMPLE_RATE = 48000;
const TONE_KEYS = Object.keys(TONE_FILTERS) as ToneKey[];
const MIN_HZ = 20;
const MAX_HZ = 20000;

/** The always-present tone and band filters, in signal order, zero gains included. */
export function fixedFilters(s: EqSettings): ParametricFilter[] {
  return [
    ...TONE_KEYS.map((key) => ({ ...TONE_FILTERS[key], gain: s.tone[key] })),
    ...BAND_FREQUENCIES.map((frequency, i) => ({
      type: 'peaking' as const,
      frequency,
      gain: s.bands[i] ?? 0,
      q: BAND_Q,
    })),
  ];
}

export function settingsToFilters(s: EqSettings): ParametricFilter[] {
  return [...fixedFilters(s), ...s.filters.map((f) => ({ ...f }))].filter((f) => f.gain !== 0);
}

export function logFrequencies(count: number, min = MIN_HZ, max = MAX_HZ): Float64Array {
  const out = new Float64Array(count);
  const ratio = Math.log(max / min);
  for (let i = 0; i < count; i++) {
    out[i] = count === 1 ? min : min * Math.exp((ratio * i) / (count - 1));
  }
  if (count > 1) out[count - 1] = max;
  return out;
}

export function filterResponseDb(
  f: ParametricFilter,
  freqs: ArrayLike<number>,
  sampleRate = DEFAULT_SAMPLE_RATE,
): Float64Array {
  const biquad = biquadCoefficients(f, sampleRate);
  return Float64Array.from(freqs, (hz) => magnitudeDb(biquad, hz, sampleRate));
}

function cascadeDb(chain: readonly Biquad[], hz: number, sampleRate: number): number {
  let db = 0;
  for (const biquad of chain) db += magnitudeDb(biquad, hz, sampleRate);
  return db;
}

export function totalResponseDb(
  s: EqSettings,
  freqs: ArrayLike<number>,
  sampleRate = DEFAULT_SAMPLE_RATE,
): Float64Array {
  const chain = settingsToFilters(s).map((f) => biquadCoefficients(f, sampleRate));
  return Float64Array.from(freqs, (hz) => s.preamp + cascadeDb(chain, hz, sampleRate));
}

/** Golden-section search for a maximum between two grid points. */
function refine(evaluate: (hz: number) => number, low: number, high: number): number {
  const ratio = (Math.sqrt(5) - 1) / 2;
  let a = low;
  let b = high;
  for (let i = 0; i < 24; i++) {
    const c = b - (b - a) * ratio;
    const d = a + (b - a) * ratio;
    if (evaluate(c) > evaluate(d)) b = d;
    else a = c;
  }
  return evaluate((a + b) / 2);
}

export function peakGainDb(s: EqSettings, sampleRate = DEFAULT_SAMPLE_RATE): number {
  const filters = settingsToFilters(s);
  const chain = filters.map((f) => biquadCoefficients(f, sampleRate));
  const evaluate = (hz: number) => cascadeDb(chain, hz, sampleRate);
  const max = Math.min(MAX_HZ, sampleRate / 2);

  // A log grid alone can step over a high-Q peak, so the filter frequencies are added to it.
  const grid = Array.from(logFrequencies(1024, MIN_HZ, max));
  for (const f of filters) if (f.frequency > MIN_HZ && f.frequency < max) grid.push(f.frequency);
  grid.sort((x, y) => x - y);
  const values = grid.map(evaluate);

  let peak = -Infinity;
  values.forEach((value, i) => {
    peak = Math.max(peak, value);
    const before = values[i - 1];
    const after = values[i + 1];
    if (before !== undefined && after !== undefined && value > before && value >= after) {
      peak = Math.max(peak, refine(evaluate, grid[i - 1]!, grid[i + 1]!));
    }
  });
  return s.preamp + peak;
}

export function suggestedPreamp(s: EqSettings, sampleRate = DEFAULT_SAMPLE_RATE): number {
  const peak = peakGainDb({ ...s, preamp: 0 }, sampleRate);
  const { step, min } = LIMITS.preamp;
  // The tolerance keeps rounding noise (6.0000000001 dB) from costing a whole step.
  const preamp = Math.floor((-peak + 1e-6) / step) * step;
  return preamp < 0 ? Math.max(min, preamp) : 0;
}
