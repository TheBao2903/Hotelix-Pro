import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, Search, ArrowRight, Wifi, UtensilsCrossed, Sparkles, BedDouble, Zap, KeyRound, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useHotel } from '@/context/HotelContext';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useToast } from '@/context/ToastContext';
import { hotelService } from '@/services/hotelService';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { formatDisplayDate } from '@/utils/date';
import { buildClientHashUrl } from '@/utils/qrUrl';
import { PinInput } from '@/components/common/PinInput';
import type { ReservationDetail } from '@/types/hotel';

export const QrAccessPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { data } = useHotel();
  const { saveSession } = useGuestSession();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'stay' | 'lookup'>('stay');
  const [roomNumber, setRoomNumber] = useState('305');
  const [pinCode, setPinCode] = useState('4829');
  const [verifying, setVerifying] = useState(false);
  const [stayError, setStayError] = useState('');

  const [lookupInput, setLookupInput] = useState('HTX26122603');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<ReservationDetail | null>(null);

  const handleStayAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setStayError('');
    if (!roomNumber.trim() || pinCode.length < 4) {
      setStayError(t('qrAccess.errRoomPin'));
      return;
    }

    setVerifying(true);
    try {
      const res = await hotelService.verifyRoomPin({
        roomNumber: roomNumber.trim(),
        pinCode,
        hotelSlug: data?.hotel?.slug || 'hotelix',
      });
      saveSession({
        sessionToken: res.sessionToken,
        qrToken: res.qrToken,
        roomNumber: res.roomNumber,
        guestName: res.guestName,
      });
      navigate(`/h/${res.hotelSlug}/q/${res.qrToken}`);
    } catch (err) {
      setStayError((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) {
      showToast(t('qrAccess.errLookupEmpty'), 'error');
      return;
    }

    setLookingUp(true);
    setLookupResult(null);
    try {
      const isCode = /^[a-zA-Z]/.test(q);
      const res = await hotelService.lookupReservation(isCode ? { code: q } : { phone: q });
      setLookupResult(res);
    } catch (err) {
      showToast((err as Error).message || t('qrAccess.errLookupNotFound'), 'error');
    } finally {
      setLookingUp(false);
    }
  };

  const demoQrPath = data?.demoRoom?.qrPath || '/h/hotelix/q/htx_dl_305_deluxe';
  const lobbyQrPath = data?.lobbyQr?.qrPath || '/h/hotelix/q/htx_dl_lobby_qr01';
  const walkInTable = data?.restaurantTables?.find((tb) => tb.tableGroup === 'walk_in');
  const tableQrPath = walkInTable?.qrPath || '/h/hotelix/q/htx_dl_table_01';
  const isEn = i18n.language.startsWith('en');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-14 py-12 space-y-8 animate-step">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          to="/walk-in"
          className="rounded-2xl bg-primary text-white p-5 flex items-start justify-between gap-3 hover:bg-primary-hover transition-colors"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
              <Zap className="w-3.5 h-3.5" />
              <span>{isEn ? 'Walk-in Kiosk' : 'Tại quầy 1 chạm'}</span>
            </span>
            <p className="font-display text-lg font-semibold">
              {isEn ? 'Book Vacant Room Now' : 'Đặt phòng trống tại quầy'}
            </p>
            <p className="text-xs text-white/80 leading-relaxed">
              {isEn ? 'Pick room, pay VietQR & get Door PIN instantly.' : 'Chọn phòng sạch, trả VietQR & nhận PIN mở cửa ngay.'}
            </p>
          </div>
          <ArrowRight className="w-5 h-5 text-accent shrink-0 mt-1" />
        </Link>

        <Link
          to="/checkin"
          className="rounded-2xl bg-surface-card border border-accent/70 p-5 flex items-start justify-between gap-3 hover:border-primary/50 transition-colors"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-accent-ink">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isEn ? 'Online Guest' : 'Khách đặt online'}</span>
            </span>
            <p className="font-display text-lg font-semibold text-on-surface">
              {isEn ? 'Self Check-in with QR' : 'Tự Check-in bằng QR'}
            </p>
            <p className="text-xs text-on-surface-muted leading-relaxed">
              {isEn ? 'Already booked online? Unlock your room in seconds.' : 'Nhập mã đặt phòng hoặc quét QR để nhận số phòng & PIN.'}
            </p>
          </div>
          <ArrowRight className="w-5 h-5 text-primary shrink-0 mt-1" />
        </Link>

        <Link
          to={lobbyQrPath}
          className="rounded-2xl bg-surface-card border border-border-hairline p-5 flex items-start justify-between gap-3 hover:border-primary/50 transition-colors"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isEn ? 'Mobile Super-App' : 'Khách vãng lai & Lưu trú'}</span>
            </span>
            <p className="font-display text-lg font-semibold text-on-surface">
              {isEn ? 'QR Mobile Service Hub' : 'Mở Mobile Hub Dịch Vụ'}
            </p>
            <p className="text-xs text-on-surface-muted leading-relaxed">
              {isEn ? 'Order restaurant dining, spa & utilities with 1 scan.' : 'Gọi món nhà hàng, đặt Spa, thanh toán VietQR 1 chạm.'}
            </p>
          </div>
          <ArrowRight className="w-5 h-5 text-primary shrink-0 mt-1" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-surface-card border border-border-hairline p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <div className="inline-flex rounded-lg border border-border-hairline bg-surface p-1">
              <button
                type="button"
                onClick={() => setTab('stay')}
                className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'stay' ? 'bg-primary text-white' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {t('qrAccess.tabStay')}
              </button>
              <button
                type="button"
                onClick={() => setTab('lookup')}
                className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'lookup' ? 'bg-primary text-white' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {t('qrAccess.tabLookup')}
              </button>
            </div>

            {tab === 'stay' ? (
              <form onSubmit={handleStayAccess} noValidate className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface">
                    {t('qrAccess.title')}
                  </h1>
                  <p className="text-sm text-on-surface-muted mt-1.5 leading-relaxed">
                    {t('qrAccess.subtitle')}
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label htmlFor="qr-room-number" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                      {t('qrAccess.roomNumberLabel')}
                    </label>
                    <input
                      id="qr-room-number"
                      type="text"
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder={t('qrAccess.roomPlaceholder')}
                      className="w-full rounded-md border border-border-hairline bg-surface px-4 py-3 text-base font-medium text-on-surface focus:border-primary"
                    />
                  </div>

                  <div>
                    <label htmlFor="qr-access-pin-1" className="block text-xs font-medium text-on-surface-muted mb-1.5">
                      {t('qrAccess.pinLabel')}
                    </label>
                    <PinInput
                      value={pinCode}
                      onChange={setPinCode}
                      labelPrefix={t('qrAccess.pinLabel')}
                      idPrefix="qr-access-pin"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      <span className="text-[11px] text-on-surface-muted">
                        {isEn ? 'Demo rooms:' : 'Chọn nhanh phòng demo:'}
                      </span>
                      {[
                        { r: '305', p: '4829' },
                        { r: '401', p: '8416' },
                        { r: '102', p: '1942' },
                      ].map((demo) => (
                        <button
                          key={demo.r}
                          type="button"
                          onClick={() => {
                            setRoomNumber(demo.r);
                            setPinCode(demo.p);
                            setStayError('');
                          }}
                          className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-primary-tint text-primary font-semibold hover:bg-primary hover:text-white transition-colors"
                        >
                          P.{demo.r} · {demo.p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {stayError && (
                  <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-md px-3.5 py-2.5">
                    {stayError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full py-3.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <QrCode className="w-4 h-4 text-accent" />
                  <span>{verifying ? t('common.loading') : t('qrAccess.openBtn')}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface">
                    {t('qrAccess.lookupTitle')}
                  </h1>
                  <p className="text-sm text-on-surface-muted mt-1.5 leading-relaxed">
                    {t('qrAccess.lookupSubtitle')}
                  </p>
                </div>

                <form onSubmit={handleLookup} noValidate className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <label htmlFor="qr-lookup-input" className="sr-only">
                      {t('qrAccess.lookupPlaceholder')}
                    </label>
                    <Search className="w-4 h-4 text-on-surface-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="qr-lookup-input"
                      type="text"
                      value={lookupInput}
                      onChange={(e) => setLookupInput(e.target.value)}
                      placeholder={t('qrAccess.lookupPlaceholder')}
                      className="w-full rounded-md border border-border-hairline bg-surface pl-10 pr-3.5 py-3 text-sm text-on-surface focus:border-primary"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className="px-5 py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {lookingUp ? t('common.loading') : t('qrAccess.lookupBtn')}
                  </button>
                </form>

                {lookupResult && (
                  <div className="rounded-xl border border-border-hairline bg-surface p-5 space-y-3 text-sm animate-step">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-primary">{lookupResult.bookingCode}</span>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary-tint text-primary font-semibold">
                          {t(`booking.statusLabels.${lookupResult.status}`)}
                        </span>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-accent-soft text-accent-ink font-semibold">
                          {t(`booking.paymentStatusLabels.${lookupResult.paymentStatus}`)}
                        </span>
                      </div>
                    </div>
                    <p className="font-medium text-on-surface">
                      {lookupResult.guestName} ·{' '}
                      {pickLocalized(
                        { nameVi: lookupResult.roomTypeName, nameEn: lookupResult.roomTypeNameEn },
                        'name',
                        i18n.language
                      )}
                    </p>
                    <p className="text-xs text-on-surface-muted tabular-nums">
                      {formatDisplayDate(lookupResult.checkInDate, i18n.language)} →{' '}
                      {formatDisplayDate(lookupResult.checkOutDate, i18n.language)} ({lookupResult.nights} {t('common.nights')}) ·{' '}
                      {formatVnd(lookupResult.totalAmount, i18n.language)}
                    </p>
                    <Link
                      to={`/booking/payment/${lookupResult.bookingCode}`}
                      state={{ reservation: lookupResult }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-accent-ink"
                    >
                      <span>{t('qrAccess.viewPaymentBtn')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-border-hairline flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-muted">
            <span>{t('qrAccess.notCheckedInPrompt')}</span>
            <Link to="/booking" className="font-semibold text-primary hover:text-accent-ink inline-flex items-center gap-1">
              <span>{t('qrAccess.bookNowLink')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-primary dark:border dark:border-accent/25 text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-semibold leading-snug">{t('qrAccess.rightTitle')}</h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">{t('qrAccess.rightDesc')}</p>
          </div>

          <div className="rounded-xl bg-surface-card text-on-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-ink bg-accent-soft px-2.5 py-0.5 rounded-full">
                <Sparkles className="w-3 h-3" />
                {t('home.demoBadge')}
              </span>
              <QrCode className="w-5 h-5 text-primary" />
            </div>
            <div className="pb-2.5 border-b border-border-hairline">
              <p className="font-display text-base font-semibold">{t('home.qrCardTitle')}</p>
              <p className="text-xs text-on-surface-muted mt-0.5">{t('qrAccess.demoRoomSub')}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md bg-surface border border-border-hairline px-3 py-2 flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-primary" />
                <span>{t('home.qrTileWifi')}</span>
              </div>
              <div className="rounded-md bg-surface border border-border-hairline px-3 py-2 flex items-center gap-1.5">
                <UtensilsCrossed className="w-3.5 h-3.5 text-primary" />
                <span>{t('home.qrTileDining')}</span>
              </div>
              <div className="rounded-md bg-surface border border-border-hairline px-3 py-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>{t('home.qrTileSpa')}</span>
              </div>
              <div className="rounded-md bg-surface border border-border-hairline px-3 py-2 flex items-center gap-1.5">
                <BedDouble className="w-3.5 h-3.5 text-primary" />
                <span>{t('home.qrTileHousekeeping')}</span>
              </div>
            </div>
          </div>

          <Link
            to={demoQrPath}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md btn-champagne text-xs sm:text-sm font-semibold"
          >
            <span>{t('qrAccess.demoRoomBtn')}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <section className="rounded-2xl bg-surface-card border border-border-hairline p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {isEn ? 'Scan Real QR Codes with Your Phone Camera' : 'Quét thử trực tiếp bằng camera điện thoại'}
            </h2>
            <p className="text-xs text-on-surface-muted mt-1">
              {isEn
                ? 'Every QR code below opens the live mobile self-service interface on your phone immediately.'
                : 'Đưa camera điện thoại quét trực tiếp bất kỳ mã QR nào dưới đây để trải nghiệm luồng tự động trên di động.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              title: isEn ? 'Walk-in Room Booking QR' : 'QR Đặt Phòng Trống Tại Quầy',
              desc: isEn ? 'Scan at lobby to pick a vacant room, pay & get Door PIN directly' : 'Quét tại sảnh vào thẳng màn chọn phòng trống & nhận PIN cửa ngay',
              path: '/walk-in',
              badge: isEn ? 'WALK-IN BOOKING' : 'ĐẶT PHÒNG NGAY',
            },
            {
              title: isEn ? 'Lobby Kiosk QR' : 'QR Sảnh & Trung Tâm Dịch Vụ',
              desc: isEn ? 'Self Check-in, Wi-Fi & full hotel services in 1 scan' : 'Tự Check-in bằng QR, xem tiện ích & tất cả dịch vụ khách sạn',
              path: lobbyQrPath,
              badge: 'LOBBY HUB',
            },
            {
              title: isEn ? 'Restaurant Table 01 QR' : 'QR Bàn Nhà Hàng 01',
              desc: isEn ? 'Walk-in diners order food & pay VietQR without check-in' : 'Khách vãng lai gọi món & trả VietQR ngay tại bàn',
              path: tableQrPath,
              badge: 'BÀN T01',
            },
            {
              title: isEn ? 'In-Room 305 QR' : 'QR Trong Phòng 305',
              desc: isEn ? 'In-house guests order room service & amenities' : 'Khách lưu trú gọi dịch vụ, xem công nợ & trả phòng',
              path: demoQrPath,
              badge: 'PHÒNG 305',
            },
          ].map((card) => {
            const fullUrl = buildClientHashUrl(card.path);
            return (
              <div
                key={card.badge}
                className="rounded-xl border border-border-hairline bg-surface p-4 flex flex-col items-center text-center gap-3"
              >
                <span className="text-[11px] font-bold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-primary-tint text-primary">
                  {card.badge}
                </span>
                <div className="rounded-xl bg-white p-2.5 border border-border-hairline shadow-sm">
                  <QRCodeSVG value={fullUrl} size={148} level="M" fgColor="#1B3B32" bgColor="#FFFFFF" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-on-surface">{card.title}</p>
                  <p className="text-xs text-on-surface-muted leading-snug">{card.desc}</p>
                </div>
                <Link
                  to={card.path}
                  className="w-full py-2 rounded-lg border border-primary/35 text-primary text-xs font-semibold hover:bg-primary hover:text-white transition-colors inline-flex items-center justify-center gap-1"
                >
                  <span>{isEn ? 'Open Demo' : 'Mở trải nghiệm ngay'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
