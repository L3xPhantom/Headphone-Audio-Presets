import { describe, expect, it } from 'vitest';
import { FLAT_SETTINGS, type EqSettings, type ParametricFilter } from '../contracts.ts';
import {
  filterResponseDb,
  isAudioSupported,
  logFrequencies,
  peakGainDb,
  settingsToFilters,
  suggestedPreamp,
  totalResponseDb,
} from './index.ts';

/**
 * Independent reference: the analog prototypes of the RBJ cookbook, evaluated at the
 * bilinear-transform frequency. No digital biquad coefficients are involved.
 */
function reference(f: ParametricFilter, hz: number, rate = 48000): number {
  const A = 10 ** (f.gain / 40);
  const w = Math.tan((Math.PI * hz) / rate) / Math.tan((Math.PI * f.frequency) / rate);
  const power = (s2: number, s1: number, s0: number) => (s0 - s2 * w * w) ** 2 + (s1 * w) ** 2;
  const r = Math.sqrt(A) / f.q;
  const ratio =
    f.type === 'peaking'
      ? power(1, A / f.q, 1) / power(1, 1 / (A * f.q), 1)
      : f.type === 'lowshelf'
        ? (A * A * power(1, r, A)) / power(A, r, 1)
        : (A * A * power(A, r, 1)) / power(1, r, A);
  return 10 * Math.log10(ratio);
}

const at = (f: ParametricFilter, hz: number, rate?: number) => filterResponseDb(f, [hz], rate)[0]!;
const settings = (change: Partial<EqSettings>): EqSettings => ({ ...FLAT_SETTINGS, ...change });

const JVC: ParametricFilter[] = [
  { type: 'lowshelf', frequency: 75, gain: 3.5, q: 0.6701 },
  { type: 'peaking', frequency: 250, gain: -2, q: 0.9 },
  { type: 'peaking', frequency: 2200, gain: 1.5, q: 0.9 },
];

describe('filterResponseDb', () => {
  it('gives a peaking filter its gain at the centre', () => {
    for (const q of [0.1, 1.41, 20]) {
      expect(at({ type: 'peaking', frequency: 1000, gain: 7.5, q }, 1000)).toBeCloseTo(7.5, 9);
    }
  });

  it('gives a shelf half its gain at the centre and all of it far inside', () => {
    const low: ParametricFilter = { type: 'lowshelf', frequency: 500, gain: 8, q: Math.SQRT1_2 };
    const high: ParametricFilter = { ...low, type: 'highshelf', frequency: 2000 };
    expect(at(low, 500)).toBeCloseTo(4, 9);
    expect(at(high, 2000)).toBeCloseTo(4, 9);
    expect(at(low, 1)).toBeCloseTo(8, 5);
    expect(at(high, 23999)).toBeCloseTo(8, 5);
    expect(at(low, 20000)).toBeCloseTo(0, 3);
  });

  it('mirrors boost and cut', () => {
    for (const type of ['peaking', 'lowshelf', 'highshelf'] as const) {
      const freqs = logFrequencies(50);
      const boost = filterResponseDb({ type, frequency: 800, gain: 9, q: 1.2 }, freqs);
      const cut = filterResponseDb({ type, frequency: 800, gain: -9, q: 1.2 }, freqs);
      boost.forEach((db, i) => expect(db + cut[i]!).toBeCloseTo(0, 8));
    }
  });

  it('matches the analog prototypes, including extreme settings', () => {
    for (const type of ['peaking', 'lowshelf', 'highshelf'] as const) {
      for (const frequency of [10, 75, 1000, 16000]) {
        for (const q of [0.1, 0.6701, 20]) {
          for (const gain of [-30, 3.5, 30]) {
            for (const rate of [44100, 96000]) {
              const f = { type, frequency, gain, q };
              for (const hz of [20, frequency, 997, 19000]) {
                expect(Math.abs(at(f, hz, rate) - reference(f, hz, rate))).toBeLessThan(1e-4);
              }
            }
          }
        }
      }
    }
  });

  it('degenerates at and above Nyquist like BiquadFilterNode', () => {
    for (const frequency of [11025, 16000]) {
      const base = { frequency, gain: 6, q: 1 };
      for (const hz of [100, 5000, 11000]) {
        expect(at({ ...base, type: 'peaking' }, hz, 22050)).toBeCloseTo(0, 12);
        expect(at({ ...base, type: 'highshelf' }, hz, 22050)).toBeCloseTo(0, 12);
        expect(at({ ...base, type: 'lowshelf' }, hz, 22050)).toBeCloseTo(6, 12);
      }
    }
  });
});

describe('settings', () => {
  it('lists tone, bands and extra filters in order, without zero gains', () => {
    const extra: ParametricFilter = { type: 'peaking', frequency: 300, gain: -1, q: 3 };
    const list = settingsToFilters(
      settings({
        tone: { bass: 2, voice: 0, treble: -1 },
        bands: [0, 0, 3, 0, 0, 0, 0, 0, 0, 0],
        filters: [extra, { ...extra, gain: 0 }],
      }),
    );
    expect(list.map((f) => [f.type, f.frequency, f.gain])).toEqual([
      ['lowshelf', 105, 2],
      ['highshelf', 6500, -1],
      ['peaking', 125, 3],
      ['peaking', 300, -1],
    ]);
    expect(settingsToFilters(FLAT_SETTINGS)).toEqual([]);
  });

  it('sums a cascade in dB and includes the preamp (JVC / Razer curve)', () => {
    const freqs = logFrequencies(200);
    for (const rate of [44100, 48000]) {
      const total = totalResponseDb(settings({ preamp: -5, filters: JVC }), freqs, rate);
      freqs.forEach((hz, i) => {
        const expected = JVC.reduce((db, f) => db + reference(f, hz, rate), -5);
        expect(total[i]).toBeCloseTo(expected, 8);
      });
    }
  });

  it('spaces frequencies logarithmically', () => {
    const f = logFrequencies(4, 20, 20000);
    [20, 200, 2000, 20000].forEach((hz, i) => expect(f[i]).toBeCloseTo(hz, 8));
    expect(logFrequencies(2)[1]).toBe(20000);
  });
});

/** Brute force, far denser than the implementation's grid. */
function densePeak(filters: ParametricFilter[]): number {
  let peak = -Infinity;
  for (let i = 0; i <= 400000; i++) {
    const hz = 20 * 1000 ** (i / 400000);
    peak = Math.max(peak, filters.reduce((db, f) => db + reference(f, hz), 0));
  }
  return peak;
}

describe('peakGainDb and suggestedPreamp', () => {
  it('does not miss narrow peaks', () => {
    for (const frequency of [23.7, 1234.5, 17777]) {
      const s = settings({ preamp: -3, filters: [{ type: 'peaking', frequency, gain: 30, q: 20 }] });
      expect(peakGainDb(s)).toBeCloseTo(27, 4);
    }
  });

  it('finds a peak that lies away from every filter frequency', () => {
    const filters: ParametricFilter[] = [
      { type: 'peaking', frequency: 1000, gain: 12, q: 20 },
      { type: 'peaking', frequency: 1010, gain: -12, q: 20 },
      { type: 'highshelf', frequency: 3000, gain: -2, q: 4 },
    ];
    expect(peakGainDb(settings({ filters }))).toBeCloseTo(densePeak(filters), 3);
  });

  it('matches a brute-force search on the JVC curve', () => {
    expect(peakGainDb(settings({ filters: JVC }))).toBeCloseTo(densePeak(JVC), 4);
  });

  const boost = (gain: number) => settings({ filters: [{ type: 'peaking', frequency: 1000, gain, q: 1 }] });

  it('rounds down to half a decibel', () => {
    expect(suggestedPreamp(boost(6))).toBe(-6);
    expect(suggestedPreamp(boost(6.1))).toBe(-6.5);
    expect(suggestedPreamp(boost(0.2))).toBe(-0.5);
    expect(suggestedPreamp({ ...boost(6), preamp: -20 })).toBe(-6);
  });

  it('stays within the preamp limits and is never positive', () => {
    expect(suggestedPreamp(boost(30))).toBe(-24);
    expect(Object.is(suggestedPreamp(FLAT_SETTINGS), 0)).toBe(true);
    expect(Object.is(suggestedPreamp(boost(-6)), 0)).toBe(true);
  });
});

describe('isAudioSupported', () => {
  it('is false where there is no AudioContext', () => {
    expect(isAudioSupported()).toBe(false);
  });
});
