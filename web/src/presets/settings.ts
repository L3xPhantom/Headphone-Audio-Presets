import {
  BAND_COUNT,
  FLAT_SETTINGS,
  LIMITS,
  type EqSettings,
  type FilterType,
  type ParametricFilter,
} from '../contracts.ts';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function roundTo(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  // "+ 0" turns -0 into 0.
  return Math.round(value * scale) / scale + 0;
}

export const round2 = (value: number): number => roundTo(value, 2);
export const round4 = (value: number): number => roundTo(value, 4);

interface Range {
  readonly min: number;
  readonly max: number;
}

export function clamp(value: number, { min, max }: Range): number {
  return Math.min(max, Math.max(min, value));
}

const FILTER_TYPES: readonly FilterType[] = ['peaking', 'lowshelf', 'highshelf'];

/** Filters without gain are dropped: they change nothing and Equalizer APO text omits them. */
export function normalizeSettings(input: unknown): { settings: EqSettings; clamped: boolean } | null {
  if (!isRecord(input)) return null;
  const { preamp, tone, bands, filters = [] } = input;
  if (!isRecord(tone) || !Array.isArray(bands) || bands.length !== BAND_COUNT) return null;
  if (!Array.isArray(filters) || filters.length > LIMITS.maxFilters) return null;

  let clamped = false;
  let usable = true;
  const read = (value: unknown, range: Range, round = round2): number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      usable = false;
      return 0;
    }
    const limited = clamp(value, range);
    if (limited !== value) clamped = true;
    return round(limited);
  };

  const outFilters: ParametricFilter[] = [];
  for (const item of filters as unknown[]) {
    if (!isRecord(item)) return null;
    const type = FILTER_TYPES.find((t) => t === item.type);
    if (!type) return null;
    const filter = {
      type,
      frequency: read(item.frequency, LIMITS.filterFrequency),
      gain: read(item.gain, LIMITS.filterGain),
      q: read(item.q, LIMITS.filterQ, round4),
    };
    if (filter.gain !== 0) outFilters.push(filter);
  }

  const settings: EqSettings = {
    preamp: read(preamp, LIMITS.preamp),
    tone: {
      bass: read(tone.bass, LIMITS.gain),
      voice: read(tone.voice, LIMITS.gain),
      treble: read(tone.treble, LIMITS.gain),
    },
    // Array.from visits holes, so a sparse array is rejected.
    bands: Array.from(bands as unknown[], (gain) => read(gain, LIMITS.gain)),
    filters: outFilters,
  };
  return usable ? { settings, clamped } : null;
}

/** For writers, which have no error channel. Typed callers never reach the fallback. */
export function validSettings(settings: EqSettings): EqSettings {
  return normalizeSettings(settings)?.settings ?? FLAT_SETTINGS;
}

export function settingsEqual(a: EqSettings, b: EqSettings): boolean {
  const key = (s: EqSettings): string =>
    JSON.stringify([
      round2(s.preamp),
      round2(s.tone.bass),
      round2(s.tone.voice),
      round2(s.tone.treble),
      s.bands.map(round2),
      s.filters
        .filter((f) => round2(f.gain) !== 0)
        .map((f) => [f.type, round2(f.frequency), round2(f.gain), round4(f.q)]),
    ]);
  return key(a) === key(b);
}
