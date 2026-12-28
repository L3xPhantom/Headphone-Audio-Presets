import { LIMITS, type FilterType, type ImportResult, type PresetDraft } from '../contracts.ts';
import { FALLBACK_NAME, sanitizeName } from './names.ts';
import { normalizeSettings, validSettings } from './settings.ts';

const VERSION = 1;
/** Far above the largest preset the app can produce (32 filters, about 2000 characters). */
export const MAX_FRAGMENT_LENGTH = 8192;
/** Array index is the wire code. */
const TYPES: readonly FilterType[] = ['peaking', 'lowshelf', 'highshelf'];

function toBase64Url(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Throws on damaged input. */
function fromBase64Url(data: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(data)) throw new Error('not base64url');
  const binary = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function encodeShareFragment(draft: PresetDraft): string {
  const { preamp, tone, bands, filters } = validSettings(draft.settings);
  const payload = [
    VERSION,
    sanitizeName(draft.name) || FALLBACK_NAME,
    preamp,
    [tone.bass, tone.voice, tone.treble],
    bands,
    filters.map((f) => [TYPES.indexOf(f.type), f.frequency, f.gain, f.q]),
  ];
  return `#p=${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeShareFragment(hash: string): ImportResult<PresetDraft> | null {
  const part = hash
    .replace(/^#/, '')
    .split('&')
    .find((p) => p.startsWith('p='));
  if (part === undefined) return null;
  const data = part.slice(2);
  if (data.length > MAX_FRAGMENT_LENGTH) return { ok: false, error: 'too-large' };

  const invalid = { ok: false, error: 'invalid-link' } as const;
  let payload: unknown;
  try {
    payload = JSON.parse(fromBase64Url(data));
  } catch {
    return invalid;
  }
  if (!Array.isArray(payload) || typeof payload[0] !== 'number') return invalid;
  if (payload[0] !== VERSION) return { ok: false, error: 'unsupported-version' };
  const [, name, preamp, tone, bands, filters] = payload as unknown[];
  if (typeof name !== 'string' || !Array.isArray(tone) || !Array.isArray(filters)) return invalid;
  if (filters.length > LIMITS.maxFilters || !filters.every(Array.isArray)) return invalid;

  const result = normalizeSettings({
    preamp,
    tone: { bass: tone[0], voice: tone[1], treble: tone[2] },
    bands,
    filters: (filters as unknown[][]).map(([type, frequency, gain, q]) => ({
      type: TYPES[type as number],
      frequency,
      gain,
      q,
    })),
  });
  if (!result) return invalid;
  return {
    ok: true,
    value: { name: sanitizeName(name) || FALLBACK_NAME, settings: result.settings },
    warnings: result.clamped ? ['values-clamped'] : [],
  };
}

export function buildShareUrl(draft: PresetDraft, base: string): string {
  const fragment = encodeShareFragment(draft);
  try {
    const url = new URL(base);
    url.search = '';
    url.hash = fragment;
    return url.toString();
  } catch {
    return (base.split(/[?#]/)[0] ?? '') + fragment;
  }
}
