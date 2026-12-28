import { describe, expect, it } from 'vitest';
import { FLAT_SETTINGS, type EqSettings } from '../contracts.ts';
import {
  BUILT_IN_PRESETS,
  buildShareUrl,
  decodeShareFragment,
  encodeShareFragment,
  exportEqualizerApo,
  exportJson,
  importAutoEq,
  importJson,
  settingsEqual,
} from './index.ts';
import { normalizeSettings } from './settings.ts';
import { randomSettings } from './testSupport.ts';

const samples: [string, EqSettings][] = [
  ...BUILT_IN_PRESETS.map((p): [string, EqSettings] => [p.id, p.settings]),
  ...Array.from({ length: 300 }, (_, i): [string, EqSettings] => [`seed ${i}`, randomSettings(i)]),
];
const bytesToBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const b64 = (text: string) => bytesToBase64Url(new TextEncoder().encode(text));
const nasty = 'Evil\r\nInclude: secret.txt\n`x`';

describe('round trips', () => {
  it('through JSON', () => {
    const result = importJson(exportJson(samples.map(([name, settings]) => ({ name, settings }))));
    if (!result.ok) throw new Error(result.error);
    expect(result.warnings).toEqual([]);
    result.value.forEach((draft, i) => {
      expect(draft.name).toBe(samples[i]![0]);
      expect(settingsEqual(draft.settings, samples[i]![1]), draft.name).toBe(true);
    });
  });

  it('through a link', () => {
    for (const [name, settings] of samples) {
      const result = decodeShareFragment(encodeShareFragment({ name, settings }));
      if (!result?.ok) throw new Error(name);
      expect(result.value.name).toBe(name);
      expect(settingsEqual(result.value.settings, settings), name).toBe(true);
    }
  });

  it('through Equalizer APO text', () => {
    for (const [name, settings] of samples) {
      const result = importAutoEq(exportEqualizerApo({ name, settings }), name);
      if (!result.ok) throw new Error(`${name}: ${result.error}`);
      expect(result.warnings, name).toEqual([]);
      expect(settingsEqual(result.value.settings, settings), name).toBe(true);
    }
  });
});

describe('Equalizer APO export', () => {
  it('writes only comments, one preamp and filters, with CRLF', () => {
    for (const [, settings] of samples.slice(0, 40)) {
      const text = exportEqualizerApo({ name: nasty, settings });
      const lines = text.split('\r\n');
      expect(lines.pop()).toBe('');
      expect(lines.filter((l) => l.startsWith('Preamp: '))).toHaveLength(1);
      for (const line of lines) {
        expect(line).toMatch(
          /^(#.*|Preamp: -?[\d.]+ dB|Filter \d+: ON (PK|LSC|HSC) Fc [\d.]+ Hz Gain -?[\d.]+ dB Q [\d.]+)$/,
        );
        expect(line).not.toMatch(/Fc \d+\.\d{3} |[\n`]/);
      }
    }
  });
});

describe('importJson errors', () => {
  const file = (presets: unknown, extra = {}) =>
    JSON.stringify({ format: 'soundpreset-studio', version: 1, presets, ...extra });
  const good = { name: 'ok', settings: FLAT_SETTINGS };

  it.each([
    ['empty', '  \n'],
    ['too-large', ' '.repeat(5_000_000)],
    ['invalid-json', '{"a":'],
    ['invalid-json', '['.repeat(1_000_000)],
    ['unknown-format', '{"__proto__":{"format":"soundpreset-studio"}}'],
    ['unknown-format', '[]'],
    ['unsupported-version', file([good], { version: 2 })],
    ['invalid-settings', file([])],
    ['invalid-settings', file('x')],
    ['invalid-settings', file([good]).replace('"preamp":0', '"preamp":1e999')],
  ])('reports %s', (error, text) => {
    expect(importJson(text)).toEqual({ ok: false, error });
  });

  it('warns about skipped and clamped entries', () => {
    const loud = { name: nasty, settings: { ...FLAT_SETTINGS, preamp: 500 } };
    const result = importJson(`\uFEFF${file([good, null, { name: '', settings: FLAT_SETTINGS }, loud])}`);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.map((d) => d.name)).toEqual(['ok', 'Evil Include: secret.txt `x`']);
    expect(result.value[1]!.settings.preamp).toBe(12);
    expect(result.warnings.sort()).toEqual(['presets-skipped', 'values-clamped']);
  });

  it('limits the number of presets', () => {
    const result = importJson(file(Array(1001).fill(good)));
    expect(result.ok && result.value).toHaveLength(1000);
    expect(result.ok && result.warnings).toEqual(['presets-skipped']);
  });
});

describe('share links', () => {
  const link = (payload: unknown) => `#p=${b64(JSON.stringify(payload))}`;
  const bands = FLAT_SETTINGS.bands;

  it('returns null without a preset', () => {
    for (const hash of ['', '#', '#top', '#page=2']) expect(decodeShareFragment(hash)).toBeNull();
  });

  it.each([
    ['nothing', '#p='],
    ['bad characters', '#p=***'],
    ['a truncated payload', encodeShareFragment({ name: 'x', settings: FLAT_SETTINGS }).slice(0, -7)],
    ['invalid UTF-8', `#p=${bytesToBase64Url(new Uint8Array([0x5b, 0x22, 0xff, 0x22, 0x5d]))}`],
    ['an object', link({ __proto__: 1 })],
    ['deep nesting', `#p=${b64('['.repeat(5000))}`],
    ['a huge band array', link([1, 'x', 0, [0, 0, 0], Array(2000).fill(0), []])],
    ['a bad filter', link([1, 'x', 0, [0, 0, 0], bands, [null]])],
    ['a bad filter type', link([1, 'x', 0, [0, 0, 0], bands, [[9, 100, 1, 1]]])],
    ['infinity', `#p=${b64(`[1,"x",1e999,[0,0,0],[0,0,0,0,0,0,0,0,0,0],[]]`)}`],
  ])('rejects %s', (_, hash) => {
    expect(decodeShareFragment(hash)).toEqual({ ok: false, error: 'invalid-link' });
  });

  it('reports size, version and clamping', () => {
    expect(decodeShareFragment(`#p=${'A'.repeat(9000)}`)).toEqual({ ok: false, error: 'too-large' });
    expect(decodeShareFragment(link([2]))).toEqual({ ok: false, error: 'unsupported-version' });
    const result = decodeShareFragment(link([1, nasty, 99, [0, 0, 0], bands, []]));
    expect(result).toMatchObject({ ok: true, warnings: ['values-clamped'] });
    expect(result?.ok && result.value.name).not.toMatch(/[\r\n]/);
  });

  it('fits the largest preset', () => {
    const settings = normalizeSettings({
      ...randomSettings(1),
      filters: Array(32).fill({ type: 'highshelf', frequency: 21999.99, gain: -29.99, q: 19.9999 }),
    })!.settings;
    const hash = encodeShareFragment({ name: '🎧'.repeat(60), settings });
    expect(decodeShareFragment(hash)?.ok).toBe(true);
  });

  it('builds a URL on the base without query or old hash', () => {
    const draft = { name: 'Muzică ñ', settings: FLAT_SETTINGS };
    const url = buildShareUrl(draft, 'https://example.org/app/index.html?x=1#old');
    expect(url).toBe(`https://example.org/app/index.html${encodeShareFragment(draft)}`);
  });
});
