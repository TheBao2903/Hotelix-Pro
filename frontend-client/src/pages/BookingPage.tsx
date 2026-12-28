import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Calendar,
  Users,
  Check,
  Tag,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Plus,
  Minus,
  ShieldCheck,
} from 'lucide-react';
import { useHotel } from '@/context/HotelContext';
import { useToast } from '@/context/ToastContext';
import { hotelService } from '@/services/hotelService';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { onImageFallback, resolveImageUrl } from '@/utils/image';
import { addLocalDays, diffNights, formatDisplayDate, isValidEmail, isValidPhone } from '@/utils/date';
import type { RoomTypeItem } from '@/types/hotel';

export const BookingPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data } = useHotel();
  const { showToast } = useToast();

  const initialRoomParam = Number(searchParams.get('roomTypeId') || 0);
  const initialAddonParam = Number(searchParams.get('addon') || 0);

  const [step, setStep] = useState<1 | 2>(1);
  const [checkInDate, setCheckInDate] = useState(() => addLocalDays(1));
  const [checkOutDate, setCheckOutDate] = useState(() => addLocalDays(3));
  const [guestsCount, setGuestsCount] = useState(2);
  const [availableRooms, setAvailableRooms] = useState<RoomTypeItem[]>([]);
  const [nights, setNights] = useState(2);
  const [checking, setChecking] = useState(false);

  const [selectedRoomId, setSelectedRoomId] = useState<number>(initialRoomParam);
  const [addonQtys, setAddonQtys] = useState<Record<number, number>>(() =>
    initialAddonParam > 0 ? { [initialAddonParam]: 1 } : {}
  );

  const [guestName, setGuestName] = useState('Nguyễn Minh Anh');
  const [guestPhone, setGuestPhone] = useState('0912345678');
  const [guestEmail, setGuestEmail] = useState('minhanh@gmail.com');
  const [guestIdNumber, setGuestIdNumber] = useState('079095012345');
  const [specialRequests, setSpecialRequests] = useState('');
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'vietqr_sepay' | 'pay_at_hotel'>('vietqr_sepay');
  const [paymentPlan, setPaymentPlan] = useState<'full' | 'deposit'>('full');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const todayIso = addLocalDays(0);
  const minCheckOut = addLocalDays(1, checkInDate);

  const handleCheckInChange = (nextIn: string) => {
    setCheckInDate(nextIn);
    if (diffNights(nextIn, checkOutDate) < 1) {
      setCheckOutDate(addLocalDays(1, nextIn));
    }
  };

  const handleCheckOutChange = (nextOut: string) => {
    if (diffNights(checkInDate, nextOut) < 1) {
      setCheckOutDate(addLocalDays(1, checkInDate));
      return;
    }
    setCheckOutDate(nextOut);
  };

  const runCheck = useCallback(async () => {
    if (diffNights(checkInDate, checkOutDate) < 1) return;
    setChecking(true);
    try {
      const res = await hotelService.checkAvailability({
        checkInDate,
        checkOutDate,
        guests: guestsCount,
      });
      setAvailableRooms(res.roomTypes);
      setNights(res.nights);
      setSelectedRoomId((prev) => {
        if (prev && res.roomTypes.some((r) => r.id === prev && (r.availableCount ?? 0) > 0)) {
          return prev;
        }
        const firstAvail = res.roomTypes.find((r) => (r.availableCount ?? 0) > 0);
        return firstAvail ? firstAvail.id : 0;
      });
    } catch (e) {
      showToast((e as Error).message, 'error');
    } finally {
      setChecking(false);
    }
  }, [checkInDate, checkOutDate, guestsCount, showToast]);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  const paidAddonCatalog = useMemo(() => {
    const allPaid = (data?.services || []).filter((s) => !s.isFree);
    const featuredIds = new Set<number>();
    const preferredSlugs = [
      'xe-dua-don-san-bay',
      'bua-sang-kieu-au',
      'tra-atiso-mat-ong',
      'massage-thao-moc-60p',
      'thue-xe-may-tay-ga',
      'tour-san-may-cau-dat',
    ];
    const picked = allPaid.filter((s) => {
      if (s.id === initialAddonParam || preferredSlugs.includes(s.slug)) {
        featuredIds.add(s.id);
        return true;
      }
      return false;
    });
    for (const s of allPaid) {
      if (picked.length >= 6) break;
      if (!featuredIds.has(s.id)) picked.push(s);
    }
    return picked;
  }, [data?.services, initialAddonParam]);

  const reservationVouchers = useMemo(
    () => (data?.vouchers || []).filter((v) => v.appliesTo === 'all' || v.appliesTo === 'reservation'),
    [data?.vouchers]
  );

  const selectedRoom = availableRooms.find((r) => r.id === selectedRoomId) || null;
  const roomSubtotal = selectedRoom ? selectedRoom.subtotal ?? selectedRoom.basePrice * nights : 0;

  const selectedAddonsList = useMemo(() => {
    const list: { serviceId: number; name: string; unitPrice: number; quantity: number; lineTotal: number }[] = [];
    for (const [idStr, qty] of Object.entries(addonQtys)) {
      if (qty <= 0) continue;
      const svc = (data?.services || []).find((s) => s.id === Number(idStr));
      if (!svc) continue;
      list.push({
        serviceId: svc.id,
        name: pickLocalized(svc as unknown as Record<string, unknown>, 'name', i18n.language),
        unitPrice: svc.price,
        quantity: qty,
        lineTotal: svc.price * qty,
      });
    }
    return list;
  }, [addonQtys, data?.services, i18n.language]);

  const addonsSubtotal = selectedAddonsList.reduce((acc, it) => acc + it.lineTotal, 0);
  const subtotal = roomSubtotal + addonsSubtotal;
  const totalAmount = Math.max(0, subtotal - discountAmount);
  const depositPercent = selectedRoom?.depositPercent ?? 30;
  const depositAmount =
    paymentMethod === 'vietqr_sepay'
      ? paymentPlan === 'full'
        ? totalAmount
        : Math.round((totalAmount * depositPercent) / 100)
      : 0;

  const updateAddonQty = (serviceId: number, delta: number) => {
    setAddonQtys((prev) => {
      const nextVal = Math.max(0, Math.min(10, (prev[serviceId] || 0) + delta));
      const next = { ...prev };
      if (nextVal === 0) delete next[serviceId];
      else next[serviceId] = nextVal;
      return next;
    });
    setDiscountAmount(0);
    setAppliedVoucher('');
  };

  const handleApplyVoucher = async (rawCode?: string) => {
    const code = (rawCode ?? voucherCode).trim().toUpperCase();
    if (!code || subtotal <= 0) return;
    try {
      const res = await hotelService.applyVoucher({
        code,
        subtotal,
        context: 'reservation',
      });
      setVoucherCode(code);
      setDiscountAmount(res.discountAmount);
      setAppliedVoucher(code);
      showToast(`${t('booking.voucherApplied')}: -${formatVnd(res.discountAmount, i18n.language)}`, 'success');
    } catch (e) {
      setDiscountAmount(0);
      setAppliedVoucher('');
      showToast((e as Error).message, 'error');
    }
  };

  const handleProceedToStep2 = (roomId: number) => {
    setSelectedRoomId(roomId);
    setDiscountAmount(0);
    setAppliedVoucher('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!selectedRoom) {
      showToast(t('booking.validationSelectRoom'), 'error');
      setStep(1);
      return;
    }
    if (!guestName.trim()) errs.guestName = t('booking.validationName');
    if (!isValidPhone(guestPhone)) errs.guestPhone = t('booking.validationPhone');
    if (!isValidEmail(guestEmail)) errs.guestEmail = t('booking.validationEmail');

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await hotelService.createReservation({
        roomTypeId: selectedRoom.id,
        checkInDate,
        checkOutDate,
        guestsCount,
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        guestEmail: guestEmail.trim() || undefined,
        guestIdNumber: guestIdNumber.trim() || undefined,
        bookingSource: 'web',
        paymentPlan: paymentMethod === 'vietqr_sepay' ? paymentPlan : 'deposit',
        specialRequests: specialRequests.trim() || undefined,
        preorderedServices: selectedAddonsList.map((a) => ({ serviceId: a.serviceId, quantity: a.quantity })),
        voucherCode: appliedVoucher || undefined,
        paymentMethod,
      });
      navigate(`/booking/payment/${res.bookingCode}`, { state: { reservation: res } });
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-on-surface tracking-[-0.015em]">
          {t('booking.title')}
        </h1>
        <p className="text-sm text-on-surface-muted mt-2 max-w-2xl leading-relaxed">
          {t('booking.subtitle')}
        </p>
      </div>

      {step === 1 ? (
        <div className="space-y-8 animate-step">
          <div className="rounded-xl bg-surface-card border border-border-hairline p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4">
              <label htmlFor="bk-checkin" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                {t('booking.checkIn')}
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="bk-checkin"
                  type="date"
                  min={todayIso}
                  value={checkInDate}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                  className="w-full rounded-md border border-border-hairline bg-surface pl-10 pr-3 py-2.5 text-sm text-on-surface focus:border-primary"
                />
              </div>
            </div>

            <div className="lg:col-span-4">
              <label htmlFor="bk-checkout" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                {t('booking.checkOut')}
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="bk-checkout"
                  type="date"
                  min={minCheckOut}
                  value={checkOutDate}
                  onChange={(e) => handleCheckOutChange(e.target.value)}
                  className="w-full rounded-md border border-border-hairline bg-surface pl-10 pr-3 py-2.5 text-sm text-on-surface focus:border-primary"
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="bk-guests" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                {t('booking.guestsCount')}
              </label>
              <div className="relative">
                <Users className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="bk-guests"
                  value={guestsCount}
                  onChange={(e) => setGuestsCount(Number(e.target.value))}
                  className="w-full rounded-md border border-border-hairline bg-surface pl-10 pr-3 py-2.5 text-sm text-on-surface focus:border-primary"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n} {t('common.guests')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="lg:col-span-2 text-xs text-primary bg-primary-tint/70 rounded-md px-3.5 py-2.5 text-center tabular-nums">
              <span className="font-semibold text-primary text-sm">{nights} {t('common.nights')}</span>
              <div className="mt-0.5">{formatDisplayDate(checkInDate, i18n.language)}</div>
            </div>
          </div>

          {selectedAddonsList.length > 0 && (
            <div className="rounded-lg border border-accent/60 bg-accent-soft px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent-ink shrink-0" />
                <span>
                  <strong>{t('booking.addonsSubtotalLabel')}:</strong>{' '}
                  {selectedAddonsList.map((a) => `${a.quantity}× ${a.name}`).join(', ')}
                </span>
              </div>
              <span className="font-semibold text-accent-ink tabular-nums">
                +{formatVnd(addonsSubtotal, i18n.language)}
              </span>
            </div>
          )}

          {checking ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-64 rounded-xl bg-surface-warm animate-pulse border border-border-hairline" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {availableRooms.map((room) => {
                const name = pickLocalized(room as unknown as Record<string, unknown>, 'name', i18n.language);
                const view = pickLocalized(room as unknown as Record<string, unknown>, 'view', i18n.language);
                const bed = pickLocalized(room as unknown as Record<string, unknown>, 'bedType', i18n.language);
                const avail = room.availableCount ?? 0;
                const isSelected = selectedRoomId === room.id;

                return (
                  <article
                    key={room.id}
                    className={`card-editorial rounded-xl bg-surface-card border overflow-hidden flex flex-col transition-colors ${
                      isSelected ? 'border-primary ring-1 ring-primary/40' : 'border-border-hairline'
                    }`}
                  >
                    <div className="aspect-[16/9] overflow-hidden bg-surface-warm relative">
                      <img
                        src={resolveImageUrl(room.images?.[0], room.slug)}
                        onError={onImageFallback}
                        alt={name}
                        className="card-media w-full h-full object-cover"
                      />
                      <span
                        className={`absolute top-3 right-3 text-xs px-2.5 py-1 rounded-full font-semibold shadow-sm ${
                          avail > 0 ? 'bg-surface-card/95 text-primary' : 'bg-red-50 text-red-700 dark:bg-red-950/80 dark:text-red-300'
                        }`}
                      >
                        {avail > 0 ? `${avail} ${t('common.roomsLeft')}` : t('common.soldOut')}
                      </span>
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-display text-xl font-semibold text-on-surface">{name}</h2>
                          <Link
                            to={`/rooms/${room.slug}`}
                            className="text-xs font-medium text-accent-ink hover:underline shrink-0 pt-1"
                          >
                            {t('common.viewDetails')}
                          </Link>
                        </div>
                        <p className="text-xs text-on-surface-muted mt-1">
                          {room.areaSqm} m² · {bed} · {view}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {(room.amenities || []).slice(0, 4).map((am) => (
                            <span
                              key={am}
                              className="text-xs px-2.5 py-1 rounded-md bg-surface text-on-surface-muted border border-border-hairline"
                            >
                              {am}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-border-hairline flex flex-wrap items-center justify-between gap-3">
                        <div className="whitespace-nowrap">
                          <span className="text-lg font-semibold text-primary tabular-nums">
                            {formatVnd(room.basePrice, i18n.language)}
                          </span>
                          <span className="text-xs text-on-surface-muted ml-1">{t('common.perNight')}</span>
                          <div className="text-xs text-on-surface-muted tabular-nums mt-0.5">
                            {nights} {t('common.nights')}: <strong>{formatVnd(room.subtotal ?? room.basePrice * nights, i18n.language)}</strong>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={avail < 1}
                          onClick={() => handleProceedToStep2(room.id)}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md btn-champagne text-xs sm:text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
                        >
                          {isSelected && <Check className="w-4 h-4" />}
                          <span>{t('booking.selectRoom')}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-step">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-border-hairline">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-accent-ink"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('booking.changeRoomBtn')}</span>
              </button>
              {selectedRoom && (
                <span className="text-xs text-on-surface-muted tabular-nums">
                  {formatDisplayDate(checkInDate, i18n.language)} → {formatDisplayDate(checkOutDate, i18n.language)} ({nights} {t('common.nights')})
                </span>
              )}
            </div>

            <div className="rounded-xl bg-surface-card border border-border-hairline p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-on-surface">
                {t('booking.guestInfoTitle')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bk-name" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                    {t('common.fullName')} *
                  </label>
                  <input
                    id="bk-name"
                    type="text"
                    autoComplete="name"
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value);
                      setFieldErrors((p) => ({ ...p, guestName: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.guestName)}
                    className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                      fieldErrors.guestName ? 'border-red-500' : 'border-border-hairline'
                    }`}
                  />
                  {fieldErrors.guestName && (
                    <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{fieldErrors.guestName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-phone" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                    {t('common.phone')} *
                  </label>
                  <input
                    id="bk-phone"
                    type="tel"
                    autoComplete="tel"
                    value={guestPhone}
                    onChange={(e) => {
                      setGuestPhone(e.target.value);
                      setFieldErrors((p) => ({ ...p, guestPhone: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.guestPhone)}
                    className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                      fieldErrors.guestPhone ? 'border-red-500' : 'border-border-hairline'
                    }`}
                  />
                  {fieldErrors.guestPhone && (
                    <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{fieldErrors.guestPhone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bk-email" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                    {t('common.email')}
                  </label>
                  <input
                    id="bk-email"
                    type="email"
                    autoComplete="email"
                    value={guestEmail}
                    onChange={(e) => {
                      setGuestEmail(e.target.value);
                      setFieldErrors((p) => ({ ...p, guestEmail: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.guestEmail)}
                    className={`w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary ${
                      fieldErrors.guestEmail ? 'border-red-500' : 'border-border-hairline'
                    }`}
                  />
                  {fieldErrors.guestEmail && (
                    <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1">{fieldErrors.guestEmail}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-id-number" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                    {i18n.language.startsWith('en') ? 'National ID / Passport (for Self Check-in)' : 'Số CCCD / Hộ chiếu (Tự Check-in nhanh)'}
                  </label>
                  <input
                    id="bk-id-number"
                    type="text"
                    value={guestIdNumber}
                    onChange={(e) => setGuestIdNumber(e.target.value)}
                    placeholder="079095012345"
                    className="w-full rounded-md border border-border-hairline bg-surface px-3.5 py-2.5 text-sm font-mono text-on-surface focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bk-notes" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                  {t('booking.specialRequests')}
                </label>
                <textarea
                  id="bk-notes"
                  rows={2}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  className="w-full rounded-md border border-border-hairline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary"
                />
              </div>
            </div>

            {paidAddonCatalog.length > 0 && (
              <div className="rounded-xl bg-surface-card border border-border-hairline p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-on-surface flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-accent-ink" />
                    <span>{t('booking.addonsTitle')}</span>
                  </h2>
                  <p className="text-xs text-on-surface-muted mt-1">{t('booking.addonsSubtitle')}</p>
                </div>

                <div className="divide-y divide-border-hairline">
                  {paidAddonCatalog.map((svc) => {
                    const name = pickLocalized(svc as unknown as Record<string, unknown>, 'name', i18n.language);
                    const unit = pickLocalized(svc as unknown as Record<string, unknown>, 'unit', i18n.language);
                    const qty = addonQtys[svc.id] || 0;
                    return (
                      <div key={svc.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-on-surface leading-snug">{name}</p>
                          <p className="text-xs text-accent-ink font-semibold tabular-nums mt-0.5">
                            {formatVnd(svc.price, i18n.language)}
                            {unit ? <span className="text-on-surface-muted font-normal"> / {unit}</span> : null}
                          </p>
                        </div>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateAddonQty(svc.id, 1)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-border-hairline bg-surface text-xs font-semibold text-primary hover:border-primary transition-colors shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{t('common.add')}</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center rounded-md border border-primary/40 bg-primary-tint shrink-0">
                            <button
                              type="button"
                              aria-label={`${t('guestQr.decreaseQtyAria')} ${name}`}
                              onClick={() => updateAddonQty(svc.id, -1)}
                              className="w-9 h-9 flex items-center justify-center text-primary"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold text-primary tabular-nums">{qty}</span>
                            <button
                              type="button"
                              aria-label={`${t('guestQr.increaseQtyAria')} ${name}`}
                              onClick={() => updateAddonQty(svc.id, 1)}
                              className="w-9 h-9 flex items-center justify-center text-primary"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl bg-surface-card border border-border-hairline p-6 space-y-5 lg:sticky lg:top-24">
            {selectedRoom && (
              <div className="pb-4 border-b border-border-hairline space-y-1">
                <p className="font-display text-lg font-semibold text-primary">
                  {pickLocalized(selectedRoom as unknown as Record<string, unknown>, 'name', i18n.language)}
                </p>
                <p className="text-xs text-on-surface-muted">
                  {formatDisplayDate(checkInDate, i18n.language)} → {formatDisplayDate(checkOutDate, i18n.language)} · {nights}{' '}
                  {t('common.nights')} · {guestsCount} {t('common.guests')}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="bk-voucher" className="block text-xs font-semibold text-on-surface">
                {t('booking.voucherCode')}
              </label>
              {reservationVouchers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {reservationVouchers.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleApplyVoucher(v.code)}
                      className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                        appliedVoucher === v.code
                          ? 'bg-primary text-white border-primary font-semibold'
                          : 'bg-accent-soft border-accent/60 text-accent-ink hover:border-accent-ink'
                      }`}
                    >
                      {v.code}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-accent-ink absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="bk-voucher"
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder={reservationVouchers[0]?.code || 'EARLYBOOK'}
                    className="w-full rounded-md border border-border-hairline bg-surface pl-8 pr-3 py-2 text-xs uppercase text-on-surface focus:border-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleApplyVoucher()}
                  className="px-4 py-2 rounded-md border border-primary text-primary text-xs font-semibold hover:bg-primary-tint transition-colors shrink-0"
                >
                  {t('common.apply')}
                </button>
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-on-surface mb-1">{t('booking.paymentMethod')}</legend>
              <label
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                  paymentMethod === 'vietqr_sepay' && paymentPlan === 'full'
                    ? 'border-primary bg-primary-tint/50'
                    : 'border-border-hairline bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="bkPayMethod"
                  checked={paymentMethod === 'vietqr_sepay' && paymentPlan === 'full'}
                  onChange={() => {
                    setPaymentMethod('vietqr_sepay');
                    setPaymentPlan('full');
                  }}
                  className="accent-primary mt-0.5"
                />
                <div>
                  <span className="font-semibold text-on-surface block">
                    {i18n.language.startsWith('en')
                      ? 'VietQR 100% — Instant Self Check-in QR Pass'
                      : 'VietQR 100% — Nhận mã QR Tự Check-in không cần chờ quầy'}
                  </span>
                  <span className="text-on-surface-muted">
                    {i18n.language.startsWith('en')
                      ? 'Pay in full now, receive your QR Check-in pass immediately and unlock room on arrival.'
                      : 'Thanh toán đủ để nhận ngay thẻ QR Check-in tự cấp số phòng & mã mở cửa khi tới khách sạn.'}
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                  paymentMethod === 'vietqr_sepay' && paymentPlan === 'deposit'
                    ? 'border-primary bg-primary-tint/50'
                    : 'border-border-hairline bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="bkPayMethod"
                  checked={paymentMethod === 'vietqr_sepay' && paymentPlan === 'deposit'}
                  onChange={() => {
                    setPaymentMethod('vietqr_sepay');
                    setPaymentPlan('deposit');
                  }}
                  className="accent-primary mt-0.5"
                />
                <div>
                  <span className="font-semibold text-on-surface block">{t('booking.payVietQr')}</span>
                  <span className="text-on-surface-muted">{t('booking.payVietQrDesc')}</span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                  paymentMethod === 'pay_at_hotel'
                    ? 'border-primary bg-primary-tint/50'
                    : 'border-border-hairline bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="bkPayMethod"
                  checked={paymentMethod === 'pay_at_hotel'}
                  onChange={() => setPaymentMethod('pay_at_hotel')}
                  className="accent-primary mt-0.5"
                />
                <div>
                  <span className="font-semibold text-on-surface block">{t('booking.payAtHotel')}</span>
                  <span className="text-on-surface-muted">{t('booking.payAtHotelDesc')}</span>
                </div>
              </label>
            </fieldset>

            <div className="pt-4 border-t border-border-hairline space-y-2 text-sm">
              <div className="flex justify-between text-on-surface-muted text-xs">
                <span>{t('booking.roomSubtotalLabel')} ({nights} {t('common.nights')})</span>
                <span className="tabular-nums">{formatVnd(roomSubtotal, i18n.language)}</span>
              </div>
              {addonsSubtotal > 0 && (
                <div className="flex justify-between text-on-surface-muted text-xs">
                  <span>{t('booking.addonsSubtotalLabel')} ({selectedAddonsList.length})</span>
                  <span className="tabular-nums">+{formatVnd(addonsSubtotal, i18n.language)}</span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-primary text-xs font-medium">
                  <span>{t('common.discount')} ({appliedVoucher})</span>
                  <span className="tabular-nums">-{formatVnd(discountAmount, i18n.language)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-on-surface pt-2 border-t border-border-hairline">
                <span>{t('common.total')}</span>
                <span className="tabular-nums text-primary">{formatVnd(totalAmount, i18n.language)}</span>
              </div>
              {depositAmount > 0 && (
                <div className="flex justify-between text-xs text-accent-ink font-semibold">
                  <span>{t('booking.depositAmount')}</span>
                  <span className="tabular-nums">{formatVnd(depositAmount, i18n.language)}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedRoom}
              className="w-full py-3.5 rounded-md btn-champagne text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <span>{submitting ? t('common.loading') : t('booking.confirmBookingBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-xs text-on-surface-muted flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <span>{t('booking.policyLine1')}</span>
            </p>
          </div>
        </form>
      )}
    </div>
  );
};
