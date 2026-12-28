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
  Drawer,
  Skeleton,
  Form,
  Row,
  Col,
  DatePicker,
  Tabs,
  Segmented,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Plus, Search, QrCode, Download, Copy, Printer, ExternalLink } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useTableSettings, TableCustomizer } from '@/components/common/TableSettings';
import { VndInputNumber } from '@/components/common/VndInputNumber';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { printPaymentReceipt } from '@/utils/printReceipt';
import {
  DEPARTMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_CATEGORY_LABELS,
  PAYMENT_STATUS_LABELS,
  REFERENCE_TYPE_LABELS,
  formatVnd,
  formatDate,
  formatDateTime,
  buildPagination,
  exportRowsToCsv,
} from '@/utils/format';

interface LookupOption {
  value: number;
  label: string;
  suggestedAmount?: number;
  suggestedNote?: string;
}

type QuickPreset = 'all' | 'today' | '7d' | 'month' | 'custom';

const PERMANENT_KEYS = ['paymentCode', 'amount'];

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rangeForPreset(preset: Exclude<QuickPreset, 'custom'>): [string, string] | null {
  if (preset === 'all') return null;
  const now = new Date();
  if (preset === 'today') {
    const t = isoDate(now);
    return [t, t];
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return [isoDate(start), isoDate(now)];
  }
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return [isoDate(first), isoDate(last)];
}

function detectPreset(range: [string, string] | null): QuickPreset {
  if (!range) return 'all';
  for (const p of ['today', '7d', 'month'] as const) {
    const expected = rangeForPreset(p);
    if (expected && expected[0] === range[0] && expected[1] === range[1]) {
      return p;
    }
  }
  return 'custom';
}

export const FinancePage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (['all', 'room', 'service'].includes(searchParams.get('tab') || '')
    ? searchParams.get('tab')
    : 'all') as 'all' | 'room' | 'service';
  const initialFrom = searchParams.get('from');
  const initialTo = searchParams.get('to');

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sourceTab, setSourceTab] = useState<'all' | 'room' | 'service'>(initialTab);
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateRange, setDateRange] = useState<[string, string] | null>(
    initialFrom && initialTo ? [initialFrom, initialTo] : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);

  const [payModal, setPayModal] = useState(false);
  const [payForm] = Form.useForm();
  const selectedRefType = Form.useWatch('referenceType', payForm) || 'reservation';
  const [refOptions, setRefOptions] = useState<LookupOption[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [qrOpen, setQrOpen] = useState(false);
  const [qrForm] = Form.useForm();
  const [qrResult, setQrResult] = useState<any>(null);
  const [qrLoading, setQrLoading] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any>(null);

  const openDetail = useCallback(
    async (paymentId: number) => {
      setDetailOpen(true);
      setDetailLoading(true);
      setDetailData(null);
      try {
        const res = await adminApi.getPaymentDetail(paymentId);
        setDetailData(res);
      } catch (e) {
        showToast('error', 'Không thể tải chi tiết giao dịch', (e as Error).message);
        setDetailOpen(false);
      } finally {
        setDetailLoading(false);
      }
    },
    [showToast]
  );

  const closeDetail = useCallback(() => {
    setDetailOpen(false);
    if (searchParams.has('paymentId')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('paymentId');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const nextTab = (['all', 'room', 'service'].includes(searchParams.get('tab') || '')
      ? searchParams.get('tab')
      : 'all') as 'all' | 'room' | 'service';
    setSourceTab(nextTab);
    const f = searchParams.get('from');
    const t = searchParams.get('to');
    if (f && t) {
      setDateRange([f, t]);
    }
    const pid = Number(searchParams.get('paymentId') || 0);
    if (pid > 0) {
      openDetail(pid);
    }
  }, [searchParams, openDetail]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listPayments({
        source_group: sourceTab,
        payment_method: methodFilter,
        date_from: dateRange?.[0],
        date_to: dateRange?.[1],
        q: debouncedQuery.trim() || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setSummary(res.summary || {});
      setTotal(res.total || 0);
    } catch (e) {
      showToast('error', 'Không thể tải lịch sử giao dịch', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [sourceTab, methodFilter, dateRange, debouncedQuery, page, pageSize, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!payModal) return;
    let alive = true;
    setLoadingRefs(true);
    const fetchLookups = async () => {
      try {
        if (selectedRefType === 'reservation') {
          const res = await adminApi.listReservations({ page: 1, page_size: 50 });
          const opts: LookupOption[] = (res?.items || [])
            .filter((r: any) => r.status !== 'cancelled' && Number(r.balanceDue ?? r.totalAmount) > 0)
            .map((r: any) => {
              const isUnpaidDeposit = r.paymentStatus === 'unpaid' && Number(r.depositAmount || 0) > 0;
              const suggested = isUnpaidDeposit ? Number(r.depositAmount) : Number(r.balanceDue ?? r.totalAmount);
              const phaseLabel = isUnpaidDeposit ? `Tiền cọc: ${formatVnd(suggested)}` : `Cần thu thêm: ${formatVnd(suggested)}`;
              return {
                value: Number(r.id),
                label: `${r.bookingCode} — ${r.guestName} (${phaseLabel})`,
                suggestedAmount: suggested || undefined,
                suggestedNote: isUnpaidDeposit
                  ? `${r.bookingCode} - Thu tiền cọc thuê phòng`
                  : `${r.bookingCode} - Thu thêm tiền phòng`,
              };
            });
          if (alive) setRefOptions(opts);
        } else if (selectedRefType === 'room_stay') {
          const res = await adminApi.listRooms({ occupancy: 'occupied' });
          const opts: LookupOption[] = (res?.rooms || [])
            .filter((rm: any) => rm.activeStay?.id)
            .map((rm: any) => {
              const svcDue = Number(rm.activeStay.serviceBalanceDue ?? rm.activeStay.folioBalance ?? 0);
              return {
                value: Number(rm.activeStay.id),
                label: `${rm.displayNameVi} — ${rm.activeStay.guestName} (Chưa thu: ${formatVnd(svcDue)})`,
                suggestedAmount: svcDue || undefined,
                suggestedNote: `Quyết toán dịch vụ QR ${rm.displayNameVi} - ${rm.activeStay.guestName}`,
              };
            });
          if (alive) setRefOptions(opts);
        } else {
          const res = await adminApi.listRequests({ page: 1, page_size: 50 });
          const opts: LookupOption[] = (res?.items || [])
            .filter((req: any) => Number(req.totalAmount || 0) > 0 && req.status !== 'cancelled' && req.paymentStatus !== 'paid')
            .map((req: any) => ({
              value: Number(req.id),
              label: `${req.requestCode} · Phòng ${req.roomNumber} (${formatVnd(req.totalAmount)})`,
              suggestedAmount: Number(req.totalAmount || 0) || undefined,
              suggestedNote: `Thu dịch vụ QR ${req.requestCode} - Phòng ${req.roomNumber}`,
            }));
          if (alive) setRefOptions(opts);
        }
      } catch (e) {
        if (alive) showToast('error', 'Không thể nạp danh sách đối tượng thu', (e as Error).message);
      } finally {
        if (alive) setLoadingRefs(false);
      }
    };
    fetchLookups();
    return () => {
      alive = false;
    };
  }, [payModal, selectedRefType, showToast]);

  const applyDateRange = useCallback(
    (nextRange: [string, string] | null) => {
      setDateRange(nextRange);
      setPage(1);
      const nextParams = new URLSearchParams(searchParams);
      if (nextRange) {
        nextParams.set('from', nextRange[0]);
        nextParams.set('to', nextRange[1]);
      } else {
        nextParams.delete('from');
        nextParams.delete('to');
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const toggleMethodFilter = (method: string) => {
    setMethodFilter((prev) => (prev === method ? 'all' : method));
    setPage(1);
  };

  const handleRecordPayment = async (values: any) => {
    setSaving(true);
    try {
      await adminApi.createPayment(values);
      showToast('success', 'Đã ghi nhận phiếu thu thành công');
      setPayModal(false);
      payForm.resetFields();
      load();
    } catch (e) {
      showToast('error', 'Ghi nhận thanh toán thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleGenVietQr = async (values: { amount: number; description: string }) => {
    setQrLoading(true);
    try {
      const res = await adminApi.generateVietQr(Number(values.amount || 0), values.description.trim());
      setQrResult(res);
    } catch (e) {
      showToast('error', 'Không thể tạo mã VietQR', (e as Error).message);
    } finally {
      setQrLoading(false);
    }
  };

  const handleExportCsv = async () => {
    if (total === 0) {
      showToast('warning', 'Không có giao dịch để xuất CSV');
      return;
    }
    setExporting(true);
    try {
      const allRows: any[] = [];
      let p = 1;
      const chunk = 100;
      while (p <= 20) {
        const res = await adminApi.listPayments({
          source_group: sourceTab,
          payment_method: methodFilter,
          date_from: dateRange?.[0],
          date_to: dateRange?.[1],
          q: debouncedQuery.trim() || undefined,
          page: p,
          page_size: chunk,
        });
        const batch = res.items || [];
        allRows.push(...batch);
        if (allRows.length >= Number(res.total || 0) || batch.length < chunk) break;
        p++;
      }
      const headers = ['Mã giao dịch', 'Nguồn doanh thu', 'Loại thu', 'Tham chiếu', 'Nội dung', 'Kênh thanh toán', 'Số tiền (VNĐ)', 'Thời gian', 'Người đối soát'];
      const rows = allRows.map((r) => [
        r.paymentCode,
        r.sourceGroup === 'room' ? 'Tiền thuê phòng' : 'Tiền dịch vụ QR',
        r.categoryLabel || REFERENCE_TYPE_LABELS[r.referenceType] || r.referenceType,
        r.referenceLabel || `#${r.referenceId}`,
        r.transactionContent || '',
        PAYMENT_METHOD_LABELS[r.paymentMethod]?.label || r.paymentMethod,
        r.amount,
        formatDateTime(r.paidAt || r.createdAt),
        r.providerTxId ? `SePay tự động (${r.providerTxId})` : r.actorName || 'Hệ thống',
      ]);
      const stamp = new Date().toISOString().slice(0, 10);
      exportRowsToCsv(`hotelix-finance-${stamp}.csv`, headers, rows);
      showToast('success', `Đã xuất đầy đủ ${allRows.length} giao dịch ra file CSV`);
    } catch (e) {
      showToast('error', 'Xuất CSV thất bại', (e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const rawColumns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Mã giao dịch',
        dataIndex: 'paymentCode',
        key: 'paymentCode',
        width: 175,
        render: (v: string, r: any) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openDetail(r.id);
            }}
            className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline bg-transparent border-0 p-0 cursor-pointer text-left break-all"
          >
            {v}
          </button>
        ),
      },
      {
        title: 'Loại thu',
        dataIndex: 'categoryCode',
        key: 'categoryCode',
        width: 132,
        render: (code: string, r: any) => {
          const meta = PAYMENT_CATEGORY_LABELS[code] || {
            label: r.categoryLabel || REFERENCE_TYPE_LABELS[r.referenceType] || r.referenceType,
            color: 'default',
          };
          return (
            <Tag color={meta.color} className="m-0">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        title: 'Nội dung & Tham chiếu',
        dataIndex: 'transactionContent',
        key: 'transactionContent',
        render: (content: string, r: any) => (
          <div className="text-xs min-w-0">
            <div className="font-medium text-slate-800 dark:text-slate-100 line-clamp-1">
              {content || 'Thu tiền tại quầy'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {r.referenceLabel || `${REFERENCE_TYPE_LABELS[r.referenceType] || r.referenceType} #${r.referenceId}`}
            </div>
          </div>
        ),
      },
      {
        title: 'Kênh TT',
        dataIndex: 'paymentMethod',
        key: 'paymentMethod',
        width: 118,
        render: (m: string) => (
          <Tag color={PAYMENT_METHOD_LABELS[m]?.color} className="m-0">
            {PAYMENT_METHOD_LABELS[m]?.label || m}
          </Tag>
        ),
      },
      {
        title: 'Số tiền',
        dataIndex: 'amount',
        key: 'amount',
        align: 'right',
        width: 116,
        render: (v: number) => (
          <strong className="text-xs tabular-nums text-emerald-600 dark:text-emerald-400">{formatVnd(v)}</strong>
        ),
      },
      {
        title: 'Thời gian',
        dataIndex: 'paidAt',
        key: 'paidAt',
        width: 132,
        render: (d: string, r: any) => (
          <span className="text-xs tabular-nums">{formatDateTime(d || r.createdAt)}</span>
        ),
      },
      {
        title: 'Đối soát',
        dataIndex: 'actorName',
        key: 'actorName',
        width: 112,
        render: (name: string, r: any) => (
          <div className="text-xs truncate">
            {r.providerTxId ? (
              <Tag color="cyan" className="m-0">
                SePay
              </Tag>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">{name || 'Hệ thống'}</span>
            )}
          </div>
        ),
      },
    ],
    [openDetail]
  );

  const { size, setSize, columns, columnMetas, toggleColumn, resetColumns } = useTableSettings({
    tableKey: 'finance_payments_v3',
    columns: rawColumns,
    permanentKeys: PERMANENT_KEYS,
  });

  const activePreset = detectPreset(dateRange);
  const totalCollected = Number(summary.totalCollected || 0);
  const cashTotal = Number(summary.cashTotal || 0);
  const vietqrTotal = Number(summary.vietqrTotal || 0);
  const cardTotal = Number(summary.cardTotal || 0);

  const channelCards = [
    {
      key: 'all',
      label: 'Tổng thực thu',
      value: totalCollected,
      activeClass: 'border-indigo-500 ring-1 ring-indigo-400/40',
      hoverClass: 'hover:border-indigo-400',
      dotClass: 'bg-indigo-500',
    },
    {
      key: 'cash',
      label: 'Tiền mặt',
      value: cashTotal,
      activeClass: 'border-emerald-500 ring-1 ring-emerald-400/40',
      hoverClass: 'hover:border-emerald-400',
      dotClass: 'bg-emerald-500',
    },
    {
      key: 'vietqr_sepay',
      label: 'Chuyển khoản (VietQR)',
      value: vietqrTotal,
      activeClass: 'border-blue-500 ring-1 ring-blue-400/40',
      hoverClass: 'hover:border-blue-400',
      dotClass: 'bg-blue-500',
    },
    {
      key: 'card',
      label: 'Quẹt thẻ (POS)',
      value: cardTotal,
      activeClass: 'border-purple-500 ring-1 ring-purple-400/40',
      hoverClass: 'hover:border-purple-400',
      dotClass: 'bg-purple-500',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Tài Chính & Sổ Quỹ</h1>
        <Space wrap>
          <Button icon={<Download className="w-4 h-4" aria-hidden="true" />} loading={exporting} onClick={handleExportCsv}>
            Xuất CSV
          </Button>
          <Button
            icon={<QrCode className="w-4 h-4" />}
            onClick={() => {
              setQrResult(null);
              qrForm.setFieldsValue({ amount: 500000, description: 'HOTELIX THANH TOAN' });
              setQrOpen(true);
            }}
          >
            Tạo VietQR
          </Button>
          <Button
            type="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => {
              payForm.resetFields();
              payForm.setFieldsValue({ referenceType: 'reservation', paymentMethod: 'cash' });
              setPayModal(true);
            }}
          >
            Ghi nhận thu tiền
          </Button>
        </Space>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={activePreset === 'custom' ? '' : activePreset}
            onChange={(val) => {
              const p = val as Exclude<QuickPreset, 'custom'>;
              applyDateRange(rangeForPreset(p));
            }}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'today', label: 'Hôm nay' },
              { value: '7d', label: '7 ngày' },
              { value: 'month', label: 'Tháng này' },
            ]}
          />
          <DatePicker.RangePicker
            key={dateRange ? dateRange.join('_') : 'all'}
            size="middle"
            aria-label="Chọn khoảng ngày"
            format="DD/MM/YYYY"
            placeholder={
              dateRange ? [formatDate(dateRange[0]), formatDate(dateRange[1])] : ['Từ ngày', 'Đến ngày']
            }
            onChange={(_, dateStrings) => {
              if (dateStrings[0] && dateStrings[1]) {
                const toIso = (s: string) => {
                  const [d, m, y] = s.split('/');
                  return `${y}-${m}-${d}`;
                };
                applyDateRange([toIso(dateStrings[0]), toIso(dateStrings[1])]);
              } else {
                applyDateRange(null);
              }
            }}
          />
        </div>
      </div>

      <Row gutter={[14, 14]}>
        {channelCards.map((c) => {
          const isActive = methodFilter === c.key;
          return (
            <Col xs={12} lg={6} key={c.key}>
              <Card
                role="button"
                tabIndex={0}
                onClick={() => (c.key === 'all' ? (setMethodFilter('all'), setPage(1)) : toggleMethodFilter(c.key))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (c.key === 'all') {
                      setMethodFilter('all');
                      setPage(1);
                    } else {
                      toggleMethodFilter(c.key);
                    }
                  }
                }}
                styles={{ body: { padding: '14px 16px' } }}
                className={`h-full cursor-pointer transition-colors ${isActive ? c.activeClass : c.hoverClass}`}
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${c.dotClass}`} />
                  <span className="truncate">{c.label}</span>
                </div>
                <div className="mt-2 text-xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                  {formatVnd(c.value)}
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>

      <Row gutter={[14, 14]}>
        <Col xs={24} lg={12}>
          <Card className="h-full" styles={{ body: { padding: '14px 18px' } }}>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2.5">
              Tiền thuê phòng
            </div>
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">
                  Đã thu{' '}
                  <span className="text-slate-400 dark:text-slate-500">
                    (Cọc {formatVnd(summary.roomDepositCollected || 0)} · Thu thêm{' '}
                    {formatVnd(summary.roomExtraCollected || 0)})
                  </span>
                </span>
                <strong className="text-sm text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                  {formatVnd(summary.roomCollectedTotal || 0)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Chưa thu (hiện tại)</span>
                <strong className="text-sm text-amber-600 dark:text-amber-400 whitespace-nowrap">
                  {formatVnd(summary.roomBalanceDue || 0)}
                </strong>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card className="h-full" styles={{ body: { padding: '14px 18px' } }}>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2.5">
              Tiền dịch vụ QR
            </div>
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">Đã thu</span>
                <strong className="text-sm text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                  {formatVnd(summary.servicePaidTotal || 0)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Chưa thu (hiện tại)</span>
                <strong className="text-sm text-amber-600 dark:text-amber-400 whitespace-nowrap">
                  {formatVnd(summary.serviceUnpaidTotal || 0)}
                </strong>
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={sourceTab}
          onChange={(key) => {
            const nextTab = key as 'all' | 'room' | 'service';
            setSourceTab(nextTab);
            setPage(1);
            const nextParams = new URLSearchParams(searchParams);
            if (nextTab === 'all') nextParams.delete('tab');
            else nextParams.set('tab', nextTab);
            setSearchParams(nextParams, { replace: true });
          }}
          items={[
            { key: 'all', label: 'Tất cả giao dịch' },
            { key: 'room', label: 'Tiền thuê phòng' },
            { key: 'service', label: 'Tiền dịch vụ QR' },
          ]}
          className="mb-3"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Space wrap className="w-full sm:w-auto">
            <Input
              allowClear
              aria-label="Tìm mã giao dịch hoặc nội dung"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã giao dịch, nội dung…"
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
              className="w-full sm:w-64"
            />
            {methodFilter !== 'all' && (
              <Tag
                closable
                color={PAYMENT_METHOD_LABELS[methodFilter]?.color || 'blue'}
                className="m-0 py-0.5 text-xs"
                onClose={() => {
                  setMethodFilter('all');
                  setPage(1);
                }}
              >
                {PAYMENT_METHOD_LABELS[methodFilter]?.label || methodFilter}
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
          scroll={{ x: 960 }}
          onRow={(record) => ({
            onClick: () => openDetail(record.id),
            className: 'cursor-pointer',
          })}
          pagination={buildPagination(page, pageSize, total, (p, ps) => {
            setPage(p);
            setPageSize(ps);
          })}
        />
      </Card>

      <Modal
        open={payModal}
        onCancel={() => setPayModal(false)}
        title="Ghi nhận phiếu thu thủ công"
        footer={
          <Space>
            <Button onClick={() => setPayModal(false)}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => payForm.submit()}>
              Lưu giao dịch
            </Button>
          </Space>
        }
      >
        <Form
          form={payForm}
          layout="vertical"
          onFinish={handleRecordPayment}
          initialValues={{ referenceType: 'reservation', paymentMethod: 'cash' }}
        >
          <Form.Item name="referenceType" label="Nguồn doanh thu" rules={[{ required: true }]}>
            <Select
              onChange={() => {
                payForm.setFieldsValue({ referenceId: undefined, amount: undefined, note: undefined });
              }}
              options={[
                { value: 'reservation', label: 'Tiền thuê phòng (Cọc / Thu thêm)' },
                { value: 'room_stay', label: 'Quyết toán dịch vụ QR theo phòng' },
                { value: 'service_request', label: 'Thu lẻ đơn dịch vụ QR' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="referenceId"
            label="Chọn phòng / mã đơn cần thu"
            rules={[{ required: true, message: 'Vui lòng chọn phòng hoặc đơn hàng' }]}
          >
            <Select
              showSearch
              loading={loadingRefs}
              optionFilterProp="label"
              placeholder="Gõ số phòng, mã đặt phòng hoặc tên khách..."
              options={refOptions}
              onChange={(val) => {
                const picked = refOptions.find((o) => o.value === val);
                if (picked) {
                  payForm.setFieldsValue({
                    amount: picked.suggestedAmount || payForm.getFieldValue('amount'),
                    note: picked.suggestedNote || payForm.getFieldValue('note'),
                  });
                }
              }}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="amount"
                label="Số tiền thu (VNĐ)"
                rules={[{ required: true, message: 'Nhập số tiền thu' }]}
              >
                <VndInputNumber min={1000} step={10000} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="paymentMethod" label="Kênh thanh toán" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'cash', label: 'Tiền mặt (Tại két)' },
                    { value: 'vietqr_sepay', label: 'Chuyển khoản (VietQR)' },
                    { value: 'card', label: 'Quẹt thẻ (POS)' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="note" label="Ghi chú giao dịch">
            <Input placeholder="VD: HTX26122501 - Thu thêm tiền phòng 305" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={qrOpen}
        onCancel={() => setQrOpen(false)}
        title="Tạo mã VietQR thu tiền tại quầy"
        footer={<Button onClick={() => setQrOpen(false)}>Đóng</Button>}
      >
        <div className="space-y-4">
          <Form
            form={qrForm}
            layout="vertical"
            initialValues={{ amount: 500000, description: 'HOTELIX THANH TOAN' }}
            onFinish={handleGenVietQr}
          >
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="amount"
                  label="Số tiền cần thu (VNĐ)"
                  rules={[{ required: true, message: 'Nhập số tiền' }]}
                >
                  <VndInputNumber min={1000} step={10000} placeholder="VD: 500.000" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="description"
                  label="Nội dung chuyển khoản"
                  rules={[{ required: true, message: 'Nhập nội dung chuyển khoản' }]}
                >
                  <Input placeholder="VD: HOTELIX PHONG 305" />
                </Form.Item>
              </Col>
            </Row>
            <Button type="primary" htmlType="submit" block loading={qrLoading} icon={<QrCode className="w-4 h-4" />}>
              Tạo / Cập nhật mã VietQR
            </Button>
          </Form>

          {qrResult?.qrUrl && (
            <div className="text-center space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="inline-block p-2.5 rounded-xl border border-slate-200 bg-white">
                <img src={qrResult.qrUrl} alt="Mã VietQR thu tiền" className="w-56 h-56 object-contain block" />
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div>
                  <strong>{qrResult.bankCode}</strong> · STK:{' '}
                  <span className="font-mono font-semibold">{qrResult.accountNo}</span> · {qrResult.accountName}
                </div>
                <Space wrap>
                  <Button
                    size="small"
                    icon={<Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => {
                      navigator.clipboard?.writeText(String(qrResult.accountNo || ''));
                      showToast('success', 'Đã sao chép số tài khoản');
                    }}
                  >
                    Copy STK
                  </Button>
                  <Button
                    size="small"
                    href={qrResult.qrUrl}
                    target="_blank"
                    rel="noreferrer"
                    download="Hotelix-VietQR.png"
                    icon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Tải ảnh QR
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => {
                      const vals = qrForm.getFieldsValue();
                      setQrOpen(false);
                      payForm.resetFields();
                      payForm.setFieldsValue({
                        referenceType: 'reservation',
                        paymentMethod: 'vietqr_sepay',
                        amount: Number(vals.amount || 0) || undefined,
                        note: String(vals.description || '').trim() || undefined,
                      });
                      setPayModal(true);
                    }}
                  >
                    Ghi nhận đã thu
                  </Button>
                </Space>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Drawer
        open={detailOpen}
        onClose={closeDetail}
        width={540}
        title={detailData?.payment ? `Phiếu thu ${detailData.payment.paymentCode}` : 'Chi tiết giao dịch'}
        footer={
          detailData?.payment && (
            <div className="flex items-center justify-between gap-2">
              <Button
                icon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => {
                  const t = detailData.payment.referenceType;
                  setDetailOpen(false);
                  if (t === 'reservation') {
                    const code = detailData.reservation?.bookingCode;
                    navigate(code ? `/reservations?q=${encodeURIComponent(code)}` : '/reservations');
                  } else if (t === 'service_request') {
                    const code = detailData.serviceRequest?.requestCode;
                    navigate(code ? `/operations?q=${encodeURIComponent(code)}` : '/operations');
                  } else {
                    navigate('/rooms');
                  }
                }}
              >
                {detailData.payment.referenceType === 'reservation'
                  ? 'Mở Đặt phòng'
                  : detailData.payment.referenceType === 'service_request'
                    ? 'Mở Điều phối QR'
                    : 'Mở Phòng & Lưu trú'}
              </Button>
              <Space>
                <Button onClick={closeDetail}>Đóng</Button>
                <Button
                  type="primary"
                  icon={<Printer className="w-4 h-4" aria-hidden="true" />}
                  onClick={() => printPaymentReceipt(detailData)}
                >
                  In phiếu thu
                </Button>
              </Space>
            </div>
          )
        }
      >
        {detailLoading ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : detailData?.payment ? (
          <div className="space-y-5 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Số tiền thực thu</div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {formatVnd(detailData.payment.amount)}
                  </div>
                </div>
                <Space size={4} wrap className="justify-end">
                  <Tag color={PAYMENT_CATEGORY_LABELS[detailData.payment.categoryCode]?.color || 'default'} className="m-0">
                    {detailData.payment.categoryLabel}
                  </Tag>
                  <Tag color={PAYMENT_METHOD_LABELS[detailData.payment.paymentMethod]?.color || 'default'} className="m-0">
                    {PAYMENT_METHOD_LABELS[detailData.payment.paymentMethod]?.label || detailData.payment.paymentMethod}
                  </Tag>
                </Space>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700 grid grid-cols-2 gap-y-2 gap-x-4">
                <div>
                  <div className="text-slate-400">Mã phiếu thu</div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 mt-0.5">
                    <span>{detailData.payment.paymentCode}</span>
                    <button
                      type="button"
                      aria-label="Sao chép mã phiếu thu"
                      onClick={() => {
                        navigator.clipboard?.writeText(String(detailData.payment.paymentCode || ''));
                        showToast('success', 'Đã sao chép mã giao dịch');
                      }}
                      className="text-slate-400 hover:text-indigo-500 bg-transparent border-0 p-0 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Thời gian thu</div>
                  <div className="font-medium text-slate-800 dark:text-slate-100 tabular-nums mt-0.5">
                    {formatDateTime(detailData.payment.paidAt || detailData.payment.createdAt)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Đối soát</div>
                  <div className="font-medium text-slate-800 dark:text-slate-100 mt-0.5">
                    {detailData.payment.providerTxId ? (
                      <span className="font-mono">SePay · {detailData.payment.providerTxId}</span>
                    ) : (
                      detailData.payment.actorName || 'Hệ thống'
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Trạng thái</div>
                  <div className="mt-0.5">
                    <Tag color={PAYMENT_STATUS_LABELS[detailData.payment.paymentStatus]?.color || 'default'} className="m-0">
                      {PAYMENT_STATUS_LABELS[detailData.payment.paymentStatus]?.label || detailData.payment.paymentStatus}
                    </Tag>
                  </div>
                </div>
                {detailData.payment.transactionContent && (
                  <div className="col-span-2">
                    <div className="text-slate-400">Nội dung</div>
                    <div className="font-medium text-slate-800 dark:text-slate-100 mt-0.5">
                      {detailData.payment.transactionContent}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {detailData.reservation && (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Thông tin đặt phòng
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Mã đặt phòng</span>
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {detailData.reservation.bookingCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Khách hàng</span>
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {detailData.reservation.guestName}
                      {detailData.reservation.guestPhone ? ` · ${detailData.reservation.guestPhone}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Hạng phòng</span>
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {detailData.reservation.roomTypeName}
                      {detailData.reservation.roomNumber ? ` · Phòng ${detailData.reservation.roomNumber}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Lưu trú</span>
                    <span className="tabular-nums text-slate-800 dark:text-slate-100">
                      {formatDate(detailData.reservation.checkInDate)} – {formatDate(detailData.reservation.checkOutDate)} (
                      {detailData.reservation.nights} đêm)
                    </span>
                  </div>
                  <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tổng tiền phòng</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {formatVnd(detailData.reservation.totalAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Đã thu lũy kế</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatVnd(detailData.reservation.paidTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Còn lại</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {formatVnd(detailData.reservation.balanceDue)}
                      </span>
                    </div>
                  </div>
                </div>

                {Array.isArray(detailData.reservation.relatedPayments) &&
                  detailData.reservation.relatedPayments.length > 1 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Các đợt thu của đơn này ({detailData.reservation.relatedPayments.length})
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                        {detailData.reservation.relatedPayments.map((rp: any) => {
                          const isCurrent = rp.id === detailData.payment.id;
                          return (
                            <button
                              key={rp.id}
                              type="button"
                              onClick={() => !isCurrent && openDetail(rp.id)}
                              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left border-0 bg-transparent ${
                                isCurrent
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30 cursor-default'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-mono font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                  <span>{rp.paymentCode}</span>
                                  {isCurrent && (
                                    <Tag color="geekblue" className="m-0 text-[10px] leading-tight">
                                      Đang xem
                                    </Tag>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {rp.categoryLabel} · {formatDateTime(rp.paidAt)}
                                </div>
                              </div>
                              <strong className="tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                                {formatVnd(rp.amount)}
                              </strong>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {detailData.serviceRequest && (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Chi tiết đơn dịch vụ QR
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Mã yêu cầu</span>
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {detailData.serviceRequest.requestCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Phòng / Khách</span>
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {detailData.serviceRequest.roomNumber ? `Phòng ${detailData.serviceRequest.roomNumber}` : '—'}
                      {detailData.serviceRequest.guestName ? ` · ${detailData.serviceRequest.guestName}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Bộ phận</span>
                    <Tag color={DEPARTMENT_LABELS[detailData.serviceRequest.departmentCode]?.color || 'default'} className="m-0">
                      {DEPARTMENT_LABELS[detailData.serviceRequest.departmentCode]?.label ||
                        detailData.serviceRequest.departmentCode}
                    </Tag>
                  </div>
                </div>

                {Array.isArray(detailData.serviceRequest.items) && detailData.serviceRequest.items.length > 0 && (
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="id"
                    dataSource={detailData.serviceRequest.items}
                    columns={[
                      {
                        title: 'Dịch vụ / Món',
                        dataIndex: 'name',
                        render: (v: string, it: any) => (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-100">{v}</div>
                            {it.optionName && <div className="text-[11px] text-slate-400">{it.optionName}</div>}
                          </div>
                        ),
                      },
                      { title: 'SL', dataIndex: 'quantity', width: 52, align: 'center' },
                      {
                        title: 'Thành tiền',
                        dataIndex: 'lineTotal',
                        width: 112,
                        align: 'right',
                        render: (v: number) => <span className="tabular-nums font-medium">{formatVnd(v)}</span>,
                      },
                    ]}
                  />
                )}
              </div>
            )}

            {detailData.roomStay && (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Quyết toán dịch vụ phòng
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Phòng</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {detailData.roomStay.roomDisplayName || `Phòng ${detailData.roomStay.roomNumber}`}
                      {detailData.roomStay.bookingCode ? ` · ${detailData.roomStay.bookingCode}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Khách lưu trú</span>
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {detailData.roomStay.guestName}
                      {detailData.roomStay.guestPhone ? ` · ${detailData.roomStay.guestPhone}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Thời gian ở</span>
                    <span className="tabular-nums text-slate-800 dark:text-slate-100">
                      {formatDateTime(detailData.roomStay.checkInAt)} →{' '}
                      {formatDateTime(detailData.roomStay.checkOutAt || detailData.roomStay.expectedCheckOutAt)}
                    </span>
                  </div>
                </div>

                {Array.isArray(detailData.roomStay.items) && detailData.roomStay.items.length > 0 && (
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="id"
                    dataSource={detailData.roomStay.items}
                    columns={[
                      {
                        title: 'Dịch vụ đã dùng',
                        dataIndex: 'name',
                        render: (v: string, it: any) => (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-100">{v}</div>
                            <div className="text-[11px] text-slate-400">
                              {it.requestCode}
                              {it.optionName ? ` · ${it.optionName}` : ''}
                            </div>
                          </div>
                        ),
                      },
                      { title: 'SL', dataIndex: 'quantity', width: 52, align: 'center' },
                      {
                        title: 'Thành tiền',
                        dataIndex: 'lineTotal',
                        width: 112,
                        align: 'right',
                        render: (v: number) => <span className="tabular-nums font-medium">{formatVnd(v)}</span>,
                      },
                    ]}
                  />
                )}
              </div>
            )}
          </div>
        ) : null}
      </Drawer>
    </div>
  );
};
