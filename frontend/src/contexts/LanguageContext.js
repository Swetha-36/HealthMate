import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { SUPPORTED_LOCALES, getLocaleMeta, translate } from '../constants/i18n';
import { useAppData } from '../hooks/useAppData';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { preferences, updatePreferences } = useAppData();
  const language =
    preferences?.language && ['en', 'hi', 'te'].includes(preferences.language)
      ? preferences.language
      : 'en';
  const meta = getLocaleMeta(language);

  const setLanguage = useCallback(
    async (nextCode) => {
      const safe = ['en', 'hi', 'te'].includes(nextCode) ? nextCode : 'en';
      await updatePreferences({ language: safe });
      return safe;
    },
    [updatePreferences]
  );

  const t = useCallback(
    (key, fallback = null) => translate(language, key, fallback),
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      speechLang: meta.speechLang,
      locales: SUPPORTED_LOCALES,
    }),
    [language, setLanguage, t, meta.speechLang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

const DEFAULT_LANGUAGE = {
  language: 'en',
  setLanguage: async () => 'en',
  t: (key, fallback = null) => translate('en', key, fallback),
  speechLang: 'en-IN',
  locales: SUPPORTED_LOCALES,
};

export function useLanguage() {
  return useContext(LanguageContext) || DEFAULT_LANGUAGE;
}
