import { describe, expect, it } from 'vitest';
import installerSource from '../../../PresetSetup.cs?raw';
import { FLAT_SETTINGS, type ParametricFilter } from '../contracts.ts';
import { filterResponseDb } from '../dsp/index.ts';
import { BUILT_IN_PRESETS, importAutoEq, settingsEqual } from './index.ts';

function load(text: string) {
  const result = importAutoEq(text);
  if (!result.ok) throw new Error(result.error);
  return result;
}
const only = (line: string): ParametricFilter => {
  const { filters } = load(line).value.settings;
  expect(filters).toHaveLength(1);
  return filters[0]!;
};

describe('AutoEQ and Equalizer APO import', () => {
  it('reads ParametricEQ.txt', () => {
    const result = importAutoEq(
      '\uFEFFPreamp: -6.2 dB\r\nFilter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.70\r\nFilter 2: ON PK Fc 2349 Hz Gain -2.5 dB Q 1.50\r\n',
      'HD 1',
    );
    expect(result).toEqual({
      ok: true,
      warnings: [],
      value: {
        name: 'HD 1',
        settings: {
          ...FLAT_SETTINGS,
          preamp: -6.2,
          filters: [
            { type: 'lowshelf', frequency: 105, gain: 5.5, q: 0.7 },
            { type: 'peaking', frequency: 2349, gain: -2.5, q: 1.5 },
          ],
        },
      },
    });
  });

  it("reads the installer's own config as the JVC settings", () => {
    const source = installerSource;
    const literal = /"(Stage: post-mix(?:[^"\\]|\\.)*)"/.exec(source)?.[1];
    const config = literal!.replace(/\\r/g, '\r').replace(/\\n/g, '\n');
    const jvc = BUILT_IN_PRESETS.find((p) => p.id === 'jvc-ha-rx330')!.settings;
    const result = load(config);
    expect(result.warnings).toEqual([]);
    expect(settingsEqual(result.value.settings, jvc)).toBe(true);
  });

  it('reads REW style text, decimal commas and thousands', () => {
    const { value, warnings } = load(
      [
        'Filter Settings file',
        'Notes: x',
        'Preamp: -1,5 dB',
        'Preamp: -2 dB',
        'Device: all',
        'Include: other.txt',
        '# Filter: ON PK Fc 1 Hz Gain 9 dB Q 1',
        'Filter  1: ON  PK       Fc   1.000 Hz   Gain   -3,0 dB  Q  2,00',
        'Filter  2: ON  Modal    Fc   2\u00A0500 Hz   Gain   2 dB  Q  1',
        'Filter  3: OFF PK       Fc   100 Hz   Gain   5 dB  Q  1',
        'Filter  4: ON  None',
      ].join('\r'),
    );
    expect(warnings).toEqual([]);
    expect(value.name).toBe('AutoEQ');
    expect(value.settings.preamp).toBe(-3.5);
    expect(value.settings.filters).toEqual([
      { type: 'peaking', frequency: 1000, gain: -3, q: 2 },
      { type: 'peaking', frequency: 2500, gain: 2, q: 1 },
    ]);
  });

  it('turns a bandwidth into Q', () => {
    const w = (2 * Math.PI * 1234) / 48000;
    const q = 1 / (2 * Math.sinh((((Math.LN2 / 2) * 1) * w) / Math.sin(w)));
    expect(only('Filter: ON PEQ Fc 1234 Hz Gain 3 dB BW Oct 1').q).toBeCloseTo(q, 4);
  });

  const amplitude = (gain: number) => 10 ** (gain / 40);
  const qOfSlope = (s: number, gain: number) =>
    1 / Math.sqrt((amplitude(gain) + 1 / amplitude(gain)) * (1 / s - 1) + 2);
  const slopeOfQ = (q: number, gain: number) =>
    1 / ((1 / q ** 2 - 2) / (amplitude(gain) + 1 / amplitude(gain)) + 1);

  it.each(['LS', 'LSC', 'HS', 'HSC'])('gives a bare %s slope 0.9 at its centre', (type) => {
    const filter = only(`Filter: ON ${type} Fc 500 Hz Gain -6 dB`);
    expect(filter.frequency).toBe(500);
    expect(filter.q).toBeCloseTo(qOfSlope(0.9, -6), 4);
  });

  it.each([
    ['LSC', 'lowshelf'],
    ['HSC', 'highshelf'],
  ])('keeps the centre and Q of %s and ignores BW', (type, expected) => {
    expect(only(`Filter: ON ${type} Fc 500 Hz Gain 6 dB Q 0.5 BW Oct 3`)).toEqual({
      type: expected,
      frequency: 500,
      gain: 6,
      q: 0.5,
    });
    const sloped = only(`Filter: ON ${type} 6 dB Fc 500 Hz Gain 6 dB`);
    expect(sloped.frequency).toBe(500);
    expect(sloped.q).toBeCloseTo(qOfSlope(0.5, 6), 4);
  });

  it.each([
    ['LS', 1, 9, 'Q 0.6', slopeOfQ(0.6, 9)],
    ['HS', -1, -9, 'Q 0.6', slopeOfQ(0.6, -9)],
    ['LS 6 dB', 1, -9, '', 0.5],
    ['HS 12 dB', -1, 9, '', 1],
  ])('moves the corner of %s to the centre', (type, direction, gain, q, slope) => {
    const [name = '', ...slopeText] = type.split(' ');
    const filter = only(
      `Filter: ON ${name} ${slopeText.join(' ')} Fc 1000 Hz Gain ${gain} dB ${q}`.replace(/ +/g, ' '),
    );
    const centre = 1000 * 10 ** ((direction * Math.abs(gain)) / 80 / slope);
    expect(filter.frequency).toBeCloseTo(centre, 2);
    expect(filter.q).toBeCloseTo(qOfSlope(slope, gain), 4);
    // A shelf has half its gain at the centre.
    expect(filterResponseDb(filter, [centre], 48000)[0]).toBeCloseTo(gain / 2, 2);
  });

  it('skips what it cannot represent', () => {
    const lines = [
      'LP Fc 100 Hz',
      'HPQ Fc 100 Hz Q 1',
      'NO Fc 100 Hz',
      'AP Fc 100 Hz Q 1',
      'PK Fc 100 Hz Gain 3 dB',
      'PK Fc 100 Hz Gain 3 dB Q 0',
      'PK Gain 3 dB Q 1',
      'PK Fc 1e999 Hz Gain 3 dB Q 1',
      '__proto__ Fc 100 Hz',
    ].map((l) => `Filter: ON ${l}`);
    const good = 'Filter: ON PK Fc 200 Hz Gain 1 dB Q 1';
    for (const line of lines.slice(0, -1)) {
      expect(load(`${line}\n${good}`).warnings, line).toEqual(['filters-skipped']);
    }
    expect(importAutoEq(lines.join('\n'))).toEqual({ ok: false, error: 'no-filters' });
  });

  it('skips filters for one ear only', () => {
    const f = (fc: number) => `Filter: ON PK Fc ${fc} Hz Gain 1 dB Q 1`;
    const { value, warnings } = load(
      ['Channel: L', f(100), 'Preamp: -9 dB', 'Channel: R L', f(200), 'Channel: all', f(300)].join('\n'),
    );
    expect(value.settings.filters.map((x) => x.frequency)).toEqual([200, 300]);
    expect(value.settings.preamp).toBe(0);
    expect(warnings).toEqual(['filters-skipped']);
  });

  it('clamps values and limits the number of filters', () => {
    const many = Array.from(
      { length: 40 },
      (_, i) => `Filter: ON PK Fc ${100 + i} Hz Gain 99 dB Q 100`,
    );
    const { value, warnings } = load(['Preamp: -100 dB', ...many].join('\n'));
    expect(value.settings.filters).toHaveLength(32);
    expect(value.settings.filters[0]).toMatchObject({ gain: 30, q: 20 });
    expect(value.settings.preamp).toBe(-24);
    expect(warnings.sort()).toEqual(['too-many-filters', 'values-clamped']);
  });

  it.each([
    ['empty', ' \r\n'],
    ['too-large', '#'.repeat(300_000)],
    ['no-filters', 'hello\nInclude: a.txt'],
    ['graphic-eq-unsupported', 'Preamp: -3 dB\nGraphicEQ: 20 -1; 21 -1'],
  ])('reports %s', (error, text) => {
    expect(importAutoEq(text)).toEqual({ ok: false, error });
  });

  it('cleans the name', () => {
    const result = importAutoEq('Preamp: -3 dB', 'a\nInclude: b');
    expect(result.ok && result.value.name).toBe('a Include: b');
  });
});
