import { describe, expect, it, vi } from 'vitest';
import { FLAT_SETTINGS, type SessionState } from '../contracts.ts';
import { createPresetStore, loadSession, saveSession } from './index.ts';

const KEY = 'soundpreset-studio.presets.v1';
const SESSION = 'soundpreset-studio.session.v1';
const draft = { name: 'Mine', settings: { ...FLAT_SETTINGS, preamp: -2 } };

function fakeStorage(overrides: Partial<Storage> = {}): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    length: 0,
    ...overrides,
  };
}
const throwing = (name: string) => () => {
  throw new DOMException('nope', name);
};

describe('preset store', () => {
  it('adds, renames, updates and removes', () => {
    const storage = fakeStorage();
    const store = createPresetStore(storage);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    const first = store.add(draft);
    const second = store.add({ ...draft, name: 'mine' });
    if (!first.ok || !second.ok) throw new Error('add failed');
    expect(second.value.name).toBe('mine (2)');
    expect(second.value.id).not.toBe(first.value.id);
    expect(createPresetStore(storage).list()).toEqual([first.value, second.value]);

    expect(store.update(first.value.id, { name: 'Mine' })).toMatchObject({ value: { name: 'Mine' } });
    expect(store.update(second.value.id, { name: 'Mine' })).toMatchObject({
      value: { name: 'Mine (2)' },
    });
    expect(store.update(first.value.id, { name: ' \n ' })).toEqual({ ok: false, error: 'invalid-name' });
    expect(store.update('missing', {})).toEqual({ ok: false, error: 'not-found' });
    expect(store.remove('missing')).toEqual({ ok: false, error: 'not-found' });
    expect(store.remove(first.value.id)).toEqual({ ok: true, value: null });
    expect(store.list()).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(5);
    off();
    store.add(draft);
    expect(listener).toHaveBeenCalledTimes(5);
  });

  it('keeps a suffixed long name within the limit', () => {
    const store = createPresetStore(fakeStorage());
    store.add({ ...draft, name: 'x'.repeat(60) });
    const result = store.add({ ...draft, name: 'x'.repeat(60) });
    expect(result.ok && result.value.name).toBe(`${'x'.repeat(56)} (2)`);
  });

  it('reports changes from other tabs', () => {
    const store = createPresetStore(localStorage);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'other' }));
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps the valid entries of damaged data', () => {
    const storage = fakeStorage();
    const good = { id: 'a', name: 'A', settings: FLAT_SETTINGS };
    storage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        presets: [null, 5, { id: 'b' }, good, good, { ...good, id: 'c', settings: { preamp: 1 } }],
      }),
    );
    expect(createPresetStore(storage).list().map((p) => p.id)).toEqual(['a']);
  });

  it.each(['{', 'null', '[]', '{"presets":{}}'])('recovers from stored %s', (text) => {
    const storage = fakeStorage();
    storage.setItem(KEY, text);
    const store = createPresetStore(storage);
    expect(store.list()).toEqual([]);
    expect(store.add(draft).ok).toBe(true);
  });

  it('does not overwrite data of a newer version', () => {
    const storage = fakeStorage();
    storage.setItem(KEY, '{"version":2,"presets":[]}');
    expect(createPresetStore(storage).add(draft)).toEqual({ ok: false, error: 'storage-unavailable' });
    expect(storage.getItem(KEY)).toBe('{"version":2,"presets":[]}');
  });

  it('returns error codes when storage fails', () => {
    const full = createPresetStore(fakeStorage({ setItem: throwing('QuotaExceededError') }));
    expect(full.add(draft)).toEqual({ ok: false, error: 'quota-exceeded' });
    const unavailable = { ok: false, error: 'storage-unavailable' };
    const readOnly = createPresetStore(fakeStorage({ setItem: throwing('SecurityError') }));
    expect(readOnly.add(draft)).toEqual(unavailable);
    const blocked = createPresetStore(fakeStorage({ getItem: throwing('SecurityError') }));
    expect(blocked.list()).toEqual([]);
    expect(blocked.add(draft)).toEqual(unavailable);
    expect(createPresetStore(null).add(draft)).toEqual(unavailable);
  });

  it('survives a localStorage property that throws', () => {
    const spy = vi
      .spyOn(globalThis, 'localStorage', 'get')
      .mockImplementation(throwing('SecurityError'));
    try {
      expect(createPresetStore().add(draft)).toEqual({ ok: false, error: 'storage-unavailable' });
      expect(loadSession()).toBeNull();
      expect(() => saveSession(session)).not.toThrow();
    } finally {
      // The shared setup clears localStorage before mocks are restored.
      spy.mockRestore();
    }
  });
});

const session: SessionState = {
  slots: { A: draft.settings, B: FLAT_SETTINGS },
  presetIds: { A: 'warm', B: null },
  activeSlot: 'B',
  volume: 0.4,
  loop: true,
};

describe('session', () => {
  it('round trips', () => {
    saveSession(session);
    expect(loadSession()).toEqual(session);
  });

  it('validates what it reads', () => {
    localStorage.setItem(
      SESSION,
      JSON.stringify({
        version: 1,
        slots: { A: 5, B: draft.settings },
        presetIds: { A: 'warm', B: 7 },
        activeSlot: 'C',
        volume: 9,
        loop: 'yes',
      }),
    );
    expect(loadSession()).toEqual({
      slots: { A: FLAT_SETTINGS, B: draft.settings },
      presetIds: { A: null, B: null },
      activeSlot: 'A',
      volume: 1,
      loop: false,
    });
  });

  it.each(['{', 'null', '{"version":1}', '{"version":1,"slots":{}}'])('ignores %s', (text) => {
    localStorage.setItem(SESSION, text);
    expect(loadSession()).toBeNull();
  });

  it('ignores a full storage', () => {
    expect(() =>
      saveSession(session, fakeStorage({ setItem: throwing('QuotaExceededError') })),
    ).not.toThrow();
  });
});
