import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  Row,
  Col,
  Tag,
  Button,
  Tabs,
  Input,
  Select,
  Space,
  Modal,
  Form,
  InputNumber,
  Descriptions,
  Table,
  Popconfirm,
  Alert,
  Empty,
  Skeleton,
  Tooltip,
  Spin,
} from 'antd';
import {
  KeyRound,
  LogIn,
  LogOut,
  Search,
  RefreshCw,
  Receipt,
  Eye,
  EyeOff,
  Copy,
  Printer,
  QrCode,
  AlertTriangle,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { CredentialHandoffModal, CredentialHandoffData } from '@/components/common/CredentialHandoffModal';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  HOUSEKEEPING_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatVnd,
  formatDate,
  formatDateTime,
} from '@/utils/format';
import { printStayStatement } from '@/utils/printReceipt';

const HK_DOT_CLASS: Record<string, string> = {
  clean: 'bg-emerald-500',
  dirty: 'bg-amber-500',
  dnd: 'bg-violet-500',
  maintenance: 'bg-red-500',
};

const HK_SELECT_OPTIONS = (['clean', 'dirty', 'dnd', 'maintenance'] as const).map((key) => ({
  value: key,
  label: (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={`w-2 h-2 rounded-full shrink-0 ${HK_DOT_CLASS[key]}`} />
      <span>{HOUSEKEEPING_LABELS[key]?.label || key}</span>
    </span>
  ),
}));

export const RoomsPage: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [mapData, setMapData] = useState<any>({ summary: {}, zones: [], rooms: [] });
  const [zoneTab, setZoneTab] = useState('all');
  const [occupancyFilter, setOccupancyFilter] = useState('all');
  const [hkFilter, setHkFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);

  const [revealedPins, setRevealedPins] = useState<Record<number, boolean>>({});
  const [busyRoomId, setBusyRoomId] = useState<number | null>(null);
  const [pendingMaintRoom, setPendingMaintRoom] = useState<any>(null);

  const [checkInRoom, setCheckInRoom] = useState<any>(null);
  const [checkInForm] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<CredentialHandoffData | null>(null);

  const [folioModal, setFolioModal] = useState<any>(null);
  const [checkoutMethod, setCheckoutMethod] = useState<'cash' | 'card' | 'vietqr_sepay'>('cash');
  const [folioQr, setFolioQr] = useState<any>(null);
  const [folioQrLoading, setFolioQrLoading] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listRooms({
        zone_id: zoneTab,
        occupancy: occupancyFilter,
        housekeeping_status: hkFilter,
        q: debouncedQuery.trim() || undefined,
      });
      setMapData(res);
      setHasLoaded(true);
    } catch (e) {
      showToast('error', 'Không thể tải sơ đồ phòng', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [zoneTab, occupancyFilter, hkFilter, debouncedQuery, showToast]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!folioModal || checkoutMethod !== 'vietqr_sepay') {
      setFolioQr(null);
      return;
    }
    const grandDue = Number(folioModal.billing?.grandTotalDue ?? folioModal.stay?.folioBalance ?? 0);
    if (grandDue <= 0) {
      setFolioQr(null);
      return;
    }
    let alive = true;
    setFolioQrLoading(true);
    const roomNo = folioModal.room?.roomNumber || folioModal.room?.displayNameVi || 'PHONG';
    adminApi
      .generateVietQr(grandDue, `HOTELIX CHECKOUT ${roomNo}`)
      .then((res) => {
        if (alive) setFolioQr(res);
      })
      .catch((e) => {
        if (alive) showToast('error', 'Không thể tạo mã VietQR Check-out', (e as Error).message);
      })
      .finally(() => {
        if (alive) setFolioQrLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [folioModal, checkoutMethod, showToast]);

  const handleCheckInSubmit = async (values: any) => {
    if (!checkInRoom) return;
    setSubmitting(true);
    try {
      const res = await adminApi.checkInRoom(checkInRoom.id, values);
      setCheckInRoom(null);
      checkInForm.resetFields();
      loadRooms();
      setHandoff({
        kind: 'pin',
        title: `Check-in Phòng ${res.roomNumber} thành công`,
        subtitle: 'Bàn giao mã PIN 4 số bên dưới cho khách để mở khóa dịch vụ QR trong phòng.',
        credentialLabel: 'MÃ PIN MỞ CỔNG QR PHÒNG',
        credentialValue: String(res.stay?.pinCode || ''),
        roomLabel: `Phòng ${res.roomNumber}`,
        guestOrStaffName: values.guestName,
        note: 'Mã PIN sẽ tự động vô hiệu hóa ngay khi lễ tân hoàn tất Check-out.',
      });
    } catch (e) {
      showToast('error', 'Check-in thất bại', (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const openFolio = async (stayId: number) => {
    try {
      const res = await adminApi.getStayFolio(stayId);
      setCheckoutMethod('cash');
      setFolioQr(null);
      setFolioModal(res);
    } catch (e) {
      showToast('error', 'Không thể tải bảng kê phòng', (e as Error).message);
    }
  };

  const handleCheckOut = async () => {
    if (!folioModal?.stay?.id) return;
    setSubmitting(true);
    try {
      const res = await adminApi.checkOutStay(folioModal.stay.id, checkoutMethod);
      const roomPart = Number(res.settledRoomAmount || 0);
      const svcPart = Number(res.settledServiceAmount || 0);
      const parts: string[] = [];
      if (roomPart > 0) parts.push(`Tiền phòng ${formatVnd(roomPart)}`);
      if (svcPart > 0) parts.push(`Dịch vụ QR ${formatVnd(svcPart)}`);
      const detailText =
        parts.length > 0
          ? `Đã chốt ${parts.join(' + ')} & khóa phiên QR cũ.`
          : 'Đã hoàn tất Check-out & khóa phiên QR cũ.';
      showToast('success', 'Check-out thành công', detailText);
      setFolioModal(null);
      setFolioQr(null);
      loadRooms();
    } catch (e) {
      showToast('error', 'Check-out thất bại', (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenPin = async (stayId: number) => {
    setRegenBusy(true);
    try {
      const res = await adminApi.regeneratePin(stayId);
      loadRooms();
      if (folioModal?.stay?.id === stayId) {
        await openFolio(stayId);
      }
      setHandoff({
        kind: 'pin',
        title: 'Đã cấp mã PIN mới cho phòng',
        subtitle: 'Mã PIN cũ đã bị vô hiệu hóa. Hãy cung cấp mã PIN mới bên dưới cho khách lưu trú.',
        credentialLabel: 'MÃ PIN QR MỚI',
        credentialValue: String(res.pinCode || ''),
        roomLabel: folioModal?.room?.displayNameVi,
        guestOrStaffName: folioModal?.stay?.guestName,
      });
    } catch (e) {
      showToast('error', 'Không thể đổi mã PIN', (e as Error).message);
    } finally {
      setRegenBusy(false);
    }
  };

  const applyHkChange = async (roomId: number, status: string) => {
    setBusyRoomId(roomId);
    try {
      await adminApi.updateRoomStatus(roomId, status);
      showToast('success', 'Đã cập nhật trạng thái phòng');
      loadRooms();
    } catch (e) {
      showToast('error', 'Cập nhật thất bại', (e as Error).message);
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleHkSelect = (room: any, val: string) => {
    if (room.activeStay && val === 'maintenance') {
      setPendingMaintRoom(room);
      return;
    }
    applyHkChange(room.id, val);
  };

  const copyPin = (pin: string) => {
    navigator.clipboard?.writeText(pin);
    showToast('success', 'Đã sao chép mã PIN phòng');
  };

  const resetFilters = () => {
    setZoneTab('all');
    setOccupancyFilter('all');
    setHkFilter('all');
    setSearchQuery('');
  };

  const summary = mapData.summary || {};
  const roomsList = mapData.rooms || [];
  const openFolioRequests = (folioModal?.requests || []).filter((r: any) =>
    ['pending', 'accepted', 'in_progress'].includes(r.status)
  );

  const folioRoomDue = Number(folioModal?.billing?.roomBalanceDue || 0);
  const folioSvcDue = Number(folioModal?.billing?.serviceBalanceDue ?? folioModal?.stay?.folioBalance ?? 0);
  const folioGrandDue = Number(folioModal?.billing?.grandTotalDue ?? folioRoomDue + folioSvcDue);

  const toggleOccupiedCard = () => {
    setOccupancyFilter((p) => (p === 'occupied' ? 'all' : 'occupied'));
    setHkFilter('all');
  };

  const toggleVacantCleanCard = () => {
    const active = occupancyFilter === 'vacant' && hkFilter === 'clean';
    setOccupancyFilter(active ? 'all' : 'vacant');
    setHkFilter(active ? 'all' : 'clean');
  };

  const toggleDirtyDndCard = () => {
    setOccupancyFilter('all');
    setHkFilter((p) => (p === 'dirty_or_dnd' ? 'all' : 'dirty_or_dnd'));
  };

  const toggleMaintenanceCard = () => {
    setOccupancyFilter('all');
    setHkFilter((p) => (p === 'maintenance' ? 'all' : 'maintenance'));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Phòng & Lưu Trú</h1>
        <Button icon={<RefreshCw className="w-3.5 h-3.5" />} loading={loading} onClick={loadRooms}>
          Làm mới
        </Button>
      </div>

      <Row gutter={[12, 12]}>
        <Col xs={12} lg={6}>
          <Card
            size="small"
            role="button"
            tabIndex={0}
            onClick={toggleOccupiedCard}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleOccupiedCard();
              }
            }}
            className={`cursor-pointer transition-colors ${
              occupancyFilter === 'occupied'
                ? 'border-indigo-500 ring-1 ring-indigo-400/40'
                : 'hover:border-indigo-400'
            }`}
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Đang có khách</span>
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.occupiedCount || 0}
              <span className="text-sm font-normal text-slate-400 ml-1">/ {summary.totalRooms || 0}</span>
            </div>
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card
            size="small"
            role="button"
            tabIndex={0}
            onClick={toggleVacantCleanCard}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleVacantCleanCard();
              }
            }}
            className={`cursor-pointer transition-colors ${
              occupancyFilter === 'vacant' && hkFilter === 'clean'
                ? 'border-emerald-500 ring-1 ring-emerald-400/40'
                : 'hover:border-emerald-400'
            }`}
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Trống sẵn sàng</span>
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.vacantCleanCount || 0}
            </div>
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card
            size="small"
            role="button"
            tabIndex={0}
            onClick={toggleDirtyDndCard}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleDirtyDndCard();
              }
            }}
            className={`cursor-pointer transition-colors ${
              hkFilter === 'dirty_or_dnd'
                ? 'border-amber-500 ring-1 ring-amber-400/40'
                : 'hover:border-amber-400'
            }`}
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Cần dọn / DND</span>
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {(summary.dirtyCount || 0) + (summary.dndCount || 0)}
            </div>
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card
            size="small"
            role="button"
            tabIndex={0}
            onClick={toggleMaintenanceCard}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleMaintenanceCard();
              }
            }}
            className={`cursor-pointer transition-colors ${
              hkFilter === 'maintenance'
                ? 'border-red-500 ring-1 ring-red-400/40'
                : 'hover:border-red-400'
            }`}
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Đang bảo trì</span>
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.maintenanceCount || 0}
            </div>
          </Card>
        </Col>
      </Row>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={zoneTab}
          onChange={setZoneTab}
          items={[
            { key: 'all', label: 'Tất cả tầng & khu vực' },
            ...(mapData.zones || []).map((z: any) => ({ key: String(z.id), label: z.nameVi })),
          ]}
          className="mb-3"
        />

        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <Input
            allowClear
            aria-label="Tìm số phòng"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm số phòng…"
            prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
            className="w-full sm:w-52"
          />
          <Select
            aria-label="Lọc tình trạng lưu trú"
            value={occupancyFilter}
            onChange={setOccupancyFilter}
            className="w-40"
            options={[
              { value: 'all', label: 'Tất cả phòng' },
              { value: 'occupied', label: 'Đang có khách' },
              { value: 'vacant', label: 'Phòng trống' },
            ]}
          />
          <Select
            aria-label="Lọc trạng thái buồng phòng"
            value={hkFilter}
            onChange={setHkFilter}
            className="w-44"
            options={[
              { value: 'all', label: 'Mọi trạng thái dọn' },
              { value: 'clean', label: 'Sẵn sàng (Sạch)' },
              { value: 'dirty_or_dnd', label: 'Cần dọn / DND' },
              { value: 'dirty', label: 'Chờ dọn phòng' },
              { value: 'dnd', label: 'Không làm phiền' },
              { value: 'maintenance', label: 'Khóa bảo trì' },
            ]}
          />
        </div>

        {loading && !hasLoaded ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <Card key={idx} size="small">
                <Skeleton active paragraph={{ rows: 3 }} />
              </Card>
            ))}
          </div>
        ) : roomsList.length === 0 ? (
          <Empty description="Không tìm thấy phòng phù hợp bộ lọc">
            <Button onClick={resetFilters}>Xóa bộ lọc</Button>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {roomsList.map((room: any) => {
              const occupied = Boolean(room.activeStay);
              const pinVisible = Boolean(revealedPins[room.id]);

              return (
                <div
                  key={room.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    occupied
                      ? 'border-indigo-300 dark:border-indigo-600/70 bg-indigo-50/35 dark:bg-indigo-950/20'
                      : room.housekeepingStatus === 'maintenance'
                        ? 'border-red-300 dark:border-red-800 bg-red-50/30 dark:bg-red-950/15'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                          {room.displayNameVi}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {room.roomTypeName || 'Khu vực chung'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {room.openRequestsCount > 0 &&
                          (hasPermission('operations') ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/operations?q=${encodeURIComponent(room.roomNumber)}`)}
                              title={`Xem ${room.openRequestsCount} đơn QR đang mở`}
                              className="p-0 border-0 bg-transparent cursor-pointer"
                            >
                              <Tag color="warning" className="m-0 hover:opacity-80">
                                {room.openRequestsCount} đơn
                              </Tag>
                            </button>
                          ) : (
                            <Tag color="warning" className="m-0">
                              {room.openRequestsCount} đơn
                            </Tag>
                          ))}
                        <Tag color={occupied ? 'geekblue' : 'default'} className="m-0">
                          {occupied ? 'Có khách' : 'Trống'}
                        </Tag>
                      </div>
                    </div>

                    {occupied && (
                      <div className="pt-2.5 border-t border-indigo-200/70 dark:border-indigo-800/60 text-xs space-y-1.5">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate flex items-center justify-between gap-1">
                          <span className="truncate">{room.activeStay.guestName}</span>
                          {room.activeStay.checkoutRequestedAt && (
                            <Tag color="orange" className="m-0 text-[10px] shrink-0">
                              Báo trả phòng
                            </Tag>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                            <KeyRound className="w-3 h-3 text-indigo-500" /> App / Cửa
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                              {pinVisible
                                ? `${room.activeStay.pinCode}${room.activeStay.doorPin ? ` · ${room.activeStay.doorPin}` : ''}`
                                : '••••'}
                            </span>
                            <Tooltip title={pinVisible ? 'Ẩn mã PIN' : 'Hiện mã PIN'}>
                              <button
                                type="button"
                                aria-label={
                                  pinVisible
                                    ? `Ẩn mã PIN ${room.displayNameVi}`
                                    : `Hiện mã PIN ${room.displayNameVi}`
                                }
                                onClick={() =>
                                  setRevealedPins((prev) => ({ ...prev, [room.id]: !prev[room.id] }))
                                }
                                className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                              >
                                {pinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </Tooltip>
                            <Tooltip title="Sao chép mã PIN">
                              <button
                                type="button"
                                aria-label={`Sao chép PIN ${room.displayNameVi}`}
                                onClick={() => copyPin(String(room.activeStay.pinCode))}
                                className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </Tooltip>
                          </div>
                        </div>
                        {Number(room.activeStay.roomBalanceDue || 0) > 0 ? (
                          <div className="space-y-0.5 pt-1 border-t border-indigo-200/50 dark:border-indigo-800/40">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-500 dark:text-slate-400">Tiền phòng còn</span>
                              <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                                {formatVnd(room.activeStay.roomBalanceDue)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-500 dark:text-slate-400">Dịch vụ QR</span>
                              <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                                {formatVnd(room.activeStay.serviceBalanceDue ?? room.activeStay.folioBalance)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-0.5">
                              <span className="text-slate-700 dark:text-slate-300 font-medium">Cần thu</span>
                              <span className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
                                {formatVnd(room.activeStay.totalBalanceDue ?? room.activeStay.folioBalance)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Dịch vụ QR</span>
                            <span className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                              {formatVnd(room.activeStay.serviceBalanceDue ?? room.activeStay.folioBalance)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {room.locationType === 'room' && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {occupied ? (
                        <Button
                          type="primary"
                          size="small"
                          block
                          icon={<Receipt className="w-3.5 h-3.5" />}
                          onClick={() => openFolio(room.activeStay.id)}
                        >
                          Thanh toán & Check-out
                        </Button>
                      ) : (
                        <Button
                          type="primary"
                          size="small"
                          block
                          disabled={room.housekeepingStatus === 'maintenance'}
                          icon={<LogIn className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setCheckInRoom(room);
                            checkInForm.setFieldsValue({ guestCount: 2, nights: 2 });
                          }}
                        >
                          Check-in phòng
                        </Button>
                      )}

                      <Select
                        size="small"
                        aria-label={`Trạng thái buồng phòng ${room.displayNameVi}`}
                        loading={busyRoomId === room.id}
                        disabled={busyRoomId === room.id}
                        value={room.housekeepingStatus}
                        onChange={(val) => handleHkSelect(room, val)}
                        className="w-full"
                        options={HK_SELECT_OPTIONS}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(pendingMaintRoom)}
        onCancel={() => setPendingMaintRoom(null)}
        title={`Khóa bảo trì ${pendingMaintRoom?.displayNameVi || ''}?`}
        okText="Xác nhận khóa"
        cancelText="Hủy"
        okButtonProps={{ danger: true, loading: busyRoomId === pendingMaintRoom?.id }}
        onOk={async () => {
          if (!pendingMaintRoom) return;
          await applyHkChange(pendingMaintRoom.id, 'maintenance');
          setPendingMaintRoom(null);
        }}
      >
        <p className="text-xs text-slate-600 dark:text-slate-300 m-0">
          Phòng này đang có khách lưu trú (<strong>{pendingMaintRoom?.activeStay?.guestName}</strong>). Bạn chắc chắn
          muốn đánh dấu <strong>Khóa bảo trì</strong>?
        </p>
      </Modal>

      <Modal
        open={Boolean(checkInRoom)}
        onCancel={() => setCheckInRoom(null)}
        title={`Check-in ${checkInRoom?.displayNameVi || ''}`}
        footer={
          <Space>
            <Button onClick={() => setCheckInRoom(null)}>Hủy</Button>
            <Button type="primary" loading={submitting} onClick={() => checkInForm.submit()}>
              Xác nhận Check-in
            </Button>
          </Space>
        }
      >
        {checkInRoom && checkInRoom.housekeepingStatus !== 'clean' && (
          <Alert
            className="mb-3"
            type="warning"
            showIcon
            title={`Phòng đang ở trạng thái "${HOUSEKEEPING_LABELS[checkInRoom.housekeepingStatus]?.label || checkInRoom.housekeepingStatus}"`}
            description="Đảm bảo buồng phòng đã hoàn tất vệ sinh trước khi bàn giao phòng."
          />
        )}
        <Form form={checkInForm} layout="vertical" onFinish={handleCheckInSubmit}>
          <Form.Item
            name="guestName"
            label="Họ tên khách lưu trú"
            rules={[{ required: true, message: 'Nhập tên khách' }]}
          >
            <Input placeholder="VD: Nguyễn Văn An" />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="guestPhone" label="Số điện thoại">
                <Input type="tel" placeholder="090..." />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="guestCount" label="Số khách">
                <InputNumber min={1} max={6} className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="nights" label="Số đêm">
                <InputNumber min={1} max={30} className="w-full" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="pinCode"
            label="Mã PIN 4 số (để trống để tự sinh)"
            rules={[
              {
                pattern: /^(\d{4})?$/,
                message: 'Mã PIN phải gồm đúng 4 chữ số hoặc để trống.',
              },
            ]}
          >
            <Input maxLength={4} inputMode="numeric" placeholder="VD: 4829" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(folioModal)}
        onCancel={() => {
          setFolioModal(null);
          setFolioQr(null);
        }}
        title={`Bảng kê & Check-out — ${folioModal?.room?.displayNameVi || ''}`}
        width={740}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              icon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => folioModal && printStayStatement(folioModal)}
            >
              In bảng kê
            </Button>
            <Space>
              <Button
                onClick={() => {
                  setFolioModal(null);
                  setFolioQr(null);
                }}
              >
                Đóng
              </Button>
              <Popconfirm
                title="Xác nhận quyết toán & Check-out phòng?"
                description={
                  folioGrandDue > 0
                    ? `Ghi nhận ${formatVnd(folioGrandDue)} vào Sổ quỹ, khóa phiên QR cũ và chuyển phòng sang Chờ dọn.`
                    : 'Khóa phiên QR của khách cũ và chuyển phòng sang Chờ dọn.'
                }
                okText="Chốt & Check-out"
                cancelText="Hủy"
                onConfirm={handleCheckOut}
              >
                <Button type="primary" danger icon={<LogOut className="w-3.5 h-3.5" />} loading={submitting}>
                  Chốt công nợ & Check-out
                </Button>
              </Popconfirm>
            </Space>
          </div>
        }
      >
        {folioModal && (
          <div className="space-y-4">
            {openFolioRequests.length > 0 && (
              <Alert
                type="warning"
                showIcon
                icon={<AlertTriangle className="w-4 h-4" />}
                title={`Phòng còn ${openFolioRequests.length} yêu cầu QR chưa hoàn tất`}
                description="Kiểm tra hoặc hoàn tất các đơn dịch vụ đang mở trước khi trả phòng."
              />
            )}

            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Khách lưu trú">{folioModal.stay.guestName}</Descriptions.Item>
              <Descriptions.Item label="Mã PIN QR">
                <Space wrap>
                  <strong className="font-mono text-indigo-600 dark:text-indigo-400">{folioModal.stay.pinCode}</strong>
                  <Tooltip title="Sao chép mã PIN">
                    <Button
                      size="small"
                      aria-label="Sao chép mã PIN"
                      icon={<Copy className="w-3 h-3" />}
                      onClick={() => copyPin(String(folioModal.stay.pinCode))}
                    />
                  </Tooltip>
                  <Popconfirm
                    title="Đổi mã PIN mới?"
                    description="Mã PIN cũ sẽ ngừng hoạt động ngay lập tức."
                    okText="Đổi PIN"
                    cancelText="Hủy"
                    onConfirm={() => handleRegenPin(folioModal.stay.id)}
                  >
                    <Button size="small" loading={regenBusy}>
                      Đổi PIN
                    </Button>
                  </Popconfirm>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Check-in">{formatDateTime(folioModal.stay.checkInAt)}</Descriptions.Item>
              <Descriptions.Item label="Dự kiến trả">
                {formatDateTime(folioModal.stay.expectedCheckOutAt)}
              </Descriptions.Item>
            </Descriptions>

            <div className="rounded-lg border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/35 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Mục A — Tiền thuê phòng
                </div>
                {folioModal.reservation ? (
                  <Space size={6} wrap>
                    <Tag color="geekblue" className="m-0 font-mono">
                      {folioModal.reservation.bookingCode}
                    </Tag>
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      {formatDate(folioModal.reservation.checkInDate)} → {formatDate(folioModal.reservation.checkOutDate)}{' '}
                      ({folioModal.reservation.nights} đêm)
                    </span>
                  </Space>
                ) : (
                  <Tag className="m-0">Khách vãng lai</Tag>
                )}
              </div>

              {folioModal.billing?.hasReservation ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Tổng tiền phòng</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                        {formatVnd(folioModal.billing.roomTotal)}
                      </div>
                    </div>
                    <div className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Tiền cọc đã trả</div>
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                        {formatVnd(folioModal.billing.roomDepositPaid)}
                      </div>
                    </div>
                    <div className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Đã thu thêm</div>
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                        {formatVnd(folioModal.billing.roomExtraPaid)}
                      </div>
                    </div>
                    <div className="rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2">
                      <div className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Cần thu thêm</div>
                      <div className="font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                        {formatVnd(folioRoomDue)}
                      </div>
                    </div>
                  </div>
                  {Array.isArray(folioModal.roomPayments) && folioModal.roomPayments.length > 0 && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1 pt-1">
                      {folioModal.roomPayments.map((rp: any) => (
                        <div key={rp.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Đã nhận <strong className="font-mono">{rp.paymentCode}</strong> ·{' '}
                            {PAYMENT_METHOD_LABELS[rp.paymentMethod]?.label || rp.paymentMethod} (
                            {formatDateTime(rp.paidAt)})
                          </span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            +{formatVnd(rp.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Khách vãng lai — không gắn đơn đặt phòng trực tuyến (tiền phòng trên hệ thống:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">0đ</strong>).
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  Mục B — Dịch vụ nội khu QR
                </div>
                <div className="text-xs tabular-nums text-slate-600 dark:text-slate-400">
                  Tổng:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatVnd(folioModal.billing?.serviceTotal ?? folioModal.stay.folioTotal)}
                  </strong>{' '}
                  · Đã thu:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {formatVnd(folioModal.billing?.servicePaid ?? folioModal.stay.folioPaid)}
                  </strong>{' '}
                  · Cần thu:{' '}
                  <strong className="text-amber-600 dark:text-amber-400">{formatVnd(folioSvcDue)}</strong>
                </div>
              </div>

              <Table
                size="small"
                pagination={false}
                rowKey="id"
                dataSource={folioModal.requests || []}
                locale={{ emptyText: <Empty description="Không có dịch vụ nội khu phát sinh" /> }}
                columns={[
                  {
                    title: 'Mã đơn',
                    dataIndex: 'requestCode',
                    key: 'requestCode',
                    width: 112,
                    render: (v: string) => <span className="font-mono text-xs">{v}</span>,
                  },
                  {
                    title: 'Chi tiết dịch vụ',
                    key: 'items',
                    render: (_: any, r: any) => (
                      <span className="text-xs leading-snug">
                        {(r.items || []).map((i: any) => `${i.quantity}× ${i.serviceNameVi}`).join(', ')}
                      </span>
                    ),
                  },
                  {
                    title: 'Thanh toán',
                    dataIndex: 'paymentStatus',
                    key: 'paymentStatus',
                    width: 118,
                    render: (st: string) => {
                      const meta = PAYMENT_STATUS_LABELS[st] || { label: st, color: 'default' };
                      return (
                        <Tag color={meta.color} className="m-0">
                          {meta.label}
                        </Tag>
                      );
                    },
                  },
                  {
                    title: 'Số tiền',
                    dataIndex: 'totalAmount',
                    key: 'totalAmount',
                    align: 'right',
                    width: 104,
                    render: (v: number) => <span className="tabular-nums font-medium">{formatVnd(v)}</span>,
                  },
                ]}
              />
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Space wrap>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Kênh thu tiền:</span>
                  <Select
                    aria-label="Chọn kênh thu tiền khi Check-out"
                    value={checkoutMethod}
                    onChange={setCheckoutMethod}
                    className="w-52"
                    options={[
                      { value: 'cash', label: 'Tiền mặt (Tại két)' },
                      { value: 'vietqr_sepay', label: 'Chuyển khoản (VietQR)' },
                      { value: 'card', label: 'Quẹt thẻ (Máy POS)' },
                    ]}
                  />
                </Space>
                <div className="text-right tabular-nums">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Tổng cần thu lúc Check-out
                  </div>
                  <div className="text-xl font-bold text-red-600 dark:text-red-400">{formatVnd(folioGrandDue)}</div>
                </div>
              </div>

              {checkoutMethod === 'vietqr_sepay' && folioGrandDue > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
                  {folioQrLoading ? (
                    <div className="py-6 flex items-center gap-2 text-xs text-slate-500">
                      <Spin size="small" /> Đang tạo mã VietQR quyết toán…
                    </div>
                  ) : folioQr?.qrUrl ? (
                    <>
                      <div className="p-2 rounded-xl bg-white border border-slate-200 shrink-0">
                        <img
                          src={folioQr.qrUrl}
                          alt="Mã VietQR quyết toán Check-out"
                          className="w-40 h-40 object-contain block"
                        />
                      </div>
                      <div className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                        <div className="font-semibold flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                          <QrCode className="w-4 h-4" />
                          <span>Đưa mã VietQR cho khách quét thanh toán gộp</span>
                        </div>
                        <div>
                          Ngân hàng: <strong>{folioQr.bankCode}</strong> · STK:{' '}
                          <span className="font-mono font-semibold">{folioQr.accountNo}</span>
                        </div>
                        <div>
                          Chủ TK: <strong>{folioQr.accountName}</strong>
                        </div>
                        <div>
                          Số tiền: <strong className="text-red-500 tabular-nums">{formatVnd(folioGrandDue)}</strong>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Sau khi nhận tiền, bấm <strong>Chốt công nợ & Check-out</strong> ở góc dưới bên phải.
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <CredentialHandoffModal data={handoff} onClose={() => setHandoff(null)} />
    </div>
  );
};
