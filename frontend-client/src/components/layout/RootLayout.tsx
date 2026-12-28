import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { HotelHeader } from './HotelHeader';
import { HotelFooter } from './HotelFooter';
import { AiChatWidget } from '../common/AiChatWidget';
import { BackToTopButton } from '../common/BackToTopButton';
import { useHotel } from '@/context/HotelContext';

export const RootLayout: React.FC = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const { error, reload } = useHotel();

  useEffect(() => {
    const path = location.pathname;
    const brand = t('brand.fullName');
    if (path.startsWith('/booking/payment')) {
      document.title = `${t('booking.paymentTitle')} — ${brand}`;
    } else if (path.startsWith('/booking')) {
      document.title = `${t('booking.title')} — ${brand}`;
    } else if (path.startsWith('/dining')) {
      document.title = `${t('dining.title')} — ${brand}`;
    } else if (path.startsWith('/services')) {
      document.title = `${t('servicesPage.title')} — ${brand}`;
    } else if (path.startsWith('/contact')) {
      document.title = `${t('contact.title')} — ${brand}`;
    } else if (path.startsWith('/qr')) {
      document.title = `${t('qrAccess.title')} — ${brand}`;
    } else if (path.startsWith('/rooms/')) {
      document.title = `${t('nav.rooms')} — ${brand}`;
    } else {
      document.title = `${brand} — ${t('brand.tagline')}`;
    }
  }, [location.pathname, t]);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-md focus:bg-primary focus:text-white focus:text-sm focus:font-semibold"
      >
        {t('nav.skipToContent')}
      </a>
      <HotelHeader />
      {error && (
        <div role="alert" className="bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900/70 px-4 sm:px-8 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-red-900 dark:text-red-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <span><strong>{t('common.loadErrorTitle')}:</strong> {t('common.loadErrorDesc')}</span>
            </div>
            <button
              type="button"
              onClick={reload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-surface-card border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 font-semibold hover:bg-red-100 dark:hover:bg-red-950/80 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('common.retry')}</span>
            </button>
          </div>
        </div>
      )}
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <HotelFooter />
      <BackToTopButton />
      <AiChatWidget mode="floating" />
    </div>
  );
};
