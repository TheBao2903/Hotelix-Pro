import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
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
  Descriptions,
  Tabs,
  Popconfirm,
  Steps,
  Popover,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  KeyRound,
  Search,
  Eye,
  XCircle,
  Copy,
  HelpCircle,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useTableSettings, TableCustomizer } from '@/components/common/TableSettings';
import { CredentialHandoffModal, CredentialHandoffData } from '@/components/common/CredentialHandoffModal';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { printPaymentReceipt } from '@/utils/printReceipt';
import {
  HOUSEKEEPING_LABELS,
  PAYMENT_METHOD_LABELS,
  formatVnd,
  formatDate,
  formatDateTime,
  buildPagination,
} from '@/utils/format';

const RES_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Chờ duyệt', color: 'warning' },
  confirmed: { label: 'Đã giữ phòng', color: 'processing' },
  checked_in: { label: 'Đã Check-in', color: 'success' },
  completed: { label: 'Hoàn tất', color: 'default' },
  cancelled: { label: 'Đã hủy', color: 'error' },
};

const getPaymentBadge = (row: any): { label: string; color: string } => {
  if (row.paymentStatus === 'paid') return { label: 'Đã thu đủ', color: 'success' };
  if (row.paymentStatus === 'deposit_paid') return { label: 'Đã nhận cọc', color: 'blue' };
  if (row.paymentStatus === 'refunded') return { label: 'Đã hoàn tiền', color: 'error' };
  if (row.paymentMethod === 'pay_at_hotel') return { label: 'Trả tại quầy', color: 'default' };
  return { label: 'Chờ CK cọc', color: 'warning' };
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const ReservationsPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [statusTab, setStatusTab] = useState(() => searchParams.get('status') || 'all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [todayOnly, setTodayOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);
  const [metrics, setMetrics] = useState<any>({});
  const [printingId, setPrintingId] = useState<number | null>(null);

  const [detail, setDetail] = useState<any>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [collectMethod, setCollectMethod] = useState<'vietqr_sepay' | 'cash' | 'card'>('vietqr_sepay');
  const [checkingIn, setCheckingIn] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [handoff, setHandoff] = useState<CredentialHandoffData | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanCode, setScanCode] = useState('');
  const [scanCccd, setScanCccd] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);

  const handleRunScan = async (autoCheckIn = false) => {
    if (!scanCode.trim() && !scanCccd.trim()) {
      showToast('warning', 'Vui lòng nhập hoặc quét mã QR Check-in hoặc chuỗi QR CCCD');
      return;
    }
    setScanning(true);
    try {
      const res = await adminApi.scanReservationQr({
        code: scanCode.trim(),
        cccdQr: scanCccd.trim(),
        autoCheckIn,
      });
      setScanResult(res);
      if (autoCheckIn && res.checkInResult) {
        showToast('success', `Đã đối chiếu CCCD & Check-in Phòng ${res.checkInResult.roomNumber}`);
        load();
      } else if (res.parsedCccd && res.reservation) {
        showToast('success', 'Đã quét & xác thực CCCD gắn chip vào hồ sơ lưu trú');
        load();
      }
    } catch (e) {
      showToast('error', 'Quét kiểm tra thất bại', (e as Error).message);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setSearchQuery(q);
      setPage(1);
    }
    const st = searchParams.get('status');
    if (st && ['all', 'pending', 'confirmed', 'checked_in', 'completed', 'cancelled'].includes(st)) {
      setStatusTab(st);
    }
  }, [searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listReservations({
        status: statusTab,
        payment_status: paymentFilter,
        date: todayOnly ? todayIso() : undefined,
        q: debouncedQuery.trim() || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setMetrics(res.metrics || {});
    } catch (e) {
      showToast('error', 'Không thể tải đơn đặt phòng', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusTab, paymentFilter, todayOnly, debouncedQuery, page, pageSize, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = useCallback(
    async (id: number) => {
      try {
        const res = await adminApi.getReservationDetail(id);
        setDetail(res);
        setCollectMethod(res.paymentMethod === 'pay_at_hotel' ? 'cash' : 'vietqr_sepay');
        const vacant = res.vacantRooms || [];
        const cleanRoom = vacant.find((rm: any) => rm.housekeepingStatus === 'clean');
        const fallbackRoom = vacant.find((rm: any) => rm.housekeepingStatus !== 'maintenance');
        setSelectedRoomId(cleanRoom?.id || fallbackRoom?.id || null);
      } catch (e) {
        showToast('error', 'Lỗi tải chi tiết', (e as Error).message);
      }
    },
    [showToast]
  );

  const handleUpdateStatus = useCallback(
    async (id: number, payload: Record<string, any>, successMsg = 'Đã cập nhật đơn đặt phòng') => {
      setBusyId(id);
      try {
        const updated = await adminApi.updateReservationStatus(id, payload);
        showToast('success', successMsg);
        load();
        if (detail?.id === id) setDetail(updated);
      } catch (e) {
        showToast('error', 'Cập nhật thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [detail?.id, load, showToast]
  );

  const executeCheckIn = async () => {
    if (!detail || !selectedRoomId) {
      showToast('warning', 'Vui lòng chọn số phòng trống để Check-in');
      return;
    }
    setCheckingIn(true);
    try {
      const res = await adminApi.checkInReservation(detail.id, selectedRoomId);
      setDetail(null);
      load();
      setHandoff({
        kind: 'pin',
        title: `Check-in Phòng ${res.roomNumber} thành công`,
        subtitle: 'Bàn giao mã PIN 4 số bên dưới để khách mở cổng dịch vụ QR tại phòng.',
        credentialLabel: 'MÃ PIN MỞ CỔNG QR PHÒNG',
        credentialValue: String(res.stay?.pinCode || ''),
        roomLabel: `Phòng ${res.roomNumber}`,
        guestOrStaffName: detail.guestName,
        note: 'Có thể tra cứu hoặc đổi PIN bất kỳ lúc nào tại Phòng & Lưu Trú.',
      });
    } catch (e) {
      showToast('error', 'Check-in thất bại', (e as Error).message);
    } finally {
      setCheckingIn(false);
    }
  };

  const copyCode = useCallback(
    (text: string) => {
      navigator.clipboard?.writeText(text);
      showToast('success', `Đã sao chép mã ${text}`);
    },
    [showToast]
  );

  const handlePrintPayment = useCallback(
    async (paymentId: number) => {
      setPrintingId(paymentId);
      try {
        const res = await adminApi.getPaymentDetail(paymentId);
        printPaymentReceipt(res);
      } catch (e) {
        showToast('error', 'Không thể in phiếu thu', (e as Error).message);
      } finally {
        setPrintingId(null);
      }
    },
    [showToast]
  );

  const selectedRoomObj = useMemo(
    () => (detail?.vacantRooms || []).find((rm: any) => rm.id === selectedRoomId) || null,
    [detail, selectedRoomId]
  );

  const rawColumns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Mã đơn & Khách hàng',
        dataIndex: 'bookingCode',
        key: 'bookingCode',
        width: 215,
        render: (v: string, r: any) => (
          <div className="leading-snug">
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{v}</span>
              <Tooltip title="Sao chép mã đặt phòng">
                <button
                  type="button"
                  aria-label={`Sao chép mã ${v}`}
                  onClick={() => copyCode(v)}
                  className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 bg-transparent border-0 p-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" aria-hidden="true" />
                </button>
              </Tooltip>
            </div>
            <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">{r.guestName}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">{r.guestPhone}</div>
          </div>
        ),
      },
      {
        title: 'Phòng & Lưu trú',
        key: 'roomType',
        render: (_: any, r: any) => (
          <div className="space-y-0.5 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-slate-800 dark:text-slate-100">{r.roomTypeName}</span>
              {r.assignedRoomNumber && (
                <Tag color="geekblue" className="m-0 text-[11px]">
                  Phòng {r.assignedRoomNumber}
                </Tag>
              )}
              {Array.isArray(r.preorderedServices) && r.preorderedServices.length > 0 && (
                <Tag color="gold" className="m-0 text-[11px]">
                  +{r.preorderedServices.length} DV kèm
                </Tag>
              )}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {formatDate(r.checkInDate)} → {formatDate(r.checkOutDate)} ({r.nights} đêm · {r.guestsCount} khách)
            </div>
          </div>
        ),
      },
      {
        title: 'Tổng tiền',
        key: 'amount',
        align: 'right',
        width: 158,
        render: (_: any, r: any) => (
          <div className="tabular-nums">
            <div className="font-semibold text-slate-900 dark:text-slate-100">{formatVnd(r.totalAmount)}</div>
            {r.paymentStatus !== 'paid' && Number(r.paidAmount || 0) > 0 ? (
              <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                Còn {formatVnd(r.balanceDue)}
              </div>
            ) : r.paymentStatus === 'unpaid' && r.depositAmount > 0 ? (
              <div className="text-[11px] text-amber-600 dark:text-amber-400">Cọc {formatVnd(r.depositAmount)}</div>
            ) : null}
          </div>
        ),
      },
      {
        title: 'Thanh toán',
        key: 'paymentStatus',
        width: 118,
        render: (_: any, r: any) => {
          const badge = getPaymentBadge(r);
          return (
            <Tag color={badge.color} className="m-0">
              {badge.label}
            </Tag>
          );
        },
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        key: 'status',
        width: 112,
        render: (st: string) => (
          <Tag color={RES_STATUS[st]?.color} className="m-0">
            {RES_STATUS[st]?.label || st}
          </Tag>
        ),
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 176,
        render: (_: any, r: any) => {
          const needsDepositVerify =
            r.paymentMethod === 'vietqr_sepay' &&
            r.paymentStatus === 'unpaid' &&
            ['pending', 'confirmed'].includes(r.status);
          const isBusy = busyId === r.id;
          return (
            <Space size={6}>
              {needsDepositVerify && (
                <Popconfirm
                  title={`Nhận cọc VietQR ${formatVnd(r.depositAmount)}?`}
                  description={`Khớp mã CK "${r.bookingCode}" và tự ghi Sổ quỹ.`}
                  okText="Đã nhận"
                  cancelText="Hủy"
                  onConfirm={() =>
                    handleUpdateStatus(
                      r.id,
                      { status: 'confirmed', paymentStatus: 'deposit_paid', paymentMethod: 'vietqr_sepay' },
                      `Đã xác nhận cọc ${r.bookingCode} & ghi Sổ quỹ`
                    )
                  }
                >
                  <Button size="small" type="primary" loading={isBusy}>
                    Nhận cọc
                  </Button>
                </Popconfirm>
              )}
              <Button size="small" icon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />} onClick={() => openDetail(r.id)}>
                {['pending', 'confirmed'].includes(r.status) ? 'Xử lý' : 'Xem'}
              </Button>
              {['pending', 'confirmed'].includes(r.status) && (
                <Popconfirm title="Hủy đơn đặt phòng này?" onConfirm={() => handleUpdateStatus(r.id, { status: 'cancelled' })}>
                  <Tooltip title="Hủy đơn">
                    <Button
                      size="small"
                      danger
                      disabled={isBusy}
                      aria-label={`Hủy đơn đặt phòng ${r.bookingCode}`}
                      icon={<XCircle className="w-3.5 h-3.5" aria-hidden="true" />}
                    />
                  </Tooltip>
                </Popconfirm>
              )}
            </Space>
          );
        },
      },
    ],
    [busyId, copyCode, handleUpdateStatus, openDetail]
  );

  const { size, setSize, columns, columnMetas, toggleColumn, resetColumns } = useTableSettings({
    tableKey: 'reservations_v3',
    columns: rawColumns,
  });

  const detailStepCurrent = !detail
    ? 0
    : detail.status === 'checked_in' || detail.status === 'completed'
      ? 2
      : detail.status === 'confirmed' || detail.paymentStatus === 'deposit_paid' || detail.paymentStatus === 'paid'
        ? 1
        : 0;

  const sopContent = (
    <div className="text-xs space-y-1.5 max-w-sm">
      <div>
        <strong>1. Đối soát cọc:</strong> Kiểm tra sao kê đúng mã <em>HTX…</em> → bấm <strong>Nhận cọc</strong> (tự ghi Sổ quỹ).
      </div>
      <div>
        <strong>2. Giữ phòng:</strong> Trạng thái chuyển sang <em>Đã giữ phòng</em> và tự cập nhật trên màn hình khách.
      </div>
      <div>
        <strong>3. Check-in:</strong> Mở <strong>Xử lý</strong> để gán phòng trống sạch và cấp <strong>PIN 4 số</strong>.
      </div>
    </div>
  );

  const kpiCards = [
    {
      key: 'today',
      label: 'Khách đến hôm nay',
      value: metrics.todayArrivals || 0,
      dotClass: 'bg-indigo-500',
      isActive: todayOnly,
      activeClass: 'border-indigo-500 ring-1 ring-indigo-400/40',
      onClick: () => {
        setTodayOnly((v) => !v);
        setPage(1);
      },
    },
    {
      key: 'unpaid',
      label: 'Chờ đối soát cọc',
      value: metrics.unpaidDepositCount || 0,
      dotClass: 'bg-amber-500',
      isActive: paymentFilter === 'unpaid',
      activeClass: 'border-amber-500 ring-1 ring-amber-400/40',
      onClick: () => {
        setPaymentFilter((prev) => (prev === 'unpaid' ? 'all' : 'unpaid'));
        setPage(1);
      },
    },
    {
      key: 'confirmed',
      label: 'Đã giữ phòng',
      value: metrics.confirmedCount || 0,
      dotClass: 'bg-blue-500',
      isActive: statusTab === 'confirmed',
      activeClass: 'border-blue-500 ring-1 ring-blue-400/40',
      onClick: () => {
        const next = statusTab === 'confirmed' ? 'all' : 'confirmed';
        setStatusTab(next);
        setPage(1);
      },
    },
    {
      key: 'checked_in',
      label: 'Đang lưu trú',
      value: metrics.checkedInCount || 0,
      dotClass: 'bg-emerald-500',
      isActive: statusTab === 'checked_in',
      activeClass: 'border-emerald-500 ring-1 ring-emerald-400/40',
      onClick: () => {
        const next = statusTab === 'checked_in' ? 'all' : 'checked_in';
        setStatusTab(next);
        setPage(1);
      },
    },
  ];

  const needsDepositAction = detail && detail.paymentStatus === 'unpaid' && detail.depositAmount > 0;
  const needsPayAtHotelApprove = detail && detail.status === 'pending' && detail.paymentMethod === 'pay_at_hotel';
  const checkInIsPrimary = detail && !needsDepositAction && !needsPayAtHotelApprove;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Đặt Phòng</h1>
        <Space wrap>
          <Button
            type="primary"
            icon={<QrCode className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => {
              setScanResult(null);
              setScanOpen(true);
            }}
          >
            Quét QR Check-in / CCCD
          </Button>
          <Popover content={sopContent} title="Quy trình xử lý đơn" trigger="click" placement="bottomRight">
            <Button size="small" icon={<HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />}>
              Hướng dẫn
            </Button>
          </Popover>
        </Space>
      </div>

      <Row gutter={[14, 14]}>
        {kpiCards.map((c) => (
          <Col xs={12} lg={6} key={c.key}>
            <Card
              role="button"
              tabIndex={0}
              aria-label={`Lọc theo ${c.label}`}
              aria-pressed={c.isActive}
              onClick={c.onClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  c.onClick();
                }
              }}
              styles={{ body: { padding: '14px 16px' } }}
              className={`h-full cursor-pointer transition-colors ${c.isActive ? c.activeClass : 'hover:border-indigo-400'}`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className={`w-2 h-2 rounded-full shrink-0 ${c.dotClass}`} />
                <span className="truncate">{c.label}</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                {c.value}
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={statusTab}
          onChange={(k) => {
            setStatusTab(k);
            setPage(1);
            const next = new URLSearchParams(searchParams);
            if (k === 'all') next.delete('status');
            else next.set('status', k);
            setSearchParams(next, { replace: true });
          }}
          items={[
            { key: 'all', label: 'Tất cả đơn' },
            { key: 'pending', label: `Chờ duyệt (${metrics.pendingCount || 0})` },
            { key: 'confirmed', label: `Đã giữ phòng (${metrics.confirmedCount || 0})` },
            { key: 'checked_in', label: 'Đã Check-in' },
            { key: 'completed', label: 'Hoàn tất' },
            { key: 'cancelled', label: 'Đã hủy' },
          ]}
          className="mb-3"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Space wrap className="w-full sm:w-auto">
            <Input
              allowClear
              aria-label="Tìm mã đặt phòng, tên khách, SĐT"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã, tên khách, SĐT…"
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
              className="w-full sm:w-64"
            />
            <Select
              aria-label="Lọc trạng thái cọc"
              value={paymentFilter}
              onChange={(v) => {
                setPaymentFilter(v);
                setPage(1);
              }}
              className="w-44"
              options={[
                { value: 'all', label: 'Mọi thanh toán' },
                { value: 'unpaid', label: 'Chờ cọc / Chưa TT' },
                { value: 'deposit_paid', label: 'Đã nhận cọc' },
                { value: 'paid', label: 'Đã thu đủ' },
              ]}
            />
            {todayOnly && (
              <Tag closable color="geekblue" className="m-0 py-0.5 text-xs" onClose={() => setTodayOnly(false)}>
                Đến hôm nay
              </Tag>
            )}
          </Space>

          <TableCustomizer
            size={size}
            onSizeChange={setSize}
            columnMetas={columnMetas}
            onToggleColumn={toggleColumn}
            onResetColumns={resetColumns}
            onReload={load}
            loading={loading}
          />
        </div>

        <Table
          size={size}
          loading={loading}
          rowKey="id"
          columns={columns}
          dataSource={items}
          scroll={{ x: 'max-content' }}
          pagination={buildPagination(page, pageSize, total, (p, ps) => {
            setPage(p);
            setPageSize(ps);
          })}
        />
      </Card>

      <Modal
        open={Boolean(detail)}
        onCancel={() => setDetail(null)}
        title={`Đơn đặt phòng ${detail?.bookingCode || ''}`}
        width={740}
        footer={<Button onClick={() => setDetail(null)}>Đóng</Button>}
      >
        {detail && (
          <div className="space-y-4">
            <Steps
              size="small"
              current={detailStepCurrent}
              status={detail.status === 'cancelled' ? 'error' : 'process'}
              items={[
                { title: 'Đối soát cọc' },
                { title: 'Đã giữ phòng' },
                { title: 'Check-in & Cấp PIN' },
              ]}
            />

            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Khách hàng">{detail.guestName}</Descriptions.Item>
              <Descriptions.Item label="Số điện thoại">{detail.guestPhone}</Descriptions.Item>
              <Descriptions.Item label="Hạng phòng">{detail.roomTypeName}</Descriptions.Item>
              <Descriptions.Item label="Lưu trú">
                {formatDate(detail.checkInDate)} → {formatDate(detail.checkOutDate)} ({detail.nights} đêm · {detail.guestsCount} khách)
              </Descriptions.Item>
              <Descriptions.Item label="Tổng tiền phòng">
                <strong className="tabular-nums">{formatVnd(detail.totalAmount)}</strong>
                {detail.addonsSubtotal > 0 && (
                  <span className="text-xs text-slate-500 ml-1.5">
                    (gồm {formatVnd(detail.addonsSubtotal)} DV kèm)
                  </span>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Đối soát tiền phòng">
                <div className="tabular-nums text-xs space-y-0.5">
                  <div>
                    Đã thu: <strong className="text-emerald-600 dark:text-emerald-400">{formatVnd(detail.paidAmount || 0)}</strong>{' '}
                    <Tag color={getPaymentBadge(detail).color} className="ml-1">
                      {getPaymentBadge(detail).label}
                    </Tag>
                  </div>
                  <div>
                    Còn lại:{' '}
                    <strong className="text-amber-600 dark:text-amber-400">{formatVnd(detail.balanceDue ?? detail.totalAmount)}</strong>
                  </div>
                </div>
              </Descriptions.Item>
              <Descriptions.Item label="Nội dung CK" span={2}>
                <Space>
                  <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-indigo-600 dark:text-indigo-400">
                    {detail.bookingCode}
                  </code>
                  <Button size="small" icon={<Copy className="w-3 h-3" aria-hidden="true" />} onClick={() => copyCode(detail.bookingCode)}>
                    Sao chép
                  </Button>
                </Space>
              </Descriptions.Item>
              {detail.specialRequests && (
                <Descriptions.Item label="Yêu cầu đặc biệt" span={2}>
                  {detail.specialRequests}
                </Descriptions.Item>
              )}
            </Descriptions>

            {Array.isArray(detail.preorderedServices) && detail.preorderedServices.length > 0 && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-3.5">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">
                  Dịch vụ khách đặt trước
                </div>
                <div className="space-y-1 text-xs">
                  {detail.preorderedServices.map((svc: any) => (
                    <div key={svc.serviceId} className="flex items-center justify-between">
                      <span>
                        <strong>{svc.quantity}×</strong> {svc.nameVi}
                      </span>
                      <span className="tabular-nums font-medium">{formatVnd(svc.lineTotal)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(detail.paymentHistory) && detail.paymentHistory.length > 0 && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5">
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-2">
                  Lịch sử thu tiền (Sổ quỹ)
                </div>
                <div className="space-y-1.5 text-xs">
                  {detail.paymentHistory.map((p: any) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDetail(null);
                            navigate(`/finance?paymentId=${p.id}`);
                          }}
                          className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                        >
                          {p.paymentCode}
                        </button>
                        <Tag color={PAYMENT_METHOD_LABELS[p.paymentMethod]?.color || 'default'} className="m-0">
                          {PAYMENT_METHOD_LABELS[p.paymentMethod]?.label || p.paymentMethod}
                        </Tag>
                        <span className="text-slate-500 dark:text-slate-400">
                          {p.actorName} ({formatDateTime(p.paidAt)})
                        </span>
                      </div>
                      <Space size={8}>
                        <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                          +{formatVnd(p.amount)}
                        </strong>
                        <Button
                          size="small"
                          loading={printingId === p.id}
                          icon={<Printer className="w-3 h-3" aria-hidden="true" />}
                          onClick={() => handlePrintPayment(p.id)}
                        >
                          In phiếu
                        </Button>
                      </Space>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {['pending', 'confirmed'].includes(detail.status) && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Xác nhận thanh toán
                  </div>
                  {detail.paymentStatus !== 'paid' && (
                    <Space size={6}>
                      <span className="text-[11px] text-slate-500">Kênh thu:</span>
                      <Select
                        size="small"
                        aria-label="Chọn kênh thu tiền đặt phòng"
                        value={collectMethod}
                        onChange={setCollectMethod}
                        className="w-44"
                        options={[
                          { value: 'vietqr_sepay', label: 'Chuyển khoản (VietQR)' },
                          { value: 'cash', label: 'Tiền mặt' },
                          { value: 'card', label: 'Quẹt thẻ (POS)' },
                        ]}
                      />
                    </Space>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {needsDepositAction && (
                    <Popconfirm
                      title={`Xác nhận nhận cọc ${formatVnd(detail.depositAmount)}?`}
                      description={`Kênh: ${PAYMENT_METHOD_LABELS[collectMethod]?.label || collectMethod}.`}
                      okText="Xác nhận"
                      cancelText="Hủy"
                      onConfirm={() =>
                        handleUpdateStatus(
                          detail.id,
                          { status: 'confirmed', paymentStatus: 'deposit_paid', paymentMethod: collectMethod },
                          'Đã xác nhận cọc & cập nhật Sổ quỹ'
                        )
                      }
                    >
                      <Button type="primary" loading={busyId === detail.id}>
                        Nhận cọc ({formatVnd(detail.depositAmount)})
                      </Button>
                    </Popconfirm>
                  )}
                  {detail.paymentStatus !== 'paid' && (
                    <Popconfirm
                      title={`Xác nhận thu đủ ${formatVnd(detail.balanceDue ?? detail.totalAmount)}?`}
                      description={`Kênh: ${PAYMENT_METHOD_LABELS[collectMethod]?.label || collectMethod}.`}
                      okText="Xác nhận"
                      cancelText="Hủy"
                      onConfirm={() =>
                        handleUpdateStatus(
                          detail.id,
                          { status: 'confirmed', paymentStatus: 'paid', paymentMethod: collectMethod },
                          'Đã xác nhận thanh toán đủ 100%'
                        )
                      }
                    >
                      <Button loading={busyId === detail.id}>
                        Thu đủ (Còn {formatVnd(detail.balanceDue ?? detail.totalAmount)})
                      </Button>
                    </Popconfirm>
                  )}
                  {needsPayAtHotelApprove && (
                    <Button
                      type="primary"
                      loading={busyId === detail.id}
                      onClick={() => handleUpdateStatus(detail.id, { status: 'confirmed' }, 'Đã duyệt giữ phòng')}
                    >
                      Duyệt giữ phòng
                    </Button>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Gán phòng & Check-in
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Select
                      aria-label="Chọn phòng trống để Check-in"
                      value={selectedRoomId}
                      onChange={setSelectedRoomId}
                      placeholder="Chọn phòng trống"
                      className="w-full sm:w-72"
                      options={(detail.vacantRooms || []).map((rm: any) => {
                        const hk = HOUSEKEEPING_LABELS[rm.housekeepingStatus] || {
                          label: rm.housekeepingStatus,
                          color: 'default',
                        };
                        return {
                          value: rm.id,
                          disabled: rm.housekeepingStatus === 'maintenance',
                          label: `${rm.displayNameVi} — ${hk.label}`,
                        };
                      })}
                    />
                    {selectedRoomObj && selectedRoomObj.housekeepingStatus !== 'clean' ? (
                      <Popconfirm
                        title={`Phòng ${selectedRoomObj.displayNameVi} chưa dọn sạch!`}
                        description="Xác nhận vẫn Check-in khách vào phòng này?"
                        okText="Vẫn Check-in"
                        cancelText="Chọn phòng khác"
                        onConfirm={executeCheckIn}
                      >
                        <Button
                          type={checkInIsPrimary ? 'primary' : 'default'}
                          loading={checkingIn}
                          icon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          Gán phòng & Check-in
                        </Button>
                      </Popconfirm>
                    ) : (
                      <Button
                        type={checkInIsPrimary ? 'primary' : 'default'}
                        loading={checkingIn}
                        icon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={executeCheckIn}
                      >
                        Gán phòng & Check-in
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <CredentialHandoffModal data={handoff} onClose={() => setHandoff(null)} />

      <Modal
        open={scanOpen}
        onCancel={() => setScanOpen(false)}
        title="Quét QR Check-in & Đối chiếu CCCD gắn chip"
        width={620}
        footer={null}
      >
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mã QR Check-in / Mã đặt phòng (quét từ máy quét QR hoặc dán link)
            </label>
            <Input
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder="VD: HTX26122603 hoặc htx_ci_..."
              allowClear
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Chuỗi QR trên mặt trước CCCD gắn chip VN (hoặc nhập số CCCD)
              </label>
              <Button
                size="small"
                type="link"
                onClick={() =>
                  setScanCccd('079095012345|272123456|PHAM DUC ANH|15051995|Nam|Phuong 10, Da Lat, Lam Dong|10052022')
                }
              >
                Điền mẫu QR CCCD Demo
              </Button>
            </div>
            <Input.TextArea
              rows={2}
              value={scanCccd}
              onChange={(e) => setScanCccd(e.target.value)}
              placeholder="079095012345|...|HO TEN|DDMMYYYY|GioiTinh|DiaChi|NgayCap"
            />
          </div>

          <Space wrap>
            <Button type="primary" loading={scanning} icon={<ShieldCheck className="w-3.5 h-3.5" />} onClick={() => handleRunScan(false)}>
              Tra cứu & Xác thực CCCD
            </Button>
            <Button loading={scanning} icon={<KeyRound className="w-3.5 h-3.5" />} onClick={() => handleRunScan(true)}>
              Xác thực CCCD & Tự động Check-in
            </Button>
          </Space>

          {scanResult && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
              {scanResult.parsedCccd && (
                <Descriptions size="small" bordered column={2} title="Thông tin bóc tách từ QR CCCD">
                  <Descriptions.Item label="Số CCCD">
                    <span className="font-mono font-semibold">{scanResult.parsedCccd.idNumber}</span>
                  </Descriptions.Item>
                  <Descriptions.Item label="Họ tên">
                    {scanResult.parsedCccd.fullName || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Ngày sinh">
                    {scanResult.parsedCccd.dateOfBirth || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Giới tính">
                    {scanResult.parsedCccd.gender || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Địa chỉ thường trú" span={2}>
                    {scanResult.parsedCccd.address || '—'}
                  </Descriptions.Item>
                </Descriptions>
              )}

              {scanResult.reservation && (
                <Descriptions size="small" bordered column={2} title="Thông tin đơn đặt phòng">
                  <Descriptions.Item label="Mã đặt phòng">
                    <span className="font-mono font-semibold">{scanResult.reservation.bookingCode}</span>
                  </Descriptions.Item>
                  <Descriptions.Item label="Trạng thái">
                    <Tag color={RES_STATUS[scanResult.reservation.status]?.color || 'default'}>
                      {RES_STATUS[scanResult.reservation.status]?.label || scanResult.reservation.status}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Khách hàng">{scanResult.reservation.guestName}</Descriptions.Item>
                  <Descriptions.Item label="CCCD lưu trữ">
                    <Space size={4}>
                      <span className="font-mono">{scanResult.reservation.guestIdNumber || 'Chưa khai báo'}</span>
                      {scanResult.reservation.guestIdVerified && <Tag color="success">Đã đối chiếu</Tag>}
                    </Space>
                  </Descriptions.Item>
                  {scanResult.stay && (
                    <>
                      <Descriptions.Item label="Số phòng">
                        <strong>Phòng {scanResult.stay.roomNumber}</strong>
                      </Descriptions.Item>
                      <Descriptions.Item label="PIN Cửa / PIN App">
                        <span className="font-mono font-bold text-indigo-600">
                          {scanResult.stay.doorPin} / {scanResult.stay.pinCode}
                        </span>
                      </Descriptions.Item>
                    </>
                  )}
                </Descriptions>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
