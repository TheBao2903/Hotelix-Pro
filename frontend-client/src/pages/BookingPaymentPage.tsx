import React, { useEffect, useState, useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  QrCode,
  ArrowLeft,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { formatDisplayDate } from '@/utils/date';
import { useToast } from '@/context/ToastContext';
import type { ReservationDetail } from '@/types/hotel';

export const BookingPaymentPage: React.FC = () => {
  const { bookingCode } = useParams<{ bookingCode: string }>();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();

  const initialState = (location.state as { reservation?: ReservationDetail } | null)?.reservation || null;
  const [reservation, setReservation] = useState<ReservationDetail | null>(initialState);
  const [loading, setLoading] = useState(!initialState);
  const [checkingNow, setCheckingNow] = useState(false);

  const fetchStatus = useCallback(
    async (silent = false) => {
      if (!bookingCode) return;
      if (!silent) setCheckingNow(true);
      try {
        const res = await hotelService.lookupReservation({ code: bookingCode });
        setReservation(res);
      } catch (e) {
        if (!silent) {
          showToast((e as Error).message, 'error');
        }
      } finally {
        setLoading(false);
        if (!silent) setCheckingNow(false);
      }
    },
    [bookingCode, showToast]
  );

  useEffect(() => {
    if (!reservation && bookingCode) {
      fetchStatus(true);
    }
  }, [bookingCode, reservation, fetchStatus]);

  const isWaitingVietQr =
    reservation?.paymentMethod === 'vietqr_sepay' &&
    reservation?.paymentStatus === 'unpaid' &&
    reservation?.depositAmount > 0 &&
    reservation?.status !== 'cancelled';

  useEffect(() => {
    if (!isWaitingVietQr) return;
    const timer = window.setInterval(() => {
      fetchStatus(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isWaitingVietQr, fetchStatus]);

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text);
    showToast(t('common.copied'), 'info');
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-on-surface-muted">
        {t('common.loading')}
      </div>
    );
  }

  if (!reservation) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-on-surface-muted">{t('qrAccess.errLookupNotFound')}</p>
        <Link to="/booking" className="text-sm font-semibold text-primary hover:underline">
          {t('common.backHome')}
        </Link>
      </div>
    );
  }

  const isConfirmedPaid =
    reservation.paymentStatus === 'deposit_paid' || reservation.paymentStatus === 'paid';
  const isPayAtHotel = reservation.paymentMethod === 'pay_at_hotel';
  const roomName = pickLocalized(
    { nameVi: reservation.roomTypeName, nameEn: reservation.roomTypeNameEn },
    'name',
    i18n.language
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-12 space-y-6 animate-step">
      <div
        className={`rounded-xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isConfirmedPaid
            ? 'bg-primary-tint border-primary/30'
            : isPayAtHotel
            ? 'bg-surface-card border-primary/25'
            : 'bg-accent-soft border-accent/70'
        }`}
      >
        <div className="flex items-start gap-3.5">
          {isConfirmedPaid || isPayAtHotel ? (
            <CheckCircle2 className="w-7 h-7 text-primary shrink-0 mt-0.5" />
          ) : (
            <Clock className="w-7 h-7 text-accent-ink shrink-0 mt-0.5" />
          )}
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-on-surface">
              {isConfirmedPaid
                ? t('booking.statusDepositConfirmed')
                : isPayAtHotel
                ? t('booking.statusPayAtHotel')
                : t('booking.statusWaitingDeposit')}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-muted mt-1 leading-relaxed">
              {isConfirmedPaid
                ? t('booking.statusDepositConfirmedDesc')
                : isPayAtHotel
                ? t('booking.statusPayAtHotelDesc')
                : t('booking.statusWaitingDepositDesc')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => copyText(reservation.bookingCode)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-card border border-border-hairline text-sm font-mono font-semibold text-primary hover:border-primary/40 shrink-0 self-start sm:self-center"
        >
          <span>{reservation.bookingCode}</span>
          <Copy className="w-4 h-4 text-accent-ink" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-6 rounded-xl bg-surface-card border border-border-hairline p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            {t('booking.paymentTitle')}
          </h2>

          <dl className="space-y-2.5 text-sm border-b border-border-hairline pb-4">
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-muted">{t('common.fullName')}</dt>
              <dd className="font-medium text-right">{reservation.guestName}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-muted">{t('common.phone')}</dt>
              <dd className="font-medium text-right tabular-nums">{reservation.guestPhone}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-muted">{t('nav.rooms')}</dt>
              <dd className="font-medium text-right">{roomName}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-muted">
                {t('booking.checkIn')} – {t('booking.checkOut')}
              </dt>
              <dd className="font-medium text-right tabular-nums">
                {formatDisplayDate(reservation.checkInDate, i18n.language)} →{' '}
                {formatDisplayDate(reservation.checkOutDate, i18n.language)} ({reservation.nights} {t('common.nights')})
              </dd>
            </div>
          </dl>

          {reservation.preorderedServices && reservation.preorderedServices.length > 0 && (
            <div className="rounded-lg bg-surface border border-border-hairline p-3.5 space-y-2">
              <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-accent-ink" />
                <span>{t('booking.addonsSubtotalLabel')}</span>
              </p>
              <div className="space-y-1 text-xs">
                {reservation.preorderedServices.map((svc) => (
                  <div key={svc.serviceId} className="flex justify-between gap-2">
                    <span className="text-on-surface-muted">
                      {svc.quantity}× {pickLocalized(svc as unknown as Record<string, unknown>, 'name', i18n.language)}
                    </span>
                    <span className="font-medium tabular-nums">{formatVnd(svc.lineTotal, i18n.language)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-on-surface-muted text-xs">
              <span>{t('common.total')}</span>
              <span className="tabular-nums font-medium text-on-surface">
                {formatVnd(reservation.totalAmount, i18n.language)}
              </span>
            </div>
            {reservation.depositAmount > 0 && (
              <div className="flex justify-between text-accent-ink font-semibold">
                <span>{t('booking.depositAmount')}</span>
                <span className="tabular-nums">{formatVnd(reservation.depositAmount, i18n.language)}</span>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-border-hairline space-y-2 text-xs text-on-surface-muted">
            <p className="font-semibold text-on-surface flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>{t('booking.policyTitle')}</span>
            </p>
            <ul className="space-y-1 list-disc pl-4">
              <li>{t('booking.policyLine1')}</li>
              <li>{t('booking.policyLine2')}</li>
              <li>{t('booking.policyLine3')}</li>
            </ul>
          </div>
        </div>

        <div className="md:col-span-6 rounded-xl bg-surface-card border border-border-hairline p-6 space-y-4">
          {reservation.vietQrUrl && !isConfirmedPaid ? (
            <>
              <div className="text-center space-y-1">
                <h2 className="font-display text-lg font-semibold text-on-surface">
                  {t('booking.scanVietQr')}
                </h2>
                <p className="text-xs text-accent-ink font-medium inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-accent-ink animate-pulse" />
                  <span>{t('booking.autoCheckingHint')}</span>
                </p>
              </div>

              <div className="mx-auto w-56 h-56 rounded-xl border border-border-hairline bg-white p-2.5 flex items-center justify-center">
                <img
                  src={reservation.vietQrUrl}
                  alt={`VietQR ${reservation.bookingCode}`}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="rounded-lg bg-surface border border-border-hairline p-3.5 space-y-2.5 text-xs">
                {reservation.bankInfo && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-on-surface-muted">{t('booking.bankName')}</span>
                      <strong className="text-on-surface">{reservation.bankInfo.bankCode}</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-on-surface-muted">{t('booking.accountNo')}</span>
                      <button
                        type="button"
                        onClick={() => copyText(reservation.bankInfo!.accountNo)}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold text-on-surface hover:text-primary"
                      >
                        <span>{reservation.bankInfo.accountNo}</span>
                        <Copy className="w-3.5 h-3.5 text-accent-ink" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-on-surface-muted">{t('booking.accountName')}</span>
                      <strong className="text-on-surface">{reservation.bankInfo.accountName}</strong>
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-hairline">
                  <span className="text-on-surface-muted">{t('booking.depositAmount')}</span>
                  <button
                    type="button"
                    onClick={() => copyText(String(reservation.depositAmount))}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary tabular-nums"
                  >
                    <span>{formatVnd(reservation.depositAmount, i18n.language)}</span>
                    <Copy className="w-3.5 h-3.5 text-accent-ink" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-on-surface-muted">{t('booking.transferContent')}</span>
                  <button
                    type="button"
                    onClick={() => copyText(reservation.bookingCode)}
                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-primary"
                  >
                    <span>{reservation.bookingCode}</span>
                    <Copy className="w-3.5 h-3.5 text-accent-ink" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={reservation.vietQrUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={`VietQR-${reservation.bookingCode}.png`}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md border border-border-hairline bg-surface text-xs font-semibold text-on-surface hover:border-primary/40 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('booking.downloadQr')}</span>
                </a>
                <button
                  type="button"
                  disabled={checkingNow}
                  onClick={() => fetchStatus(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingNow ? 'animate-spin' : ''}`} />
                  <span>{checkingNow ? t('booking.checkingPayment') : t('booking.checkPaymentBtn')}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-primary-tint text-primary flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-on-surface">
                  {isConfirmedPaid ? t('booking.statusDepositConfirmed') : t('booking.statusPayAtHotel')}
                </h2>
                <p className="text-xs text-on-surface-muted max-w-xs mx-auto leading-relaxed">
                  {isConfirmedPaid ? t('booking.statusDepositConfirmedDesc') : t('booking.statusPayAtHotelDesc')}
                </p>
              </div>
              <Link
                to="/qr"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary-hover"
              >
                <QrCode className="w-4 h-4 text-accent" />
                <span>{t('nav.qrRoom')}</span>
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
          <ArrowLeft className="w-4 h-4" />
          <span>{t('common.backHome')}</span>
        </Link>
        <Link
          to="/qr"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline"
        >
          <QrCode className="w-4 h-4" />
          <span>{t('qrAccess.tabLookup')}</span>
        </Link>
      </div>
    </div>
  );
};
