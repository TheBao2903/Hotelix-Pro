import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Maximize2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { hotelService } from '@/services/hotelService';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useToast } from '@/context/ToastContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { onImageFallback, resolveImageUrl } from '@/utils/image';
import { buildClientHashUrl } from '@/utils/qrUrl';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import type { ReservationDetail, StayCredentials, VacantRoomOption } from '@/types/hotel';

export const WalkInBookingPage: React.FC = () => {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { saveSession } = useGuestSession();
  const { showToast } = useToast();
  const isEn = i18n.language.startsWith('en');

  const [nights, setNights] = useState(1);
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState<VacantRoomOption[]>([]);
  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedRoom, setSelectedRoom] = useState<VacantRoomOption | null>(null);
  const [guestName, setGuestName] = useState('Nguyễn Minh Anh');
  const [guestPhone, setGuestPhone] = useState('0912345678');
  const [guestIdNumber, setGuestIdNumber] = useState('079095012345');
  const [submitting, setSubmitting] = useState(false);

  const [pendingReservation, setPendingReservation] = useState<ReservationDetail | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [payingDemo, setPayingDemo] = useState(false);
  const [checkedInInfo, setCheckedInInfo] = useState<StayCredentials | null>(null);
  const [showKioskQr, setShowKioskQr] = useState(false);
  const walkInQrUrl = buildClientHashUrl('/walk-in');

  const loadVacant = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hotelService.getVacantRooms({ nights, guests });
      setRooms(res.rooms);
      setCheckInDate(res.checkInDate);
      setCheckOutDate(res.checkOutDate);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [nights, guests, showToast]);

  useEffect(() => {
    loadVacant();
  }, [loadVacant]);

  useEffect(() => {
    if (!pendingReservation || checkedInInfo) return;
    const expireTs = pendingReservation.holdExpiresAt
      ? new Date(pendingReservation.holdExpiresAt.replace(' ', 'T')).getTime()
      : Date.now() + 600000;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((expireTs - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [pendingReservation, checkedInInfo]);

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val);
    showToast(isEn ? 'Copied' : 'Đã sao chép', 'info');
  };

  const handleHoldAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    if (!guestName.trim() || !guestPhone.trim()) {
      showToast(isEn ? 'Please enter your name and phone number.' : 'Vui lòng nhập họ tên và số điện thoại.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await hotelService.createReservation({
        preferredRoomId: selectedRoom.id,
        roomTypeId: selectedRoom.roomTypeId,
        checkInDate,
        checkOutDate,
        guestsCount: guests,
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        guestIdNumber: guestIdNumber.trim() || undefined,
        bookingSource: 'kiosk_qr',
        paymentPlan: 'full',
        paymentMethod: 'vietqr_sepay',
      });
      setPendingReservation(res);
      showToast(
        isEn
          ? `Room ${selectedRoom.roomNumber} held for 10 minutes. Complete VietQR payment to check in.`
          : `Đã giữ Phòng ${selectedRoom.roomNumber} trong 10 phút. Hoàn tất thanh toán để tự Check-in ngay!`,
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
      loadVacant();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoPayAndCheckIn = async () => {
    if (!pendingReservation) return;
    setPayingDemo(true);
    try {
      const res = await hotelService.confirmReservationDemoPayment(pendingReservation.bookingCode);
      setPendingReservation(res.reservation);
      if (res.autoCheckIn && !res.autoCheckIn.error && res.autoCheckIn.roomNumber) {
        const creds = res.autoCheckIn;
        setCheckedInInfo(creds);
        if (creds.sessionToken && creds.qrToken) {
          saveSession({
            sessionToken: creds.sessionToken,
            qrToken: creds.qrToken,
            roomNumber: creds.roomNumber,
            guestName: creds.guestName || res.reservation.guestName,
          });
        }
        showToast(
          isEn
            ? `Payment confirmed & checked in to Room ${creds.roomNumber}!`
            : `Thanh toán thành công & đã tự Check-in vào Phòng ${creds.roomNumber}!`,
          'success'
        );
      } else if (res.autoCheckIn?.error) {
        showToast(res.autoCheckIn.error, 'error');
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setPayingDemo(false);
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (checkedInInfo && pendingReservation) {
    const checkInQrUrl = buildClientHashUrl(`/checkin/${pendingReservation.checkinQrToken || pendingReservation.bookingCode}`);
    return (
      <div className="max-w-lg mx-auto px-4 py-8 space-y-5 animate-step">
        <div className="rounded-2xl bg-primary text-white p-6 text-center space-y-3 shadow-lg">
          <div className="w-14 h-14 mx-auto rounded-full bg-accent/20 border border-accent/50 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-accent" />
          </div>
          <h1 className="font-display text-2xl font-semibold">
            {isEn ? 'Self Check-in Completed!' : 'Đặt phòng & Tự Check-in thành công!'}
          </h1>
          <p className="text-xs text-white/80 leading-relaxed">
            {isEn
              ? 'Your room is unlocked and all hotel services are active on this device.'
              : 'Phòng của bạn đã sẵn sàng. Phiên dịch vụ toàn khách sạn đã tự kích hoạt trên điện thoại này.'}
          </p>
        </div>

        <div className="rounded-2xl bg-surface-card border border-border-hairline p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-primary-tint border border-primary/20 p-4 text-center">
              <p className="text-[11px] uppercase tracking-wider text-on-surface-muted font-semibold">
                {isEn ? 'Your Room' : 'Số phòng của bạn'}
              </p>
              <p className="font-display text-3xl font-bold text-primary mt-1">{checkedInInfo.roomNumber}</p>
              <p className="text-[11px] text-on-surface-muted mt-0.5">{checkedInInfo.floorNameVi}</p>
            </div>
            <div className="rounded-xl bg-accent-soft border border-accent/50 p-4 text-center">
              <p className="text-[11px] uppercase tracking-wider text-accent-ink font-semibold flex items-center justify-center gap-1">
                <KeyRound className="w-3.5 h-3.5" />
                <span>{isEn ? 'Smart Door PIN' : 'Mã mở cửa (6 số)'}</span>
              </p>
              <button
                type="button"
                onClick={() => copyText(checkedInInfo.doorPin)}
                className="font-mono text-2xl font-bold text-on-surface tracking-widest mt-1 inline-flex items-center gap-1 hover:text-primary"
              >
                <span>{checkedInInfo.doorPin}</span>
                <Copy className="w-3.5 h-3.5 text-accent-ink" />
              </button>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                {isEn ? 'Enter PIN + # on door lock' : 'Bấm mã + # trên khóa cửa'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-surface border border-border-hairline p-3.5 flex items-center justify-between text-xs">
            <div>
              <p className="text-on-surface-muted">{isEn ? 'Service App PIN (4 digits)' : 'Mã PIN dịch vụ toàn KS (4 số)'}</p>
              <p className="font-mono text-base font-bold text-primary tracking-widest mt-0.5">{checkedInInfo.pinCode}</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-primary-tint text-primary font-semibold">
              {isEn ? 'Auto-signed in' : 'Đã tự mở khóa'}
            </span>
          </div>

          <dl className="space-y-2 text-xs border-t border-border-hairline pt-3">
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">{isEn ? 'Booking Code' : 'Mã đặt phòng'}</dt>
              <dd className="font-mono font-semibold text-primary">{pendingReservation.bookingCode}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">{isEn ? 'Guest' : 'Khách lưu trú'}</dt>
              <dd className="font-medium text-on-surface">{pendingReservation.guestName}</dd>
            </div>
            {pendingReservation.guestIdNumber && (
              <div className="flex justify-between">
                <dt className="text-on-surface-muted">CCCD / Passport</dt>
                <dd className="font-mono font-medium text-on-surface">{pendingReservation.guestIdNumber}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">{isEn ? 'Paid (100%)' : 'Đã thanh toán (100%)'}</dt>
              <dd className="font-semibold text-primary tabular-nums">{formatVnd(pendingReservation.totalAmount, i18n.language)}</dd>
            </div>
          </dl>

          <QrCodeCard
            value={checkInQrUrl}
            title={isEn ? 'Digital Check-in / Keycard QR Pass' : 'Thẻ QR Nhận phòng & Lấy thẻ từ tại quầy'}
            subtitle={
              isEn
                ? 'Scan to view credentials anytime or show at reception if you also want a physical keycard.'
                : 'Dùng mã mở cửa phía trên vào thẳng phòng, hoặc đưa QR này tại quầy để lấy thêm thẻ từ trong 3 giây.'
            }
            codeText={pendingReservation.bookingCode}
            downloadName={`Hotelix-CheckIn-${pendingReservation.bookingCode}`}
          />

          <button
            type="button"
            onClick={() => navigate(checkedInInfo.qrPath || '/hub')}
            className="w-full py-3.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-hover inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-accent" />
            <span>{isEn ? 'Open All Hotel Services Now' : 'Mở App Dịch Vụ Toàn Khách Sạn ngay'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (pendingReservation) {
    return (
      <div className="max-w-lg mx-auto px-4 py-8 space-y-5 animate-step">
        <div className="rounded-2xl bg-surface-card border border-border-hairline p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent-ink">
                {isEn ? 'Step 2 / 2 · Instant Payment' : 'Bước 2 / 2 · Thanh toán 1 chạm'}
              </p>
              <h1 className="font-display text-xl font-semibold text-on-surface mt-0.5">
                {isEn ? `Hold Room ${pendingReservation.assignedRoomNumber}` : `Đang giữ Phòng ${pendingReservation.assignedRoomNumber}`}
              </h1>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-accent-soft border border-accent/60 text-accent-ink font-mono text-sm font-bold inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              <span>{formatCountdown(secondsLeft)}</span>
            </div>
          </div>

          <p className="text-xs text-on-surface-muted leading-relaxed">
            {isEn
              ? 'Room is exclusively locked for you for 10 minutes. Once payment completes, Room Number & Door PIN will be issued immediately.'
              : 'Hệ thống đã khóa giữ riêng phòng này trong 10 phút. Thanh toán xong sẽ tự động Check-in và gửi ngay Số phòng + Mã mở cửa.'}
          </p>

          {pendingReservation.vietQrUrl && (
            <div className="mx-auto w-56 h-56 rounded-xl border border-border-hairline bg-white p-2.5 flex items-center justify-center">
              <img
                src={pendingReservation.vietQrUrl}
                alt={`VietQR ${pendingReservation.bookingCode}`}
                className="w-full h-full object-contain"
              />
            </div>
          )}

          <div className="rounded-xl bg-surface border border-border-hairline p-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-on-surface-muted">{isEn ? 'Room' : 'Phòng đã chọn'}</span>
              <strong className="text-on-surface">
                {isEn ? 'Room' : 'Phòng'} {pendingReservation.assignedRoomNumber} · {pendingReservation.roomTypeName}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">{isEn ? 'Total (100%)' : 'Thanh toán đủ 100%'}</span>
              <strong className="text-primary text-sm tabular-nums">{formatVnd(pendingReservation.totalAmount, i18n.language)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">{isEn ? 'Transfer content' : 'Nội dung CK'}</span>
              <button
                type="button"
                onClick={() => copyText(pendingReservation.bookingCode)}
                className="font-mono font-semibold text-primary inline-flex items-center gap-1"
              >
                <span>{pendingReservation.bookingCode}</span>
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={payingDemo || secondsLeft === 0}
            onClick={handleDemoPayAndCheckIn}
            className="w-full py-3.5 rounded-xl btn-champagne text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Zap className="w-4 h-4" />
            <span>
              {payingDemo
                ? isEn
                  ? 'Confirming payment & checking in...'
                  : 'Đang xác nhận & tự Check-in...'
                : isEn
                ? '1-Tap Demo Payment & Auto Check-in'
                : 'Thanh toán Demo 1 chạm & Tự Check-in ngay'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPendingReservation(null);
              loadVacant();
            }}
            className="w-full py-2.5 rounded-lg border border-border-hairline text-xs font-medium text-on-surface-muted hover:text-on-surface"
          >
            {isEn ? 'Choose another room' : 'Chọn lại phòng khác'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-step">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-3">
          <div>
            <Link
              to="/hub"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isEn ? 'Back to QR Mobile Hub' : 'Quay lại Trung tâm QR'}</span>
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface">
              {isEn ? 'Walk-in Instant Room Booking' : 'Đặt phòng trống tại quầy (1 chạm)'}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-muted mt-1 max-w-xl">
              {isEn
                ? 'Select a clean available room right now, pay via VietQR, and receive your Room Number + Door PIN instantly.'
                : 'Chọn trực tiếp phòng đang trống & sạch, thanh toán VietQR 1 chạm và nhận ngay Số phòng + Mã PIN mở cửa không cần chờ lễ tân.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadVacant}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border-hairline bg-surface-card text-xs font-semibold text-on-surface hover:border-primary/40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Refresh' : 'Làm mới phòng trống'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowKioskQr(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-primary/35 bg-primary-tint/60 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{isEn ? 'Enlarge Kiosk QR' : 'Phóng to / Tải QR Standee'}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowKioskQr(true)}
          className="text-left rounded-2xl border border-primary/25 bg-surface-card p-3.5 shadow-sm hover:border-primary/60 transition-colors flex items-center gap-3.5 shrink-0 max-w-sm"
        >
          <div className="rounded-xl bg-white p-2 border border-border-hairline shrink-0">
            <QRCodeSVG value={walkInQrUrl} size={84} level="M" fgColor="#1B3B32" bgColor="#FFFFFF" />
          </div>
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary-tint text-primary">
              <Smartphone className="w-3 h-3" />
              <span>{isEn ? 'Scan at Lobby' : 'QR quét tại sảnh'}</span>
            </span>
            <p className="text-xs font-semibold text-on-surface leading-snug">
              {isEn ? 'Scan to open Walk-in Booking on phone' : 'Quét camera để mở thẳng màn đặt phòng trống'}
            </p>
            <p className="text-[11px] text-on-surface-muted leading-snug">
              {isEn ? 'Tap to enlarge or download standee QR' : 'Bấm để phóng to hoặc tải ảnh in Standee đặt tại quầy'}
            </p>
          </div>
        </button>
      </div>

      {showKioskQr && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowKioskQr(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface-card border border-border-hairline p-5 shadow-2xl space-y-4 animate-step"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent-ink">
                  {isEn ? 'Walk-in Self-Booking QR Standee' : 'QR Standee Đặt Phòng Trống Tại Quầy'}
                </p>
                <h2 className="font-display text-lg font-semibold text-on-surface mt-0.5">
                  {isEn ? 'Scan to Book Vacant Room (1 Tap)' : 'Quét QR đặt phòng trống & nhận PIN ngay'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKioskQr(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-on-surface-muted hover:text-on-surface hover:bg-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <QrCodeCard
              value={walkInQrUrl}
              size={220}
              subtitle={
                isEn
                  ? 'Guests scan this QR at the lobby desk to view clean vacant rooms, pay VietQR, and unlock their room immediately without visiting the homepage.'
                  : 'Khách tới khách sạn chỉ cần đưa điện thoại quét mã QR này để vào thẳng danh sách phòng trống, thanh toán 1 chạm và nhận mã PIN mở cửa không cần truy cập web.'
              }
              codeText="WALK-IN · 1-TAP ROOM BOOKING"
              downloadName="Hotelix-WalkIn-Room-Booking-QR"
            />
          </div>
        </div>
      )}

      <div className="rounded-xl bg-surface-card border border-border-hairline p-4 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-on-surface-muted">{isEn ? 'Nights:' : 'Số đêm:'}</span>
          <div className="inline-flex rounded-lg border border-border-hairline overflow-hidden">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNights(n)}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  nights === n ? 'bg-primary text-white' : 'bg-surface text-on-surface hover:bg-surface-warm'
                }`}
              >
                {n} {isEn ? 'n' : 'đêm'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-on-surface-muted">{isEn ? 'Guests:' : 'Số khách:'}</span>
          <div className="inline-flex rounded-lg border border-border-hairline overflow-hidden">
            {[1, 2, 3, 4].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGuests(g)}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  guests === g ? 'bg-primary text-white' : 'bg-surface text-on-surface hover:bg-surface-warm'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="ml-auto text-xs font-semibold text-primary bg-primary-tint px-3 py-1.5 rounded-full">
          {rooms.length} {isEn ? 'clean rooms ready now' : 'phòng sạch sẵn sàng nhận ngay'}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-32 rounded-xl bg-surface-warm animate-pulse border border-border-hairline" />
              ))}
            </div>
          ) : rooms.length === 0 ? (
            <div className="rounded-xl bg-surface-card border border-border-hairline p-8 text-center space-y-3">
              <p className="text-sm text-on-surface-muted">
                {isEn ? 'No clean vacant rooms match your filter right now.' : 'Hiện tạm hết phòng sạch trống phù hợp bộ lọc.'}
              </p>
              <Link to="/booking" className="text-xs font-semibold text-primary hover:underline">
                {isEn ? 'Book for upcoming dates →' : 'Đặt phòng cho ngày khác →'}
              </Link>
            </div>
          ) : (
            rooms.map((rm) => {
              const isSelected = selectedRoom?.id === rm.id;
              const img = resolveImageUrl(rm.images[0] || '', rm.roomTypeSlug);
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setSelectedRoom(rm)}
                  className={`w-full text-left rounded-xl border p-3.5 flex flex-col sm:flex-row gap-4 transition-all ${
                    isSelected
                      ? 'bg-primary-tint/60 border-primary ring-2 ring-primary/25'
                      : 'bg-surface-card border-border-hairline hover:border-primary/40'
                  }`}
                >
                  <div className="w-full sm:w-36 h-28 rounded-lg overflow-hidden bg-surface-warm shrink-0 relative">
                    <img src={img} onError={onImageFallback} alt={rm.displayNameVi} className="w-full h-full object-cover" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-primary text-white text-[11px] font-bold">
                      {isEn ? 'Room' : 'Phòng'} {rm.roomNumber}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-on-surface truncate">
                          {pickLocalized(rm as unknown as Record<string, unknown>, 'roomTypeName', i18n.language)}
                        </h3>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                          {isEn ? 'Ready' : 'Sẵn sàng'}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                          <Maximize2 className="w-3 h-3 text-primary" />
                          {rm.areaSqm} m²
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3 text-primary" />
                          {rm.maxGuests} {isEn ? 'guests' : 'khách'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <BedDouble className="w-3 h-3 text-primary" />
                          {pickLocalized(rm as unknown as Record<string, unknown>, 'bedType', i18n.language)}
                        </span>
                      </p>
                      <p className="text-[11px] text-on-surface-muted mt-1">{rm.zoneNameVi} · {rm.viewVi}</p>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-border-hairline/70">
                      <span className="text-xs text-on-surface-muted">
                        {formatVnd(rm.basePrice, i18n.language)} / {isEn ? 'night' : 'đêm'}
                      </span>
                      <span className="text-base font-bold text-primary tabular-nums">
                        {formatVnd(rm.totalAmount, i18n.language)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <form
            onSubmit={handleHoldAndPay}
            className="rounded-2xl bg-surface-card border border-border-hairline p-5 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-on-surface flex items-center gap-2">
              <QrCode className="w-5 h-5 text-primary" />
              <span>{isEn ? 'Instant Check-in Details' : 'Thông tin nhận phòng nhanh'}</span>
            </h2>

            {selectedRoom ? (
              <div className="rounded-xl bg-primary-tint border border-primary/20 p-3.5 text-xs space-y-1">
                <div className="flex justify-between font-semibold text-primary">
                  <span>
                    {isEn ? 'Room' : 'Phòng'} {selectedRoom.roomNumber} · {selectedRoom.roomTypeNameVi}
                  </span>
                  <span className="tabular-nums">{formatVnd(selectedRoom.totalAmount, i18n.language)}</span>
                </div>
                <p className="text-on-surface-muted">
                  {checkInDate} → {checkOutDate} ({nights} {isEn ? 'night(s)' : 'đêm'}) · {selectedRoom.zoneNameVi}
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-surface border border-dashed border-border-hairline p-4 text-center text-xs text-on-surface-muted">
                {isEn ? 'Tap a room on the left to book immediately.' : 'Chọn 1 phòng trống bên trái để giữ phòng & thanh toán ngay.'}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-on-surface-muted mb-1">
                  {isEn ? 'Full Name *' : 'Họ và tên *'}
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Nguyễn Văn An"
                  className="w-full rounded-lg border border-border-hairline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface-muted mb-1">
                  {isEn ? 'Phone Number *' : 'Số điện thoại *'}
                </label>
                <input
                  type="tel"
                  required
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="0912345678"
                  className="w-full rounded-lg border border-border-hairline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface-muted mb-1">
                  {isEn ? 'National ID / Passport (recommended)' : 'Số CCCD / Hộ chiếu (khai báo lưu trú)'}
                </label>
                <input
                  type="text"
                  value={guestIdNumber}
                  onChange={(e) => setGuestIdNumber(e.target.value)}
                  placeholder="079095012345"
                  className="w-full rounded-lg border border-border-hairline bg-surface px-3.5 py-2.5 text-sm font-mono text-on-surface focus:border-primary"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!selectedRoom || submitting}
              className="w-full py-3.5 rounded-xl btn-champagne text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>
                {submitting
                  ? isEn
                    ? 'Holding room...'
                    : 'Đang giữ phòng...'
                  : isEn
                  ? 'Hold 10m & Pay VietQR'
                  : 'Giữ phòng 10 phút & Thanh toán VietQR'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-[11px] text-on-surface-muted flex items-start gap-1.5 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? 'Automatic room lock for 10 minutes prevents double-booking. Door PIN & all hotel services activate instantly after payment.'
                  : 'Phòng được khóa riêng 10 phút chống đặt trùng. Thanh toán xong nhận ngay Số phòng + Mã mở cửa và mở khóa toàn bộ dịch vụ.'}
              </span>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
