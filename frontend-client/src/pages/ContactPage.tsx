import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Phone, Mail, Clock, Send, Navigation, ExternalLink } from 'lucide-react';
import { useHotel } from '@/context/HotelContext';
import { useToast } from '@/context/ToastContext';
import { hotelService } from '@/services/hotelService';
import { pickLocalized } from '@/i18n/localize';
import { isValidEmail, isValidPhone } from '@/utils/date';
import { Reveal } from '@/components/common/Reveal';

export const ContactPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { data } = useHotel();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const hotel = data?.hotel;
  const address = hotel
    ? pickLocalized(hotel as unknown as Record<string, unknown>, 'address', i18n.language)
    : '18 Đường Trần Hưng Đạo, Phường 10, TP. Đà Lạt, Lâm Đồng';
  const mapQuery = encodeURIComponent(
    hotel?.addressVi || '18 Đường Trần Hưng Đạo, Phường 10, TP. Đà Lạt, Lâm Đồng'
  );
  const mapEmbedUrl = `https://maps.google.com/maps?q=${mapQuery}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
  const googleMapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${mapQuery}`;
  const hotline = hotel?.phone || '0845 617 216';
  const hotelEmail = hotel?.email || 'devnmarketvn@gmail.com';
  const utils = data?.utilities;
  const operatingHours = utils?.checkInTime
    ? i18n.language.startsWith('en')
      ? `Check-in ${utils.checkInTime} · Check-out ${utils.checkOutTime} · Breakfast ${utils.breakfastHours}`
      : `Nhận phòng ${utils.checkInTime} · Trả phòng ${utils.checkOutTime} · Bữa sáng ${utils.breakfastHours}`
    : t('home.footerHours');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = t('booking.validationName');
    if (!isValidPhone(phone)) errs.phone = t('booking.validationPhone');
    if (!isValidEmail(email)) errs.email = t('booking.validationEmail');
    if (!message.trim()) errs.message = t('contact.validationMessage');

    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await hotelService.submitContact({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        message: message.trim(),
      });
      showToast(t('contact.sentSuccess'), 'success');
      setFullName('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-14 py-12 space-y-10 animate-step">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-on-surface tracking-[-0.015em]">
          {t('contact.title')}
        </h1>
        <p className="text-sm text-on-surface-muted mt-2 leading-relaxed">{t('contact.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 rounded-xl bg-surface-card border border-border-hairline p-6 divide-y divide-border-hairline">
          <div className="pb-5 flex items-start gap-3.5">
            <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                {t('contact.addressLabel')}
              </p>
              <p className="text-sm text-on-surface leading-relaxed">{address}</p>
              <a
                href={googleMapsDirUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink hover:text-primary transition-colors pt-0.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{t('contact.directionsShort')}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="py-5 flex items-start gap-3.5">
            <Phone className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                {t('contact.hotlineLabel')}
              </p>
              <a
                href={`tel:${hotline.replace(/\s+/g, '')}`}
                className="text-sm font-semibold text-primary hover:text-accent-ink underline underline-offset-4 mt-1 inline-block tabular-nums"
              >
                {hotline}
              </a>
            </div>
          </div>

          <div className="py-5 flex items-start gap-3.5">
            <Mail className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                {t('common.email')}
              </p>
              <a
                href={`mailto:${hotelEmail}`}
                className="text-sm font-medium text-primary hover:text-accent-ink underline underline-offset-4 mt-1 inline-block"
              >
                {hotelEmail}
              </a>
            </div>
          </div>

          <div className="pt-5 flex items-start gap-3.5">
            <Clock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                {t('contact.hoursLabel')}
              </p>
              <p className="text-sm text-on-surface mt-1 leading-relaxed">{operatingHours}</p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 rounded-xl bg-surface-card border border-border-hairline p-6 sm:p-7 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-on-surface">{t('contact.formTitle')}</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ct-name" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                {t('common.fullName')} *
              </label>
              <input
                id="ct-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setErrors((p) => ({ ...p, fullName: '' }));
                }}
                aria-invalid={Boolean(errors.fullName)}
                className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                  errors.fullName ? 'border-red-500' : 'border-border-hairline'
                }`}
              />
              {errors.fullName && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="ct-phone" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                {t('common.phone')} *
              </label>
              <input
                id="ct-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setErrors((p) => ({ ...p, phone: '' }));
                }}
                aria-invalid={Boolean(errors.phone)}
                className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                  errors.phone ? 'border-red-500' : 'border-border-hairline'
                }`}
              />
              {errors.phone && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{errors.phone}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ct-email" className="block text-xs font-medium text-on-surface-muted mb-1.5">
              {t('common.email')}
            </label>
            <input
              id="ct-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((p) => ({ ...p, email: '' }));
              }}
              aria-invalid={Boolean(errors.email)}
              className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                errors.email ? 'border-red-500' : 'border-border-hairline'
              }`}
            />
            {errors.email && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="ct-msg" className="block text-xs font-medium text-on-surface-muted mb-1.5">
              {t('contact.messageLabel')} *
            </label>
            <textarea
              id="ct-msg"
              rows={4}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setErrors((p) => ({ ...p, message: '' }));
              }}
              aria-invalid={Boolean(errors.message)}
              className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                errors.message ? 'border-red-500' : 'border-border-hairline'
              }`}
            />
            {errors.message && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{errors.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? t('common.loading') : t('contact.sendBtn')}</span>
          </button>
        </form>
      </div>

      <Reveal>
        <section className="rounded-xl bg-surface-card border border-border-hairline overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-on-surface">
                {t('contact.mapTitle')}
              </h2>
              <p className="text-xs text-on-surface-muted mt-1 leading-relaxed">
                {t('contact.mapSubtitle')}
              </p>
            </div>
            <a
              href={googleMapsDirUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md btn-champagne text-xs sm:text-sm font-semibold shrink-0"
            >
              <Navigation className="w-4 h-4" />
              <span>{t('contact.openGoogleMaps')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="w-full h-[340px] sm:h-[420px] bg-surface-warm">
            <iframe
              title={t('contact.mapTitle')}
              src={mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full border-0 dark:brightness-90 dark:contrast-[1.04]"
              allowFullScreen
            />
          </div>
        </section>
      </Reveal>
    </div>
  );
};
