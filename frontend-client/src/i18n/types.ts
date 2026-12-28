export type LocaleCode = 'vi' | 'en' | 'ja' | 'fr' | 'zh';

export interface LocaleConfig {
  code: LocaleCode;
  shortLabel: string;
  nativeName: string;
  enabled: boolean;
  numberLocale: string;
}

export type DeepStringRecord<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringRecord<T[K]>;
};
