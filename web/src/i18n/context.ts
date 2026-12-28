import { createContext, useContext } from 'react';
import type { Language } from '../contracts.ts';
import type { MessageKey } from './en.ts';
import type { Params } from './translate.ts';

export interface I18n {
  language: Language;
  setLanguage(language: Language): void;
  t(key: MessageKey, params?: Params): string;
  db(gain: number): string;
  hz(frequency: number): string;
  number(value: number, digits?: number): string;
  percent(ratio: number): string;
}

export const I18nContext = createContext<I18n | null>(null);

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n needs an I18nProvider');
  return value;
}
