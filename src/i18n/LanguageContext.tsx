import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Language, translate } from './translate';

const LANGUAGE_KEY = '@KrishiCart:language';

// For alerts, which are raised outside of rendering; always the same as the context's language
let currentLanguage: Language = 'en';

type LanguageContextType = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (text: string) => string;
};

const LanguageContext = createContext<LanguageContextType>({ language: 'en', setLanguage: () => {}, t: (text) => text });

// The chosen language, kept on this device so it works without signing in
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setState] = useState<Language>('en');

  useEffect(() => {
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((saved) => {
        if (saved !== 'kn') return;
        currentLanguage = 'kn';
        setState('kn');
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback((next: Language) => {
    currentLanguage = next;
    setState(next);
    AsyncStorage.setItem(LANGUAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo(() => ({ language, setLanguage, t: (text: string) => translate(text, language) }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

// In the chosen language, for code outside of components
export function translateNow(text: string): string {
  return translate(text, currentLanguage);
}

// A message with an OK button. React Native's own Alert does nothing in a browser, so the web gets the browser's
export function showMessage(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${translateNow(title)}\n${translateNow(message)}`);
  else Alert.alert(translateNow(title), translateNow(message), [{ text: translateNow('OK') }]);
}
