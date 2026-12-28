import { LIMITS } from '../contracts.ts';

export const FALLBACK_NAME = 'Preset';

/** Keeps at most `max` code points, so a surrogate pair is never cut. */
export function truncate(text: string, max: number): string {
  return Array.from(text).slice(0, max).join('').trimEnd();
}

/** Returns '' when nothing usable is left. */
export function sanitizeName(input: unknown): string {
  if (typeof input !== 'string') return '';
  const clean = input
    .slice(0, 1000)
    .replace(/[\t\n\v\f\r\u0085\u2028\u2029]+/g, ' ')
    // Controls, lone surrogates, BOM and bidirectional marks, embeddings, overrides, isolates.
    .replace(/[\p{Cc}\p{Cs}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return truncate(clean, LIMITS.nameLength);
}

const RESERVED = /^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[0-9¹²³])$/i;

export function toFileName(name: string, extension: 'json' | 'txt'): string {
  let base = sanitizeName(name)
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/^[. ]+|[. ]+$/g, '');
  if (!base) base = 'preset';
  // Windows also reserves "NUL.anything".
  if (RESERVED.test((base.split('.')[0] ?? '').trimEnd())) base = `_${base}`;
  return `${base}.${extension}`;
}
