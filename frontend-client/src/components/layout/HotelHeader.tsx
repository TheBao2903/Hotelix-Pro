import React, { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarCheck2, QrCode, Menu, X } from 'lucide-react';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { ThemeToggle } from '../common/ThemeToggle';
import { BrandLogo } from '../common/BrandLogo';

export const HotelHeader: React.FC = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const navLinks = [
    { to: '/', label: t('nav.space'), end: true },
    { to: '/booking', label: t('nav.rooms'), end: false },
    { to: '/dining', label: t('nav.dining'), end: false },
    { to: '/services', label: t('nav.services'), end: false },
    { to: '/contact', label: t('nav.contact'), end: false },
  ];

  return (
    <header className="sticky top-0 z-30 bg-surface-card/95 backdrop-blur-md border-b border-border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 h-[74px] flex items-center justify-between gap-4">
        <Link to="/" aria-label={t('brand.fullName')} className="shrink-0">
          <BrandLogo variant="auto" />
        </Link>

        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-7">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative py-1 text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-primary font-semibold after:absolute after:left-0 after:right-0 after:-bottom-1 after:h-[2px] after:bg-accent-ink after:rounded-full'
                    : 'text-on-surface-muted hover:text-primary'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <LanguageSwitcher />
          <Link
            to="/qr"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-border-hairline bg-surface text-on-surface text-xs font-semibold hover:border-primary/40 hover:text-primary transition-colors"
          >
            <QrCode className="w-3.5 h-3.5 text-accent-ink" />
            <span>{t('nav.qrRoom')}</span>
          </Link>
          <Link
            to="/booking"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md btn-champagne text-sm font-semibold"
          >
            <CalendarCheck2 className="w-4 h-4" />
            <span>{t('nav.booking')}</span>
          </Link>
        </div>

        <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeToggle />
          <LanguageSwitcher />
          <Link
            to="/booking"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md btn-champagne text-xs font-semibold"
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            <span>{t('nav.booking')}</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            className="w-11 h-11 rounded-md border border-border-hairline bg-surface flex items-center justify-center text-on-surface hover:border-primary/40 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-border-hairline bg-surface-card px-4 sm:px-8 py-4 space-y-2 shadow-lg animate-step">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block px-3.5 py-3 rounded-md text-sm font-medium ${
                  isActive ? 'bg-primary-tint text-primary font-semibold' : 'text-on-surface hover:bg-surface'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-border-hairline">
            <Link
              to="/booking"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-md btn-champagne text-sm font-semibold"
            >
              <CalendarCheck2 className="w-4 h-4" />
              <span>{t('nav.booking')}</span>
            </Link>
            <Link
              to="/qr"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors"
            >
              <QrCode className="w-4 h-4 text-accent" />
              <span>{t('nav.qrRoom')}</span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
