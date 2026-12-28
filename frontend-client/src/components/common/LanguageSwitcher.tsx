import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { ENABLED_LOCALES } from '@/i18n/registry';
import { setAppLanguage } from '@/i18n';
import { normalizeLang } from '@/i18n/localize';

interface LanguageSwitcherProps {
  variant?: 'light' | 'dark';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'light',
  className = '',
}) => {
  const { i18n } = useTranslation();
  const currentCode = normalizeLang(i18n.language);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (ENABLED_LOCALES.length <= 2) {
    return (
      <div
        role="group"
        aria-label="Language"
        className={`inline-flex items-center rounded-md border p-0.5 text-xs font-medium ${
          variant === 'dark'
            ? 'border-white/25 bg-white/10 text-white/80'
            : 'border-border-hairline bg-surface text-on-surface-muted'
        } ${className}`}
      >
        {ENABLED_LOCALES.map((loc) => {
          const active = loc.code === currentCode;
          return (
            <button
              key={loc.code}
              type="button"
              aria-pressed={active}
              aria-label={loc.nativeName}
              onClick={() => setAppLanguage(loc.code)}
              className={`min-w-[36px] min-h-[34px] px-2.5 rounded-sm transition-colors ${
                active
                  ? variant === 'dark'
                    ? 'bg-white/20 text-white font-semibold'
                    : 'bg-surface-card text-primary font-semibold shadow-sm'
                  : variant === 'dark'
                  ? 'text-white/75 hover:text-white'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              {loc.shortLabel}
            </button>
          );
        })}
      </div>
    );
  }

  const activeLocale = ENABLED_LOCALES.find((l) => l.code === currentCode) || ENABLED_LOCALES[0];

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-label="Language"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-md border px-3 min-h-[38px] text-xs font-medium transition-colors ${
          variant === 'dark'
            ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
            : 'border-border-hairline bg-surface text-on-surface hover:bg-surface-warm'
        }`}
      >
        <Globe className="w-3.5 h-3.5" />
        <span>{activeLocale.shortLabel}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-40 rounded-md border border-border-hairline bg-surface-card py-1 shadow-lg z-50">
          {ENABLED_LOCALES.map((loc) => {
            const active = loc.code === currentCode;
            return (
              <button
                key={loc.code}
                type="button"
                onClick={() => {
                  setAppLanguage(loc.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs transition-colors ${
                  active ? 'bg-primary-tint text-primary font-semibold' : 'text-on-surface hover:bg-surface'
                }`}
              >
                <span>{loc.nativeName}</span>
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
