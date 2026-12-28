import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Card,
  Col,
  Row,
  Table,
  Tag,
  Button,
  Alert,
  Progress,
  Empty,
  Popconfirm,
  Tooltip,
  Segmented,
  Select,
  DatePicker,
} from 'antd';
import {
  Star,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi } from '@/services/adminApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { DEPARTMENT_LABELS, formatVnd, formatDateTime, formatDate } from '@/utils/format';

type PeriodType = 'day' | '7d' | 'month' | 'year';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function currentMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function currentYearIso(): string {
  return String(new Date().getFullYear());
}

function defaultRefFor(period: PeriodType): string {
  if (period === 'month') return currentMonthIso();
  if (period === 'year') return currentYearIso();
  return todayIso();
}

function shiftRef(period: PeriodType, ref: string, delta: number): string {
  if (period === 'year') {
    const y = Number(ref) || new Date().getFullYear();
    return String(y + delta);
  }
  if (period === 'month') {
    const [yStr, mStr] = ref.split('-');
    const d = new Date(Number(yStr) || new Date().getFullYear(), (Number(mStr) || 1) - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  const d = new Date(`${ref}T00:00:00`);
  if (Number.isNaN(d.getTime())) return todayIso();
  d.setDate(d.getDate() + (period === '7d' ? delta * 7 : delta));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const initialPeriod = (['day', '7d', 'month', 'year'].includes(searchParams.get('period') || '')
    ? searchParams.get('period')
    : 'month') as PeriodType;
  const initialRef = searchParams.get('ref') || defaultRefFor(initialPeriod);

  const [period, setPeriod] = useState<PeriodType>(initialPeriod);
  const [refValue, setRefValue] = useState<string>(initialRef);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  const updatePeriodParams = useCallback(
    (nextPeriod: PeriodType, nextRef: string) => {
      setPeriod(nextPeriod);
      setRefValue(nextRef);
      const next = new URLSearchParams(searchParams);
      next.set('period', nextPeriod);
      next.set('ref', nextRef);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await adminApi.dashboard({ period, ref: refValue });
      setData(res);
    } catch (e) {
      const msg = (e as Error).message;
      setLoadError(msg);
      showToast('error', 'Lỗi tải tổng quan', msg);
    } finally {
      setLoading(false);
    }
  }, [period, refValue, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResolveAlert = async (reviewId: number) => {
    setResolvingId(reviewId);
    try {
      await adminApi.resolveReview(reviewId);
      showToast('success', 'Đã đánh dấu xử lý phản hồi');
      load();
    } catch (e) {
      showToast('error', 'Không thể xử lý', (e as Error).message);
    } finally {
      setResolvingId(null);
    }
  };

  const monthOptions = useMemo(() => {
    const yearNum = Number(refValue.slice(0, 4)) || new Date().getFullYear();
    const opts: Array<{ value: string; label: string }> = [];
    for (let m = 12; m >= 1; m--) {
      const mPad = String(m).padStart(2, '0');
      opts.push({ value: `${yearNum}-${mPad}`, label: `Tháng ${mPad}/${yearNum}` });
    }
    return opts;
  }, [refValue]);

  const yearOptions = useMemo(() => {
    const curY = new Date().getFullYear();
    return [curY, curY - 1, curY - 2].map((y) => ({ value: String(y), label: `Năm ${y}` }));
  }, []);

  const periodMeta = data?.period || {};
  const kpi = data?.kpi || {};
  const roomFinance = data?.roomFinance || {};
  const serviceFinance = data?.serviceFinance || {};
  const cashflow = data?.cashflow || {};
  const series: any[] = data?.revenueSeries || [];
  const rawMax = Math.max(0, ...series.map((s) => Math.max(Number(s.roomRevenue || 0), Number(s.serviceRevenue || 0))));
  const maxSeriesVal = rawMax > 0 ? rawMax : 1;
  const totalReviews = Number(kpi.totalReviews || 0);
  const vacantRooms = Math.max(0, Number(kpi.totalRooms || 20) - Number(kpi.occupiedRooms || 0));
  const openRequestsTotal = Number(kpi.pendingRequests || 0) + Number(kpi.inProgressRequests || 0);
  const roomPaid = Number(roomFinance.periodCollected ?? roomFinance.monthCollected ?? 0);
  const roomDeposit = Number(roomFinance.periodDepositCollected ?? 0);
  const roomDue = Number(roomFinance.balanceDue || 0);
  const roomGrandTotal = roomPaid + roomDue;

  const svcPaid = Number(serviceFinance.periodPaid ?? serviceFinance.monthPaid ?? 0);
  const svcDue = Number(serviceFinance.periodFolio ?? serviceFinance.unpaidFolio ?? 0);
  const svcGrandTotal = svcPaid + svcDue;

  const goIfAllowed = (feature: string, path: string) => {
    if (hasPermission(feature)) {
      navigate(path);
    }
  };

  const canOps = hasPermission('operations');
  const canRooms = hasPermission('rooms');
  const canFinance = hasPermission('finance');
  const userRoles = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role || ''];
  const canResolveAlert = userRoles.some((r) => ['super_admin', 'hotel_owner', 'manager'].includes(r));

  const buildFinancePath = (tab: 'room' | 'service') => {
    const qs = new URLSearchParams();
    qs.set('tab', tab);
    if (periodMeta.dateFrom && periodMeta.dateTo) {
      qs.set('from', periodMeta.dateFrom);
      qs.set('to', periodMeta.dateTo);
    }
    return `/finance?${qs.toString()}`;
  };

  const clickableCardProps = (allowed: boolean, path: string, label: string) =>
    allowed
      ? {
          role: 'button' as const,
          tabIndex: 0,
          'aria-label': label,
          onClick: () => navigate(path),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate(path);
            }
          },
          className:
            'h-full cursor-pointer transition-colors hover:border-indigo-400 dark:hover:border-indigo-500',
        }
      : { className: 'h-full' };

  const chartGridClass =
    series.length === 12
      ? 'grid-cols-12 gap-1 sm:gap-2'
      : series.length === 6
        ? 'grid-cols-6 gap-2 sm:gap-3'
        : series.length === 5
          ? 'grid-cols-5 gap-2 sm:gap-4'
          : series.length === 4
            ? 'grid-cols-4 gap-3 sm:gap-5'
            : 'grid-cols-7 gap-2 sm:gap-3';

  const barWidthClass =
    series.length === 12 ? 'w-2 sm:w-3' : series.length <= 5 ? 'w-5 sm:w-7' : 'w-3.5 sm:w-5';

  const periodShort = periodMeta.shortLabel || (period === 'month' ? `Tháng ${refValue.slice(5, 7)}` : refValue);
  const cardBadge =
    period === 'month'
      ? `T${refValue.slice(5, 7)}/${refValue.slice(2, 4)}`
      : period === 'year'
        ? refValue.slice(0, 4)
        : period === '7d'
          ? '7 ngày'
          : periodShort;

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Tổng Quan</h1>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={period}
            onChange={(val) => {
              const nextP = val as PeriodType;
              updatePeriodParams(nextP, defaultRefFor(nextP));
            }}
            options={[
              { value: 'day', label: 'Ngày' },
              { value: '7d', label: '7 ngày' },
              { value: 'month', label: 'Tháng' },
              { value: 'year', label: 'Năm' },
            ]}
          />

          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <Tooltip title="Kỳ trước">
              <Button
                type="text"
                size="small"
                aria-label="Kỳ trước"
                icon={<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => updatePeriodParams(period, shiftRef(period, refValue, -1))}
              />
            </Tooltip>

            {period === 'day' && (
              <DatePicker
                key={refValue}
                size="small"
                variant="borderless"
                allowClear={false}
                format="DD/MM/YYYY"
                aria-label="Chọn ngày xem tổng quan"
                placeholder={formatDate(refValue)}
                className="w-32"
                onChange={(_, str) => {
                  const s = String(str || '');
                  const parts = s.split('/');
                  if (parts.length === 3) {
                    updatePeriodParams('day', `${parts[2]}-${parts[1]}-${parts[0]}`);
                  }
                }}
              />
            )}

            {period === '7d' && (
              <span className="px-2 text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                {periodMeta.dateFrom && periodMeta.dateTo
                  ? `${formatDate(periodMeta.dateFrom).slice(0, 5)} – ${formatDate(periodMeta.dateTo)}`
                  : formatDate(refValue)}
              </span>
            )}

            {period === 'month' && (
              <Select
                size="small"
                variant="borderless"
                aria-label="Chọn tháng xem tổng quan"
                value={refValue}
                onChange={(val) => updatePeriodParams('month', val)}
                className="w-36"
                options={monthOptions}
              />
            )}

            {period === 'year' && (
              <Select
                size="small"
                variant="borderless"
                aria-label="Chọn năm xem tổng quan"
                value={refValue}
                onChange={(val) => updatePeriodParams('year', val)}
                className="w-28"
                options={yearOptions}
              />
            )}

            <Tooltip title="Kỳ sau">
              <Button
                type="text"
                size="small"
                aria-label="Kỳ sau"
                icon={<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => updatePeriodParams(period, shiftRef(period, refValue, 1))}
              />
            </Tooltip>
          </div>

          <Button icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />} loading={loading} onClick={load}>
            Làm mới
          </Button>
        </div>
      </div>

      {loadError && (
        <Alert
          type="error"
          showIcon
          title="Không thể tải dữ liệu tổng quan"
          description={loadError}
          action={
            <Button size="small" type="primary" onClick={load}>
              Thử lại
            </Button>
          }
        />
      )}

      <Row gutter={[14, 14]}>
        <Col xs={24} sm={12} lg={canFinance ? 6 : 8}>
          <Card
            {...clickableCardProps(canRooms, '/rooms', 'Xem Phòng & Lưu trú')}
            styles={{ body: { padding: '16px 18px', height: '100%' } }}
            loading={loading}
          >
            <div className="flex flex-col justify-between h-full gap-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                    <span className="truncate">Công suất phòng</span>
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                    Hiện tại
                  </span>
                </div>

                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {kpi.occupiedRooms || 0} / {kpi.totalRooms || 20}
                  </span>
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    ({kpi.occupancyRate || 0}%)
                  </span>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Phòng trống</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {vacantRooms} phòng
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Đặt phòng chờ duyệt</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {kpi.pendingReservations || 0} đơn
                  </span>
                </div>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={canFinance ? 6 : 8}>
          <Card
            {...clickableCardProps(canOps, '/operations?status=active', 'Xem Điều phối yêu cầu QR đang mở')}
            styles={{ body: { padding: '16px 18px', height: '100%' } }}
            loading={loading}
          >
            <div className="flex flex-col justify-between h-full gap-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span className="truncate">Yêu cầu QR đang mở</span>
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                    Hiện tại
                  </span>
                </div>

                <div className="flex items-center gap-2 tabular-nums">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {openRequestsTotal}
                  </span>
                  {kpi.overdueSlaCount > 0 ? (
                    <Tag color="error" className="m-0">
                      {kpi.overdueSlaCount} trễ SLA
                    </Tag>
                  ) : (
                    <Tag color="success" className="m-0">
                      Đúng SLA
                    </Tag>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Chờ tiếp nhận</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {kpi.pendingRequests || 0} đơn
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Đang xử lý</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {kpi.inProgressRequests || 0} đơn
                  </span>
                </div>
              </div>
            </div>
          </Card>
        </Col>

        {canFinance ? (
          <>
            <Col xs={24} sm={12} lg={6}>
              <Card
                {...clickableCardProps(canFinance, buildFinancePath('room'), 'Xem chi tiết Tiền thuê phòng tại Tài chính')}
                styles={{ body: { padding: '16px 18px', height: '100%' } }}
                loading={loading}
              >
                <div className="flex flex-col justify-between h-full gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        <span className="truncate">Tiền thuê phòng</span>
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 whitespace-nowrap shrink-0">
                        {cardBadge}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1.5 tabular-nums flex-wrap">
                      <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                        {formatVnd(roomGrandTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        Đã thu <span className="text-[11px] text-slate-400">(Cọc {formatVnd(roomDeposit)})</span>
                      </span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {formatVnd(roomPaid)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Chưa thu</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                        {formatVnd(roomDue)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            <Col xs={24} sm={12} lg={6}>
              <Card
                {...clickableCardProps(canFinance, buildFinancePath('service'), 'Xem chi tiết Tiền dịch vụ QR tại Tài chính')}
                styles={{ body: { padding: '16px 18px', height: '100%' } }}
                loading={loading}
              >
                <div className="flex flex-col justify-between h-full gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="truncate">Tiền dịch vụ QR</span>
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                        {cardBadge}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1.5 tabular-nums flex-wrap">
                      <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                        {formatVnd(svcGrandTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Đã thu</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {formatVnd(svcPaid)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Chưa thu</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                        {formatVnd(svcDue)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </>
        ) : (
          <Col xs={24} sm={24} lg={8}>
            <Card className="h-full" styles={{ body: { padding: '16px 18px', height: '100%' } }} loading={loading}>
              <div className="flex flex-col justify-between h-full gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                      <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                      <span className="truncate">Đánh giá dịch vụ</span>
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      {cardBadge}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {totalReviews > 0 ? `${kpi.avgRating} / 5` : 'Chưa có'}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">({totalReviews} lượt)</span>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  {kpi.unresolvedLowRatingAlerts > 0
                    ? `${kpi.unresolvedLowRatingAlerts} phản hồi ≤ 3 sao cần lưu ý`
                    : 'Chất lượng phục vụ ổn định'}
                </div>
              </div>
            </Card>
          </Col>
        )}
      </Row>

      <Row gutter={[14, 14]}>
        {canFinance && (
          <Col xs={24} lg={14}>
            <Card
              title={periodMeta.chartTitle || 'So sánh doanh thu theo kỳ'}
              extra={
                <Button type="link" size="small" className="p-0 h-auto text-xs" onClick={() => navigate('/finance')}>
                  Xem sổ quỹ
                </Button>
              }
              loading={loading}
            >
              <div className="flex gap-3 items-stretch h-56 pt-2">
                <div className="flex flex-col justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums pb-7 text-right shrink-0 w-16">
                  <span>{rawMax > 0 ? formatVnd(rawMax) : '—'}</span>
                  <span>{rawMax > 0 ? formatVnd(Math.round(rawMax / 2)) : ''}</span>
                  <span>0đ</span>
                </div>
                <div
                  className={`flex-1 grid ${chartGridClass} items-end border-l border-b border-slate-200 dark:border-slate-700 pl-2 pb-1`}
                >
                  {series.map((point) => {
                    const roomVal = Number(point.roomRevenue || 0);
                    const svcVal = Number(point.serviceRevenue || 0);
                    const roomPct = roomVal > 0 ? Math.max(4, Math.round((roomVal / maxSeriesVal) * 100)) : 0;
                    const svcPct = svcVal > 0 ? Math.max(4, Math.round((svcVal / maxSeriesVal) * 100)) : 0;
                    return (
                      <Tooltip
                        key={point.date}
                        title={
                          <div className="text-xs space-y-0.5 tabular-nums">
                            <div className="font-semibold">{point.rangeLabel || point.label}</div>
                            <div>Tiền thuê phòng: {formatVnd(roomVal)}</div>
                            <div>Tiền dịch vụ QR: {formatVnd(svcVal)}</div>
                            <div className="pt-0.5 border-t border-white/15 font-semibold">
                              Tổng: {formatVnd(roomVal + svcVal)}
                            </div>
                          </div>
                        }
                      >
                        <div
                          tabIndex={0}
                          aria-label={`${point.rangeLabel || point.label}: Phòng ${formatVnd(roomVal)}, Dịch vụ ${formatVnd(svcVal)}`}
                          className="flex flex-col items-center h-full justify-end gap-1 group outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
                        >
                          <div className="w-full flex items-end justify-center gap-1 flex-1">
                            <div
                              style={{ height: `${roomPct}%` }}
                              className={`${barWidthClass} rounded-t bg-indigo-500 group-hover:bg-indigo-400 transition-colors ${
                                roomVal === 0 ? 'min-h-[2px] opacity-25' : ''
                              }`}
                            />
                            <div
                              style={{ height: `${svcPct}%` }}
                              className={`${barWidthClass} rounded-t bg-emerald-500 group-hover:bg-emerald-400 transition-colors ${
                                svcVal === 0 ? 'min-h-[2px] opacity-25' : ''
                              }`}
                            />
                          </div>
                          <div className="text-center leading-tight">
                            <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                              {point.label}
                            </div>
                            {point.subLabel && (
                              <div className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums hidden sm:block">
                                {point.subLabel}
                              </div>
                            )}
                          </div>
                        </div>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> Tiền thuê phòng
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Tiền dịch vụ QR
                  </span>
                </div>
                <div className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  Thực thu: Tiền mặt{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{formatVnd(cashflow.periodCash || 0)}</strong> · CK{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{formatVnd(cashflow.periodVietqr || 0)}</strong> · Thẻ{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{formatVnd(cashflow.periodCard || 0)}</strong>
                </div>
              </div>
            </Card>
          </Col>
        )}

        <Col xs={24} lg={canFinance ? 10 : 24}>
          <Card
            title="Tải công việc theo bộ phận"
            extra={
              canOps ? (
                <Button type="link" size="small" className="p-0 h-auto text-xs" onClick={() => navigate('/operations')}>
                  Xem điều phối
                </Button>
              ) : null
            }
            loading={loading}
          >
            <div className="space-y-2">
              {(data?.departmentBreakdown || [])
                .filter((d: any) => d.departmentCode !== 'spa' || d.totalCount > 0)
                .map((d: any) => {
                  const meta = DEPARTMENT_LABELS[d.departmentCode] || { label: d.departmentCode, color: 'default' };
                  const doneCount = Math.max(0, (d.totalCount || 0) - (d.openCount || 0));
                  const pct = d.totalCount > 0 ? Math.round((doneCount / d.totalCount) * 100) : 100;
                  const inner = (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <Tag color={meta.color} className="m-0">
                            {meta.label}
                          </Tag>
                          {d.openCount > 0 ? (
                            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                              Còn {d.openCount} mở
                            </span>
                          ) : d.totalCount > 0 ? (
                            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              Hoàn tất
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-slate-400">Chưa có đơn</span>
                          )}
                        </div>
                        {canFinance && (
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
                            {d.revenue > 0 ? formatVnd(d.revenue) : '0đ'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Progress
                          percent={pct}
                          size="small"
                          showInfo={false}
                          status={pct === 100 ? 'success' : 'normal'}
                          className="flex-1 m-0"
                        />
                        <span className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                          {doneCount}/{d.totalCount} ({pct}%)
                        </span>
                      </div>
                    </>
                  );

                  return canOps ? (
                    <button
                      key={d.departmentCode}
                      type="button"
                      onClick={() => goIfAllowed('operations', `/operations?department=${d.departmentCode}`)}
                      className="w-full text-left rounded-lg px-2.5 py-2 -mx-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-1.5 cursor-pointer bg-transparent border-0"
                    >
                      {inner}
                    </button>
                  ) : (
                    <div key={d.departmentCode} className="px-0 py-2 space-y-1.5">
                      {inner}
                    </div>
                  );
                })}
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[14, 14]}>
        <Col xs={24} lg={12}>
          <Card title="Top dịch vụ đặt nhiều" loading={loading}>
            <Table
              size="small"
              pagination={false}
              rowKey="name"
              scroll={{ x: 'max-content' }}
              dataSource={data?.topServices || []}
              locale={{ emptyText: <Empty description={`Chưa có dịch vụ phát sinh trong ${periodShort}`} /> }}
              columns={[
                { title: 'Dịch vụ', dataIndex: 'name', key: 'name' },
                { title: 'SL', dataIndex: 'quantity', key: 'quantity', align: 'right', width: 70 },
                {
                  title: 'Doanh thu',
                  dataIndex: 'revenue',
                  key: 'revenue',
                  align: 'right',
                  render: (v: number) => <span className="font-semibold tabular-nums">{formatVnd(v)}</span>,
                },
              ]}
            />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title={
              <span className="inline-flex items-center gap-2">
                <span>Đánh giá thấp (≤ 3 sao)</span>
                {kpi.unresolvedLowRatingAlerts > 0 && (
                  <Tag color="warning" className="m-0 tabular-nums">
                    {kpi.unresolvedLowRatingAlerts} cần xử lý
                  </Tag>
                )}
              </span>
            }
            extra={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" aria-hidden="true" />
                {totalReviews > 0 ? `${kpi.avgRating} / 5 (${totalReviews} lượt)` : 'Chưa có'}
              </span>
            }
            loading={loading}
          >
            {(data?.lowRatingAlerts || []).length === 0 ? (
              <Empty description="Không có cảnh báo đánh giá thấp" />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.lowRatingAlerts.map((al: any) => (
                  <div
                    key={al.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="text-xs space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Tag color="error" className="m-0">
                          {al.rating} ★
                        </Tag>
                        <strong className="text-slate-900 dark:text-slate-100">Phòng {al.roomNumber}</strong>
                        <span className="text-slate-500 dark:text-slate-400 font-mono">{al.requestCode}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 m-0">{al.comment || 'Không có nhận xét'}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 m-0 tabular-nums">
                        {formatDateTime(al.createdAt)}
                      </p>
                    </div>
                    {canResolveAlert && (
                      <Popconfirm
                        title="Đóng cảnh báo phản hồi này?"
                        okText="Đã xử lý"
                        cancelText="Hủy"
                        onConfirm={() => handleResolveAlert(al.id)}
                      >
                        <Button
                          size="small"
                          type="primary"
                          loading={resolvingId === al.id}
                          className="shrink-0"
                        >
                          Đã xử lý
                        </Button>
                      </Popconfirm>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};
