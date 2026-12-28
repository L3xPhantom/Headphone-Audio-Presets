import type { ImportResult, ImportWarningCode, PresetDraft } from '../contracts.ts';
import { FALLBACK_NAME, sanitizeName } from './names.ts';
import { isRecord, normalizeSettings, validSettings } from './settings.ts';

const FORMAT = 'soundpreset-studio';
const VERSION = 1;
export const MAX_JSON_LENGTH = 4_000_000;
export const MAX_JSON_PRESETS = 1000;

export function exportJson(presets: readonly PresetDraft[]): string {
  const document = {
    format: FORMAT,
    version: VERSION,
    presets: presets.map((p) => ({
      name: sanitizeName(p.name) || FALLBACK_NAME,
      settings: validSettings(p.settings),
    })),
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

export function importJson(text: string): ImportResult<PresetDraft[]> {
  if (text.length > MAX_JSON_LENGTH) return { ok: false, error: 'too-large' };
  const body = text.replace(/^\uFEFF/, '').trim();
  if (!body) return { ok: false, error: 'empty' };

  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
  if (!isRecord(data) || data.format !== FORMAT) return { ok: false, error: 'unknown-format' };
  if (data.version !== VERSION) return { ok: false, error: 'unsupported-version' };
  if (!Array.isArray(data.presets)) return { ok: false, error: 'invalid-settings' };

  const warnings = new Set<ImportWarningCode>();
  if (data.presets.length > MAX_JSON_PRESETS) warnings.add('presets-skipped');
  const drafts: PresetDraft[] = [];
  for (const item of (data.presets as unknown[]).slice(0, MAX_JSON_PRESETS)) {
    const name = isRecord(item) ? sanitizeName(item.name) : '';
    const result = isRecord(item) ? normalizeSettings(item.settings) : null;
    if (!name || !result) {
      warnings.add('presets-skipped');
      continue;
    }
    if (result.clamped) warnings.add('values-clamped');
    drafts.push({ name, settings: result.settings });
  }
  if (drafts.length === 0) return { ok: false, error: 'invalid-settings' };
  return { ok: true, value: drafts, warnings: [...warnings] };
}
