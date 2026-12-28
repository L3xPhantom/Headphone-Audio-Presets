import { describe, expect, it } from 'vitest';
import { FLAT_SETTINGS, LIMITS } from '../contracts.ts';
import { peakGainDb } from '../dsp/index.ts';
import { BUILT_IN_PRESETS, normalizeSettings, settingsEqual, toFileName } from './index.ts';
import { sanitizeName } from './names.ts';

describe('built-in presets', () => {
  const byId = (id: string) => BUILT_IN_PRESETS.find((p) => p.id === id)!.settings;

  it('are valid and do not clip', () => {
    for (const preset of BUILT_IN_PRESETS) {
      const result = normalizeSettings(preset.settings);
      expect(result?.clamped, preset.id).toBe(false);
      expect(settingsEqual(result!.settings, preset.settings), preset.id).toBe(true);
      expect(peakGainDb(preset.settings), preset.id).toBeLessThanOrEqual(0);
    }
  });

  it('use slider steps', () => {
    for (const { id, settings } of BUILT_IN_PRESETS) {
      const values = [settings.preamp, ...Object.values(settings.tone), ...settings.bands];
      expect(values.every((v) => Number.isInteger(v * 2)), id).toBe(true);
    }
  });

  it('reproduce the installer for both headphones', () => {
    const jvc = byId('jvc-ha-rx330');
    expect(byId('razer-series')).toEqual(jvc);
    expect(jvc.preamp).toBe(-5);
    expect(jvc.bands).toEqual(FLAT_SETTINGS.bands);
    expect(jvc.tone).toEqual(FLAT_SETTINGS.tone);
    const a = 10 ** (3.5 / 40);
    const q = 1 / Math.sqrt((a + 1 / a) * (1 / 0.9 - 1) + 2);
    expect(q).toBeCloseTo(0.6701, 4);
    expect(jvc.filters).toEqual([
      { type: 'lowshelf', frequency: 75, gain: 3.5, q: Number(q.toFixed(4)) },
      { type: 'peaking', frequency: 250, gain: -2, q: 0.9 },
      { type: 'peaking', frequency: 2200, gain: 1.5, q: 0.9 },
    ]);
  });
});

describe('normalizeSettings', () => {
  const filter = { type: 'peaking', frequency: 100, gain: 1, q: 1 };

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'x'],
    ['NaN', { ...FLAT_SETTINGS, preamp: NaN }],
    ['Infinity', { ...FLAT_SETTINGS, preamp: Infinity }],
    ['a numeric string', { ...FLAT_SETTINGS, preamp: '1' }],
    ['nine bands', { ...FLAT_SETTINGS, bands: Array(9).fill(0) }],
    ['a huge band array', { ...FLAT_SETTINGS, bands: Array(100_000).fill(0) }],
    ['too many filters', { ...FLAT_SETTINGS, filters: Array(LIMITS.maxFilters + 1).fill(filter) }],
    ['an unknown filter type', { ...FLAT_SETTINGS, filters: [{ ...filter, type: '__proto__' }] }],
    ['a missing tone', { preamp: 0, bands: FLAT_SETTINGS.bands }],
  ])('rejects %s', (_, input) => {
    expect(normalizeSettings(input)).toBeNull();
  });

  it('clamps, rounds and keeps off-step values', () => {
    const result = normalizeSettings({
      ...FLAT_SETTINGS,
      preamp: -6.2,
      bands: [99, 1.234, 0, 0, 0, 0, 0, 0, 0, 0],
      filters: [{ ...filter, frequency: 5, q: 0.123456 }],
    })!;
    expect(result.clamped).toBe(true);
    expect(result.settings.preamp).toBe(-6.2);
    expect(result.settings.bands.slice(0, 2)).toEqual([12, 1.23]);
    expect(result.settings.filters[0]).toMatchObject({ frequency: 10, q: 0.1235 });
  });

  it('does not copy unknown or prototype keys', () => {
    const input = JSON.parse(
      `{"__proto__":{"polluted":1},"extra":1,${JSON.stringify(FLAT_SETTINGS).slice(1)}`,
    );
    const { settings } = normalizeSettings(input)!;
    expect(Object.keys(settings).sort()).toEqual(['bands', 'filters', 'preamp', 'tone']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('names', () => {
  it('cannot add lines and hold no direction overrides', () => {
    expect(sanitizeName(' a\r\nInclude: x\u2028b\u202Ec\u0000 ')).toBe('a Include: x bc');
  });

  it('are cut by code points', () => {
    const name = sanitizeName('🎧'.repeat(100));
    expect([...name]).toHaveLength(60);
    expect(name).not.toMatch(/\p{Cs}/u);
    expect(sanitizeName(42)).toBe('');
  });

  it.each([
    ['CON', '_CON.txt'],
    ['com1.backup', '_com1.backup.txt'],
    ['a/b\\c:d*e?"f<g>h|', 'a-b-c-d-e--f-g-h-.txt'],
    ['name. . ', 'name.txt'],
    ['...', 'preset.txt'],
    ['', 'preset.txt'],
    ['Muzică señal ț', 'Muzică señal ț.txt'],
    ['console', 'console.txt'],
  ])('make a file name from %j', (name, expected) => {
    expect(toFileName(name, 'txt')).toBe(expected);
  });
});
