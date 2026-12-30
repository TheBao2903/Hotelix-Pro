import React, { useEffect, useState, useCallback } from 'react';
import { Card, Button, Input, Select, Space, Tag, Popconfirm, QRCode, Empty, Skeleton, Tooltip, Modal, Form } from 'antd';
import { Printer, RefreshCw, ExternalLink, Copy, Search, RotateCw, Plus } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { printQrStandeeCard } from '@/utils/printReceipt';

function resolveClientQrUrl(qrPath: string, fallbackUrl: string): string {
  if (typeof window === 'undefined') return fallbackUrl;
  const pathname = window.location.pathname;
  if (pathname.includes('/admin')) {
    const base = pathname.split('/admin')[0];
    return `${window.location.origin}${base}/client/#${qrPath}`;
  }
  return fallbackUrl;
}

export const QrStudioPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [data, setData] = useState<any>({ hotel: {}, zones: [], items: [] });
  const [cachedZones, setCachedZones] = useState<{ id: number; name: string }[]>([]);
  const [zoneFilter, setZoneFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);
  const [rotatingId, setRotatingId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listQr({
        zone_id: zoneFilter,
        q: debouncedQuery.trim() || undefined,
      });
      setData(res);
      setHasLoaded(true);
      if (Array.isArray(res.zones) && res.zones.length > 0) {
        setCachedZones(res.zones);
      } else if (zoneFilter === 'all' && Array.isArray(res.items)) {
        const derived = Array.from(
          new Map(res.items.map((it: any) => [it.zoneId, { id: it.zoneId, name: it.zoneName }])).values()
        ) as { id: number; name: string }[];
        if (derived.length > 0) setCachedZones(derived);
      }
    } catch (e) {
      showToast('error', 'Không thể tải danh sách QR', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [zoneFilter, debouncedQuery, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRotate = async (item: any) => {
    setRotatingId(item.id);
    try {
      if (item.entityType === 'restaurant_table' && item.tableId) {
        await adminApi.rotateTableQr(item.tableId);
      } else {
        await adminApi.rotateQr(item.id, true);
      }
      showToast('success', 'Đã cấp mã QR mới và vô hiệu mã cũ');
      load();
    } catch (e) {
      showToast('error', 'Đổi mã QR thất bại', (e as Error).message);
    } finally {
      setRotatingId(null);
    }
  };

  const copyLink = (url: string) => {
    navigator.clipboard?.writeText(url);
    showToast('success', 'Đã sao chép đường dẫn QR');
  };

  const handlePrintSingle = (item: any) => {
    const svgEl = document.querySelector(`[data-qr-room="${item.id}"] svg`);
    if (!svgEl) {
      showToast('error', 'Không tìm thấy mã QR để in');
      return;
    }
    printQrStandeeCard({
      hotelName: data.hotel?.name || 'HOTELIX ĐÀ LẠT',
      roomLabel: item.displayNameVi,
      subLabel: item.roomTypeName,
      qrSvgHtml: svgEl.outerHTML,
      wifiSsid: data.hotel?.wifiSsid,
      wifiPassword: data.hotel?.wifiPassword,
    });
  };

  const handleCreateLocation = async () => {
    try {
      const values = await form.validateFields();
      setCreating(true);
      await adminApi.createQrLocation(values);
      showToast('success', 'Đã tạo điểm QR mới thành công');
      setCreateOpen(false);
      form.resetFields();
      load();
    } catch (e: any) {
      if (e?.errorFields) return;
      showToast('error', 'Tạo điểm QR thất bại', (e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const zones = cachedZones.length > 0 ? cachedZones : data.zones || [];
  const items = data.items || [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">QR Studio</h1>
        <Space wrap>
          <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={() => setCreateOpen(true)}>
            Thêm QR Bàn / Khu vực
          </Button>
          <Button icon={<RefreshCw className="w-3.5 h-3.5" />} loading={loading} onClick={load}>
            Làm mới
          </Button>
          <Button type="primary" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
            In hàng loạt
          </Button>
        </Space>
      </div>

      <Card className="no-print" styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap className="w-full">
          <Input
            allowClear
            aria-label="Tìm số phòng"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm số phòng…"
            prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
            className="w-full sm:w-56"
          />
          <Select
            aria-label="Lọc theo tầng hoặc khu vực"
            value={zoneFilter}
            onChange={setZoneFilter}
            className="w-48"
            options={[
              { value: 'all', label: 'Tất cả tầng/khu vực' },
              ...zones.map((z: any) => ({ value: String(z.id), label: z.name })),
            ]}
          />
        </Space>
      </Card>

      {loading && !hasLoaded ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Card key={idx}>
              <Skeleton active paragraph={{ rows: 5 }} />
            </Card>
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <Empty description="Không tìm thấy mã QR phù hợp bộ lọc">
            <Button
              onClick={() => {
                setZoneFilter('all');
                setSearchQuery('');
              }}
            >
              Xóa bộ lọc
            </Button>
          </Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((item: any) => {
            const liveUrl = resolveClientQrUrl(item.qrPath, item.qrUrl);
            const subtitle =
              item.locationType === 'restaurant_table'
                ? 'Quét gọi món & Thanh toán VietQR tại bàn'
                : item.roomNumber === 'LOBBY'
                  ? 'Quét đặt phòng trống & Tự Check-in 1 chạm'
                  : 'Gọi món · Tiện ích · Dọn phòng';
            return (
              <div
                key={item.entityKey || item.id}
                className="print-card rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between break-inside-avoid"
              >
                <div className="bg-[#1B3B32] text-white px-5 py-4 text-center">
                  <p className="text-[10px] tracking-[0.2em] uppercase text-[#DFC078] font-semibold m-0">
                    {data.hotel?.name || 'HOTELIX ĐÀ LẠT'}
                  </p>
                  <p className="text-lg font-bold mt-1 m-0">{item.displayNameVi}</p>
                  <p className="text-[11px] text-white/80 m-0">{item.roomTypeName}</p>
                </div>

                <div className="p-5 flex flex-col items-center gap-3 text-center">
                  <div
                    data-qr-room={item.id}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white"
                  >
                    <QRCode value={liveUrl} type="svg" size={156} bordered={false} bgColor="#ffffff" color="#152E27" />
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <div>{subtitle}</div>
                    {data.hotel?.wifiSsid && (
                      <div className="text-[11px] mt-1 font-medium text-slate-700 dark:text-slate-200">
                        Wi-Fi: {data.hotel.wifiSsid} · MK: {data.hotel.wifiPassword}
                      </div>
                    )}
                  </div>
                  <div className="no-print flex flex-wrap justify-center gap-1.5">
                    <Tag className="m-0">{item.zoneName}</Tag>
                    {item.locationType === 'restaurant_table' && (
                      <Tag color={item.tableGroup === 'in_house' ? 'green' : 'orange'} className="m-0">
                        {item.tableGroup === 'in_house' ? 'Bàn Khách KS' : 'Bàn Vãng lai'}
                      </Tag>
                    )}
                    {item.roomNumber === 'LOBBY' && (
                      <Tag color="green" className="m-0">
                        Quầy Tự Phục Vụ
                      </Tag>
                    )}
                    {item.isOccupied && (
                      <Tag color="geekblue" className="m-0">
                        Đang có khách
                      </Tag>
                    )}
                  </div>
                </div>

                <div className="no-print px-3.5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5 bg-slate-50/70 dark:bg-slate-950/50">
                  <Space size={4}>
                    <Tooltip title="Sao chép đường dẫn">
                      <Button
                        size="small"
                        aria-label={`Sao chép đường dẫn QR ${item.displayNameVi}`}
                        icon={<Copy className="w-3.5 h-3.5" />}
                        onClick={() => copyLink(liveUrl)}
                      />
                    </Tooltip>
                    <Tooltip title="In thẻ phòng này">
                      <Button
                        size="small"
                        aria-label={`In thẻ QR ${item.displayNameVi}`}
                        icon={<Printer className="w-3.5 h-3.5" />}
                        onClick={() => handlePrintSingle(item)}
                      />
                    </Tooltip>
                    <Tooltip title="Mở thử cổng QR">
                      <Button
                        size="small"
                        aria-label={`Mở thử cổng QR ${item.displayNameVi}`}
                        href={liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        icon={<ExternalLink className="w-3.5 h-3.5" />}
                      />
                    </Tooltip>
                  </Space>
                  <Popconfirm
                    title="Đổi mã QR bảo mật mới?"
                    description="Mã QR cũ in trên giấy sẽ bị vô hiệu ngay lập tức và cần in lại standee cho vị trí này."
                    okText="Đổi mã"
                    cancelText="Hủy"
                    onConfirm={() => handleRotate(item)}
                  >
                    <Button size="small" loading={rotatingId === item.id} icon={<RotateCw className="w-3.5 h-3.5" />}>
                      Đổi mã
                    </Button>
                  </Popconfirm>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        title="Tạo điểm QR mới (Bàn nhà hàng / Khu vực)"
        okText="Tạo mã QR"
        cancelText="Hủy"
        confirmLoading={creating}
        onOk={handleCreateLocation}
        onCancel={() => setCreateOpen(false)}
      >
        <Form form={form} layout="vertical" initialValues={{ locationType: 'restaurant_table', tableGroup: 'walk_in', capacity: 4, zoneId: zones.find((z: any) => z.id > 0)?.id }}>
          <Form.Item name="locationType" label="Loại điểm QR" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'restaurant_table', label: 'Bàn Nhà Hàng (Đồng bộ Quản Lý Bàn Ăn)' },
                { value: 'common_area', label: 'Khu vực chung (Sảnh / Spa / Hồ bơi)' },
              ]}
            />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.locationType !== cur.locationType}>
            {({ getFieldValue }) =>
              getFieldValue('locationType') === 'restaurant_table' ? (
                <div className="grid grid-cols-2 gap-3">
                  <Form.Item name="tableGroup" label="Loại bàn" rules={[{ required: true }]}>
                    <Select
                      options={[
                        { value: 'walk_in', label: 'Khách vãng lai (Vxx)' },
                        { value: 'in_house', label: 'Khách lưu trú (Kxx)' },
                      ]}
                    />
                  </Form.Item>
                  <Form.Item name="capacity" label="Số ghế" rules={[{ required: true }]}>
                    <Select
                      options={[
                        { value: 2, label: '2 ghế' },
                        { value: 4, label: '4 ghế' },
                        { value: 6, label: '6 ghế' },
                        { value: 8, label: '8 ghế' },
                      ]}
                    />
                  </Form.Item>
                </div>
              ) : (
                <Form.Item name="zoneId" label="Thuộc khu vực / tầng" rules={[{ required: true, message: 'Vui lòng chọn khu vực' }]}>
                  <Select options={zones.filter((z: any) => z.id > 0).map((z: any) => ({ value: z.id, label: z.name }))} />
                </Form.Item>
              )
            }
          </Form.Item>
          <Form.Item name="roomNumber" label="Mã vị trí (VD: V15 / K21)" rules={[{ required: true, message: 'Vui lòng nhập mã vị trí' }]}>
            <Input placeholder="V15" />
          </Form.Item>
          <Form.Item name="displayNameVi" label="Tên hiển thị (Tiếng Việt)" rules={[{ required: true, message: 'Vui lòng nhập tên hiển thị' }]}>
            <Input placeholder="Bàn V15 · Khách vãng lai" />
          </Form.Item>
          <Form.Item name="displayNameEn" label="Tên hiển thị (Tiếng Anh)">
            <Input placeholder="Table V15 · Walk-in Guest" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
