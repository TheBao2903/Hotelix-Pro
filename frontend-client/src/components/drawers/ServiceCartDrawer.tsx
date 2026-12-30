import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  Minus,
  Trash2,
  Tag,
  Lock,
  CheckCircle2,
  Copy,
  Download,
  Info,
  Zap,
  QrCode,
  ExternalLink,
  UtensilsCrossed,
  Bell,
  Clock,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { hotelService } from '@/services/hotelService';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { toLocalDateTimeInputMin } from '@/utils/date';
import { buildClientHashUrl } from '@/utils/qrUrl';
import type {
  AssignedTableInfo,
  GuestServiceRequest,
  RestaurantTableInfo,
  TableSummaryInfo,
  VoucherItem,
} from '@/types/hotel';
import { DialogModal } from '../common/DialogModal';
import { PinInput } from '../common/PinInput';
import { QrCodeCard } from '../common/QrCodeCard';

interface ServiceCartDrawerProps {
  open: boolean;
  onClose: () => void;
  qrToken: string;
  sessionToken: string;
  isVerified: boolean;
  isCheckedIn: boolean;
  requireRoomPin: boolean;
  allowWalkIn?: boolean;
  defaultTableLabel?: string;
  scannedTable?: RestaurantTableInfo | null;
  tableSummary?: TableSummaryInfo | null;
  restaurantTables?: RestaurantTableInfo[];
  demoPaymentEnabled?: boolean;
  vouchers?: VoucherItem[];
  initialVoucherCode?: string;
  onVerified: (token: string, guestName: string) => void;
  onOrderCreated: (created: GuestServiceRequest[], isWalkIn?: boolean) => void;
}

function getBrowserCoords(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Trình duyệt không hỗ trợ định vị GPS.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => reject(new Error('Vui lòng cấp quyền định vị GPS để xác nhận bạn đang có mặt tại Nhà hàng.')),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
}

export const ServiceCartDrawer: React.FC<ServiceCartDrawerProps> = ({
  open,
  onClose,
  qrToken,
  sessionToken,
  isVerified,
  isCheckedIn,
  requireRoomPin,
  allowWalkIn = false,
  defaultTableLabel = '',
  scannedTable = null,
  tableSummary = null,
  restaurantTables = [],
  demoPaymentEnabled = true,
  vouchers = [],
  initialVoucherCode = '',
  onVerified,
  onOrderCreated,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language.startsWith('en');
  const { items, subtotal, requiresSchedule, isAllFree, departmentCount, updateQty, removeItem, clearCart } = useCart();
  const { showToast } = useToast();

  const isWalkInCheckout = allowWalkIn && !isVerified && !isCheckedIn;
  const hasFnbItems = items.some((it) => it.service.departmentCode === 'fnb' || it.service.categorySlug === 'fnb');

  const [scheduledAt, setScheduledAt] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [servingMode, setServingMode] = useState<'dine_in' | 'room_delivery'>(
    scannedTable ? 'dine_in' : 'room_delivery'
  );
  const [guestsCount, setGuestsCount] = useState(2);
  const [tableLabel, setTableLabel] = useState(defaultTableLabel);
  const [tablePin, setTablePin] = useState('');
  const [liveSummary, setLiveSummary] = useState<TableSummaryInfo | null>(tableSummary);
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'charge_to_room' | 'vietqr_sepay' | 'cash'>(
    isWalkInCheckout ? 'cash' : 'charge_to_room'
  );
  const [pinCode, setPinCode] = useState('4829');
  const [submitting, setSubmitting] = useState(false);
  const [payingCode, setPayingCode] = useState<string | null>(null);
  const [checkingInSeat, setCheckingInSeat] = useState(false);
  const [resultRequests, setResultRequests] = useState<GuestServiceRequest[]>([]);
  const [assignedTable, setAssignedTable] = useState<AssignedTableInfo | null>(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (tableSummary) {
      setLiveSummary(tableSummary);
    }
  }, [tableSummary]);

  useEffect(() => {
    if (!open) return;
    if (initialVoucherCode) {
      setVoucherCode(initialVoucherCode);
    }
    if (defaultTableLabel) {
      setTableLabel(defaultTableLabel);
    }
    if (scannedTable) {
      setServingMode('dine_in');
    }
    if (isWalkInCheckout) {
      setPaymentMethod((prev) => (prev === 'charge_to_room' ? 'cash' : prev));
    }
    hotelService
      .getTableSummary()
      .then((res) => setLiveSummary(res))
      .catch(() => undefined);
  }, [open, initialVoucherCode, defaultTableLabel, scannedTable, isWalkInCheckout]);

  useEffect(() => {
    if (!assignedTable || assignedTable.sessionStatus !== 'reserved' || !assignedTable.holdExpiresAt) {
      setHoldSecondsLeft(null);
      return;
    }
    const targetTs = new Date(assignedTable.holdExpiresAt.replace(' ', 'T')).getTime();
    const tick = () => {
      setHoldSecondsLeft(Math.max(0, Math.floor((targetTs - Date.now()) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [assignedTable]);

  const serviceVouchers = vouchers.filter((v) => v.appliesTo === 'all' || v.appliesTo === 'service');
  const minSchedule = toLocalDateTimeInputMin(15);
  const finalTotal = Math.max(0, subtotal - discountAmount);
  const effectiveSummary = liveSummary || tableSummary;
  const needsOnSiteTable = hasFnbItems && (isWalkInCheckout || servingMode === 'dine_in');

  const handleClose = () => {
    setResultRequests([]);
    setAssignedTable(null);
    onClose();
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const applyCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code || subtotal <= 0) return;
    try {
      const res = await hotelService.applyVoucher({
        code,
        subtotal,
        context: 'service',
      });
      setVoucherCode(code);
      setDiscountAmount(res.discountAmount);
      setAppliedVoucher(code);
      showToast(`${t('common.discount')}: ${formatVnd(res.discountAmount, i18n.language)}`);
    } catch (e) {
      setDiscountAmount(0);
      setAppliedVoucher('');
      showToast((e as Error).message, 'error');
    }
  };

  const copyValue = (text: string) => {
    navigator.clipboard?.writeText(text);
    showToast(t('common.copied'), 'info');
  };

  const handleDemoPayOrder = async (reqCode: string) => {
    setPayingCode(reqCode);
    try {
      const updated = await hotelService.confirmRequestDemoPayment(reqCode);
      setResultRequests((prev) => prev.map((r) => (r.requestCode === reqCode ? updated : r)));
      if (assignedTable) {
        setAssignedTable({ ...assignedTable, sessionStatus: 'seated', holdExpiresAt: null });
      }
      onOrderCreated([updated], Boolean(updated.isWalkIn));
      showToast(
        isEn ? 'Paid via VietQR! Table locked & E-Pass ready.' : 'Đã thanh toán VietQR! Bàn đã khóa chắc chắn & có mã QR dịch vụ.',
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setPayingCode(null);
    }
  };

  const handleConfirmSeated = async () => {
    if (!assignedTable?.sessionCode) return;
    setCheckingInSeat(true);
    try {
      await hotelService.checkInDiningSession(assignedTable.sessionCode);
      setAssignedTable({ ...assignedTable, sessionStatus: 'seated', holdExpiresAt: null });
      showToast(
        isEn ? `Checked in to Table ${assignedTable.tableCode}!` : `Đã xác nhận ngồi tại Bàn ${assignedTable.tableCode}!`,
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setCheckingInSeat(false);
    }
  };

  const handleSubmit = async () => {
    if (items.length === 0) return;

    if (requiresSchedule) {
      if (!scheduledAt || new Date(scheduledAt).getTime() < Date.now() - 60000) {
        showToast(t('guestQr.scheduleRequiredErr'), 'error');
        return;
      }
    }

    let geoLat: number | undefined;
    let geoLng: number | undefined;
    if (needsOnSiteTable && effectiveSummary?.geoEnabled) {
      try {
        const pos = await getBrowserCoords();
        geoLat = pos.lat;
        geoLng = pos.lng;
      } catch (geoErr) {
        showToast((geoErr as Error).message, 'error');
        return;
      }
    }

    if (needsOnSiteTable && effectiveSummary?.tablePinEnabled && !/^\d{4}$/.test(tablePin.trim())) {
      showToast(
        isEn ? 'Please enter the 4-digit daily code displayed at the restaurant.' : 'Vui lòng nhập mã 4 số hiển thị tại nhà hàng.',
        'error'
      );
      return;
    }

    if (isWalkInCheckout) {
      if (isAllFree || items.some((it) => it.service.isFree)) {
        showToast(
          isEn
            ? 'Free room amenities require an active room PIN. Paid dining & spa can be ordered directly.'
            : 'Tiện ích buồng phòng miễn phí chỉ dành cho khách đã nhận phòng (có PIN). Món ăn & Spa đặt trực tiếp được ngay!',
          'error'
        );
        return;
      }

      const walkInPay = paymentMethod === 'cash' ? 'cash' : 'vietqr_sepay';
      if (walkInPay === 'cash' && !scannedTable && !walkInPhone.trim()) {
        showToast(
          isEn
            ? 'Please enter your phone number to hold a table for 10 minutes (pay later).'
            : 'Vui lòng nhập SĐT để giữ bàn 10 phút khi chọn thanh toán sau (chống đặt ảo).',
          'error'
        );
        return;
      }

      setSubmitting(true);
      try {
        const res = await hotelService.createWalkInRequests({
          qrToken,
          items: items.map((it) => ({
            serviceId: it.service.id,
            optionId: it.option?.id || null,
            quantity: it.quantity,
            note: it.note,
          })),
          guestName: walkInName.trim() || undefined,
          guestPhone: walkInPhone.trim() || undefined,
          tableLabel: tableLabel.trim() || undefined,
          scheduledAt: scheduledAt || undefined,
          guestNote: guestNote.trim() || undefined,
          voucherCode: appliedVoucher || undefined,
          paymentMethod: walkInPay,
          guestsCount,
          preferredTableId: scannedTable?.id || null,
          geoLat,
          geoLng,
          tablePin: tablePin.trim() || undefined,
        });

        clearCart();
        setGuestNote('');
        setScheduledAt('');
        setVoucherCode('');
        setAppliedVoucher('');
        setDiscountAmount(0);
        setAssignedTable(res.assignedTable || null);
        onOrderCreated(res.requests, true);
        setResultRequests(res.requests);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!isCheckedIn) {
      showToast(t('guestQr.roomVacantNotice'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      let activeSession = sessionToken;
      if (requireRoomPin && !isVerified) {
        if (!/^\d{4}$/.test(pinCode.trim())) {
          showToast(t('guestQr.pinRequiredErr'), 'error');
          setSubmitting(false);
          return;
        }
        const verified = await hotelService.verifyRoomPin({ qrToken, pinCode: pinCode.trim() });
        activeSession = verified.sessionToken;
        onVerified(verified.sessionToken, verified.guestName);
      }

      const res = await hotelService.createGuestRequests(
        {
          qrToken,
          items: items.map((it) => ({
            serviceId: it.service.id,
            optionId: it.option?.id || null,
            quantity: it.quantity,
            note: it.note,
          })),
          scheduledAt: scheduledAt || undefined,
          guestNote: guestNote.trim() || undefined,
          voucherCode: appliedVoucher || undefined,
          paymentMethod: isAllFree ? 'charge_to_room' : paymentMethod,
          servingMode: hasFnbItems ? servingMode : 'room_delivery',
          guestsCount,
          preferredTableId: servingMode === 'dine_in' && scannedTable?.tableGroup === 'in_house' ? scannedTable.id : null,
          geoLat,
          geoLng,
          tablePin: tablePin.trim() || undefined,
        },
        activeSession
      );

      clearCart();
      setGuestNote('');
      setScheduledAt('');
      setVoucherCode('');
      setAppliedVoucher('');
      setDiscountAmount(0);
      setAssignedTable(res.assignedTable || null);
      onOrderCreated(res.requests, false);

      const hasVietQr = res.requests.some((r) => Boolean(r.vietQrUrl));
      if (hasVietQr || res.assignedTable) {
        setResultRequests(res.requests);
      } else {
        showToast(
          hasFnbItems
            ? isEn
              ? 'Order sent to Kitchen — will be delivered to your room!'
              : 'Đã gửi bếp — món ăn sẽ được giao lên tận phòng của bạn!'
            : t('common.added'),
          'success'
        );
        handleClose();
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogModal
      open={open}
      onClose={handleClose}
      variant="sheet"
      maxWidthClass="max-w-[500px]"
      title={
        resultRequests.length > 0
          ? assignedTable
            ? isEn
              ? `Assigned Table ${assignedTable.tableCode}`
              : `Đã xếp Bàn ${assignedTable.tableCode}`
            : t('booking.scanVietQr')
          : t('guestQr.cartTitle')
      }
    >
      {resultRequests.length > 0 ? (
        <div className="p-5 space-y-4">
          {assignedTable && (
            <div className="rounded-xl border border-primary/30 bg-primary-tint/70 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <UtensilsCrossed className="w-3.5 h-3.5" />
                    <span>
                      {assignedTable.tableGroup === 'in_house'
                        ? isEn
                          ? 'Hotel Guest Table'
                          : 'Bàn Khách Lưu Trú'
                        : isEn
                        ? 'Walk-in Guest Table'
                        : 'Bàn Khách Vãng Lai'}
                    </span>
                  </span>
                  <p className="font-display text-2xl font-bold text-primary mt-0.5">
                    {isEn ? `Table ${assignedTable.tableCode}` : `Bàn ${assignedTable.tableCode}`}
                    <span className="text-xs font-medium text-on-surface-muted ml-2">
                      ({assignedTable.capacity} {isEn ? 'seats' : 'ghế'})
                    </span>
                  </p>
                  <p className="text-xs text-on-surface-muted mt-0.5">
                    {isEn
                      ? 'Please head down to this table at Hotelix Restaurant. Your order is synced directly with Kitchen.'
                      : 'Vui lòng di chuyển tới đúng số bàn này tại Nhà hàng Hotelix. Đơn đã đồng bộ thẳng xuống Bếp.'}
                  </p>
                </div>

                {assignedTable.sessionStatus === 'reserved' && holdSecondsLeft !== null ? (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-center shrink-0">
                    <p className="text-[10px] font-semibold uppercase">{isEn ? 'Hold left' : 'Giữ bàn'}</p>
                    <p className="font-mono text-sm font-bold inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatCountdown(holdSecondsLeft)}
                    </p>
                  </div>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shrink-0">
                    {isEn ? 'Seated' : 'Đã giữ chắc chắn'}
                  </span>
                )}
              </div>

              {assignedTable.sessionStatus === 'reserved' && holdSecondsLeft !== null && holdSecondsLeft > 0 && (
                <div className="space-y-2 pt-1 border-t border-primary/15">
                  <p className="text-[11px] text-on-surface-muted leading-snug">
                    {isEn
                      ? 'Table is held for 10 minutes and auto-releases if unoccupied. Tap below once you arrive at your seat:'
                      : 'Bàn được giữ trong 10 phút và tự động nhả nếu không tới. Khi đã ngồi vào bàn, bấm xác nhận bên dưới:'}
                  </p>
                  <button
                    type="button"
                    disabled={checkingInSeat}
                    onClick={handleConfirmSeated}
                    className="w-full py-2.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-accent" />
                    <span>
                      {checkingInSeat
                        ? isEn
                          ? 'Confirming...'
                          : 'Đang xác nhận...'
                        : isEn
                        ? `I am seated at Table ${assignedTable.tableCode}`
                        : `Tôi đã ngồi vào Bàn ${assignedTable.tableCode}`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {resultRequests.map((req) => {
            const isPaid = req.paymentStatus === 'paid' || req.paymentStatus === 'charged_to_room';
            const isPostpaidCash = req.paymentMethod === 'cash' && req.paymentStatus === 'unpaid';
            const passToken = req.passQrToken || req.requestCode;
            const passUrl = buildClientHashUrl(`/pass/${passToken}`);
            return (
              <div key={req.requestCode} className="rounded-xl border border-border-hairline bg-surface p-4 space-y-3 text-center">
                <div className="flex items-center justify-center gap-1.5 text-primary text-sm font-semibold">
                  {isPaid || isPostpaidCash ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <QrCode className="w-4 h-4" />
                  )}
                  <span>
                    {isPaid
                      ? req.paymentStatus === 'charged_to_room'
                        ? isEn
                          ? `Charged to Room · ${req.requestCode}`
                          : `Đã ghi sổ phòng · ${req.requestCode}`
                        : isEn
                        ? `Paid · Service E-Pass ${req.requestCode}`
                        : `Đã thanh toán · Mã QR ${req.requestCode}`
                      : isPostpaidCash
                      ? isEn
                        ? `Pay at Table (Cash / QR later) · ${req.requestCode}`
                        : `Trả sau tại bàn · ${req.requestCode}`
                      : `${t('guestQr.orderCodeLabel')}: ${req.requestCode}`}
                  </span>
                </div>

                {isPaid ? (
                  <>
                    <QrCodeCard
                      value={passUrl}
                      title={isEn ? 'Service QR Pass (Scan on phone)' : 'Mã QR Dịch Vụ (Xuất trình / Theo dõi)'}
                      subtitle={
                        isEn
                          ? 'Order has been sent straight to Kitchen / Service staff.'
                          : 'Đơn đã gửi thẳng xuống Bếp và đồng bộ trên sơ đồ bàn.'
                      }
                      codeText={passToken}
                      size={160}
                      downloadName={`Hotelix-Pass-${req.requestCode}`}
                    />
                    <Link
                      to={`/pass/${passToken}`}
                      onClick={handleClose}
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary-hover"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Open Live Order Tracker' : 'Mở trang theo dõi đơn & QR'}</span>
                    </Link>
                  </>
                ) : isPostpaidCash ? (
                  <div className="space-y-3">
                    <div className="rounded-lg bg-surface-card border border-border-hairline p-3 text-xs text-left space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-on-surface-muted">{isEn ? 'Temporary Total' : 'Tổng tạm tính'}</span>
                        <strong className="text-primary tabular-nums">{formatVnd(req.totalAmount, i18n.language)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-on-surface-muted">{isEn ? 'Payment' : 'Thanh toán'}</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          {isEn ? 'Pay after dining (Cash / QR)' : 'Trả sau khi ăn (Tiền mặt / VietQR tại bàn)'}
                        </span>
                      </div>
                    </div>
                    {demoPaymentEnabled && (
                      <button
                        type="button"
                        disabled={payingCode === req.requestCode}
                        onClick={() => handleDemoPayOrder(req.requestCode)}
                        className="w-full py-2.5 rounded-md btn-champagne text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <Zap className="w-4 h-4" />
                        <span>
                          {payingCode === req.requestCode
                            ? isEn
                              ? 'Confirming...'
                              : 'Đang thanh toán...'
                            : isEn
                            ? 'Or Pay Now with VietQR (1-Tap Demo)'
                            : 'Hoặc thanh toán trước bằng VietQR ngay (Demo)'}
                        </span>
                      </button>
                    )}
                    <Link
                      to={`/pass/${passToken}`}
                      onClick={handleClose}
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-md border border-primary/40 text-primary text-xs font-semibold hover:bg-primary-tint"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Track Kitchen Status' : 'Theo dõi tiến độ Bếp'}</span>
                    </Link>
                  </div>
                ) : (
                  <>
                    {req.vietQrUrl && (
                      <img
                        src={req.vietQrUrl}
                        alt={`VietQR ${req.requestCode}`}
                        className="w-52 h-52 mx-auto rounded-lg border border-border-hairline bg-white p-2 object-contain"
                      />
                    )}
                    <div className="space-y-1.5 text-xs text-left rounded-lg bg-surface-card border border-border-hairline p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-on-surface-muted">{t('common.total')}</span>
                        <button
                          type="button"
                          onClick={() => copyValue(String(req.totalAmount))}
                          className="inline-flex items-center gap-1 font-semibold text-primary tabular-nums"
                        >
                          <span>{formatVnd(req.totalAmount, i18n.language)}</span>
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {req.bankInfo && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-on-surface-muted">{t('booking.accountNo')} ({req.bankInfo.bankCode})</span>
                            <button
                              type="button"
                              onClick={() => copyValue(req.bankInfo!.accountNo)}
                              className="inline-flex items-center gap-1 font-mono font-semibold text-on-surface"
                            >
                              <span>{req.bankInfo.accountNo}</span>
                              <Copy className="w-3.5 h-3.5 text-accent-ink" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-on-surface-muted">{t('booking.transferContent')}</span>
                            <button
                              type="button"
                              onClick={() => copyValue(req.bankInfo!.transferContent)}
                              className="inline-flex items-center gap-1 font-mono font-semibold text-primary"
                            >
                              <span>{req.bankInfo.transferContent}</span>
                              <Copy className="w-3.5 h-3.5 text-accent-ink" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    {demoPaymentEnabled && (
                      <button
                        type="button"
                        disabled={payingCode === req.requestCode}
                        onClick={() => handleDemoPayOrder(req.requestCode)}
                        className="w-full py-3 rounded-md btn-champagne text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <Zap className="w-4 h-4" />
                        <span>
                          {payingCode === req.requestCode
                            ? isEn
                              ? 'Confirming payment...'
                              : 'Đang xác nhận thanh toán...'
                            : isEn
                            ? '1-Tap Demo Payment (Get QR Pass)'
                            : 'Mô phỏng thanh toán VietQR thành công (Demo)'}
                        </span>
                      </button>
                    )}
                    {req.vietQrUrl && (
                      <a
                        href={req.vietQrUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={`VietQR-${req.requestCode}.png`}
                        className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-md border border-border-hairline bg-surface-card text-xs font-semibold text-on-surface hover:border-primary/40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t('booking.downloadQr')}</span>
                      </a>
                    )}
                  </>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover transition-colors"
          >
            {t('common.close')}
          </button>
        </div>
      ) : (
        <>
          <div className="p-5 space-y-5">
            {items.length === 0 ? (
              <p className="text-sm text-on-surface-muted text-center py-6">{t('guestQr.emptyOrders')}</p>
            ) : (
              <>
                <div className="divide-y divide-border-hairline rounded-xl border border-border-hairline bg-surface px-3.5">
                  {items.map((it) => {
                    const name = pickLocalized(it.service as unknown as Record<string, unknown>, 'name', i18n.language);
                    const optName = it.option
                      ? pickLocalized(it.option as unknown as Record<string, unknown>, 'name', i18n.language)
                      : '';
                    const unit = it.service.isFree
                      ? 0
                      : Math.max(0, it.service.price + (it.option?.priceDelta || 0));
                    return (
                      <div key={it.key} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-on-surface leading-snug line-clamp-2">{name}</p>
                          {optName && <p className="text-xs text-on-surface-muted mt-0.5">{optName}</p>}
                          <p className="text-xs font-semibold text-primary tabular-nums mt-1">
                            {unit === 0 ? t('common.free') : formatVnd(unit * it.quantity, i18n.language)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="inline-flex items-center rounded-lg border border-border-hairline bg-surface-card">
                            <button
                              type="button"
                              aria-label={`${t('guestQr.decreaseQtyAria')} ${name}`}
                              onClick={() => updateQty(it.key, it.quantity - 1)}
                              className="w-9 h-9 flex items-center justify-center text-on-surface hover:bg-surface-warm rounded-l-lg"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold tabular-nums">{it.quantity}</span>
                            <button
                              type="button"
                              aria-label={`${t('guestQr.increaseQtyAria')} ${name}`}
                              onClick={() => updateQty(it.key, it.quantity + 1)}
                              className="w-9 h-9 flex items-center justify-center text-on-surface hover:bg-surface-warm rounded-r-lg"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            aria-label={`${t('guestQr.removeItemAria')} ${name}`}
                            onClick={() => removeItem(it.key)}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-muted hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasFnbItems && !isWalkInCheckout && (
                  <div className="rounded-xl border border-primary/25 bg-primary-tint/35 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-primary">
                        {isEn ? 'Dining Serving Mode (Hotel Guest)' : 'Hình thức phục vụ (Khách lưu trú)'}
                      </p>
                      {effectiveSummary && (
                        <span className="text-[11px] font-semibold text-primary bg-surface-card px-2 py-0.5 rounded-full border border-primary/20">
                          {effectiveSummary.inHouseAvailable}/{effectiveSummary.inHouseTotal}{' '}
                          {isEn ? 'tables free' : 'bàn KS trống'}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setServingMode('dine_in')}
                        className={`rounded-lg border p-2.5 text-left transition-colors space-y-1 ${
                          servingMode === 'dine_in'
                            ? 'border-primary bg-primary text-white shadow-sm'
                            : 'border-border-hairline bg-surface-card text-on-surface hover:border-primary/40'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
                          <span>{isEn ? 'Dine at Restaurant' : 'Ăn tại nhà hàng'}</span>
                        </div>
                        <p className={`text-[11px] leading-snug ${servingMode === 'dine_in' ? 'text-white/80' : 'text-on-surface-muted'}`}>
                          {isEn ? 'Auto-assigns a vacant table (K01–K20)' : 'Tự xếp bàn trống (K01–K20) & báo số bàn'}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setServingMode('room_delivery')}
                        className={`rounded-lg border p-2.5 text-left transition-colors space-y-1 ${
                          servingMode === 'room_delivery'
                            ? 'border-primary bg-primary text-white shadow-sm'
                            : 'border-border-hairline bg-surface-card text-on-surface hover:border-primary/40'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Bell className="w-3.5 h-3.5 shrink-0" />
                          <span>{isEn ? 'Deliver to Room' : 'Giao lên tận phòng'}</span>
                        </div>
                        <p className={`text-[11px] leading-snug ${servingMode === 'room_delivery' ? 'text-white/80' : 'text-on-surface-muted'}`}>
                          {isEn ? 'Room service · does not hold a table' : 'Phục vụ tại phòng · không chiếm bàn ăn'}
                        </p>
                      </button>
                    </div>

                    {servingMode === 'dine_in' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-on-surface-muted inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-primary" />
                          <span>{isEn ? 'Number of diners:' : 'Số người xuống ăn:'}</span>
                        </span>
                        <div className="inline-flex rounded-md border border-border-hairline overflow-hidden bg-surface-card">
                          {[1, 2, 3, 4, 6].map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => setGuestsCount(cnt)}
                              className={`px-2.5 py-1 text-xs font-semibold ${
                                guestsCount === cnt ? 'bg-primary text-white' : 'text-on-surface hover:bg-surface-warm'
                              }`}
                            >
                              {cnt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {departmentCount > 1 && (
                  <div className="rounded-lg border border-border-hairline bg-surface p-3 flex items-start gap-2 text-xs text-on-surface-muted leading-relaxed">
                    <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span>{t('guestQr.multiDeptNotice')}</span>
                  </div>
                )}

                {requiresSchedule && (
                  <div>
                    <label htmlFor="cart-schedule-time" className="block text-xs font-semibold text-on-surface mb-1.5">
                      {t('guestQr.scheduleTime')} *
                    </label>
                    <input
                      id="cart-schedule-time"
                      type="datetime-local"
                      min={minSchedule}
                      required
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="w-full rounded-md border border-border-hairline bg-surface px-3 py-2.5 text-sm text-on-surface focus:border-primary"
                    />
                  </div>
                )}

                {isWalkInCheckout && (
                  <div className="rounded-xl border border-primary/25 bg-primary-tint/40 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-primary">
                        {scannedTable
                          ? isEn
                            ? `Scanning at Table ${scannedTable.tableCode}`
                            : `Đang quét tại Bàn ${scannedTable.tableCode}`
                          : isEn
                          ? 'Walk-in Table Auto-Assignment'
                          : 'Khách vãng lai · Tự xếp bàn trống'}
                      </p>
                      {effectiveSummary && (
                        <span className="text-[11px] font-semibold text-primary bg-surface-card px-2 py-0.5 rounded-full border border-primary/20">
                          {effectiveSummary.walkInAvailable}/{effectiveSummary.walkInTotal}{' '}
                          {isEn ? 'tables free' : 'bàn trống'}
                        </span>
                      )}
                    </div>

                    {hasFnbItems && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-on-surface-muted inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-primary" />
                          <span>{isEn ? 'Party size:' : 'Số khách:'}</span>
                        </span>
                        <div className="inline-flex rounded-md border border-border-hairline overflow-hidden bg-surface-card">
                          {[1, 2, 3, 4, 6].map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => setGuestsCount(cnt)}
                              className={`px-2.5 py-1 text-xs font-semibold ${
                                guestsCount === cnt ? 'bg-primary text-white' : 'text-on-surface hover:bg-surface-warm'
                              }`}
                            >
                              {cnt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder={isEn ? 'Your name' : 'Tên của bạn (VD: Anh Bảo)'}
                        className="rounded-md border border-border-hairline bg-surface-card px-3 py-2 text-xs text-on-surface focus:border-primary"
                      />
                      <input
                        type="tel"
                        value={walkInPhone}
                        onChange={(e) => setWalkInPhone(e.target.value)}
                        placeholder={
                          paymentMethod === 'cash' && !scannedTable
                            ? isEn
                              ? 'Phone * (for 10m hold)'
                              : 'SĐT * (giữ bàn 10 phút)'
                            : isEn
                            ? 'Phone (optional)'
                            : 'SĐT liên hệ (tùy chọn)'
                        }
                        className="rounded-md border border-border-hairline bg-surface-card px-3 py-2 text-xs text-on-surface focus:border-primary"
                      />
                    </div>

                    {!scannedTable && hasFnbItems && (
                      <p className="text-[11px] text-on-surface-muted leading-snug">
                        {isEn
                          ? 'The system automatically assigns the best vacant walk-in table (V01–V14) matching your group size.'
                          : 'Hệ thống tự động chọn bàn trống khu Vãng lai (V01–V14) phù hợp nhất với số người và báo ngay số bàn sau khi đặt.'}
                      </p>
                    )}

                    {!scannedTable && !hasFnbItems && restaurantTables.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-medium text-on-surface-muted mb-1">
                          {isEn ? 'Location' : 'Vị trí phục vụ'}
                        </label>
                        <select
                          value={tableLabel}
                          onChange={(e) => setTableLabel(e.target.value)}
                          className="w-full rounded-md border border-border-hairline bg-surface-card px-3 py-2 text-xs text-on-surface focus:border-primary"
                        >
                          <option value="">{isEn ? 'Main Restaurant / Lobby' : 'Tại Nhà hàng / Sảnh Hotelix'}</option>
                          {restaurantTables
                            .filter((tb) => tb.tableGroup !== 'in_house')
                            .map((tb) => (
                              <option key={tb.id} value={tb.displayNameVi}>
                                {isEn ? tb.displayNameEn : tb.displayNameVi}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {needsOnSiteTable && (effectiveSummary?.geoEnabled || effectiveSummary?.tablePinEnabled) && (
                  <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/35 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>{isEn ? 'On-Site Restaurant Verification Active' : 'Bảo vệ QR chỉ hoạt động tại Nhà hàng'}</span>
                    </div>
                    {effectiveSummary?.geoEnabled && (
                      <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isEn
                            ? `GPS check within ${effectiveSummary.geoRadiusM}m of Hotelix Restaurant will verify on submit.`
                            : `Hệ thống kiểm tra định vị GPS trong bán kính ${effectiveSummary.geoRadiusM}m quanh Nhà hàng khi gửi đơn.`}
                        </span>
                      </p>
                    )}
                    {effectiveSummary?.tablePinEnabled && (
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-900 dark:text-amber-200 mb-1">
                          {isEn ? '4-Digit Daily Code at Restaurant *' : 'Mã xác nhận 4 số hiển thị tại Nhà hàng *'}
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          value={tablePin}
                          onChange={(e) => setTablePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="2688"
                          className="w-full rounded-md border border-amber-300 bg-surface-card px-3 py-2 text-sm font-mono tracking-widest text-on-surface"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="cart-guest-note" className="block text-xs font-semibold text-on-surface mb-1.5">
                    {t('common.note')}
                  </label>
                  <input
                    id="cart-guest-note"
                    type="text"
                    value={guestNote}
                    onChange={(e) => setGuestNote(e.target.value)}
                    placeholder={t('guestQr.notePlaceholder')}
                    className="w-full rounded-md border border-border-hairline bg-surface px-3 py-2.5 text-sm text-on-surface focus:border-primary"
                  />
                </div>

                {!isAllFree && (
                  <>
                    <div className="space-y-2">
                      <label htmlFor="cart-voucher-input" className="block text-xs font-semibold text-on-surface">
                        {t('booking.voucherCode')}
                      </label>
                      {serviceVouchers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {serviceVouchers.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => applyCode(v.code)}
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
                            id="cart-voucher-input"
                            type="text"
                            value={voucherCode}
                            onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                            placeholder={serviceVouchers[0]?.code || 'HOTELIX50K'}
                            className="w-full rounded-md border border-border-hairline bg-surface pl-8 pr-3 py-2.5 text-xs uppercase text-on-surface focus:border-primary"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => applyCode(voucherCode)}
                          className="px-4 py-2.5 rounded-md border border-primary text-primary text-xs font-semibold hover:bg-primary-tint transition-colors shrink-0"
                        >
                          {t('common.apply')}
                        </button>
                      </div>
                    </div>

                    <fieldset className="space-y-2">
                      <legend className="text-xs font-semibold text-on-surface mb-1">{t('guestQr.payMethodTitle')}</legend>
                      {(isWalkInCheckout
                        ? (['cash', 'vietqr_sepay'] as const)
                        : (['charge_to_room', 'vietqr_sepay', 'cash'] as const)
                      ).map((method) => (
                        <label
                          key={method}
                          className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                            paymentMethod === method
                              ? 'border-primary bg-primary-tint/50 font-medium'
                              : 'border-border-hairline bg-surface'
                          }`}
                        >
                          <input
                            type="radio"
                            name="guestPayMethod"
                            checked={paymentMethod === method}
                            onChange={() => setPaymentMethod(method)}
                            className="accent-primary mt-0.5"
                          />
                          <div className="space-y-0.5">
                            <span className="block">
                              {method === 'charge_to_room'
                                ? t('guestQr.payChargeRoom')
                                : method === 'vietqr_sepay'
                                ? isWalkInCheckout
                                  ? isEn
                                    ? 'Pay Now via VietQR (Lock table immediately)'
                                    : 'Thanh toán VietQR ngay (Khóa bàn chắc chắn)'
                                  : t('guestQr.payVietQr')
                                : isWalkInCheckout
                                ? isEn
                                  ? `Hold Table ${effectiveSummary?.holdMinutes || 10}m & Pay After Dining (Cash / QR)`
                                  : `Giữ bàn ${effectiveSummary?.holdMinutes || 10} phút & Trả sau khi ăn (Tiền mặt / CK)`
                                : t('guestQr.payCash')}
                            </span>
                            {isWalkInCheckout && method === 'cash' && (
                              <span className="block text-[11px] font-normal text-on-surface-muted">
                                {isEn
                                  ? 'Auto-releases table after 10 minutes if you do not check in at the table.'
                                  : 'Hết 10 phút không tới bàn hệ thống tự động nhả bàn trống.'}
                              </span>
                            )}
                          </div>
                        </label>
                      ))}
                    </fieldset>
                  </>
                )}

                {isAllFree && (
                  <p className="rounded-lg bg-primary-tint px-3.5 py-2.5 text-xs text-primary font-medium">
                    {t('guestQr.freeNotice')}
                  </p>
                )}

                {requireRoomPin && !isVerified && isCheckedIn && (
                  <div className="rounded-lg border border-accent/60 bg-accent-soft p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                      <Lock className="w-3.5 h-3.5 text-accent-ink" />
                      <span>{t('guestQr.verifyPinTitle')}</span>
                    </div>
                    <p className="text-xs text-on-surface-muted">{t('guestQr.verifyPinDesc')}</p>
                    <PinInput
                      value={pinCode}
                      onChange={setPinCode}
                      labelPrefix={t('qrAccess.pinLabel')}
                      idPrefix="cart-pin"
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {items.length > 0 && (
            <div className="px-5 py-4 border-t border-border-hairline bg-surface-card space-y-3 shrink-0">
              <div className="space-y-1 text-xs">
                {discountAmount > 0 && (
                  <div className="flex justify-between text-primary">
                    <span>
                      {t('common.discount')} ({appliedVoucher})
                    </span>
                    <span className="tabular-nums">-{formatVnd(discountAmount, i18n.language)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-semibold text-on-surface">
                  <span>{t('common.total')}</span>
                  <span className="tabular-nums text-primary">
                    {isAllFree ? t('common.free') : formatVnd(finalTotal, i18n.language)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="w-full py-3.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
              >
                {submitting
                  ? t('common.loading')
                  : isWalkInCheckout && hasFnbItems
                  ? paymentMethod === 'cash'
                    ? isEn
                      ? 'Book Table (10m Hold) & Send to Kitchen'
                      : 'Xếp bàn (Giữ 10 phút) & Gửi Bếp'
                    : isEn
                    ? 'Book Table & Pay VietQR'
                    : 'Xếp bàn & Thanh toán VietQR'
                  : t('common.submit')}
              </button>
            </div>
          )}
        </>
      )}
    </DialogModal>
  );
};
