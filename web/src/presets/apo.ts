import {
  BAND_FREQUENCIES,
  BAND_Q,
  LIMITS,
  TONE_FILTERS,
  type FilterType,
  type ImportResult,
  type ImportWarningCode,
  type ParametricFilter,
  type PresetDraft,
  type ToneKey,
} from '../contracts.ts';
import { settingsToFilters } from '../dsp/index.ts';
import { FALLBACK_NAME, sanitizeName } from './names.ts';
import { clamp, round2, round4, validSettings } from './settings.ts';
import { centreFromCorner, qFromSlope, slopeFromQ } from './shelf.ts';

export const MAX_APO_LENGTH = 256_000;
/** Used to turn a bandwidth into Q. */
const SAMPLE_RATE = 48000;
const DEFAULT_SLOPE = 0.9;

const APO_TYPES: Record<FilterType, string> = { peaking: 'PK', lowshelf: 'LSC', highshelf: 'HSC' };

export function exportEqualizerApo(draft: PresetDraft): string {
  const settings = validSettings(draft.settings);
  // Backticks start inline expressions in Equalizer APO.
  const name = sanitizeName(draft.name).replace(/`/g, "'") || FALLBACK_NAME;
  const lines = [
    '# SoundPreset Studio - settings for Equalizer APO',
    `# Preset: ${name}`,
    `Preamp: ${settings.preamp} dB`,
    ...settingsToFilters(settings).map(
      (f, i) =>
        `Filter ${i + 1}: ON ${APO_TYPES[f.type]} Fc ${round2(f.frequency)} Hz Gain ${round2(f.gain)} dB Q ${round4(f.q)}`,
    ),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/* -------------------------------------------------------------------- import */

const NUMBER = String.raw`([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)`;
const FILTER_LINE = /^\s*ON\s+([A-Z]+)(?![A-Z])(.*)$/i;
const SLOPE = new RegExp(String.raw`^\s*${NUMBER}\s*dB`, 'i');
const FREQUENCY = new RegExp(String.raw`\bFc\s+${NUMBER}\s*Hz`, 'i');
const GAIN = new RegExp(String.raw`\bGain\s+${NUMBER}\s*dB`, 'i');
const QUALITY = new RegExp(String.raw`\bQ\s+${NUMBER}`, 'i');
const BANDWIDTH = new RegExp(String.raw`\bBW\s+Oct\s+${NUMBER}`, 'i');
const UNSUPPORTED = null;

interface Kind {
  type: FilterType;
  /** LS and HS give a corner frequency when they have a Q or slope. */
  corner?: boolean;
}

const KINDS: ReadonlyMap<string, Kind> = new Map<string, Kind>([
  ['PK', { type: 'peaking' }],
  ['PEQ', { type: 'peaking' }],
  ['MODAL', { type: 'peaking' }],
  ['LS', { type: 'lowshelf', corner: true }],
  ['LSC', { type: 'lowshelf' }],
  ['HS', { type: 'highshelf', corner: true }],
  ['HSC', { type: 'highshelf' }],
]);

const match = (pattern: RegExp, text: string): string | undefined => pattern.exec(text)?.[1];
const toNumber = (text: string | undefined): number | undefined =>
  text === undefined ? undefined : Number(text);

function qFromBandwidth(octaves: number, frequency: number): number {
  const w = (2 * Math.PI * frequency) / SAMPLE_RATE;
  return 1 / (2 * Math.sinh(((Math.LN2 / 2) * octaves * w) / Math.sin(w)));
}

/** 'none' adds nothing by design; UNSUPPORTED cannot be represented or is broken. */
function parseFilter(value: string): ParametricFilter | 'none' | typeof UNSUPPORTED {
  const line = FILTER_LINE.exec(value);
  if (!line) return 'none';
  const [, typeName = '', rest = ''] = line;
  if (typeName.toUpperCase() === 'NONE') return 'none';
  const kind = KINDS.get(typeName.toUpperCase());
  if (!kind) return UNSUPPORTED;

  const frequencyText = match(FREQUENCY, rest);
  let frequency = toNumber(frequencyText);
  const gain = toNumber(match(GAIN, rest));
  if (frequencyText === undefined || frequency === undefined || gain === undefined) return UNSUPPORTED;
  // Equalizer APO reads "1.000" as one thousand.
  if (frequencyText.length >= 5 && /^\d+\.\d{3}$/.test(frequencyText)) frequency *= 1000;
  if (!Number.isFinite(frequency) || !Number.isFinite(gain) || frequency <= 0) return UNSUPPORTED;

  const givenQ = toNumber(match(QUALITY, rest)) || undefined;
  let q: number | null | undefined = givenQ;
  if (kind.type === 'peaking') {
    const bandwidth = toNumber(match(BANDWIDTH, rest));
    if (q === undefined && bandwidth !== undefined) q = qFromBandwidth(bandwidth, frequency);
  } else {
    const dbPerOctave = toNumber(match(SLOPE, rest)) || undefined;
    let slope = dbPerOctave === undefined ? undefined : dbPerOctave / 12;
    if (slope !== undefined) q = slope > 0 ? qFromSlope(slope, gain) : null;
    else if (q !== undefined && q > 0) slope = slopeFromQ(q, gain);
    else if (q === undefined) q = qFromSlope(DEFAULT_SLOPE, gain);
    if (kind.corner && slope !== undefined && slope > 0) {
      frequency = centreFromCorner(kind.type, frequency, gain, slope);
    }
  }
  if (q === undefined || q === null || !(q > 0) || !Number.isFinite(q)) return UNSUPPORTED;
  return { type: kind.type, frequency, gain, q };
}

function affectsBothEars(value: string): boolean {
  const channels = new Set(value.toUpperCase().split(/\s+/));
  return (
    channels.has('ALL') ||
    ((channels.has('L') || channels.has('1')) && (channels.has('R') || channels.has('2')))
  );
}

const TONE_KEYS = Object.keys(TONE_FILTERS) as ToneKey[];
/** Tone controls, then bands: the order in which the exporter writes them. */
const SLOTS: readonly Omit<ParametricFilter, 'gain'>[] = [
  ...TONE_KEYS.map((key) => TONE_FILTERS[key]),
  ...BAND_FREQUENCIES.map((frequency) => ({ type: 'peaking' as const, frequency, q: BAND_Q })),
];

/**
 * Leading filters that are exactly a tone control or band, in export order, go back into
 * those sliders. Everything from the first other filter on stays parametric.
 */
function splitSliders(filters: readonly ParametricFilter[]) {
  const gains = SLOTS.map(() => 0);
  let next = 0;
  let used = 0;
  for (const filter of filters) {
    const index = SLOTS.findIndex(
      (slot, i) =>
        i >= next &&
        slot.type === filter.type &&
        slot.frequency === filter.frequency &&
        round4(slot.q) === filter.q,
    );
    if (index < 0 || Math.abs(filter.gain) > LIMITS.gain.max) break;
    gains[index] = filter.gain;
    next = index + 1;
    used++;
  }
  const [bass = 0, voice = 0, treble = 0, ...bands] = gains;
  return { tone: { bass, voice, treble }, bands, extra: filters.slice(used) };
}

export function importAutoEq(text: string, name?: string): ImportResult<PresetDraft> {
  if (text.length > MAX_APO_LENGTH) return { ok: false, error: 'too-large' };
  const body = text.replace(/^\uFEFF/, '');
  if (!body.trim()) return { ok: false, error: 'empty' };

  const warnings = new Set<ImportWarningCode>();
  const filters: ParametricFilter[] = [];
  let preamp = 0;
  let preampSeen = false;
  let filterSeen = false;
  let graphicEq = false;
  let bothEars = true;

  const limit = (value: number, range: { min: number; max: number }): number => {
    const limited = clamp(value, range);
    if (limited !== value) warnings.add('values-clamped');
    return limited;
  };

  for (const raw of body.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    const colon = line.indexOf(':');
    if (line.startsWith('#') || colon < 0) continue;
    const command = line.slice(0, colon).trim().toLowerCase();
    const value = line
      .slice(colon + 1)
      // Non-breaking spaces used as thousands separators.
      .replace(/(\d)[\u00A0\u202F](?=\d)/g, '$1')
      .replace(/,/g, '.');

    if (command === 'channel') {
      bothEars = affectsBothEars(value.trim());
    } else if (command === 'graphiceq') {
      graphicEq = true;
    } else if (command === 'preamp') {
      const gain = Number(match(new RegExp(String.raw`^\s*${NUMBER}`, 'i'), value) ?? NaN);
      if (!Number.isFinite(gain)) continue;
      if (!bothEars) {
        warnings.add('filters-skipped');
        continue;
      }
      preamp += gain;
      preampSeen = true;
    } else if (/^filter(\s*\d+|\s+\S+)?$/.test(command)) {
      const filter = parseFilter(value);
      if (filter === 'none') continue;
      if (filter === UNSUPPORTED || !bothEars) {
        warnings.add('filters-skipped');
        continue;
      }
      filterSeen = true;
      const gain = round2(limit(filter.gain, LIMITS.filterGain));
      if (gain === 0) continue;
      filters.push({
        type: filter.type,
        frequency: round2(limit(filter.frequency, LIMITS.filterFrequency)),
        gain,
        q: round4(limit(filter.q, LIMITS.filterQ)),
      });
    }
  }

  // A preamp alone is a valid flat preset, but not when every filter in the file was lost.
  if (!filterSeen && (graphicEq || !preampSeen || warnings.has('filters-skipped'))) {
    return { ok: false, error: graphicEq ? 'graphic-eq-unsupported' : 'no-filters' };
  }
  if (graphicEq) warnings.add('filters-skipped');

  const { tone, bands, extra } = splitSliders(filters);
  if (extra.length > LIMITS.maxFilters) warnings.add('too-many-filters');
  const settings = validSettings({
    preamp: round2(limit(preamp, LIMITS.preamp)),
    tone,
    bands,
    filters: extra.slice(0, LIMITS.maxFilters),
  });
  return {
    ok: true,
    value: { name: sanitizeName(name) || 'AutoEQ', settings },
    warnings: [...warnings],
  };
}
