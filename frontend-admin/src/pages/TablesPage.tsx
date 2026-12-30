import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Divider,
  Drawer,
  Empty,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  QRCode,
  Radio,
  Segmented,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
  Tooltip,
} from 'antd';
import {
  ArrowRightLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { formatDateTime, formatVnd, PAYMENT_STATUS_LABELS } from '@/utils/format';

function resolveClientQrUrl(qrPath: string): string {
  if (typeof window === 'undefined') return qrPath;
  const pathname = window.location.pathname;
  if (pathname.includes('/admin')) {
    const base = pathname.split('/admin')[0];
    return `${window.location.origin}${base}/client/#${qrPath}`;
  }
  return `${window.location.origin}/client/#${qrPath}`;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const TABLE_STATUS_META: Record<
  string,
  { label: string; color: string; cardCls: string; dotCls: string }
> = {
  available: {
    label: 'Bàn trống',
    color: 'success',
    cardCls:
      'border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 hover:border-emerald-500',
    dotCls: 'bg-emerald-500',
  },
  reserved: {
    label: 'Giữ chỗ 10p',
    color: 'warning',
    cardCls:
      'border-amber-400 dark:border-amber-600 bg-amber-50/70 dark:bg-amber-950/30 hover:border-amber-500',
    dotCls: 'bg-amber-500 animate-pulse',
  },
  occupied: {
    label: 'Đang phục vụ',
    color: 'processing',
    cardCls:
      'border-indigo-400 dark:border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30 hover:border-indigo-500',
    dotCls: 'bg-indigo-600',
  },
  cleaning: {
    label: 'Chờ buồng phòng dọn',
    color: 'purple',
    cardCls:
      'border-purple-400 dark:border-purple-600 bg-purple-50/70 dark:bg-purple-950/30 hover:border-purple-500',
    dotCls: 'bg-purple-500 animate-pulse',
  },
};

const KITCHEN_STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Chờ bếp nhận', color: 'warning' },
  accepted: { label: 'Bếp đã nhận', color: 'processing' },
  in_progress: { label: 'Đang nấu', color: 'blue' },
  completed: { label: 'Đã lên món', color: 'success' },
  cancelled: { label: 'Đã hủy', color: 'default' },
};

function printTableBillHtml(detail: any) {
  const { table, session, orders } = detail;
  if (!session) return;
  const rowsHtml = (orders || [])
    .filter((o: any) => o.status !== 'cancelled')
    .flatMap((o: any) =>
      (o.items || []).map(
        (it: any) =>
          `<tr><td>${it.serviceNameVi}${it.optionName ? ` (${it.optionName})` : ''}</td><td style="text-align:center">${it.quantity}</td><td style="text-align:right">${formatVnd(it.lineTotal)}</td></tr>`
      )
    )
    .join('');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Bill Bàn ${table.tableCode}</title>
  <style>body{font-family:Arial,sans-serif;max-width:340px;margin:0 auto;padding:16px;font-size:13px;color:#111}
  h2,p{margin:4px 0;text-align:center}table{width:100%;border-collapse:collapse;margin:12px 0}
  th,td{padding:5px 0;border-bottom:1px dashed #ccc;font-size:12px}th{text-align:left}
  .tot{display:flex;justify-content:space-between;margin:4px 0;font-weight:bold;font-size:14px}</style></head><body>
  <h2>HOTELIX ĐÀ LẠT · NHÀ HÀNG</h2>
  <p>Hóa đơn Bàn <strong>${table.tableCode}</strong> (${session.guestType === 'in_house' ? `Khách P.${session.roomNumber}` : 'Khách vãng lai'})</p>
  <p>Mã phiên: ${session.sessionCode} · Khách: ${session.guestName}</p>
  <p>In lúc: ${new Date().toLocaleString('vi-VN')}</p>
  <table><thead><tr><th>Món</th><th style="text-align:center">SL</th><th style="text-align:right">Thành tiền</th></tr></thead><tbody>${rowsHtml}</tbody></table>
  <div class="tot"><span>Tạm tính</span><span>${formatVnd(session.subtotalAmount)}</span></div>
  ${session.discountAmount > 0 ? `<div class="tot"><span>Giảm giá</span><span>-${formatVnd(session.discountAmount)}</span></div>` : ''}
  <div class="tot"><span>Tổng cộng</span><span>${formatVnd(session.totalAmount)}</span></div>
  <div class="tot"><span>Đã thanh toán</span><span>${formatVnd(session.paidAmount)}</span></div>
  <div class="tot"><span>Còn phải thu</span><span>${formatVnd(session.balanceAmount)}</span></div>
  <p style="margin-top:16px">Cảm ơn quý khách đã dùng bữa tại Hotelix Đà Lạt!</p>
  <script>window.onload=function(){window.print();}</script></body></html>`;
  const w = window.open('', '_blank', 'width=420,height=640');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}

export const TablesPage: React.FC = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({ items: [], summary: {}, security: {}, activeStays: [] });
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [secTick, setSecTick] = useState(0);

  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [settleMethod, setSettleMethod] = useState<string>('cash');
  const [transferTargetId, setTransferTargetId] = useState<number | undefined>(undefined);
  const [openStayId, setOpenStayId] = useState<number | undefined>(undefined);
  const [openGuestName, setOpenGuestName] = useState('');
  const [openGuestPhone, setOpenGuestPhone] = useState('');
  const [openGuestsCount, setOpenGuestsCount] = useState<number>(2);

  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [secForm, setSecForm] = useState({
    geoEnabled: false,
    geoLat: 11.9404,
    geoLng: 108.4583,
    geoRadiusM: 150,
    holdMinutes: 10,
    tablePinEnabled: false,
    dailyCode: '2688',
  });

  const userRoles = (user?.roles && user.roles.length > 0 ? user.roles : [user?.role || '']).map((r) =>
    r.toLowerCase()
  );
  const canConfigureSecurity = userRoles.some((r) =>
    ['super_admin', 'hotel_owner', 'manager', 'front_desk', 'fnb'].includes(r)
  );
  const isHousekeepingOnly =
    userRoles.includes('housekeeping') &&
    !userRoles.some((r) => ['super_admin', 'hotel_owner', 'manager', 'front_desk', 'fnb'].includes(r));

  const loadTables = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await adminApi.listTables({
          group: groupFilter === 'cleaning_only' ? 'all' : groupFilter,
          status: groupFilter === 'cleaning_only' ? 'cleaning' : statusFilter,
          q: searchQuery.trim() || undefined,
        });
        setData(res);
        setSecTick(0);
        if (res.security) {
          setSecForm({
            geoEnabled: Boolean(res.security.geoEnabled),
            geoLat: Number(res.security.geoLat ?? 11.9404),
            geoLng: Number(res.security.geoLng ?? 108.4583),
            geoRadiusM: Number(res.security.geoRadiusM ?? 150),
            holdMinutes: Number(res.security.holdMinutes ?? 10),
            tablePinEnabled: Boolean(res.security.tablePinEnabled),
            dailyCode: String(res.security.dailyCode ?? '2688'),
          });
        }
      } catch (e) {
        if (!silent) showToast('error', 'Không thể tải sơ đồ bàn ăn', (e as Error).message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [groupFilter, statusFilter, searchQuery, showToast]
  );

  const loadDetail = useCallback(
    async (tableId: number) => {
      setDetailLoading(true);
      try {
        const res = await adminApi.getTableDetail(tableId);
        setDetail(res);
        setTransferTargetId(undefined);
        if (res.session) {
          setSettleMethod(res.session.guestType === 'in_house' ? 'charge_to_room' : 'cash');
        } else {
          setSettleMethod('cash');
          setOpenGuestsCount(res.table?.capacity || 2);
          setOpenGuestName('');
          setOpenGuestPhone('');
          setOpenStayId(undefined);
        }
      } catch (e) {
        showToast('error', 'Không thể tải chi tiết bàn', (e as Error).message);
      } finally {
        setDetailLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  useEffect(() => {
    const t = window.setInterval(() => setSecTick((x) => x + 1), 1000);
    const poll = window.setInterval(() => loadTables(true), 20000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(poll);
    };
  }, [loadTables]);

  const openTableDrawer = (tableId: number) => {
    setSelectedTableId(tableId);
    loadDetail(tableId);
  };

  const refreshBoth = async (tableId?: number) => {
    await loadTables(true);
    const tid = tableId ?? selectedTableId;
    if (tid) {
      await loadDetail(tid);
    }
  };

  const handleSeat = async () => {
    if (!selectedTableId) return;
    setActionBusy(true);
    try {
      const res = await adminApi.seatTable(selectedTableId);
      setDetail(res);
      await loadTables(true);
      showToast('success', 'Đã xác nhận khách vào bàn');
    } catch (e) {
      showToast('error', 'Thao tác thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenManual = async () => {
    if (!selectedTableId || !detail?.table) return;
    setActionBusy(true);
    try {
      const res = await adminApi.openTableSession(selectedTableId, {
        stayId: detail.table.tableGroup === 'in_house' ? openStayId : undefined,
        guestName: openGuestName.trim() || undefined,
        guestPhone: openGuestPhone.trim() || undefined,
        guestsCount: openGuestsCount,
      });
      setDetail(res);
      await loadTables(true);
      showToast('success', `Đã mở ${detail.table.displayNameVi}`);
    } catch (e) {
      showToast('error', 'Không thể mở bàn', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleTransfer = async () => {
    if (!selectedTableId || !transferTargetId) return;
    setActionBusy(true);
    try {
      const res = await adminApi.transferTable(selectedTableId, transferTargetId);
      setSelectedTableId(transferTargetId);
      setDetail(res);
      await loadTables(true);
      showToast('success', 'Đã chuyển bàn và đồng bộ toàn bộ đơn bếp');
    } catch (e) {
      showToast('error', 'Chuyển bàn thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSettle = async () => {
    if (!selectedTableId) return;
    setActionBusy(true);
    try {
      const res = await adminApi.settleTable(selectedTableId, settleMethod);
      setDetail(res.detail);
      await loadTables(true);
      showToast(
        'success',
        `Đã tính bill Bàn ${res.tableCode}`,
        `Đã ghi Sổ quỹ & gửi phiếu dọn bàn ${res.cleaningRequestCode} sang Buồng phòng.`
      );
    } catch (e) {
      showToast('error', 'Thanh toán bàn thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleMarkCleaned = async (tableId?: number) => {
    const tid = tableId ?? selectedTableId;
    if (!tid) return;
    setActionBusy(true);
    try {
      const res = await adminApi.markTableCleaned(tid);
      if (selectedTableId === tid) {
        setDetail(res);
      }
      await loadTables(true);
      showToast('success', `Bàn ${res.table?.tableCode} đã dọn xong → Bàn trống`);
    } catch (e) {
      showToast('error', 'Cập nhật dọn bàn thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelSession = async () => {
    if (!selectedTableId) return;
    setActionBusy(true);
    try {
      const res = await adminApi.cancelTableSession(selectedTableId, 'Nhân viên hủy bàn & nhả bàn trống');
      setDetail(res);
      await loadTables(true);
      showToast('success', 'Đã hủy phiên & nhả bàn về Trống');
    } catch (e) {
      showToast('error', 'Không thể hủy bàn', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleKitchenTransition = async (reqId: number, nextStatus: string) => {
    setActionBusy(true);
    try {
      await adminApi.updateRequestStatus(reqId, nextStatus);
      await refreshBoth();
      showToast('success', 'Đã đồng bộ trạng thái Bếp');
    } catch (e) {
      showToast('error', 'Cập nhật trạng thái bếp thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRotateQr = async () => {
    if (!selectedTableId) return;
    setActionBusy(true);
    try {
      const res = await adminApi.rotateTableQr(selectedTableId);
      setDetail(res);
      await loadTables(true);
      showToast('success', 'Đã cấp mã QR mới — ảnh QR cũ đã bị vô hiệu hóa');
    } catch (e) {
      showToast('error', 'Đổi QR thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveSecurity = async (rotateDailyCode = false) => {
    setActionBusy(true);
    try {
      const res = await adminApi.updateTableSecurity({
        ...secForm,
        rotateDailyCode,
      });
      setSecForm({
        geoEnabled: Boolean(res.geoEnabled),
        geoLat: Number(res.geoLat),
        geoLng: Number(res.geoLng),
        geoRadiusM: Number(res.geoRadiusM),
        holdMinutes: Number(res.holdMinutes),
        tablePinEnabled: Boolean(res.tablePinEnabled),
        dailyCode: String(res.dailyCode),
      });
      await loadTables(true);
      showToast(
        'success',
        rotateDailyCode ? `Đã đổi mã bàn trong ngày thành ${res.dailyCode}` : 'Đã lưu cấu hình bảo mật QR tại bàn'
      );
      if (!rotateDailyCode) {
        setSecurityModalOpen(false);
      }
    } catch (e) {
      showToast('error', 'Lưu cấu hình thất bại', (e as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const summary = data.summary || {};
  const allItems: any[] = data.items || [];
  const inHouseTables = useMemo(() => allItems.filter((t) => t.tableGroup === 'in_house'), [allItems]);
  const walkInTables = useMemo(() => allItems.filter((t) => t.tableGroup === 'walk_in'), [allItems]);

  const renderTableGrid = (tables: any[], accent: 'green' | 'orange') => {
    if (tables.length === 0) {
      return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có bàn phù hợp bộ lọc" />;
    }
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
        {tables.map((tb) => {
          const stMeta = TABLE_STATUS_META[tb.tableStatus] || TABLE_STATUS_META.available;
          const sess = tb.session;
          const liveHoldSec =
            sess && sess.status === 'reserved' && sess.holdSecondsLeft !== null
              ? Math.max(0, sess.holdSecondsLeft - secTick)
              : null;

          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => openTableDrawer(tb.id)}
              className={`text-left rounded-xl border-2 p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[136px] ${stMeta.cardCls}`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${stMeta.dotCls}`} />
                    <span className="font-bold text-base text-slate-900 dark:text-white tracking-tight">
                      {tb.tableCode}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      ({tb.capacity} ghế)
                    </span>
                  </div>
                  <Tag color={accent === 'green' ? 'green' : 'orange'} className="m-0 mt-1 text-[10px]">
                    {accent === 'green' ? 'Khách KS' : 'Vãng lai'}
                  </Tag>
                </div>

                {liveHoldSec !== null ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-mono text-[11px] font-bold shrink-0">
                    {formatSec(liveHoldSec)}
                  </span>
                ) : (
                  <Tag color={stMeta.color} className="m-0 text-[10px] shrink-0">
                    {tb.tableStatus === 'cleaning' ? 'Chờ dọn' : stMeta.label}
                  </Tag>
                )}
              </div>

              {sess ? (
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-slate-800 dark:text-slate-100 truncate m-0">
                    {sess.roomNumber ? `P.${sess.roomNumber} · ` : ''}
                    {sess.guestName}
                  </p>
                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <ChefHat className="w-3 h-3" />
                      {sess.orderCount} đơn
                      {sess.pendingKitchen + sess.cookingKitchen > 0
                        ? ` (${sess.pendingKitchen + sess.cookingKitchen} bếp)`
                        : ''}
                    </span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {formatVnd(sess.totalAmount)}
                    </span>
                  </div>
                  {sess.balanceAmount > 0 && (
                    <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      Còn thu: {formatVnd(sess.balanceAmount)}
                    </div>
                  )}
                </div>
              ) : tb.tableStatus === 'cleaning' ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-purple-700 dark:text-purple-300 font-medium m-0 leading-snug">
                    Buồng phòng dọn bàn
                    {tb.cleaningRequest?.requestCode ? ` · ${tb.cleaningRequest.requestCode}` : ''}
                  </p>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkCleaned(tb.id);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-purple-600 text-white text-[10px] font-semibold hover:bg-purple-700"
                  >
                    <Sparkles className="w-3 h-3" />
                    Đã dọn → Trống
                  </span>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  Sẵn sàng xếp tự động hoặc mở bàn
                </div>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const detailTable = detail?.table;
  const detailSession = detail?.session;
  const detailOrders: any[] = detail?.orders || [];
  const detailHoldSec =
    detailSession && detailSession.status === 'reserved' && detailSession.holdSecondsLeft !== null
      ? Math.max(0, detailSession.holdSecondsLeft - secTick)
      : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0 flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-indigo-600" />
            <span>Quản Lý Bàn Ăn Nhà Hàng (34 Bàn)</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5">
            Tách riêng 20 bàn Khách lưu trú (K01–K20) & 14 bàn Khách vãng lai (V01–V14) · Giữ bàn 10p tự nhả · Đồng bộ Bếp, Sổ quỹ & Buồng phòng dọn bàn.
          </p>
        </div>

        <Space wrap>
          {canConfigureSecurity && (
            <Button
              icon={<ShieldCheck className="w-4 h-4" />}
              onClick={() => setSecurityModalOpen(true)}
              type={secForm.geoEnabled || secForm.tablePinEnabled ? 'primary' : 'default'}
            >
              Bảo mật QR tại bàn
              {secForm.geoEnabled || secForm.tablePinEnabled ? ' (Đang bật)' : ''}
            </Button>
          )}
          <Button icon={<RefreshCw className="w-3.5 h-3.5" />} loading={loading} onClick={() => loadTables()}>
            Làm mới
          </Button>
        </Space>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card size="small">
          <p className="text-[11px] text-slate-500 m-0">Bàn Khách KS (K01–K20)</p>
          <p className="text-lg font-bold text-emerald-600 m-0 tabular-nums">
            {summary.inHouseAvailable ?? 0} trống / {summary.inHouseTotal ?? 20}
          </p>
        </Card>
        <Card size="small">
          <p className="text-[11px] text-slate-500 m-0">Bàn Vãng lai (V01–V14)</p>
          <p className="text-lg font-bold text-orange-600 m-0 tabular-nums">
            {summary.walkInAvailable ?? 0} trống / {summary.walkInTotal ?? 14}
          </p>
        </Card>
        <Card size="small">
          <p className="text-[11px] text-slate-500 m-0">Đang giữ chỗ 10p</p>
          <p className="text-lg font-bold text-amber-600 m-0 tabular-nums">{summary.reserved ?? 0} bàn</p>
        </Card>
        <Card size="small">
          <p className="text-[11px] text-slate-500 m-0">Đang phục vụ</p>
          <p className="text-lg font-bold text-indigo-600 m-0 tabular-nums">{summary.occupied ?? 0} bàn</p>
        </Card>
        <Card size="small">
          <p className="text-[11px] text-slate-500 m-0">Chờ Buồng phòng dọn</p>
          <p className="text-lg font-bold text-purple-600 m-0 tabular-nums">{summary.cleaning ?? 0} bàn</p>
        </Card>
        <Card size="small">
          <p className="text-[11px] text-slate-500 m-0">Tổng Bill chưa thu</p>
          <p className="text-lg font-bold text-rose-600 m-0 tabular-nums">
            {formatVnd(summary.unpaidRevenue ?? 0)}
          </p>
        </Card>
      </div>

      {isHousekeepingOnly && (
        <Alert
          type="info"
          showIcon
          message="Chế độ nhân viên Buồng phòng"
          description="Khi thu ngân tính bill xong, bàn sẽ tự động chuyển sang màu tím (Chờ dọn) và xuất hiện ở Điều Phối Yêu Cầu. Bấm 'Đã dọn → Trống' tại đây hoặc Hoàn tất ở Điều phối đều tự động đồng bộ 2 chiều."
        />
      )}

      <Card size="small">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            value={groupFilter}
            onChange={(val) => setGroupFilter(String(val))}
            options={[
              { label: `Tất cả (${summary.total ?? 34})`, value: 'all' },
              { label: `Khách lưu trú (${summary.inHouseTotal ?? 20})`, value: 'in_house' },
              { label: `Khách vãng lai (${summary.walkInTotal ?? 14})`, value: 'walk_in' },
              {
                label: (
                  <Space size={4}>
                    <span>Chờ dọn</span>
                    <Badge count={summary.cleaning ?? 0} size="small" color="#9333ea" />
                  </Space>
                ),
                value: 'cleaning_only',
              },
            ]}
          />

          <Space wrap>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-44"
              disabled={groupFilter === 'cleaning_only'}
              options={[
                { value: 'all', label: 'Mọi trạng thái' },
                { value: 'available', label: 'Bàn trống' },
                { value: 'reserved', label: 'Giữ chỗ 10 phút' },
                { value: 'occupied', label: 'Đang phục vụ' },
                { value: 'cleaning', label: 'Chờ buồng phòng dọn' },
              ]}
            />
            <Input
              allowClear
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bàn, phòng, tên/SĐT..."
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
              className="w-56"
            />
          </Space>
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, idx) => (
            <Card key={idx} size="small">
              <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {(groupFilter === 'all' || groupFilter === 'in_house' || groupFilter === 'cleaning_only') && (
            <Card
              size="small"
              title={
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                    <UserCheck className="w-4 h-4" />
                    <span>Bàn Dành Cho Khách Lưu Trú Khách Sạn (K01 – K20)</span>
                  </span>
                  <Tag color="green" className="m-0">
                    {inHouseTables.filter((x) => x.tableStatus === 'available').length} trống / {inHouseTables.length} hiển thị
                  </Tag>
                </div>
              }
            >
              {renderTableGrid(inHouseTables, 'green')}
            </Card>
          )}

          {(groupFilter === 'all' || groupFilter === 'walk_in' || groupFilter === 'cleaning_only') && (
            <Card
              size="small"
              title={
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="flex items-center gap-2 font-semibold text-orange-700 dark:text-orange-400">
                    <Users className="w-4 h-4" />
                    <span>Bàn Dành Cho Khách Vãng Lai (+14 Bàn Bổ Sung · V01 – V14)</span>
                  </span>
                  <Tag color="orange" className="m-0">
                    {walkInTables.filter((x) => x.tableStatus === 'available').length} trống / {walkInTables.length} hiển thị
                  </Tag>
                </div>
              }
            >
              {renderTableGrid(walkInTables, 'orange')}
            </Card>
          )}
        </div>
      )}

      <Drawer
        open={Boolean(selectedTableId)}
        onClose={() => {
          setSelectedTableId(null);
          setDetail(null);
        }}
        width={540}
        title={
          detailTable ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span>{detailTable.displayNameVi}</span>
              <Tag color={detailTable.tableGroup === 'in_house' ? 'green' : 'orange'} className="m-0">
                {detailTable.tableGroup === 'in_house' ? 'Khách lưu trú' : 'Khách vãng lai'}
              </Tag>
              <Tag color={TABLE_STATUS_META[detailTable.tableStatus]?.color || 'default'} className="m-0">
                {TABLE_STATUS_META[detailTable.tableStatus]?.label || detailTable.tableStatus}
              </Tag>
            </div>
          ) : (
            'Chi tiết Bàn ăn'
          )
        }
        extra={
          detailSession && (
            <Button size="small" icon={<Printer className="w-3.5 h-3.5" />} onClick={() => printTableBillHtml(detail)}>
              In Bill
            </Button>
          )
        }
      >
        {detailLoading || !detailTable ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : detailTable.tableStatus === 'cleaning' ? (
          <div className="space-y-4">
            <Alert
              type="warning"
              showIcon
              message={`Bàn ${detailTable.tableCode} đang chờ Buồng phòng dọn dẹp`}
              description={
                detail.cleaningRequest
                  ? `Mã phiếu Buồng phòng: ${detail.cleaningRequest.requestCode} · Tạo lúc ${formatDateTime(detail.cleaningRequest.createdAt)}`
                  : 'Bàn vừa hoàn tất thanh toán. Xác nhận dọn xong để bàn quay lại danh sách bàn trống.'
              }
            />
            <Button
              type="primary"
              size="large"
              block
              loading={actionBusy}
              icon={<Sparkles className="w-4 h-4" />}
              onClick={() => handleMarkCleaned(detailTable.id)}
            >
              Buồng phòng: Đã dọn xong → Chuyển Bàn Trống
            </Button>
          </div>
        ) : !detailSession ? (
          <div className="space-y-5">
            <Card size="small" title="Mở bàn phục vụ trực tiếp tại nhà hàng">
              <div className="space-y-3">
                {detailTable.tableGroup === 'in_house' ? (
                  <div>
                    <label className="block text-xs font-medium mb-1">Chọn Phòng đang lưu trú *</label>
                    <Select
                      className="w-full"
                      placeholder="Chọn phòng đã Check-in..."
                      value={openStayId}
                      onChange={setOpenStayId}
                      options={(data.activeStays || []).map((st: any) => ({
                        value: st.stayId,
                        label: `Phòng ${st.roomNumber} · ${st.guestName}`,
                      }))}
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium mb-1">Tên khách vãng lai</label>
                      <Input
                        value={openGuestName}
                        onChange={(e) => setOpenGuestName(e.target.value)}
                        placeholder={`Khách vãng lai (${detailTable.tableCode})`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Số điện thoại (tùy chọn)</label>
                      <Input
                        value={openGuestPhone}
                        onChange={(e) => setOpenGuestPhone(e.target.value)}
                        placeholder="0912345678"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Số khách</label>
                  <InputNumber
                    min={1}
                    max={12}
                    value={openGuestsCount}
                    onChange={(v) => setOpenGuestsCount(Number(v || 2))}
                    className="w-full"
                  />
                </div>

                <Button type="primary" block loading={actionBusy} onClick={handleOpenManual}>
                  Mở Bàn {detailTable.tableCode} ngay
                </Button>
              </div>
            </Card>

            <Card size="small" title={`QR Quét Gọi Món Tại Bàn ${detailTable.tableCode}`}>
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                  <QRCode value={resolveClientQrUrl(detailTable.qrPath)} size={160} bordered={false} />
                </div>
                <p className="text-xs text-slate-500 m-0">
                  Token: <code className="font-mono">{detailTable.qrToken}</code>
                </p>
                <Space wrap>
                  <Button
                    size="small"
                    icon={<Copy className="w-3.5 h-3.5" />}
                    onClick={() => {
                      navigator.clipboard?.writeText(resolveClientQrUrl(detailTable.qrPath));
                      showToast('success', 'Đã sao chép link QR bàn');
                    }}
                  >
                    Copy link QR
                  </Button>
                  <Button
                    size="small"
                    icon={<ExternalLink className="w-3.5 h-3.5" />}
                    href={resolveClientQrUrl(detailTable.qrPath)}
                    target="_blank"
                  >
                    Mở thử QR
                  </Button>
                  {canConfigureSecurity && (
                    <Popconfirm
                      title="Đổi mã QR bàn này?"
                      description="Toàn bộ ảnh QR khách từng chụp mang ra ngoài sẽ mất hiệu lực ngay lập tức."
                      onConfirm={handleRotateQr}
                    >
                      <Button size="small" danger icon={<RotateCw className="w-3.5 h-3.5" />} loading={actionBusy}>
                        Đổi mã QR
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              </div>
            </Card>
          </div>
        ) : (
          <div className="space-y-4">
            <Card size="small">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Tag color={detailSession.guestType === 'in_house' ? 'green' : 'orange'} className="m-0 font-semibold">
                      {detailSession.guestType === 'in_house'
                        ? `Khách Lưu Trú · Phòng ${detailSession.roomNumber}`
                        : 'Khách Vãng Lai (Ngoài KS)'}
                    </Tag>
                    <span className="font-mono text-indigo-600 font-semibold">{detailSession.sessionCode}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white m-0">{detailSession.guestName}</p>
                  <p className="text-slate-500 m-0">
                    {detailSession.guestPhone ? `SĐT: ${detailSession.guestPhone} · ` : ''}
                    {detailSession.guestsCount} khách · Tạo lúc {formatDateTime(detailSession.createdAt)}
                  </p>
                </div>

                {detailHoldSec !== null && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-400 text-amber-800 dark:text-amber-200 text-center shrink-0">
                    <div className="text-[10px] font-semibold uppercase">Giữ chỗ còn</div>
                    <div className="font-mono text-base font-bold flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatSec(detailHoldSec)}
                    </div>
                  </div>
                )}
              </div>

              {detailSession.status === 'reserved' && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 flex gap-2">
                  <Button
                    type="primary"
                    block
                    icon={<CheckCircle2 className="w-4 h-4" />}
                    loading={actionBusy}
                    onClick={handleSeat}
                  >
                    Khách đã ngồi vào bàn (Khóa chỗ)
                  </Button>
                </div>
              )}
            </Card>

            <Card
              size="small"
              title={
                <span className="flex items-center gap-1.5">
                  <ChefHat className="w-4 h-4 text-orange-500" />
                  <span>Danh sách món & Đồng bộ Bếp ({detailOrders.length} lượt gọi)</span>
                </span>
              }
            >
              {detailOrders.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có món nào trên bàn này" />
              ) : (
                <div className="space-y-3">
                  {detailOrders.map((ord) => {
                    const kMeta = KITCHEN_STATUS_META[ord.status] || { label: ord.status, color: 'default' };
                    const pMeta = PAYMENT_STATUS_LABELS[ord.paymentStatus] || { label: ord.paymentStatus, color: 'default' };
                    return (
                      <div
                        key={ord.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono font-semibold text-indigo-600">{ord.requestCode}</span>
                          <Space size={4}>
                            <Tag color={kMeta.color} className="m-0">
                              {kMeta.label}
                            </Tag>
                            <Tag color={pMeta.color} className="m-0">
                              {pMeta.label}
                            </Tag>
                          </Space>
                        </div>

                        <div className="space-y-1">
                          {(ord.items || []).map((it: any) => (
                            <div key={it.id} className="flex justify-between gap-2">
                              <span>
                                <strong>{it.quantity}×</strong> {it.serviceNameVi}
                                {it.optionName ? ` (${it.optionName})` : ''}
                              </span>
                              <span className="font-semibold tabular-nums">{formatVnd(it.lineTotal)}</span>
                            </div>
                          ))}
                        </div>

                        {['pending', 'accepted', 'in_progress'].includes(ord.status) && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                            {ord.status === 'pending' && (
                              <Button
                                size="small"
                                type="primary"
                                ghost
                                loading={actionBusy}
                                onClick={() => handleKitchenTransition(ord.id, 'in_progress')}
                              >
                                Bếp nhận & Nấu
                              </Button>
                            )}
                            {ord.status === 'accepted' && (
                              <Button
                                size="small"
                                type="primary"
                                ghost
                                loading={actionBusy}
                                onClick={() => handleKitchenTransition(ord.id, 'in_progress')}
                              >
                                Bắt đầu nấu
                              </Button>
                            )}
                            <Button
                              size="small"
                              type="primary"
                              loading={actionBusy}
                              onClick={() => handleKitchenTransition(ord.id, 'completed')}
                            >
                              Đã lên món
                            </Button>
                            {ord.paymentStatus !== 'paid' && (
                              <Popconfirm title="Hủy lượt gọi món này?" onConfirm={() => handleKitchenTransition(ord.id, 'cancelled')}>
                                <Button size="small" danger loading={actionBusy}>
                                  Hủy món
                                </Button>
                              </Popconfirm>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card
              size="small"
              title={
                <span className="flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>Tính Bill & Chuyển Buồng Phòng Dọn</span>
                </span>
              }
            >
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Tạm tính</span>
                  <span className="tabular-nums font-medium">{formatVnd(detailSession.subtotalAmount)}</span>
                </div>
                {detailSession.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Giảm giá / Voucher</span>
                    <span className="tabular-nums">-{formatVnd(detailSession.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold">
                  <span>Tổng hóa đơn bàn</span>
                  <span className="tabular-nums">{formatVnd(detailSession.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-600">
                  <span>Đã thanh toán / Đã ghi sổ phòng</span>
                  <span className="tabular-nums font-semibold">{formatVnd(detailSession.paidAmount)}</span>
                </div>
                <Divider className="my-2" />
                <div className="flex justify-between text-base font-bold text-rose-600">
                  <span>Còn phải thu tại bàn</span>
                  <span className="tabular-nums">{formatVnd(detailSession.unpaidDirectAmount ?? detailSession.balanceAmount)}</span>
                </div>

                {(detailSession.unpaidDirectAmount ?? detailSession.balanceAmount) > 0 && (
                  <div className="pt-2 space-y-2">
                    <Radio.Group
                      value={settleMethod}
                      onChange={(e) => setSettleMethod(e.target.value)}
                      className="flex flex-col gap-1.5"
                    >
                      <Radio value="cash">Tiền mặt (Thu trực tiếp & Ghi sổ quỹ)</Radio>
                      <Radio value="vietqr_sepay">Chuyển khoản VietQR (Ghi sổ quỹ)</Radio>
                      <Radio value="card">Quẹt thẻ POS</Radio>
                      {detailSession.guestType === 'in_house' && (
                        <Radio value="charge_to_room">
                          Ghi sổ về Phòng {detailSession.roomNumber} (Thanh toán khi Check-out)
                        </Radio>
                      )}
                    </Radio.Group>

                    {settleMethod === 'vietqr_sepay' && detail.vietQrUrl && (
                      <div className="p-3 rounded-lg border border-slate-200 bg-white text-center space-y-1">
                        <img
                          src={detail.vietQrUrl}
                          alt="VietQR Bill"
                          className="w-44 h-44 mx-auto object-contain"
                        />
                        <p className="text-[11px] text-slate-600 m-0">
                          Nội dung CK: <strong>{detail.bankInfo?.transferContent}</strong>
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <Button
                  type="primary"
                  size="large"
                  block
                  className="mt-3"
                  loading={actionBusy}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  onClick={handleSettle}
                >
                  {(detailSession.unpaidDirectAmount ?? detailSession.balanceAmount) > 0
                    ? `Thu ${formatVnd(detailSession.unpaidDirectAmount ?? detailSession.balanceAmount)} & Chuyển Buồng Phòng Dọn`
                    : 'Đóng bàn & Chuyển Buồng Phòng Dọn'}
                </Button>
              </div>
            </Card>

            <Card size="small" title="Thao tác bàn & Chống lạm dụng QR">
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Select
                    className="flex-1"
                    placeholder="Chuyển sang bàn trống cùng nhóm..."
                    value={transferTargetId}
                    onChange={setTransferTargetId}
                    options={(detail.availableTransferTables || [])
                      .filter((t: any) => t.tableGroup === detailTable.tableGroup)
                      .map((t: any) => ({
                        value: t.id,
                        label: `${t.tableCode} (${t.capacity} ghế)`,
                      }))}
                  />
                  <Button
                    icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                    disabled={!transferTargetId}
                    loading={actionBusy}
                    onClick={handleTransfer}
                  >
                    Đổi bàn
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Popconfirm
                    title="Hủy bàn & nhả về Trống?"
                    description="Chỉ hủy được khi chưa thu tiền. Các đơn chưa thanh toán sẽ tự động hủy."
                    onConfirm={handleCancelSession}
                  >
                    <Button danger size="small" icon={<XCircle className="w-3.5 h-3.5" />} loading={actionBusy}>
                      Hủy phiên & Nhả bàn
                    </Button>
                  </Popconfirm>

                  {canConfigureSecurity && (
                    <Tooltip title="Vô hiệu hóa ảnh QR khách chụp mang ra khỏi nhà hàng">
                      <Popconfirm title="Đổi token QR cho bàn này?" onConfirm={handleRotateQr}>
                        <Button size="small" icon={<QrCode className="w-3.5 h-3.5" />} loading={actionBusy}>
                          Đổi mã QR bàn
                        </Button>
                      </Popconfirm>
                    </Tooltip>
                  )}
                </div>
              </div>
            </Card>
          </div>
        )}
      </Drawer>

      <Modal
        open={securityModalOpen}
        onCancel={() => setSecurityModalOpen(false)}
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <span>Bảo mật QR tại bàn (Chống quét từ ngoài nhà hàng)</span>
          </span>
        }
        onOk={() => handleSaveSecurity(false)}
        okText="Lưu cấu hình"
        confirmLoading={actionBusy}
      >
        <div className="space-y-4 py-2">
          <Alert
            type="info"
            showIcon
            message="3 lớp chống khách ra ngoài nhà hàng vẫn quét QR đặt ảo"
            description="1) Khóa GPS bán kính quanh nhà hàng · 2) Mã xác nhận 4 số đổi hàng ngày đặt trên bảng tại nhà hàng · 3) Tự động hủy & nhả bàn sau 10 phút + giới hạn 1 SĐT chỉ giữ tối đa 1 bàn chưa thanh toán."
          />

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3">
            <div>
              <p className="font-semibold text-sm m-0 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-rose-500" />
                <span>Khóa định vị GPS tại Nhà hàng</span>
              </p>
              <p className="text-xs text-slate-500 m-0 mt-0.5">
                Khi bật, khách ra khỏi bán kính cho phép sẽ bị chặn không thể gọi món qua QR bàn. (Mặc định tắt để test demo từ xa)
              </p>
            </div>
            <Switch
              checked={secForm.geoEnabled}
              onChange={(v) => setSecForm((prev) => ({ ...prev, geoEnabled: v }))}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium mb-1">Vĩ độ (Lat)</label>
              <InputNumber
                className="w-full"
                step={0.0001}
                value={secForm.geoLat}
                onChange={(v) => setSecForm((prev) => ({ ...prev, geoLat: Number(v || 11.9404) }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Kinh độ (Lng)</label>
              <InputNumber
                className="w-full"
                step={0.0001}
                value={secForm.geoLng}
                onChange={(v) => setSecForm((prev) => ({ ...prev, geoLng: Number(v || 108.4583) }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bán kính (mét)</label>
              <InputNumber
                className="w-full"
                min={30}
                max={5000}
                value={secForm.geoRadiusM}
                onChange={(v) => setSecForm((prev) => ({ ...prev, geoRadiusM: Number(v || 150) }))}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3">
            <div>
              <p className="font-semibold text-sm m-0">Yêu cầu Mã bàn 4 số trong ngày</p>
              <p className="text-xs text-slate-500 m-0 mt-0.5">
                Khách chụp ảnh QR mang về nhà sẽ không biết mã 4 số mới hôm nay. Mã hiện tại:{' '}
                <strong className="font-mono text-indigo-600">{secForm.dailyCode}</strong>
              </p>
            </div>
            <Switch
              checked={secForm.tablePinEnabled}
              onChange={(v) => setSecForm((prev) => ({ ...prev, tablePinEnabled: v }))}
            />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium mb-1">Mã xác nhận 4 số hôm nay</label>
              <Input
                maxLength={4}
                value={secForm.dailyCode}
                onChange={(e) =>
                  setSecForm((prev) => ({ ...prev, dailyCode: e.target.value.replace(/\D/g, '').slice(0, 4) }))
                }
                className="font-mono tracking-widest"
              />
            </div>
            <Button icon={<RotateCw className="w-3.5 h-3.5" />} loading={actionBusy} onClick={() => handleSaveSecurity(true)}>
              Đổi mã ngẫu nhiên
            </Button>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Thời gian giữ bàn tự động nhả (phút)</label>
            <InputNumber
              min={3}
              max={60}
              value={secForm.holdMinutes}
              onChange={(v) => setSecForm((prev) => ({ ...prev, holdMinutes: Number(v || 10) }))}
              className="w-full"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
