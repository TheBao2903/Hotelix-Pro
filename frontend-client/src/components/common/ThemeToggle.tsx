import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/context/ThemeContext';

interface ThemeToggleProps {
  variant?: 'light' | 'dark';
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ variant = 'light', className = '' }) => {
  const { t } = useTranslation();
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? t('nav.switchToLight') : t('nav.switchToDark');

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className={`inline-flex items-center justify-center rounded-md border transition-colors shrink-0 ${
        variant === 'dark'
          ? 'w-10 h-10 rounded-full border-white/20 bg-white/10 text-accent hover:bg-white/20'
          : 'w-[38px] h-[38px] border-border-hairline bg-surface text-on-surface hover:border-primary/40 hover:text-primary'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-accent" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </button>
  );
};
