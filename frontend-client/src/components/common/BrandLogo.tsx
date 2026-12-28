import React from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/context/ThemeContext';
import logoLight from '@/assets/logo.png';
import logoDark from '@/assets/logo-dark.png';

interface BrandLogoProps {
  variant?: 'auto' | 'light' | 'dark';
  stars?: number;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'auto' }) => {
  const { t } = useTranslation();
  const { isDark } = useTheme();
  const useDarkAsset = variant === 'dark' || (variant === 'auto' && isDark);

  return (
    <span className="group inline-flex items-center select-none">
      <img
        src={useDarkAsset ? logoDark : logoLight}
        alt={`DevnMarket · ${t('brand.fullName')}`}
        className="h-9 sm:h-10 w-auto object-contain transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </span>
  );
};
