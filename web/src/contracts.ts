/**
 * Shared contracts between the DSP, presets and UI layers.
 * Types and constants only: no DOM access and no runtime logic beyond literals.
 */

/* ------------------------------------------------------------------ settings */

export const BAND_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const BAND_COUNT = BAND_FREQUENCIES.length;
/** One-octave peaking filters. */
export const BAND_Q = 1.41;

/** Q that makes an RBJ shelf identical to the Web Audio shelf (slope S = 1). */
export const SHELF_Q = Math.SQRT1_2;

export const TONE_FILTERS = {
  bass: { type: 'lowshelf', frequency: 105, q: SHELF_Q },
  voice: { type: 'peaking', frequency: 2000, q: 0.8 },
  treble: { type: 'highshelf', frequency: 6500, q: SHELF_Q },
} as const;

export const LIMITS = {
  /** Applies to the 10 bands and to the tone controls (dB). */
  gain: { min: -12, max: 12, step: 0.5 },
  preamp: { min: -24, max: 12, step: 0.5 },
  /** Parametric filters (imports, headphone presets). */
  filterGain: { min: -30, max: 30 },
  filterFrequency: { min: 10, max: 22000 },
  filterQ: { min: 0.1, max: 20 },
  maxFilters: 32,
  nameLength: 60,
} as const;

export type FilterType = 'peaking' | 'lowshelf' | 'highshelf';

/** Shelf frequency is always the RBJ centre (mid-gain) frequency, never a corner frequency. */
export interface ParametricFilter {
  type: FilterType;
  frequency: number;
  gain: number;
  q: number;
}

export type ToneKey = keyof typeof TONE_FILTERS;
export type ToneSettings = Record<ToneKey, number>;

/** Everything that defines the sound. Immutable: always replace, never mutate. */
export interface EqSettings {
  readonly preamp: number;
  readonly tone: Readonly<ToneSettings>;
  /** Exactly BAND_COUNT gains in dB, same order as BAND_FREQUENCIES. */
  readonly bands: readonly number[];
  /** Extra filters that the 10 bands cannot represent. Usually empty. */
  readonly filters: readonly ParametricFilter[];
}

export const FLAT_SETTINGS: EqSettings = {
  preamp: 0,
  tone: { bass: 0, voice: 0, treble: 0 },
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  filters: [],
};

/* ----------------------------------------------------------------------- dsp */

/**
 * src/dsp/index.ts exports:
 *   createAudioEngine(): AudioEngine            // call from a user gesture
 *   isAudioSupported(): boolean
 *   settingsToFilters(s: EqSettings): ParametricFilter[]   // tone, bands, filters; zero-gain ones dropped
 *   logFrequencies(count: number, min?: number, max?: number): Float64Array
 *   filterResponseDb(f: ParametricFilter, freqs: ArrayLike<number>, sampleRate?: number): Float64Array
 *   totalResponseDb(s: EqSettings, freqs: ArrayLike<number>, sampleRate?: number): Float64Array // includes preamp
 *   peakGainDb(s: EqSettings, sampleRate?: number): number   // max of the total response incl. preamp, 20 Hz..20 kHz
 *   suggestedPreamp(s: EqSettings, sampleRate?: number): number // 0 or negative, rounded down to 0.5, within LIMITS.preamp
 *   createDemoTrack(): Promise<File>             // original synthesised loop, WAV, no samples bundled
 * Default sampleRate: 48000.
 */
export interface MeterReading {
  /** Linear sample peak since the previous read, before the volume control. 1 = 0 dBFS. */
  left: number;
  right: number;
  /** True when either channel went over full scale since the previous read. A peak of exactly 1 still fits. */
  clipped: boolean;
}

export interface AudioEngine {
  readonly sampleRate: number;
  /** Length that readSpectrum() expects. */
  readonly spectrumBinCount: number;
  /** Routes a media element through the EQ. Safe to call again with the same element. */
  connect(media: HTMLMediaElement): void;
  resume(): Promise<void>;
  /** Click-free: ramps parameters, or crossfades when the filter topology changes. */
  setSettings(settings: EqSettings): void;
  /** Click-free crossfade to the untouched signal (no EQ and no preamp). */
  setBypass(bypass: boolean): void;
  /** 0..1, applied after the EQ and after the meters. */
  setVolume(volume: number): void;
  /** Real analyser data in dBFS (post-EQ, pre-volume). -Infinity is possible for silence. */
  readSpectrum(out: Float32Array<ArrayBuffer>): void;
  readMeter(): MeterReading;
  dispose(): Promise<void>;
}

/* ------------------------------------------------------------------- presets */

export type BuiltInPresetId =
  | 'balanced'
  | 'deep-bass'
  | 'vocal-clarity'
  | 'gaming'
  | 'cinema'
  | 'warm'
  | 'jvc-ha-rx330'
  | 'razer-series';

/** Name and description of built-in presets come from i18n, keyed by id. */
export interface BuiltInPreset {
  readonly kind: 'built-in';
  readonly id: BuiltInPresetId;
  readonly category: 'general' | 'headphone';
  readonly settings: EqSettings;
}

export interface CustomPreset {
  readonly kind: 'custom';
  readonly id: string;
  readonly name: string;
  readonly settings: EqSettings;
  /** ISO 8601 */
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type AnyPreset = BuiltInPreset | CustomPreset;

/** A named setting that has no identity yet: from a link, a JSON file or AutoEQ text. */
export interface PresetDraft {
  readonly name: string;
  readonly settings: EqSettings;
}

/** Parsers never throw and never return prose: the UI translates the codes. */
export type ImportErrorCode =
  | 'empty'
  | 'too-large'
  | 'invalid-json'
  | 'unknown-format'
  | 'unsupported-version'
  | 'invalid-settings'
  | 'invalid-link'
  | 'no-filters'
  | 'graphic-eq-unsupported';

export type ImportWarningCode =
  | 'values-clamped'
  | 'filters-skipped'
  | 'too-many-filters'
  | 'presets-skipped';

export type ImportResult<T> =
  | { ok: true; value: T; warnings: ImportWarningCode[] }
  | { ok: false; error: ImportErrorCode };

/** What is restored on the next visit. */
export interface SessionState {
  readonly slots: { readonly A: EqSettings; readonly B: EqSettings };
  /**
   * Id of the preset last applied to each slot, null when none. The settings may have been
   * changed since. Needed because two presets can have identical settings (JVC and Razer).
   */
  readonly presetIds: { readonly A: string | null; readonly B: string | null };
  readonly activeSlot: 'A' | 'B';
  readonly volume: number;
  readonly loop: boolean;
}

export interface PresetStore {
  list(): CustomPreset[];
  /** Adds a preset. A duplicate name gets a " (2)" style suffix. */
  add(draft: PresetDraft): SaveResult<CustomPreset>;
  update(id: string, change: Partial<PresetDraft>): SaveResult<CustomPreset>;
  remove(id: string): SaveResult<null>;
  /** Fires after changes made here and in other tabs. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export type SaveResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: 'storage-unavailable' | 'quota-exceeded' | 'not-found' | 'invalid-name' };

/**
 * src/presets/index.ts exports:
 *   BUILT_IN_PRESETS: readonly BuiltInPreset[]          // in BuiltInPresetId order
 *   createPresetStore(storage?: Storage | null): PresetStore
 *   loadSession(storage?: Storage | null): SessionState | null
 *   saveSession(state: SessionState, storage?: Storage | null): void
 *   normalizeSettings(input: unknown): { settings: EqSettings; clamped: boolean } | null
 *   settingsEqual(a: EqSettings, b: EqSettings): boolean
 *   exportJson(presets: readonly PresetDraft[]): string
 *   importJson(text: string): ImportResult<PresetDraft[]>
 *   exportEqualizerApo(draft: PresetDraft): string
 *   importAutoEq(text: string, name?: string): ImportResult<PresetDraft>
 *   encodeShareFragment(draft: PresetDraft): string     // "#p=..." including the hash
 *   decodeShareFragment(hash: string): ImportResult<PresetDraft> | null  // null: no preset in the hash
 *   buildShareUrl(draft: PresetDraft, base: string): string
 *   toFileName(name: string, extension: 'json' | 'txt'): string  // safe on Windows
 */

/* ---------------------------------------------------------------------- i18n */

export type Language = 'ro' | 'en' | 'es';
export const LANGUAGES: readonly Language[] = ['ro', 'en', 'es'];
