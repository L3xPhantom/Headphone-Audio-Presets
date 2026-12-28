import { FLAT_SETTINGS, type SessionState } from '../contracts.ts';
import { clamp, isRecord, normalizeSettings } from './settings.ts';
import { resolveStorage } from './storage.ts';

export const SESSION_KEY = 'soundpreset-studio.session.v1';
const VERSION = 1;
const DEFAULT_VOLUME = 0.8;

const presetId = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export function loadSession(storage?: Storage | null): SessionState | null {
  let data: unknown;
  try {
    const text = resolveStorage(storage)?.getItem(SESSION_KEY);
    if (!text) return null;
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data) || data.version !== VERSION || !isRecord(data.slots)) return null;

  const a = normalizeSettings(data.slots.A)?.settings;
  const b = normalizeSettings(data.slots.B)?.settings;
  if (!a && !b) return null;
  const ids = isRecord(data.presetIds) ? data.presetIds : {};
  const { volume } = data;
  return {
    slots: { A: a ?? FLAT_SETTINGS, B: b ?? FLAT_SETTINGS },
    presetIds: { A: a ? presetId(ids.A) : null, B: b ? presetId(ids.B) : null },
    activeSlot: data.activeSlot === 'B' ? 'B' : 'A',
    volume:
      typeof volume === 'number' && Number.isFinite(volume)
        ? clamp(volume, { min: 0, max: 1 })
        : DEFAULT_VOLUME,
    loop: data.loop === true,
  };
}

export function saveSession(state: SessionState, storage?: Storage | null): void {
  try {
    resolveStorage(storage)?.setItem(SESSION_KEY, JSON.stringify({ version: VERSION, ...state }));
  } catch {
    // Restoring the session is a convenience; a full or blocked storage must not break the app.
  }
}
