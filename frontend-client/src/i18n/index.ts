import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LOCALE, isSupportedLocale, LOCALE_RESOURCES } from './registry';

const STORAGE_KEY = 'hotelix_lang';

const initialLang = (() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isSupportedLocale(saved)) {
      return saved.slice(0, 2).toLowerCase();
    }
  } catch {
    return DEFAULT_LOCALE;
  }
  return DEFAULT_LOCALE;
})();

i18n.use(initReactI18next).init({
  resources: LOCALE_RESOURCES as Record<string, { translation: Record<string, unknown> }>,
  lng: initialLang,
  fallbackLng: DEFAULT_LOCALE,
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang;
}

export function setAppLanguage(code: string): void {
  if (!isSupportedLocale(code)) return;
  const next = code.slice(0, 2).toLowerCase();
  i18n.changeLanguage(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
  } catch {
    return;
  }
}

export default i18n;
