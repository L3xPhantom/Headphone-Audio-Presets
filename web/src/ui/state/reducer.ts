import { BAND_COUNT, FLAT_SETTINGS, LIMITS, type EqSettings, type SessionState, type ToneKey } from '../../contracts.ts';

export type Slot = 'A' | 'B';

export interface EditorState extends SessionState {
  readonly bypass: boolean;
}

export type Action =
  | { type: 'tone'; key: ToneKey; value: number }
  | { type: 'band'; index: number; value: number }
  | { type: 'preamp'; value: number }
  | { type: 'clear-filters' }
  | { type: 'apply'; settings: EqSettings; presetId: string | null }
  | { type: 'reset' }
  | { type: 'restore'; slot: Slot; settings: EqSettings; presetId: string | null }
  | { type: 'preset-id'; presetId: string }
  | { type: 'remap-preset'; from: string; to: string }
  | { type: 'slot'; slot: Slot }
  | { type: 'copy-slot' }
  | { type: 'bypass' }
  | { type: 'volume'; value: number }
  | { type: 'loop' };

export const DEFAULT_SESSION: SessionState = {
  slots: { A: FLAT_SETTINGS, B: FLAT_SETTINGS },
  presetIds: { A: null, B: null },
  activeSlot: 'A',
  volume: 0.8,
  loop: true,
};

export function initEditor(session: SessionState | null): EditorState {
  return { ...(session ?? DEFAULT_SESSION), bypass: false };
}

export const otherSlot = (slot: Slot): Slot => (slot === 'A' ? 'B' : 'A');

const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));

function writeSlot(state: EditorState, slot: Slot, settings: EqSettings, presetId = state.presetIds[slot]): EditorState {
  return {
    ...state,
    slots: { ...state.slots, [slot]: settings },
    presetIds: { ...state.presetIds, [slot]: presetId },
  };
}

export function reducer(state: EditorState, action: Action): EditorState {
  const slot = state.activeSlot;
  const current = state.slots[slot];
  switch (action.type) {
    case 'tone':
      return writeSlot(state, slot, { ...current, tone: { ...current.tone, [action.key]: clamp(action.value, LIMITS.gain) } });
    case 'band': {
      if (action.index < 0 || action.index >= BAND_COUNT) return state;
      const bands = current.bands.map((gain, i) => (i === action.index ? clamp(action.value, LIMITS.gain) : gain));
      return writeSlot(state, slot, { ...current, bands });
    }
    case 'preamp':
      return writeSlot(state, slot, { ...current, preamp: clamp(action.value, LIMITS.preamp) });
    case 'clear-filters':
      return writeSlot(state, slot, { ...current, filters: [] });
    case 'apply':
      return writeSlot(state, slot, action.settings, action.presetId);
    case 'reset':
      return writeSlot(state, slot, FLAT_SETTINGS, null);
    case 'restore':
      return writeSlot(state, action.slot, action.settings, action.presetId);
    case 'preset-id':
      return writeSlot(state, slot, current, action.presetId);
    case 'remap-preset': {
      const map = (id: string | null) => (id === action.from ? action.to : id);
      return { ...state, presetIds: { A: map(state.presetIds.A), B: map(state.presetIds.B) } };
    }
    case 'slot':
      return { ...state, activeSlot: action.slot };
    case 'copy-slot':
      return writeSlot(state, otherSlot(slot), current, state.presetIds[slot]);
    case 'bypass':
      return { ...state, bypass: !state.bypass };
    case 'volume':
      return { ...state, volume: clamp(action.value, { min: 0, max: 1 }) };
    case 'loop':
      return { ...state, loop: !state.loop };
  }
}
