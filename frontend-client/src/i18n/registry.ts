import type { LocaleCode, LocaleConfig } from './types';
import { vi } from './locales/vi';
import { en } from './locales/en';

export const DEFAULT_LOCALE: LocaleCode = 'vi';

export const LOCALE_REGISTRY: LocaleConfig[] = [
  { code: 'vi', shortLabel: 'VI', nativeName: 'Tiếng Việt', enabled: true, numberLocale: 'vi-VN' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English', enabled: true, numberLocale: 'en-US' },
  { code: 'ja', shortLabel: 'JA', nativeName: '日本語', enabled: false, numberLocale: 'ja-JP' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français', enabled: false, numberLocale: 'fr-FR' },
  { code: 'zh', shortLabel: 'ZH', nativeName: '中文', enabled: false, numberLocale: 'zh-CN' },
];

export const ENABLED_LOCALES = LOCALE_REGISTRY.filter((item) => item.enabled);

export const LOCALE_RESOURCES: Partial<Record<LocaleCode, { translation: Record<string, unknown> }>> = {
  vi: { translation: vi as unknown as Record<string, unknown> },
  en: { translation: en as unknown as Record<string, unknown> },
};

export function isSupportedLocale(value: string | null | undefined): value is LocaleCode {
  if (!value) return false;
  const normalized = value.slice(0, 2).toLowerCase();
  return ENABLED_LOCALES.some((item) => item.code === normalized);
}
