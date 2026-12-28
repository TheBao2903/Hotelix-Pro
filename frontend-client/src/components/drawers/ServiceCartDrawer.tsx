import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Minus, Trash2, Tag, Lock, CheckCircle2, Copy, Download, Info, Zap, QrCode, ExternalLink } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { hotelService } from '@/services/hotelService';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { toLocalDateTimeInputMin } from '@/utils/date';
import { buildClientHashUrl } from '@/utils/qrUrl';
import type { GuestServiceRequest, VoucherItem } from '@/types/hotel';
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
  restaurantTables?: { id: number; roomNumber: string; displayNameVi: string; displayNameEn: string; qrToken: string }[];
  demoPaymentEnabled?: boolean;
  vouchers?: VoucherItem[];
  initialVoucherCode?: string;
  onVerified: (token: string, guestName: string) => void;
  onOrderCreated: (created: GuestServiceRequest[], isWalkIn?: boolean) => void;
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

  const [scheduledAt, setScheduledAt] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [tableLabel, setTableLabel] = useState(defaultTableLabel);
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'charge_to_room' | 'vietqr_sepay' | 'cash'>(
    isWalkInCheckout ? 'vietqr_sepay' : 'charge_to_room'
  );
  const [pinCode, setPinCode] = useState('4829');
  const [submitting, setSubmitting] = useState(false);
  const [payingCode, setPayingCode] = useState<string | null>(null);
  const [vietQrRequests, setVietQrRequests] = useState<GuestServiceRequest[]>([]);

  useEffect(() => {
    if (open && initialVoucherCode) {
      setVoucherCode(initialVoucherCode);
    }
    if (open && defaultTableLabel) {
      setTableLabel(defaultTableLabel);
    }
    if (open && isWalkInCheckout) {
      setPaymentMethod('vietqr_sepay');
    }
  }, [open, initialVoucherCode, defaultTableLabel, isWalkInCheckout]);

  const serviceVouchers = vouchers.filter((v) => v.appliesTo === 'all' || v.appliesTo === 'service');
  const minSchedule = toLocalDateTimeInputMin(15);
  const finalTotal = Math.max(0, subtotal - discountAmount);

  const handleClose = () => {
    setVietQrRequests([]);
    onClose();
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
      setVietQrRequests((prev) => prev.map((r) => (r.requestCode === reqCode ? updated : r)));
      onOrderCreated([updated], Boolean(updated.isWalkIn));
      showToast(
        isEn ? 'Paid via VietQR! Your Service E-Pass QR is ready.' : 'Đã thanh toán VietQR! Mã QR Dịch Vụ đã sẵn sàng.',
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setPayingCode(null);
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
        });

        clearCart();
        setGuestNote('');
        setScheduledAt('');
        setVoucherCode('');
        setAppliedVoucher('');
        setDiscountAmount(0);
        onOrderCreated(res.requests, true);
        setVietQrRequests(res.requests);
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

      const finalNote = [tableLabel.trim() ? `Tại: ${tableLabel.trim()}` : '', guestNote.trim()].filter(Boolean).join(' · ');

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
          guestNote: finalNote || undefined,
          voucherCode: appliedVoucher || undefined,
          paymentMethod: isAllFree ? 'charge_to_room' : paymentMethod,
        },
        activeSession
      );

      clearCart();
      setGuestNote('');
      setScheduledAt('');
      setVoucherCode('');
      setAppliedVoucher('');
      setDiscountAmount(0);
      onOrderCreated(res.requests, false);

      const qrItems = res.requests.filter((r) => Boolean(r.vietQrUrl));
      if (qrItems.length > 0) {
        setVietQrRequests(qrItems);
      } else {
        showToast(t('common.added'), 'success');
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
      maxWidthClass="max-w-[480px]"
      title={vietQrRequests.length > 0 ? t('booking.scanVietQr') : t('guestQr.cartTitle')}
    >
      {vietQrRequests.length > 0 ? (
        <div className="p-5 space-y-4">
          {vietQrRequests.map((req) => {
            const isPaid = req.paymentStatus === 'paid';
            const passToken = req.passQrToken || req.requestCode;
            const passUrl = buildClientHashUrl(`/pass/${passToken}`);
            return (
              <div key={req.requestCode} className="rounded-xl border border-border-hairline bg-surface p-4 space-y-3 text-center">
                <div className="flex items-center justify-center gap-1.5 text-primary text-sm font-semibold">
                  {isPaid ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <QrCode className="w-4 h-4" />}
                  <span>
                    {isPaid
                      ? isEn
                        ? `Paid · Service E-Pass ${req.requestCode}`
                        : `Đã thanh toán · Mã QR dịch vụ ${req.requestCode}`
                      : `${t('guestQr.orderCodeLabel')}: ${req.requestCode}`}
                  </span>
                </div>

                {isPaid ? (
                  <>
                    <QrCodeCard
                      value={passUrl}
                      title={isEn ? 'Service QR Pass (Scan on phone)' : 'Mã QR Dịch Vụ (Xuất trình / Quét theo dõi)'}
                      subtitle={
                        isEn
                          ? 'Order has been sent straight to Kitchen / Service staff.'
                          : 'Đơn đã gửi thẳng xuống Bếp / Bộ phận phục vụ.'
                      }
                      codeText={passToken}
                      size={168}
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
                    <p className="text-xs font-semibold text-primary">
                      {isEn ? 'Walk-in Direct Order (No Check-in Required)' : 'Đặt dịch vụ trực tiếp (Khách vãng lai)'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder={isEn ? 'Your name (optional)' : 'Tên của bạn (tùy chọn)'}
                        className="rounded-md border border-border-hairline bg-surface-card px-3 py-2 text-xs text-on-surface focus:border-primary"
                      />
                      <input
                        type="tel"
                        value={walkInPhone}
                        onChange={(e) => setWalkInPhone(e.target.value)}
                        placeholder={isEn ? 'Phone (optional)' : 'SĐT nhận thông báo (tùy chọn)'}
                        className="rounded-md border border-border-hairline bg-surface-card px-3 py-2 text-xs text-on-surface focus:border-primary"
                      />
                    </div>
                    {restaurantTables.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-medium text-on-surface-muted mb-1">
                          {isEn ? 'Table / Dining Location' : 'Vị trí bàn phục vụ'}
                        </label>
                        <select
                          value={tableLabel}
                          onChange={(e) => setTableLabel(e.target.value)}
                          className="w-full rounded-md border border-border-hairline bg-surface-card px-3 py-2 text-xs text-on-surface focus:border-primary"
                        >
                          <option value="">{isEn ? 'Main Restaurant / Lobby' : 'Tại Nhà hàng / Sảnh Hotelix'}</option>
                          {restaurantTables.map((tb) => (
                            <option key={tb.id} value={tb.displayNameVi}>
                              {isEn ? tb.displayNameEn : tb.displayNameVi}
                            </option>
                          ))}
                        </select>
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
                      {(isWalkInCheckout ? (['vietqr_sepay'] as const) : (['charge_to_room', 'vietqr_sepay', 'cash'] as const)).map((method) => (
                        <label
                          key={method}
                          className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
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
                            className="accent-primary"
                          />
                          <span>
                            {method === 'charge_to_room'
                              ? t('guestQr.payChargeRoom')
                              : method === 'vietqr_sepay'
                              ? t('guestQr.payVietQr')
                              : t('guestQr.payCash')}
                          </span>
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
                {submitting ? t('common.loading') : t('common.submit')}
              </button>
            </div>
          )}
        </>
      )}
    </DialogModal>
  );
};
