import React, { useEffect, useState, useCallback } from 'react';
import { Card, Button, Input, Select, Space, Tag, Popconfirm, QRCode, Empty, Skeleton, Tooltip } from 'antd';
import { Printer, RefreshCw, ExternalLink, Copy, Search, RotateCw } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { printQrStandeeCard } from '@/utils/printReceipt';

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

  const handleRotate = async (roomId: number) => {
    setRotatingId(roomId);
    try {
      await adminApi.rotateQr(roomId, true);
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

  const zones = cachedZones.length > 0 ? cachedZones : data.zones || [];
  const items = data.items || [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">QR Studio</h1>
        <Space wrap>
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
          {items.map((item: any) => (
            <div
              key={item.id}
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
                  <QRCode value={item.qrUrl} type="svg" size={156} bordered={false} bgColor="#ffffff" color="#152E27" />
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <div>Gọi món · Tiện ích · Dọn phòng</div>
                  {data.hotel?.wifiSsid && (
                    <div className="text-[11px] mt-1 font-medium text-slate-700 dark:text-slate-200">
                      Wi-Fi: {data.hotel.wifiSsid} · MK: {data.hotel.wifiPassword}
                    </div>
                  )}
                </div>
                <div className="no-print flex flex-wrap justify-center gap-1.5">
                  <Tag className="m-0">{item.zoneName}</Tag>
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
                      onClick={() => copyLink(item.qrUrl)}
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
                      href={item.qrUrl}
                      target="_blank"
                      rel="noreferrer"
                      icon={<ExternalLink className="w-3.5 h-3.5" />}
                    />
                  </Tooltip>
                </Space>
                <Popconfirm
                  title="Đổi mã QR bảo mật mới?"
                  description="Mã QR cũ in trên giấy sẽ bị vô hiệu ngay lập tức và cần in lại standee cho phòng này."
                  okText="Đổi mã"
                  cancelText="Hủy"
                  onConfirm={() => handleRotate(item.id)}
                >
                  <Button size="small" loading={rotatingId === item.id} icon={<RotateCw className="w-3.5 h-3.5" />}>
                    Đổi mã
                  </Button>
                </Popconfirm>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
