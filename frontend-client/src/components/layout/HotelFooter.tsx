import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useHotel } from '@/context/HotelContext';
import { pickLocalized } from '@/i18n/localize';
import { BrandLogo } from '../common/BrandLogo';

export const HotelFooter: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { data } = useHotel();
  const hotel = data?.hotel;
  const address = hotel
    ? pickLocalized(hotel as unknown as Record<string, unknown>, 'address', i18n.language)
    : '18 Đường Trần Hưng Đạo, Phường 10, TP. Đà Lạt';
  const phone = hotel?.phone || '0845 617 216';
  const email = hotel?.email || 'devnmarketvn@gmail.com';
  const utils = data?.utilities;
  const operatingHours = utils?.checkInTime
    ? i18n.language.startsWith('en')
      ? `Check-in ${utils.checkInTime} · Check-out ${utils.checkOutTime} · Breakfast ${utils.breakfastHours}`
      : `Nhận phòng ${utils.checkInTime} · Trả phòng ${utils.checkOutTime} · Bữa sáng ${utils.breakfastHours}`
    : t('home.footerHours');
  const copyrightText = data?.siteProfile?.copyrightText || '© 2026 devnmarket. All rights reserved.';

  return (
    <footer className="bg-primary dark:bg-[#09120F] dark:border-t dark:border-border-hairline text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 pt-12 pb-20 sm:pb-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-5 space-y-3">
          <BrandLogo variant="dark" />
          <p className="text-xs text-white/85 leading-relaxed max-w-sm">
            {address}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85">
            <a href={`tel:${phone.replace(/\s+/g, '')}`} className="hover:text-accent transition-colors underline underline-offset-4 decoration-white/30">
              {phone}
            </a>
            <a href={`mailto:${email}`} className="hover:text-accent transition-colors underline underline-offset-4 decoration-white/30">
              {email}
            </a>
          </div>
        </div>

        <div className="md:col-span-3 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">{t('contact.hoursLabel')}</p>
          <p className="text-xs text-white/85 leading-relaxed">{operatingHours}</p>
        </div>

        <div className="md:col-span-4 flex flex-col md:items-end gap-4">
          <nav aria-label="Footer navigation" className="flex flex-wrap md:justify-end gap-x-5 gap-y-2 text-xs text-white/90">
            <Link to="/booking" className="hover:text-accent transition-colors">{t('nav.booking')}</Link>
            <Link to="/dining" className="hover:text-accent transition-colors">{t('nav.dining')}</Link>
            <Link to="/services" className="hover:text-accent transition-colors">{t('nav.services')}</Link>
            <Link to="/qr" className="hover:text-accent transition-colors">{t('nav.qrRoom')}</Link>
            <Link to="/contact" className="hover:text-accent transition-colors">{t('nav.contact')}</Link>
          </nav>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
            <span>{copyrightText}</span>
            <span aria-hidden="true">·</span>
            <a href="/admin/" className="hover:text-accent transition-colors">
              {t('nav.adminPortal')}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
