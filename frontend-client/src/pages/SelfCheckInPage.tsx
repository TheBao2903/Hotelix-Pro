import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  KeyRound,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useToast } from '@/context/ToastContext';
import { formatVnd } from '@/i18n/localize';
import { formatDisplayDate } from '@/utils/date';
import { buildClientHashUrl } from '@/utils/qrUrl';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import type { ReservationDetail, StayCredentials } from '@/types/hotel';

export const SelfCheckInPage: React.FC = () => {
  const { token } = useParams<{ token?: string }>();
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { saveSession } = useGuestSession();
  const { showToast } = useToast();
  const isEn = i18n.language.startsWith('en');

  const [codeInput, setCodeInput] = useState(token || 'HTX26122603');
  const [loading, setLoading] = useState(Boolean(token));
  const [reservation, setReservation] = useState<ReservationDetail | null>(null);
  const [stay, setStay] = useState<StayCredentials | null>(null);
  const [canSelfCheckIn, setCanSelfCheckIn] = useState(false);
  const [guestIdNumber, setGuestIdNumber] = useState('');
  const [working, setWorking] = useState(false);

  const loadPass = useCallback(
    async (lookupToken: string) => {
      const clean = lookupToken.trim();
      if (!clean) return;
      setLoading(true);
      try {
        const res = await hotelService.getCheckInPass(clean);
        setReservation(res.reservation);
        setStay(res.stay);
        setCanSelfCheckIn(res.canSelfCheckIn);
        if (res.reservation.guestIdNumber) {
          setGuestIdNumber(res.reservation.guestIdNumber);
        }
      } catch (err) {
        setReservation(null);
        setStay(null);
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (token) {
      setCodeInput(token);
      loadPass(token);
    }
  }, [token, loadPass]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadPass(codeInput);
  };

  const handlePayDemo = async () => {
    if (!reservation) return;
    setWorking(true);
    try {
      const res = await hotelService.confirmReservationDemoPayment(reservation.bookingCode);
      setReservation(res.reservation);
      await loadPass(res.reservation.checkinQrToken || res.reservation.bookingCode);
      showToast(isEn ? 'Payment confirmed! Ready to self check-in.' : 'Đã xác nhận thanh toán! Bạn có thể tự Check-in ngay.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleSelfCheckIn = async () => {
    if (!reservation) return;
    setWorking(true);
    try {
      const res = await hotelService.selfCheckIn({
        checkinQrToken: reservation.checkinQrToken || reservation.bookingCode,
        guestIdNumber: guestIdNumber.trim() || undefined,
      });
      setReservation(res.reservation);
      setStay(res);
      setCanSelfCheckIn(false);
      if (res.sessionToken && res.qrToken) {
        saveSession({
          sessionToken: res.sessionToken,
          qrToken: res.qrToken,
          roomNumber: res.roomNumber,
          guestName: res.guestName || res.reservation.guestName,
        });
      }
      showToast(
        isEn ? `Checked in to Room ${res.roomNumber}!` : `Tự Check-in thành công! Phòng của bạn là Phòng ${res.roomNumber}.`,
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setWorking(false);
    }
  };

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val);
    showToast(isEn ? 'Copied' : 'Đã sao chép', 'info');
  };

  const checkInQrUrl = reservation
    ? buildClientHashUrl(`/checkin/${reservation.checkinQrToken || reservation.bookingCode}`)
    : '';

  return (
    <div className="max-w-lg mx-auto px-4 py-8 space-y-6 animate-step">
      <div>
        <Link to="/hub" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline mb-2">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isEn ? 'Back to QR Mobile Hub' : 'Quay lại Trung tâm QR'}</span>
        </Link>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface">
          {isEn ? 'Self Check-in with QR Pass' : 'Tự Check-in bằng mã QR / Mã đặt phòng'}
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-muted mt-1 leading-relaxed">
          {isEn
            ? 'Scan your booking QR code or enter your booking code to receive your Room Number, Door PIN & instant access to all services.'
            : 'Quét mã QR nhận phòng sau khi đặt online hoặc nhập mã đặt phòng để tự nhận số phòng, mã mở cửa 6 số & mở khóa dịch vụ.'}
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder={isEn ? 'Booking code (e.g. HTX26122603)' : 'Nhập mã đặt phòng (VD: HTX26122603)'}
            className="w-full rounded-xl border border-border-hairline bg-surface-card pl-10 pr-3.5 py-3 text-sm font-mono text-on-surface focus:border-primary"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-3 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 shrink-0"
        >
          {loading ? '...' : isEn ? 'Check' : 'Tra cứu'}
        </button>
      </form>

      {reservation && (
        <div className="rounded-2xl bg-surface-card border border-border-hairline p-5 space-y-5">
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-border-hairline">
            <div>
              <p className="font-mono text-sm font-bold text-primary">{reservation.bookingCode}</p>
              <p className="font-display text-lg font-semibold text-on-surface mt-0.5">{reservation.guestName}</p>
              <p className="text-xs text-on-surface-muted mt-0.5">
                {reservation.roomTypeName} · {formatDisplayDate(reservation.checkInDate, i18n.language)} →{' '}
                {formatDisplayDate(reservation.checkOutDate, i18n.language)} ({reservation.nights} {isEn ? 'nights' : 'đêm'})
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-tint text-primary shrink-0">
              {reservation.status === 'checked_in'
                ? isEn
                  ? 'Checked In'
                  : 'Đã Check-in'
                : reservation.paymentStatus === 'paid' || reservation.paymentStatus === 'deposit_paid'
                ? isEn
                  ? 'Paid · Ready'
                  : 'Đã thanh toán'
                : isEn
                ? 'Unpaid'
                : 'Chưa thanh toán'}
            </span>
          </div>

          {stay ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-primary text-white p-4 flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-accent shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-sm">
                    {isEn ? `Welcome to Room ${stay.roomNumber}` : `Chào mừng bạn đến Phòng ${stay.roomNumber}`}
                  </p>
                  <p className="text-white/80">
                    {stay.floorNameVi} · {isEn ? 'All hotel services unlocked' : 'Đã mở khóa toàn bộ dịch vụ khách sạn'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-surface border border-border-hairline p-3.5 text-center">
                  <p className="text-[11px] uppercase tracking-wider text-on-surface-muted font-semibold">
                    {isEn ? 'Room Number' : 'Số phòng'}
                  </p>
                  <p className="font-display text-3xl font-bold text-primary mt-1">{stay.roomNumber}</p>
                </div>
                <div className="rounded-xl bg-accent-soft border border-accent/50 p-3.5 text-center">
                  <p className="text-[11px] uppercase tracking-wider text-accent-ink font-semibold flex items-center justify-center gap-1">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Door PIN (6)' : 'PIN mở cửa (6 số)'}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => copyText(stay.doorPin)}
                    className="font-mono text-2xl font-bold text-on-surface tracking-widest mt-1 inline-flex items-center gap-1"
                  >
                    <span>{stay.doorPin}</span>
                    <Copy className="w-3.5 h-3.5 text-accent-ink" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-surface border border-border-hairline p-3.5 flex items-center justify-between text-xs">
                <div>
                  <p className="text-on-surface-muted">{isEn ? 'Hotel Service PIN (4 digits)' : 'Mã PIN dịch vụ (4 số)'}</p>
                  <p className="font-mono text-base font-bold text-primary tracking-widest mt-0.5">{stay.pinCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(stay.pinCode)}
                  className="px-3 py-1.5 rounded-md border border-border-hairline bg-surface-card font-semibold text-on-surface hover:border-primary/40"
                >
                  {isEn ? 'Copy PIN' : 'Sao chép PIN'}
                </button>
              </div>

              <QrCodeCard
                value={checkInQrUrl}
                title={isEn ? 'Your Check-in QR Pass' : 'Thẻ QR Nhận phòng (đưa quầy nếu cần thẻ từ)'}
                codeText={reservation.bookingCode}
                downloadName={`Hotelix-CheckIn-${reservation.bookingCode}`}
              />

              <button
                type="button"
                onClick={async () => {
                  if (stay.sessionToken && stay.qrToken) {
                    navigate(stay.qrPath || `/h/hotelix/q/${stay.qrToken}`);
                    return;
                  }
                  await handleSelfCheckIn();
                }}
                className="w-full py-3.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-hover inline-flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-accent" />
                <span>{isEn ? 'Open In-Room & Hotel Services' : 'Mở App Dịch Vụ Toàn Khách Sạn'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : canSelfCheckIn ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-primary-tint border border-primary/20 p-4 text-xs text-primary space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isEn ? 'Payment verified — ready for Self Check-in!' : 'Đơn đã thanh toán — sẵn sàng Tự Check-in!'}</span>
                </p>
                <p className="text-on-surface-muted">
                  {isEn
                    ? 'Tap the button below to automatically assign a clean room and generate your Door PIN.'
                    : 'Hệ thống sẽ tự động chọn phòng sạch cùng hạng, cấp Số phòng + Mã mở cửa 6 số và mở khóa toàn bộ dịch vụ.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface-muted mb-1">
                  {isEn ? 'National ID / Passport Number' : 'Xác nhận Số CCCD / Hộ chiếu'}
                </label>
                <input
                  type="text"
                  value={guestIdNumber}
                  onChange={(e) => setGuestIdNumber(e.target.value)}
                  placeholder="079095012345"
                  className="w-full rounded-xl border border-border-hairline bg-surface px-3.5 py-2.5 text-sm font-mono text-on-surface focus:border-primary"
                />
              </div>

              <button
                type="button"
                disabled={working}
                onClick={handleSelfCheckIn}
                className="w-full py-3.5 rounded-xl btn-champagne text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {working
                    ? isEn
                      ? 'Assigning clean room...'
                      : 'Đang cấp phòng sạch & mã cửa...'
                    : isEn
                    ? 'Self Check-in & Get Room PIN Now'
                    : 'Tự Check-in & Nhận Số phòng + PIN ngay'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <p className="text-xs text-on-surface-muted">
                {isEn
                  ? `Amount due: ${formatVnd(reservation.depositAmount || reservation.totalAmount, i18n.language)}. Complete VietQR payment to unlock Self Check-in.`
                  : `Cần thanh toán ${formatVnd(reservation.depositAmount || reservation.totalAmount, i18n.language)} để mở khóa Tự Check-in nhận phòng ngay.`}
              </p>
              {reservation.vietQrUrl && (
                <img
                  src={reservation.vietQrUrl}
                  alt={`VietQR ${reservation.bookingCode}`}
                  className="w-52 h-52 mx-auto rounded-xl border border-border-hairline bg-white p-2 object-contain"
                />
              )}
              <button
                type="button"
                disabled={working}
                onClick={handlePayDemo}
                className="w-full py-3.5 rounded-xl btn-champagne text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {working
                    ? isEn
                      ? 'Processing...'
                      : 'Đang xác nhận...'
                    : isEn
                    ? '1-Tap Demo Payment (VietQR)'
                    : 'Mô phỏng thanh toán VietQR thành công (Demo)'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {!reservation && !loading && (
        <div className="rounded-xl bg-surface-card border border-border-hairline p-5 text-center space-y-3">
          <QrCode className="w-8 h-8 text-primary mx-auto" />
          <p className="text-xs text-on-surface-muted">
            {isEn
              ? 'Demo tip: Try code HTX26122603 (confirmed booking ready for Self Check-in) or book a new room online.'
              : 'Mẹo demo nhanh: Nhập mã HTX26122603 (đơn đã cọc sẵn sàng Tự Check-in), hoặc đặt phòng mới để trải nghiệm từ đầu.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCodeInput('HTX26122603');
                loadPass('HTX26122603');
              }}
              className="px-3.5 py-2 rounded-lg bg-primary-tint text-primary text-xs font-semibold hover:bg-primary hover:text-white transition-colors"
            >
              {isEn ? 'Load Demo HTX26122603' : 'Thử nhanh mã HTX26122603'}
            </button>
            <Link
              to="/walk-in"
              className="px-3.5 py-2 rounded-lg border border-border-hairline text-xs font-semibold text-on-surface hover:border-primary/40"
            >
              {isEn ? 'Walk-in Book Now →' : 'Đặt phòng trống tại quầy →'}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
