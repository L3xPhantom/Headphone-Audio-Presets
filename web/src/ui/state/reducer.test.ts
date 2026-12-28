import { describe, expect, it } from 'vitest';
import { FLAT_SETTINGS } from '../../contracts.ts';
import { DEFAULT_SESSION, initEditor, reducer, type Action, type EditorState } from './reducer.ts';

const run = (...actions: Action[]): EditorState => actions.reduce(reducer, initEditor(null));

describe('reducer', () => {
  it('starts flat, with bypass off even for a restored session', () => {
    expect(initEditor(null)).toEqual({ ...DEFAULT_SESSION, bypass: false });
    expect(initEditor({ ...DEFAULT_SESSION, volume: 0.3 }).volume).toBe(0.3);
  });

  it('edits only the active slot and clamps to the limits', () => {
    const state = run(
      { type: 'slot', slot: 'B' },
      { type: 'tone', key: 'bass', value: 99 },
      { type: 'band', index: 2, value: -99 },
      { type: 'preamp', value: -99 },
    );
    expect(state.slots.A).toBe(FLAT_SETTINGS);
    expect(state.slots.B.tone.bass).toBe(12);
    expect(state.slots.B.bands[2]).toBe(-12);
    expect(state.slots.B.preamp).toBe(-24);
    expect(run({ type: 'volume', value: 3 }).volume).toBe(1);
  });

  it('ignores a band that does not exist', () => {
    const state = initEditor(null);
    expect(reducer(state, { type: 'band', index: 10, value: 3 })).toBe(state);
  });

  it('copies settings and preset id to the other slot', () => {
    const settings = { ...FLAT_SETTINGS, preamp: -6.2 };
    const state = run({ type: 'apply', settings, presetId: 'x' }, { type: 'copy-slot' });
    expect(state.slots.B).toEqual(settings);
    expect(state.presetIds).toEqual({ A: 'x', B: 'x' });
  });

  it('undoes a reset in the slot it happened in', () => {
    const settings = { ...FLAT_SETTINGS, preamp: -3 };
    const state = run(
      { type: 'apply', settings, presetId: 'x' },
      { type: 'reset' },
      { type: 'slot', slot: 'B' },
      { type: 'restore', slot: 'A', settings, presetId: 'x' },
    );
    expect(state.slots.A).toEqual(settings);
    expect(state.presetIds.A).toBe('x');
    expect(state.activeSlot).toBe('B');
  });

  it('follows a preset that comes back under a new id', () => {
    const state = run(
      { type: 'preset-id', presetId: 'old' },
      { type: 'copy-slot' },
      { type: 'remap-preset', from: 'old', to: 'new' },
    );
    expect(state.presetIds).toEqual({ A: 'new', B: 'new' });
  });
});
