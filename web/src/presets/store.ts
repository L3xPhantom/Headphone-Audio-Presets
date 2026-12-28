import { LIMITS, type CustomPreset, type PresetStore, type SaveResult } from '../contracts.ts';
import { sanitizeName, truncate } from './names.ts';
import { isRecord, normalizeSettings } from './settings.ts';
import { resolveStorage } from './storage.ts';

export const PRESETS_KEY = 'soundpreset-studio.presets.v1';
const VERSION = 1;

type Failure = Extract<SaveResult<never>, { ok: false }>;
const fail = (error: Failure['error']): Failure => ({ ok: false, error });

function isoDate(value: unknown): string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
    ? value
    : new Date(0).toISOString();
}

/** null: the data belongs to a newer version of the app and must not be overwritten. */
function parsePresets(text: string): CustomPreset[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(data)) return [];
  if (typeof data.version === 'number' && data.version > VERSION) return null;
  if (!Array.isArray(data.presets)) return [];

  const ids = new Set<string>();
  const presets: CustomPreset[] = [];
  for (const item of data.presets as unknown[]) {
    if (!isRecord(item)) continue;
    const { id } = item;
    const name = sanitizeName(item.name);
    const settings = normalizeSettings(item.settings)?.settings;
    if (typeof id !== 'string' || !id || ids.has(id) || !name || !settings) continue;
    ids.add(id);
    presets.push({
      kind: 'custom',
      id,
      name,
      settings,
      createdAt: isoDate(item.createdAt),
      updatedAt: isoDate(item.updatedAt),
    });
  }
  return presets;
}

function uniqueName(name: string, taken: readonly CustomPreset[]): string {
  const used = new Set(taken.map((p) => p.name.toLowerCase()));
  let candidate = name;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    candidate = truncate(name, LIMITS.nameLength - suffix.length) + suffix;
  }
  return candidate;
}

function newId(): string {
  // randomUUID is missing outside secure contexts, such as a dev server opened over the LAN.
  const random =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-${random}`;
}

function isQuotaError(error: unknown): boolean {
  const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : '';
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

export function createPresetStore(storage?: Storage | null): PresetStore {
  const target = resolveStorage(storage);
  const listeners = new Set<() => void>();

  const read = (): CustomPreset[] | null => {
    if (!target) return null;
    try {
      const text = target.getItem(PRESETS_KEY);
      return text === null ? [] : parsePresets(text);
    } catch {
      return null;
    }
  };

  const notify = (): void => {
    for (const listener of [...listeners]) listener();
  };

  const write = <T>(presets: CustomPreset[], value: T): SaveResult<T> => {
    if (!target) return fail('storage-unavailable');
    try {
      target.setItem(PRESETS_KEY, JSON.stringify({ version: VERSION, presets }));
    } catch (error) {
      return fail(isQuotaError(error) ? 'quota-exceeded' : 'storage-unavailable');
    }
    notify();
    return { ok: true, value };
  };

  const onStorage = (event: StorageEvent): void => {
    if (event.storageArea && event.storageArea !== target) return;
    // A null key means the whole storage was cleared.
    if (event.key === null || event.key === PRESETS_KEY) notify();
  };

  return {
    list: () => read() ?? [],

    add(draft) {
      const presets = read();
      if (!presets) return fail('storage-unavailable');
      const name = sanitizeName(draft.name);
      if (!name) return fail('invalid-name');
      // The contract has no code for unusable settings; typed callers cannot produce them.
      const settings = normalizeSettings(draft.settings)?.settings;
      if (!settings) return fail('storage-unavailable');
      const now = new Date().toISOString();
      const preset: CustomPreset = {
        kind: 'custom',
        id: newId(),
        name: uniqueName(name, presets),
        settings,
        createdAt: now,
        updatedAt: now,
      };
      return write([...presets, preset], preset);
    },

    update(id, change) {
      const presets = read();
      if (!presets) return fail('storage-unavailable');
      const current = presets.find((p) => p.id === id);
      if (!current) return fail('not-found');
      let { name, settings } = current;
      if (change.name !== undefined) {
        const clean = sanitizeName(change.name);
        if (!clean) return fail('invalid-name');
        name = uniqueName(
          clean,
          presets.filter((p) => p.id !== id),
        );
      }
      if (change.settings !== undefined) {
        const next = normalizeSettings(change.settings)?.settings;
        if (!next) return fail('storage-unavailable');
        settings = next;
      }
      const preset: CustomPreset = { ...current, name, settings, updatedAt: new Date().toISOString() };
      return write(
        presets.map((p) => (p.id === id ? preset : p)),
        preset,
      );
    },

    remove(id) {
      const presets = read();
      if (!presets) return fail('storage-unavailable');
      const rest = presets.filter((p) => p.id !== id);
      return rest.length === presets.length ? fail('not-found') : write(rest, null);
    },

    subscribe(listener) {
      // A wrapper, so subscribing the same function twice gives two independent subscriptions.
      const entry = () => listener();
      if (listeners.size === 0) globalThis.window?.addEventListener('storage', onStorage);
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
        if (listeners.size === 0) globalThis.window?.removeEventListener('storage', onStorage);
      };
    },
  };
}
