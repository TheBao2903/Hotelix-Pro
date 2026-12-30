import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Table,
  Button,
  Tag,
  Space,
  Card,
  Input,
  Select,
  Modal,
  Row,
  Col,
  Badge,
  Popconfirm,
  Descriptions,
  Tabs,
  Tooltip,
  Empty,
  Pagination,
  Dropdown,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import {
  Search,
  Eye,
  Volume2,
  VolumeX,
  MoreHorizontal,
  CreditCard,
  XCircle,
  QrCode,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useLiveOps } from '@/context/LiveOpsContext';
import { useTableSettings, TableCustomizer } from '@/components/common/TableSettings';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIsMobile } from '@/hooks/useViewport';
import {
  DEPARTMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  formatVnd,
  formatDateTime,
  buildPagination,
  playNotificationChime,
} from '@/utils/format';

const STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Chờ tiếp nhận', color: 'warning' },
  accepted: { label: 'Đã tiếp nhận', color: 'processing' },
  in_progress: { label: 'Đang phục vụ', color: 'geekblue' },
  completed: { label: 'Hoàn tất', color: 'success' },
  cancelled: { label: 'Đã hủy', color: 'error' },
};

const ALLOWED_DEPTS = ['all', 'front_desk', 'housekeeping', 'fnb', 'maintenance'];
const ALLOWED_STATUSES = ['all', 'active', 'overdue', 'pending', 'accepted', 'in_progress', 'completed', 'cancelled'];

export const OperationsPage: React.FC = () => {
  const { showToast } = useToast();
  const liveOps = useLiveOps();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialDept = ALLOWED_DEPTS.includes(searchParams.get('department') || '')
    ? (searchParams.get('department') as string)
    : 'all';
  const initialStatus = ALLOWED_STATUSES.includes(searchParams.get('status') || '')
    ? (searchParams.get('status') as string)
    : 'all';
  const initialQuery = searchParams.get('q') || '';

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [departmentTab, setDepartmentTab] = useState(initialDept);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const debouncedQuery = useDebouncedValue(searchQuery, 300);

  const [metrics, setMetrics] = useState<any>({ openByDepartment: {} });
  const [scopedDept, setScopedDept] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<any>(null);
  const [detailPayMethod, setDetailPayMethod] = useState<string>('cash');
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyRowId, setBusyRowId] = useState<number | null>(null);
  const [minuteTick, setMinuteTick] = useState(0);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemCode, setRedeemCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemResult, setRedeemResult] = useState<any>(null);

  const handleRedeemPass = async () => {
    if (!redeemCode.trim()) {
      showToast('warning', 'Vui lòng quét hoặc nhập mã QR dịch vụ (E-Pass)');
      return;
    }
    setRedeeming(true);
    try {
      const res = await adminApi.redeemServicePass(redeemCode.trim());
      setRedeemResult(res);
      setRedeemCode('');
      showToast('success', `Đã soát mã QR dịch vụ ${res.requestCode} thành công`);
      fetchRequests(false);
      liveOps.refreshNow();
    } catch (e) {
      showToast('error', 'Soát mã QR thất bại', (e as Error).message);
    } finally {
      setRedeeming(false);
    }
  };

  useEffect(() => {
    const paramDept = searchParams.get('department');
    const targetDept = paramDept && ALLOWED_DEPTS.includes(paramDept) ? paramDept : 'all';
    setDepartmentTab((prev) => (prev === targetDept ? prev : targetDept));

    const paramStatus = searchParams.get('status');
    const targetStatus = paramStatus && ALLOWED_STATUSES.includes(paramStatus) ? paramStatus : 'all';
    setStatusFilter((prev) => (prev === targetStatus ? prev : targetStatus));

    const paramQ = searchParams.get('q');
    if (paramQ !== null) {
      setSearchQuery((prev) => (prev === paramQ ? prev : paramQ));
    }
  }, [searchParams]);

  const fetchRequests = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await adminApi.listRequests({
          department: departmentTab,
          status: statusFilter,
          payment_status: paymentFilter,
          q: debouncedQuery.trim() || undefined,
          page,
          page_size: pageSize,
        });
        setItems(res.items || []);
        setTotal(res.total || 0);
        setMetrics(res.metrics || { openByDepartment: {} });
        setScopedDept(res.scopedDepartment || null);
        setMinuteTick(0);
      } catch (e) {
        if (!silent) {
          showToast('error', 'Không thể tải danh sách yêu cầu', (e as Error).message);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [departmentTab, statusFilter, paymentFilter, debouncedQuery, page, pageSize, showToast]
  );

  useEffect(() => {
    fetchRequests(false);
  }, [fetchRequests]);

  useEffect(() => {
    if (liveOps.tick > 0 && !detailModal && !cancelTarget) {
      fetchRequests(true);
    }
  }, [liveOps.tick, detailModal, cancelTarget, fetchRequests]);

  useEffect(() => {
    const id = window.setInterval(() => setMinuteTick((t) => t + 1), 60000);
    return () => window.clearInterval(id);
  }, []);

  const syncUrlParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || v === 'all') next.delete(k);
      else next.set(k, v);
    });
    setSearchParams(next, { replace: true });
  };

  const handleTransition = useCallback(
    async (id: number, status: string, staffNote = '') => {
      setBusyRowId(id);
      try {
        await adminApi.updateRequestStatus(id, status, staffNote);
        showToast('success', 'Đã cập nhật trạng thái yêu cầu');
        fetchRequests(false);
        liveOps.refreshNow();
        if (detailModal?.id === id) {
          const fresh = await adminApi.getRequestDetail(id);
          setDetailModal(fresh);
        }
      } catch (e) {
        showToast('error', 'Cập nhật thất bại', (e as Error).message);
      } finally {
        setBusyRowId(null);
      }
    },
    [detailModal?.id, fetchRequests, liveOps, showToast]
  );

  const handleConfirmPayment = useCallback(
    async (id: number, method: string) => {
      setBusyRowId(id);
      try {
        await adminApi.confirmRequestPayment(id, method);
        showToast('success', 'Đã xác nhận thanh toán & ghi Sổ quỹ');
        fetchRequests(false);
        if (detailModal?.id === id) {
          const fresh = await adminApi.getRequestDetail(id);
          setDetailModal(fresh);
        }
      } catch (e) {
        showToast('error', 'Xác nhận thanh toán thất bại', (e as Error).message);
      } finally {
        setBusyRowId(null);
      }
    },
    [detailModal?.id, fetchRequests, showToast]
  );

  const openDetail = useCallback(
    async (id: number) => {
      try {
        const res = await adminApi.getRequestDetail(id);
        setDetailModal(res);
        setDetailPayMethod(res.paymentMethod === 'vietqr_sepay' ? 'vietqr_sepay' : 'cash');
      } catch (e) {
        showToast('error', 'Lỗi tải chi tiết', (e as Error).message);
      }
    },
    [showToast]
  );

  const submitCancel = async () => {
    if (!cancelTarget) return;
    await handleTransition(cancelTarget.id, 'cancelled', cancelReason.trim());
    setCancelTarget(null);
    setCancelReason('');
  };

  const rawColumns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Phòng / Bàn & Mã đơn',
        key: 'requestCode',
        width: 215,
        render: (_: any, row: any) => {
          const isTableClean = row.departmentCode === 'housekeeping' && Boolean(row.tableCode);
          const isDineIn = Boolean(row.tableCode) && !isTableClean;
          const isRoomDelivery = row.departmentCode === 'fnb' && row.servingMode === 'room_delivery' && !row.isWalkIn;
          return (
            <div className="leading-snug space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {isTableClean ? (
                  <Tag color="purple" className="m-0 font-semibold">
                    Dọn Bàn {row.tableCode}
                  </Tag>
                ) : isDineIn ? (
                  <Tag color={row.isWalkIn ? 'orange' : 'green'} className="m-0 font-semibold">
                    Bàn {row.tableCode} {row.isWalkIn ? '(Vãng lai)' : `(P.${row.roomNumber})`}
                  </Tag>
                ) : isRoomDelivery ? (
                  <Tag color="blue" className="m-0 font-semibold">
                    Giao lên P.{row.roomNumber}
                  </Tag>
                ) : (
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {row.isWalkIn ? 'Khách vãng lai' : `Phòng ${row.roomNumber}`}
                  </span>
                )}
                <span className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {row.requestCode}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[205px]">
                {row.guestName || (row.isWalkIn ? 'Khách vãng lai' : 'Khách lưu trú')} · {formatDateTime(row.createdAt).slice(0, 11)}
              </div>
            </div>
          );
        },
      },
      {
        title: 'Bộ phận',
        dataIndex: 'departmentCode',
        key: 'departmentCode',
        width: 118,
        render: (dept: string) => {
          const meta = DEPARTMENT_LABELS[dept] || { label: dept, color: 'default' };
          return (
            <Tag color={meta.color} className="m-0">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        title: 'Dịch vụ / Yêu cầu',
        key: 'items',
        render: (_: any, row: any) => (
          <div className="space-y-0.5 text-xs">
            {(row.items || []).map((it: any) => (
              <div key={it.id}>
                <strong>{it.quantity}×</strong> {it.serviceNameVi}
              </div>
            ))}
            {row.scheduledAt && (
              <div className="text-[11px] text-indigo-600 dark:text-indigo-400 tabular-nums">
                Hẹn: {formatDateTime(row.scheduledAt)}
              </div>
            )}
            {row.guestNote && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{row.guestNote}</div>
            )}
          </div>
        ),
      },
      {
        title: 'Chi phí',
        key: 'payment',
        width: 138,
        render: (_: any, row: any) => {
          if (row.totalAmount <= 0) {
            return (
              <Tag color="default" className="m-0">
                Miễn phí
              </Tag>
            );
          }
          const pay = PAYMENT_STATUS_LABELS[row.paymentStatus] || { label: row.paymentStatus, color: 'default' };
          const methodShort =
            row.paymentMethod === 'vietqr_sepay'
              ? 'VietQR'
              : row.paymentMethod === 'cash'
                ? 'Tiền mặt'
                : row.paymentMethod === 'card'
                  ? 'POS'
                  : '';
          return (
            <div className="space-y-1">
              <div className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatVnd(row.totalAmount)}
              </div>
              <Tag color={pay.color} className="m-0 text-[11px]">
                {pay.label}
                {row.paymentStatus !== 'charged_to_room' && methodShort ? ` · ${methodShort}` : ''}
              </Tag>
            </div>
          );
        },
      },
      {
        title: 'Trạng thái & SLA',
        key: 'status',
        width: 134,
        render: (_: any, row: any) => {
          const st = STATUS_META[row.status] || { label: row.status, color: 'default' };
          const liveRemain =
            row.remainingMinutes !== null && row.remainingMinutes !== undefined
              ? row.remainingMinutes - minuteTick
              : null;
          const isLate =
            row.isOverdue ||
            (liveRemain !== null && liveRemain < 0 && !['completed', 'cancelled'].includes(row.status));
          return (
            <div className="space-y-1">
              <Tag color={st.color} className="m-0">
                {st.label}
              </Tag>
              {isLate && (
                <div>
                  <Tag color="error" className="m-0 text-[11px]">
                    Trễ SLA
                  </Tag>
                </div>
              )}
              {!isLate && liveRemain !== null && !['completed', 'cancelled'].includes(row.status) && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Còn {Math.max(0, liveRemain)} phút
                </div>
              )}
            </div>
          );
        },
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 158,
        render: (_: any, row: any) => {
          const isBusy = busyRowId === row.id;
          const canPay = row.totalAmount > 0 && row.paymentStatus === 'unpaid' && row.status !== 'cancelled';
          const canCancel = ['pending', 'accepted', 'in_progress'].includes(row.status);
          const moreItems: MenuProps['items'] = [];

          if (row.status === 'accepted') {
            moreItems.push({
              key: 'complete',
              label: 'Đánh dấu hoàn tất',
              onClick: () => handleTransition(row.id, 'completed'),
            });
          }
          if (canPay) {
            moreItems.push({
              key: 'pay',
              icon: <CreditCard className="w-3.5 h-3.5" />,
              label: `Thu tiền (${formatVnd(row.totalAmount)})`,
              onClick: () => openDetail(row.id),
            });
          }
          if (canCancel) {
            moreItems.push({
              key: 'cancel',
              danger: true,
              icon: <XCircle className="w-3.5 h-3.5" />,
              label: 'Hủy yêu cầu',
              onClick: () => {
                setCancelTarget(row);
                setCancelReason('');
              },
            });
          }

          return (
            <Space size={6}>
              {row.status === 'pending' && (
                <Button size="small" type="primary" loading={isBusy} onClick={() => handleTransition(row.id, 'accepted')}>
                  Nhận
                </Button>
              )}
              {row.status === 'accepted' && (
                <Button size="small" type="primary" loading={isBusy} onClick={() => handleTransition(row.id, 'in_progress')}>
                  Làm
                </Button>
              )}
              {row.status === 'in_progress' && (
                <Button
                  size="small"
                  type="primary"
                  loading={isBusy}
                  onClick={() => handleTransition(row.id, 'completed')}
                >
                  Xong
                </Button>
              )}
              <Tooltip title="Xem chi tiết">
                <Button
                  size="small"
                  aria-label={`Xem chi tiết đơn ${row.requestCode}`}
                  icon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={() => openDetail(row.id)}
                />
              </Tooltip>
              {moreItems.length > 0 && (
                <Dropdown menu={{ items: moreItems }} trigger={['click']} placement="bottomRight">
                  <Button
                    size="small"
                    disabled={isBusy}
                    aria-label={`Thao tác khác cho ${row.requestCode}`}
                    icon={<MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />}
                  />
                </Dropdown>
              )}
            </Space>
          );
        },
      },
    ],
    [busyRowId, handleTransition, minuteTick, openDetail]
  );

  const { size, setSize, columns, columnMetas, toggleColumn, resetColumns } = useTableSettings({
    tableKey: 'operations_requests_v2',
    columns: rawColumns,
  });

  const openByDept = metrics.openByDepartment || {};
  const deptTabs = scopedDept
    ? [
        {
          key: scopedDept,
          label: (
            <Space size={6}>
              <span>{DEPARTMENT_LABELS[scopedDept]?.label || scopedDept}</span>
              <Badge count={openByDept[scopedDept] || 0} size="small" />
            </Space>
          ),
        },
      ]
    : [
        { key: 'all', label: 'Tất cả bộ phận' },
        ...(['front_desk', 'housekeeping', 'fnb', 'maintenance'] as const).map((code) => ({
          key: code,
          label: (
            <Space size={6}>
              <span>{DEPARTMENT_LABELS[code].label}</span>
              <Badge count={openByDept[code] || 0} size="small" />
            </Space>
          ),
        })),
      ];

  const applyQuickStatus = (nextStatus: string) => {
    const resolved = statusFilter === nextStatus ? 'all' : nextStatus;
    setStatusFilter(resolved);
    setPage(1);
    syncUrlParams({ status: resolved });
  };

  const kpiCards = [
    {
      key: 'pending',
      label: 'Chờ tiếp nhận',
      value: metrics.pendingCount || 0,
      dotClass: 'bg-amber-500',
      activeClass: 'border-amber-500 ring-1 ring-amber-400/40',
    },
    {
      key: 'in_progress',
      label: 'Đang xử lý',
      value: metrics.inProgressCount || 0,
      dotClass: 'bg-indigo-500',
      activeClass: 'border-indigo-500 ring-1 ring-indigo-400/40',
    },
    {
      key: 'overdue',
      label: 'Trễ SLA',
      value: metrics.overdueCount || 0,
      dotClass: 'bg-red-500',
      activeClass: 'border-red-500 ring-1 ring-red-400/40',
      danger: (metrics.overdueCount || 0) > 0,
    },
    {
      key: 'completed',
      label: 'Hoàn tất (Hôm nay)',
      value: metrics.completedTodayCount || 0,
      dotClass: 'bg-emerald-500',
      activeClass: 'border-emerald-500 ring-1 ring-emerald-400/40',
    },
  ];

  const soundActive = liveOps.soundAlertEnabled && !liveOps.muted;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Điều Phối Yêu Cầu</h1>

        <div className="flex items-center gap-2">
          <Button
            size="small"
            type="primary"
            icon={<QrCode className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => {
              setRedeemResult(null);
              setRedeemOpen(true);
            }}
          >
            Soát QR Dịch Vụ
          </Button>
          <Button
            size="small"
            aria-label={soundActive ? 'Tắt chuông báo đơn mới' : 'Bật chuông báo đơn mới'}
            icon={
              soundActive ? (
                <Volume2 className="w-3.5 h-3.5 text-indigo-500" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )
            }
            onClick={() => {
              const willBeUnmuted = liveOps.muted;
              liveOps.toggleMuted();
              if (willBeUnmuted) playNotificationChime();
            }}
          >
            {soundActive ? 'Chuông bật' : 'Tắt tiếng'}
          </Button>
          {liveOps.syncedAt && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {liveOps.syncedAt}
            </span>
          )}
        </div>
      </div>

      <Row gutter={[14, 14]}>
        {kpiCards.map((c) => {
          const isActive = statusFilter === c.key;
          return (
            <Col xs={12} lg={6} key={c.key}>
              <Card
                role="button"
                tabIndex={0}
                aria-label={`Lọc theo ${c.label}`}
                aria-pressed={isActive}
                onClick={() => applyQuickStatus(c.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    applyQuickStatus(c.key);
                  }
                }}
                styles={{ body: { padding: '14px 16px' } }}
                className={`h-full cursor-pointer transition-colors ${isActive ? c.activeClass : 'hover:border-indigo-400'}`}
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${c.dotClass}`} />
                  <span className="truncate">{c.label}</span>
                </div>
                <div
                  className={`mt-2 text-2xl font-bold tabular-nums tracking-tight ${
                    c.danger ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {c.value}
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={scopedDept || departmentTab}
          onChange={(k) => {
            setDepartmentTab(k);
            setPage(1);
            syncUrlParams({ department: k });
          }}
          items={deptTabs}
          className="mb-3"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Space wrap className="w-full sm:w-auto">
            <Input
              allowClear
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              aria-label="Tìm mã đơn, phòng, khách"
              placeholder="Tìm mã đơn, phòng, khách…"
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
              className="w-full sm:w-60"
            />
            <Select
              aria-label="Lọc theo trạng thái yêu cầu"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
                syncUrlParams({ status: v });
              }}
              className="w-40"
              options={[
                { value: 'all', label: 'Mọi trạng thái' },
                { value: 'active', label: 'Đang mở' },
                { value: 'overdue', label: 'Trễ SLA' },
                { value: 'pending', label: 'Chờ tiếp nhận' },
                { value: 'accepted', label: 'Đã tiếp nhận' },
                { value: 'in_progress', label: 'Đang phục vụ' },
                { value: 'completed', label: 'Hoàn tất' },
                { value: 'cancelled', label: 'Đã hủy' },
              ]}
            />
            <Select
              aria-label="Lọc theo trạng thái thanh toán"
              value={paymentFilter}
              onChange={(v) => {
                setPaymentFilter(v);
                setPage(1);
              }}
              className="w-40"
              options={[
                { value: 'all', label: 'Mọi thanh toán' },
                { value: 'charged_to_room', label: 'Ghi sổ phòng' },
                { value: 'unpaid', label: 'Chưa thanh toán' },
                { value: 'paid', label: 'Đã thanh toán' },
                { value: 'not_required', label: 'Miễn phí' },
              ]}
            />
          </Space>

          <TableCustomizer
            size={size}
            onSizeChange={setSize}
            columnMetas={columnMetas}
            onToggleColumn={toggleColumn}
            onResetColumns={resetColumns}
            onReload={() => fetchRequests(false)}
            loading={loading}
          />
        </div>

        {isMobile ? (
          <div className="space-y-3">
            {items.length === 0 ? (
              <Empty description="Không có yêu cầu phù hợp" />
            ) : (
              items.map((row) => {
                const deptMeta = DEPARTMENT_LABELS[row.departmentCode] || { label: row.departmentCode, color: 'default' };
                const stMeta = STATUS_META[row.status] || { label: row.status, color: 'default' };
                const payMeta = PAYMENT_STATUS_LABELS[row.paymentStatus] || { label: row.paymentStatus, color: 'default' };
                const isBusy = busyRowId === row.id;
                const canPay = row.totalAmount > 0 && row.paymentStatus === 'unpaid' && row.status !== 'cancelled';
                const liveRemain =
                  row.remainingMinutes !== null && row.remainingMinutes !== undefined
                    ? row.remainingMinutes - minuteTick
                    : null;
                const isLate =
                  row.isOverdue ||
                  (liveRemain !== null && liveRemain < 0 && !['completed', 'cancelled'].includes(row.status));

                return (
                  <div
                    key={row.id}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      isLate
                        ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base font-bold text-slate-900 dark:text-white">
                            Phòng {row.roomNumber}
                          </span>
                          <Tag color={deptMeta.color} className="m-0">
                            {deptMeta.label}
                          </Tag>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          <span className="font-mono text-indigo-600 dark:text-indigo-400">{row.requestCode}</span> ·{' '}
                          {row.guestName || 'Khách lưu trú'}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <Tag color={stMeta.color} className="m-0">
                          {stMeta.label}
                        </Tag>
                        {isLate ? (
                          <Tag color="error" className="m-0">
                            Trễ SLA
                          </Tag>
                        ) : liveRemain !== null && !['completed', 'cancelled'].includes(row.status) ? (
                          <span className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                            Còn {Math.max(0, liveRemain)} phút
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs space-y-1">
                      {(row.items || []).map((it: any) => (
                        <div key={it.id}>
                          <strong>{it.quantity}×</strong> {it.serviceNameVi}
                        </div>
                      ))}
                      {row.scheduledAt && (
                        <div className="text-indigo-600 dark:text-indigo-400">
                          Hẹn giờ: {formatDateTime(row.scheduledAt)}
                        </div>
                      )}
                      {row.guestNote && (
                        <div className="text-slate-600 dark:text-slate-400">Ghi chú: {row.guestNote}</div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold tabular-nums">
                        {row.totalAmount > 0 ? formatVnd(row.totalAmount) : 'Miễn phí'}
                      </span>
                      {row.totalAmount > 0 && (
                        <Tag color={payMeta.color} className="m-0">
                          {payMeta.label}
                        </Tag>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {row.status === 'pending' && (
                        <Button
                          type="primary"
                          size="large"
                          loading={isBusy}
                          onClick={() => handleTransition(row.id, 'accepted')}
                          className="col-span-2 min-h-[44px]"
                        >
                          Nhận yêu cầu
                        </Button>
                      )}
                      {row.status === 'accepted' && (
                        <>
                          <Button
                            type="primary"
                            size="large"
                            loading={isBusy}
                            onClick={() => handleTransition(row.id, 'in_progress')}
                            className="min-h-[44px]"
                          >
                            Bắt đầu làm
                          </Button>
                          <Button
                            size="large"
                            loading={isBusy}
                            className="min-h-[44px] border-emerald-500 text-emerald-600 dark:text-emerald-400"
                            onClick={() => handleTransition(row.id, 'completed')}
                          >
                            Hoàn tất
                          </Button>
                        </>
                      )}
                      {row.status === 'in_progress' && (
                        <Button
                          type="primary"
                          size="large"
                          loading={isBusy}
                          onClick={() => handleTransition(row.id, 'completed')}
                          className="col-span-2 min-h-[44px]"
                        >
                          Đánh dấu Hoàn tất
                        </Button>
                      )}
                      {canPay && (
                        <Button
                          size="middle"
                          icon={<CreditCard className="w-3.5 h-3.5" aria-hidden="true" />}
                          onClick={() => openDetail(row.id)}
                          className="col-span-2 min-h-[40px]"
                        >
                          Thu tiền ({formatVnd(row.totalAmount)})
                        </Button>
                      )}
                      <Button size="middle" onClick={() => openDetail(row.id)} className="min-h-[40px]">
                        Chi tiết
                      </Button>
                      {['pending', 'accepted', 'in_progress'].includes(row.status) ? (
                        <Button
                          size="middle"
                          danger
                          disabled={isBusy}
                          onClick={() => {
                            setCancelTarget(row);
                            setCancelReason('');
                          }}
                          className="min-h-[40px]"
                        >
                          Hủy đơn
                        </Button>
                      ) : (
                        <span />
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {total > pageSize && (
              <div className="flex justify-center pt-2">
                <Pagination
                  simple
                  current={page}
                  pageSize={pageSize}
                  total={total}
                  onChange={(p, ps) => {
                    setPage(p);
                    setPageSize(ps);
                  }}
                />
              </div>
            )}
          </div>
        ) : (
          <Table
            size={size}
            loading={loading}
            rowKey="id"
            columns={columns}
            dataSource={items}
            scroll={{ x: 'max-content' }}
            rowClassName={(row) =>
              row.isOverdue && !['completed', 'cancelled'].includes(row.status)
                ? 'bg-red-50/40 dark:bg-red-950/20'
                : ''
            }
            pagination={buildPagination(page, pageSize, total, (p, ps) => {
              setPage(p);
              setPageSize(ps);
            })}
          />
        )}
      </Card>

      <Modal
        open={Boolean(detailModal)}
        onCancel={() => setDetailModal(null)}
        title={`Chi tiết yêu cầu ${detailModal?.requestCode || ''}`}
        width={680}
        footer={
          detailModal && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Space wrap>
                {detailModal.status === 'pending' && (
                  <Button
                    type="primary"
                    loading={busyRowId === detailModal.id}
                    onClick={() => handleTransition(detailModal.id, 'accepted')}
                  >
                    Nhận yêu cầu
                  </Button>
                )}
                {detailModal.status === 'accepted' && (
                  <Button
                    type="primary"
                    loading={busyRowId === detailModal.id}
                    onClick={() => handleTransition(detailModal.id, 'in_progress')}
                  >
                    Bắt đầu làm
                  </Button>
                )}
                {['accepted', 'in_progress'].includes(detailModal.status) && (
                  <Button
                    type={detailModal.status === 'in_progress' ? 'primary' : 'default'}
                    loading={busyRowId === detailModal.id}
                    onClick={() => handleTransition(detailModal.id, 'completed')}
                  >
                    Hoàn tất
                  </Button>
                )}
                {detailModal.totalAmount > 0 &&
                  detailModal.paymentStatus === 'unpaid' &&
                  detailModal.status !== 'cancelled' && (
                    <>
                      <Select
                        size="small"
                        aria-label="Chọn phương thức thu tiền"
                        value={detailPayMethod}
                        onChange={setDetailPayMethod}
                        className="w-36"
                        options={[
                          { value: 'cash', label: 'Tiền mặt' },
                          { value: 'vietqr_sepay', label: 'VietQR / CK' },
                          { value: 'card', label: 'Thẻ / POS' },
                        ]}
                      />
                      <Popconfirm
                        title={`Xác nhận thu ${formatVnd(detailModal.totalAmount)}?`}
                        okText="Xác nhận"
                        cancelText="Hủy"
                        onConfirm={() => handleConfirmPayment(detailModal.id, detailPayMethod)}
                      >
                        <Button loading={busyRowId === detailModal.id}>Thu tiền</Button>
                      </Popconfirm>
                    </>
                  )}
              </Space>
              <Button onClick={() => setDetailModal(null)}>Đóng</Button>
            </div>
          )
        }
      >
        {detailModal && (
          <div className="space-y-4">
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Số phòng">Phòng {detailModal.roomNumber}</Descriptions.Item>
              <Descriptions.Item label="Khách lưu trú">{detailModal.guestName || '—'}</Descriptions.Item>
              <Descriptions.Item label="Bộ phận">
                <Tag color={DEPARTMENT_LABELS[detailModal.departmentCode]?.color}>
                  {DEPARTMENT_LABELS[detailModal.departmentCode]?.label || detailModal.departmentCode}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                <Tag color={STATUS_META[detailModal.status]?.color}>
                  {STATUS_META[detailModal.status]?.label || detailModal.status}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Tổng tiền">
                <strong className="tabular-nums">{formatVnd(detailModal.totalAmount)}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Thanh toán">
                <Tag color={PAYMENT_STATUS_LABELS[detailModal.paymentStatus]?.color}>
                  {PAYMENT_STATUS_LABELS[detailModal.paymentStatus]?.label || detailModal.paymentStatus}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Ghi chú khách" span={2}>
                {detailModal.guestNote || 'Không có'}
              </Descriptions.Item>
              {detailModal.staffNote && (
                <Descriptions.Item label="Ghi chú nhân viên" span={2}>
                  {detailModal.staffNote}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Table
              size="small"
              pagination={false}
              rowKey="id"
              dataSource={detailModal.items || []}
              columns={[
                { title: 'Dịch vụ', dataIndex: 'serviceNameVi', key: 'name' },
                { title: 'SL', dataIndex: 'quantity', key: 'qty', width: 60, align: 'right' },
                {
                  title: 'Đơn giá',
                  dataIndex: 'unitPrice',
                  key: 'unit',
                  width: 115,
                  align: 'right',
                  render: (v: number) => <span className="tabular-nums">{formatVnd(v)}</span>,
                },
                {
                  title: 'Thành tiền',
                  dataIndex: 'lineTotal',
                  key: 'total',
                  width: 115,
                  align: 'right',
                  render: (v: number) => <strong className="tabular-nums">{formatVnd(v)}</strong>,
                },
              ]}
            />
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onCancel={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        title={`Hủy yêu cầu ${cancelTarget?.requestCode || ''}`}
        okText="Xác nhận hủy"
        cancelText="Quay lại"
        okButtonProps={{ danger: true, loading: busyRowId === cancelTarget?.id }}
        onOk={submitCancel}
      >
        <div className="space-y-3 pt-1">
          <p className="text-xs text-slate-600 dark:text-slate-300 m-0">
            Nếu đơn đã ghi sổ phòng, hệ thống sẽ tự động hoàn trừ công nợ cho khách.
          </p>
          <div>
            <label htmlFor="cancel-request-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Lý do hủy (tùy chọn)
            </label>
            <Input.TextArea
              id="cancel-request-reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="VD: Khách đổi ý, hết nguyên liệu, trùng đơn…"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={redeemOpen}
        onCancel={() => setRedeemOpen(false)}
        title="Soát mã QR Dịch Vụ (E-Pass)"
        okText="Xác nhận soát mã"
        cancelText="Đóng"
        confirmLoading={redeeming}
        onOk={handleRedeemPass}
      >
        <div className="space-y-3 pt-1">
          <p className="text-xs text-slate-600 dark:text-slate-300 m-0">
            Quét mã QR E-Pass trên điện thoại khách vãng lai / khách lưu trú (hoặc nhập mã đơn) để xác nhận đã phục vụ và chống sử dụng 2 lần.
          </p>
          <Input
            value={redeemCode}
            onChange={(e) => setRedeemCode(e.target.value)}
            onPressEnter={handleRedeemPass}
            placeholder="Nhập hoặc quét mã htx_pass_... / HTXWK..."
            allowClear
          />
          {redeemResult && (
            <Descriptions size="small" bordered column={1}>
              <Descriptions.Item label="Mã đơn">
                <strong className="font-mono">{redeemResult.requestCode}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Vị trí & Khách">
                {redeemResult.roomDisplayVi || redeemResult.roomNumber} · {redeemResult.guestName}
              </Descriptions.Item>
              <Descriptions.Item label="Tổng tiền">
                <strong>{formatVnd(redeemResult.totalAmount)}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái soát mã">
                <Tag color="success">Đã soát & Hoàn tất lúc {formatDateTime(redeemResult.passRedeemedAt)}</Tag>
              </Descriptions.Item>
            </Descriptions>
          )}
        </div>
      </Modal>
    </div>
  );
};
