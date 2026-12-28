import { normalizeLang } from '@/i18n/localize';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addLocalDays(offsetDays: number, baseIso?: string): string {
  const base = baseIso ? parseLocalIsoDate(baseIso) : new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() + offsetDays);
  return toLocalIsoDate(base);
}

export function parseLocalIsoDate(iso: string): Date {
  const parts = iso.split('-').map((p) => Number(p));
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }
  return new Date();
}

export function diffNights(checkInIso: string, checkOutIso: string): number {
  const start = parseLocalIsoDate(checkInIso).getTime();
  const end = parseLocalIsoDate(checkOutIso).getTime();
  return Math.round((end - start) / 86400000);
}

export function formatDisplayDate(iso: string, lang: string): string {
  if (!iso) return '';
  const d = parseLocalIsoDate(iso.slice(0, 10));
  const code = normalizeLang(lang);
  return new Intl.DateTimeFormat(code === 'vi' ? 'vi-VN' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDisplayDateTime(value: string | null | undefined, lang: string): string {
  if (!value) return '';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return value;
  const code = normalizeLang(lang);
  return new Intl.DateTimeFormat(code === 'vi' ? 'vi-VN' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

export function toLocalDateTimeInputMin(minutesAhead = 15): string {
  const d = new Date(Date.now() + minutesAhead * 60000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/[\s().-]/g, '');
  return /^\+?\d{9,15}$/.test(digits);
}

export function isValidEmail(value: string): boolean {
  if (!value.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
