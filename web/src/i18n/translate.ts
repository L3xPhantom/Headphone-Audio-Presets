import type { Language } from '../contracts.ts';
import { en, type MessageKey, type Messages } from './en.ts';
import { es } from './es.ts';
import { ro } from './ro.ts';

export const DICTIONARIES: Record<Language, Messages> = { ro, en, es };

export type Params = Record<string, string | number>;

export function translate(language: Language, key: MessageKey, params?: Params): string {
  const text = DICTIONARIES[language][key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
}

/** Signed gain such as "+3.5 dB" or, in Romanian and Spanish, "+3,5 dB". */
export function formatDb(language: Language, value: number): string {
  const number = new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(value);
  return `${number.replace('-', '−')} dB`;
}

export function formatNumber(language: Language, value: number, digits = 2): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: digits, useGrouping: false }).format(value);
}

export function formatHz(language: Language, hz: number): string {
  return hz >= 1000 ? `${formatNumber(language, hz / 1000)} kHz` : `${formatNumber(language, hz, 0)} Hz`;
}

export function formatPercent(language: Language, ratio: number): string {
  return new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);
}

export function formatTime(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
