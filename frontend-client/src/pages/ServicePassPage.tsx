import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CheckCircle2, Clock, RefreshCw, Sparkles, UtensilsCrossed, Zap } from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { useToast } from '@/context/ToastContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { formatDisplayDateTime } from '@/utils/date';
import { buildClientHashUrl } from '@/utils/qrUrl';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import type { GuestServiceRequest } from '@/types/hotel';

const STEPS = ['pending', 'accepted', 'in_progress', 'completed'] as const;

export const ServicePassPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const { i18n } = useTranslation();
  const { showToast } = useToast();
  const isEn = i18n.language.startsWith('en');

  const [loading, setLoading] = useState(true);
  const [hotelName, setHotelName] = useState('Hotelix Đà Lạt');
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [order, setOrder] = useState<GuestServiceRequest | null>(null);
  const [paying, setPaying] = useState(false);

  const loadPass = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await hotelService.getServicePass(token);
      setHotelName(res.hotel?.name || 'Hotelix Đà Lạt');
      setDemoEnabled(Boolean(res.demoPaymentEnabled));
      setOrder(res.request);
    } catch (err) {
      setOrder(null);
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadPass();
  }, [loadPass]);

  const handleDemoPay = async () => {
    if (!order) return;
    setPaying(true);
    try {
      const updated = await hotelService.confirmRequestDemoPayment(order.requestCode);
      setOrder(updated);
      showToast(isEn ? 'Payment confirmed & Service QR Pass activated!' : 'Đã thanh toán VietQR & kích hoạt Mã QR Dịch Vụ!', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="h-96 rounded-2xl bg-surface-warm animate-pulse border border-border-hairline" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center space-y-4">
        <p className="text-sm text-on-surface-muted">
          {isEn ? 'Service QR Pass not found.' : 'Không tìm thấy mã QR dịch vụ phù hợp.'}
        </p>
        <Link to="/hub" className="text-sm font-semibold text-primary hover:underline">
          {isEn ? 'Back to Mobile Hub' : 'Quay lại Trung tâm QR'}
        </Link>
      </div>
    );
  }

  const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'charged_to_room' || order.paymentStatus === 'not_required';
  const passUrl = buildClientHashUrl(`/pass/${order.passQrToken || order.requestCode}`);
  const stepIdx = STEPS.indexOf(order.status as (typeof STEPS)[number]);

  const statusLabels: Record<string, string> = {
    pending: isEn ? 'Queued' : 'Chờ tiếp nhận',
    accepted: isEn ? 'Confirmed' : 'Đã nhận đơn',
    in_progress: isEn ? 'Preparing' : 'Đang phục vụ',
    completed: isEn ? 'Completed' : 'Hoàn tất',
    cancelled: isEn ? 'Cancelled' : 'Đã hủy',
  };

  return (
    <div className="max-w-md mx-auto px-4 py-8 space-y-5 animate-step">
      <div className="flex items-center justify-between">
        <Link to="/hub" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{hotelName}</span>
        </Link>
        <button
          type="button"
          onClick={loadPass}
          className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-muted hover:text-primary"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isEn ? 'Refresh' : 'Cập nhật'}</span>
        </button>
      </div>

      <div className="rounded-2xl overflow-hidden border border-border-hairline bg-surface-card shadow-sm">
        <div className={`p-5 text-white text-center space-y-1.5 ${isPaid ? 'bg-primary' : 'bg-amber-700'}`}>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[11px] font-semibold">
            {isPaid ? <CheckCircle2 className="w-3.5 h-3.5 text-accent" /> : <Clock className="w-3.5 h-3.5 text-amber-200" />}
            <span>
              {order.passRedeemedAt
                ? isEn
                  ? 'Redeemed / Served'
                  : 'Đã soát mã & Phục vụ'
                : isPaid
                ? isEn
                  ? 'Paid · Active E-Pass'
                  : 'Đã thanh toán · Mã QR hợp lệ'
                : isEn
                ? 'Awaiting VietQR Payment'
                : 'Chờ thanh toán VietQR'}
            </span>
          </div>
          <h1 className="font-display text-xl font-semibold">
            {order.tableCode
              ? isEn
                ? `Table ${order.tableCode} · Service Pass`
                : `Bàn ${order.tableCode} · Phiếu Dịch Vụ`
              : order.servingMode === 'room_delivery'
              ? isEn
                ? `Room ${order.roomNumber} Delivery`
                : `Giao lên Phòng ${order.roomNumber}`
              : isEn
              ? 'Hotel Service E-Pass'
              : 'Thẻ QR Dịch Vụ Hotelix'}
          </h1>
          <p className="font-mono text-xs text-accent tracking-wider">{order.requestCode}</p>
        </div>

        <div className="p-5 space-y-5">
          {!isPaid && order.vietQrUrl ? (
            <div className="space-y-3 text-center">
              <img
                src={order.vietQrUrl}
                alt={`VietQR ${order.requestCode}`}
                className="w-52 h-52 mx-auto rounded-xl border border-border-hairline bg-white p-2 object-contain"
              />
              {demoEnabled && (
                <button
                  type="button"
                  disabled={paying}
                  onClick={handleDemoPay}
                  className="w-full py-3 rounded-xl btn-champagne text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-4 h-4" />
                  <span>
                    {paying
                      ? isEn
                        ? 'Confirming...'
                        : 'Đang xác nhận...'
                      : isEn
                      ? '1-Tap Demo Payment (VietQR)'
                      : 'Mô phỏng thanh toán VietQR thành công (Demo)'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <QrCodeCard
              value={passUrl}
              title={isEn ? 'Show this QR to Restaurant / Spa Staff' : 'Xuất trình mã QR này cho nhân viên phục vụ'}
              subtitle={
                order.passRedeemedAt
                  ? `${isEn ? 'Redeemed at' : 'Đã soát vé lúc'}: ${formatDisplayDateTime(order.passRedeemedAt, i18n.language)}`
                  : isEn
                  ? 'Order is already sent straight to the kitchen/service desk.'
                  : 'Đơn đã đẩy thẳng tới bộ phận Bếp / Phục vụ. Quét mã trên điện thoại để theo dõi trực tiếp.'
              }
              codeText={order.passQrToken || order.requestCode}
              downloadName={`Hotelix-Pass-${order.requestCode}`}
            />
          )}

          {order.status !== 'cancelled' && (
            <div className="grid grid-cols-4 gap-1.5">
              {STEPS.map((st, idx) => (
                <div key={st} className="space-y-1 text-center">
                  <div className={`h-1.5 rounded-full ${idx <= stepIdx ? 'bg-primary' : 'bg-border-hairline'}`} />
                  <p className={`text-[10px] font-semibold ${idx <= stepIdx ? 'text-primary' : 'text-on-surface-muted'}`}>
                    {statusLabels[st]}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-surface border border-border-hairline p-4 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-on-surface-muted">{isEn ? 'Location' : 'Vị trí phục vụ'}</span>
              <strong className="text-on-surface">
                {order.roomDisplayVi || order.roomNumber}
                {order.isWalkIn ? (isEn ? ' (Walk-in)' : ' (Khách vãng lai)') : ''}
              </strong>
            </div>
            {order.guestName && (
              <div className="flex justify-between">
                <span className="text-on-surface-muted">{isEn ? 'Guest' : 'Khách hàng'}</span>
                <strong className="text-on-surface">{order.guestName}</strong>
              </div>
            )}
            <div className="border-t border-border-hairline pt-2.5 space-y-1.5">
              {order.items.map((it) => (
                <div key={it.id} className="flex justify-between gap-2">
                  <span className="text-on-surface">
                    {it.quantity}× {pickLocalized(it as unknown as Record<string, unknown>, 'serviceName', i18n.language)}
                    {it.optionName ? ` (${it.optionName})` : ''}
                  </span>
                  <span className="font-semibold tabular-nums shrink-0">{formatVnd(it.lineTotal, i18n.language)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-border-hairline pt-2 flex justify-between text-sm font-bold text-primary">
              <span>{isEn ? 'Total' : 'Tổng thanh toán'}</span>
              <span className="tabular-nums">{formatVnd(order.totalAmount, i18n.language)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              to="/hub"
              className="py-2.5 rounded-lg border border-border-hairline bg-surface text-xs font-semibold text-on-surface text-center inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span>{isEn ? 'Mobile Hub' : 'Về Hub QR'}</span>
            </Link>
            <Link
              to="/h/hotelix/q/htx_dl_dining_qr02"
              className="py-2.5 rounded-lg bg-primary text-white text-xs font-semibold text-center inline-flex items-center justify-center gap-1.5"
            >
              <UtensilsCrossed className="w-3.5 h-3.5 text-accent" />
              <span>{isEn ? 'Order More' : 'Gọi thêm món'}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
