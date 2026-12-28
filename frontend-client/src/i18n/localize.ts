import type { LocaleCode } from './types';
import { DEFAULT_LOCALE, LOCALE_REGISTRY } from './registry';

export function normalizeLang(lang?: string): LocaleCode {
  const short = (lang || DEFAULT_LOCALE).slice(0, 2).toLowerCase() as LocaleCode;
  return LOCALE_REGISTRY.some((l) => l.code === short) ? short : DEFAULT_LOCALE;
}

export function pickLocalized(
  source: Record<string, unknown> | null | undefined,
  baseField: string,
  lang?: string
): string {
  if (!source) return '';
  const code = normalizeLang(lang);

  const translations = source.translations as Record<string, Record<string, string>> | undefined;
  if (translations && translations[code] && translations[code][baseField]) {
    return translations[code][baseField];
  }

  const suffix = code.charAt(0).toUpperCase() + code.slice(1);
  const directKey = `${baseField}${suffix}`;
  if (typeof source[directKey] === 'string' && (source[directKey] as string).trim() !== '') {
    return source[directKey] as string;
  }

  if (code !== 'vi') {
    const enKey = `${baseField}En`;
    if (typeof source[enKey] === 'string' && (source[enKey] as string).trim() !== '') {
      return source[enKey] as string;
    }
  }

  const viKey = `${baseField}Vi`;
  if (typeof source[viKey] === 'string' && (source[viKey] as string).trim() !== '') {
    return source[viKey] as string;
  }

  if (typeof source[baseField] === 'string') {
    return source[baseField] as string;
  }

  return '';
}

export function formatVnd(amount: number, lang?: string): string {
  const code = normalizeLang(lang);
  const locale = code === 'vi' ? 'vi-VN' : 'en-US';
  const formatted = new Intl.NumberFormat(locale).format(Math.round(amount || 0));
  return code === 'vi' ? `${formatted}đ` : `${formatted} VND`;
}
