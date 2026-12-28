import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Language } from '../contracts.ts';
import { I18nContext, type I18n } from './context.ts';
import { detectLanguage, readStoredLanguage, storeLanguage } from './language.ts';
import { formatDb, formatHz, formatNumber, formatPercent, translate } from './translate.ts';

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: Language }) {
  const [language, setLanguage] = useState<Language>(
    () => initial ?? detectLanguage(navigator.languages, readStoredLanguage()),
  );

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = translate(language, 'app.title');
  }, [language]);

  const value = useMemo<I18n>(
    () => ({
      language,
      setLanguage(next) {
        storeLanguage(next);
        setLanguage(next);
      },
      t: (key, params) => translate(language, key, params),
      db: (gain) => formatDb(language, gain),
      hz: (frequency) => formatHz(language, frequency),
      number: (n, digits) => formatNumber(language, n, digits),
      percent: (ratio) => formatPercent(language, ratio),
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
