import { FLAT_SETTINGS, type BuiltInPreset, type BuiltInPresetId, type EqSettings } from '../contracts.ts';
import { round4 } from './settings.ts';
import { qFromSlope } from './shelf.ts';

function general(
  id: BuiltInPresetId,
  preamp: number,
  [bass, voice, treble]: [number, number, number],
  bands: number[],
): BuiltInPreset {
  const settings: EqSettings = { preamp, tone: { bass, voice, treble }, bands, filters: [] };
  return { kind: 'built-in', id, category: 'general', settings };
}

/** The EQ that PresetSetup.cs writes, which is the same for both headphone installers. */
const INSTALLER_SETTINGS: EqSettings = {
  ...FLAT_SETTINGS,
  preamp: -5,
  filters: [
    // "LS" without Q in Equalizer APO: slope 0.9, frequency is the centre.
    { type: 'lowshelf', frequency: 75, gain: 3.5, q: round4(qFromSlope(0.9, 3.5)!) },
    { type: 'peaking', frequency: 250, gain: -2, q: 0.9 },
    { type: 'peaking', frequency: 2200, gain: 1.5, q: 0.9 },
  ],
};

function headphone(id: BuiltInPresetId): BuiltInPreset {
  return { kind: 'built-in', id, category: 'headphone', settings: INSTALLER_SETTINGS };
}

//                                  bass voice treble    31   62  125  250  500   1k   2k   4k   8k  16k
export const BUILT_IN_PRESETS: readonly BuiltInPreset[] = [
  general('balanced', -1.5, [1, 0, 0], [0, 0.5, 0, -1, 0, 0, 0, 0, 0.5, 1]),
  general('deep-bass', -7, [4, 0, 0], [2.5, 1.5, 0, -0.5, 0, 0, 0, 0, 0, 0]),
  general('vocal-clarity', -3.5, [-1, 2, 0], [0, 0, -1, -2.5, -1, 0, 1, 1.5, -0.5, 0]),
  general('gaming', -3.5, [-2.5, 1, 0], [-3, -2, -1, 0, 0, 0, 1.5, 2.5, 1, 0]),
  general('cinema', -4.5, [2.5, 1.5, -1], [1.5, 1, 0, -1, 0, 0, 0.5, 0, 0, -1]),
  general('warm', -2.5, [1, 0, -2.5], [0, 0, 1.5, 2, 1, 0, 0, -1, -1.5, 0]),
  headphone('jvc-ha-rx330'),
  headphone('razer-series'),
];
