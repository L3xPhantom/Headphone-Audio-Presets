import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../contracts.ts';
import { detectLanguage } from './language.ts';
import { DICTIONARIES, formatDb, formatHz, formatTime, translate } from './translate.ts';

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('language detection', () => {
  it('prefers the stored choice, then the browser list, then English', () => {
    expect(detectLanguage(['es-ES'], 'ro')).toBe('ro');
    expect(detectLanguage(['fr-FR', 'es-AR', 'ro'], null)).toBe('es');
    expect(detectLanguage(['RO'], 'fr')).toBe('ro');
    expect(detectLanguage(['de'], null)).toBe('en');
  });
});

describe('dictionaries', () => {
  it.each(LANGUAGES)('%s has every key, with text and the same placeholders', (language) => {
    const dictionary = DICTIONARIES[language];
    expect(Object.keys(dictionary).sort()).toEqual(Object.keys(DICTIONARIES.en).sort());
    for (const [key, english] of Object.entries(DICTIONARIES.en)) {
      const text = dictionary[key as keyof typeof dictionary];
      expect(text.trim(), key).not.toBe('');
      expect(placeholders(text), key).toEqual(placeholders(english));
    }
  });

  it('writes Romanian with comma-below letters', () => {
    expect(Object.values(DICTIONARIES.ro).join(' ')).not.toMatch(/[şţŞŢ]/);
  });

  it('fills placeholders and formats numbers for the language', () => {
    expect(translate('en', 'presets.saved', { name: 'X' })).toBe('“X” saved.');
    expect(formatDb('en', 3.5)).toBe('+3.5 dB');
    expect(formatDb('ro', -6.2)).toBe('−6,2 dB');
    expect(formatDb('es', 0)).toBe('0,0 dB');
    expect(formatHz('en', 16000)).toBe('16 kHz');
    expect(formatTime(75.9)).toBe('1:15');
  });
});
