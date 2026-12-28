import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Card,
  Form,
  Input,
  InputNumber,
  Switch,
  Button,
  Row,
  Col,
  Divider,
  Alert,
  Popconfirm,
  Tabs,
  Table,
  Tag,
  Skeleton,
  Space,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Save, Volume2, RefreshCw } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useLiveOps } from '@/context/LiveOpsContext';
import {
  DELIVERY_STATUS_LABELS,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_CHANNEL_LABELS,
  formatDateTime,
  buildPagination,
  playNotificationChime,
} from '@/utils/format';

const SENSITIVE_KEYS = [
  'require_room_pin',
  'sepay_bank_code',
  'sepay_account_no',
  'sepay_account_name',
  'sepay_prefix',
] as const;

export const SettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const liveOps = useLiveOps();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'notifications' ? 'notifications' : 'general';

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [generalDirty, setGeneralDirty] = useState(false);
  const [sensitiveChanged, setSensitiveChanged] = useState(false);
  const initialSensitiveRef = useRef<Record<string, unknown>>({});

  const [notifForm] = Form.useForm();
  const zaloEnabledWatch = Form.useWatch('zaloEnabled', notifForm);
  const [notifLoading, setNotifLoading] = useState(true);
  const [notifError, setNotifError] = useState('');
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifDirty, setNotifDirty] = useState(false);

  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [deliveriesError, setDeliveriesError] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    if (!generalDirty && !notifDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [generalDirty, notifDirty]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await adminApi.getSettings();
      const merged = { ...res.hotel, ...res.settings };
      form.setFieldsValue(merged);
      const snap: Record<string, unknown> = {};
      SENSITIVE_KEYS.forEach((k) => {
        snap[k] = merged[k];
      });
      initialSensitiveRef.current = snap;
      setGeneralDirty(false);
      setSensitiveChanged(false);
    } catch (e) {
      const msg = (e as Error).message;
      setLoadError(msg);
      showToast('error', 'Lỗi tải cài đặt', msg);
    } finally {
      setLoading(false);
    }
  }, [form, showToast]);

  const loadNotifConfig = useCallback(async () => {
    setNotifLoading(true);
    setNotifError('');
    try {
      const cfg = await adminApi.getNotificationSettings();
      notifForm.setFieldsValue(cfg);
      setNotifDirty(false);
    } catch (e) {
      setNotifError((e as Error).message);
    } finally {
      setNotifLoading(false);
    }
  }, [notifForm]);

  const loadDeliveries = useCallback(async () => {
    setLogsLoading(true);
    setDeliveriesError('');
    try {
      const res = await adminApi.listNotificationDeliveries({ page, page_size: pageSize });
      setDeliveries(res.items || []);
      setTotal(res.total || 0);
    } catch (e) {
      setDeliveries([]);
      setDeliveriesError((e as Error).message);
    } finally {
      setLogsLoading(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (activeTab === 'notifications') {
      loadNotifConfig();
      loadDeliveries();
    }
  }, [activeTab, loadNotifConfig, loadDeliveries]);

  const handleGeneralValuesChange = (_: any, allValues: any) => {
    setGeneralDirty(true);
    const snap = initialSensitiveRef.current;
    const changed = SENSITIVE_KEYS.some((k) => String(allValues[k] ?? '') !== String(snap[k] ?? ''));
    setSensitiveChanged(changed);
  };

  const handleSaveGeneral = async (values: any) => {
    setSaving(true);
    try {
      await adminApi.updateSettings(values);
      const snap: Record<string, unknown> = {};
      SENSITIVE_KEYS.forEach((k) => {
        snap[k] = values[k];
      });
      initialSensitiveRef.current = snap;
      setGeneralDirty(false);
      setSensitiveChanged(false);
      showToast('success', 'Đã lưu cấu hình khách sạn');
    } catch (e) {
      showToast('error', 'Lưu cấu hình thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotif = async (values: any) => {
    setNotifSaving(true);
    try {
      await adminApi.updateNotificationSettings(values);
      liveOps.setSoundAlertEnabled(Boolean(values.soundAlertEnabled));
      setNotifDirty(false);
      showToast('success', 'Đã lưu cấu hình thông báo');
    } catch (e) {
      showToast('error', 'Lưu thất bại', (e as Error).message);
    } finally {
      setNotifSaving(false);
    }
  };

  const logColumns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Sự kiện',
        dataIndex: 'event',
        key: 'event',
        render: (ev: string) => (
          <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
            {NOTIFICATION_EVENT_LABELS[ev] || ev}
          </span>
        ),
      },
      {
        title: 'Kênh',
        dataIndex: 'channel',
        key: 'channel',
        width: 150,
        render: (c: string) => {
          const meta = NOTIFICATION_CHANNEL_LABELS[c] || { label: c, color: 'default' };
          return (
            <Tag color={meta.color} className="m-0">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        title: 'Người nhận',
        dataIndex: 'recipient',
        key: 'recipient',
        render: (v: string) => <span className="text-xs text-slate-600 dark:text-slate-300">{v || 'Hệ thống'}</span>,
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        key: 'status',
        width: 120,
        render: (s: string) => {
          const meta = DELIVERY_STATUS_LABELS[s] || { label: s, color: 'default' };
          return (
            <Tag color={meta.color} className="m-0">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        title: 'Thời gian',
        dataIndex: 'sent_at',
        key: 'sent_at',
        width: 155,
        render: (v: string) => <span className="text-xs tabular-nums">{formatDateTime(v)}</span>,
      },
    ],
    []
  );

  const handleTabChange = (key: string) => {
    if (key === 'notifications') {
      setSearchParams({ tab: 'notifications' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Cài Đặt Khách Sạn</h1>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: 'general',
              label: 'Thông tin & Vận hành',
              children: (
                <div className="space-y-4 pt-1">
                  {loadError && (
                    <Alert
                      type="error"
                      showIcon
                      title="Không thể tải cấu hình hiện tại"
                      description={loadError}
                      action={
                        <Button size="small" type="primary" onClick={loadSettings}>
                          Thử lại
                        </Button>
                      }
                    />
                  )}

                  {loading ? (
                    <Skeleton active paragraph={{ rows: 8 }} />
                  ) : (
                    <Form
                      form={form}
                      layout="vertical"
                      onFinish={handleSaveGeneral}
                      onValuesChange={handleGeneralValuesChange}
                    >
                      <Row gutter={16}>
                        <Col xs={24} md={12}>
                          <Form.Item
                            name="name"
                            label="Tên khách sạn"
                            rules={[{ required: true, message: 'Nhập tên khách sạn' }]}
                          >
                            <Input />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={6}>
                          <Form.Item name="phone" label="Hotline Lễ tân">
                            <Input type="tel" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={6}>
                          <Form.Item
                            name="email"
                            label="Email liên hệ"
                            rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
                          >
                            <Input type="email" />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Row gutter={16}>
                        <Col xs={24} md={12}>
                          <Form.Item name="addressVi" label="Địa chỉ (Tiếng Việt)">
                            <Input />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="addressEn" label="Địa chỉ (Tiếng Anh)">
                            <Input />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Divider titlePlacement="left">Tiện ích phòng & Vận hành QR</Divider>

                      <Row gutter={16}>
                        <Col xs={24} md={6}>
                          <Form.Item name="wifi_ssid" label="Tên Wi-Fi (SSID)">
                            <Input spellCheck={false} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={6}>
                          <Form.Item name="wifi_password" label="Mật khẩu Wi-Fi">
                            <Input spellCheck={false} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8} md={4}>
                          <Form.Item name="breakfast_hours" label="Giờ ăn sáng">
                            <Input placeholder="06:30 - 09:30" />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={8} md={4}>
                          <Form.Item
                            name="checkin_time"
                            label="Giờ nhận phòng"
                            rules={[{ pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'VD: 14:00' }]}
                          >
                            <Input placeholder="14:00" />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={8} md={4}>
                          <Form.Item
                            name="checkout_time"
                            label="Giờ trả phòng"
                            rules={[{ pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'VD: 12:00' }]}
                          >
                            <Input placeholder="12:00" />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Row gutter={16}>
                        <Col xs={24} md={8}>
                          <Form.Item
                            name="require_room_pin"
                            label="Yêu cầu mã PIN 4 số khi gửi đơn QR"
                            valuePropName="checked"
                          >
                            <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item name="default_sla_minutes" label="Ngưỡng cảnh báo trễ SLA (phút)">
                            <InputNumber min={5} max={120} className="w-full" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item name="deposit_percent" label="Tỷ lệ đặt cọc trực tuyến (%)">
                            <InputNumber min={0} max={100} className="w-full" />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Divider titlePlacement="left">Tài khoản nhận tiền VietQR / SePay</Divider>

                      <Row gutter={16}>
                        <Col xs={24} sm={12} md={6}>
                          <Form.Item
                            name="sepay_bank_code"
                            label="Mã ngân hàng (VD: MB, VCB)"
                            rules={[{ pattern: /^[A-Za-z0-9]{2,12}$/, message: '2–12 ký tự (VD: MB, VCB)' }]}
                          >
                            <Input spellCheck={false} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12} md={6}>
                          <Form.Item
                            name="sepay_account_no"
                            label="Số tài khoản nhận tiền"
                            rules={[{ pattern: /^\d{6,24}$/, message: 'Chỉ gồm 6–24 chữ số' }]}
                          >
                            <Input spellCheck={false} inputMode="numeric" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={16} md={8}>
                          <Form.Item
                            name="sepay_account_name"
                            label="Tên chủ tài khoản (Không dấu)"
                            rules={[{ pattern: /^[A-Z0-9\s.\-]*$/, message: 'In hoa không dấu' }]}
                          >
                            <Input spellCheck={false} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8} md={4}>
                          <Form.Item
                            name="sepay_prefix"
                            label="Tiền tố mã CK"
                            rules={[{ pattern: /^[A-Za-z0-9]{2,10}$/, message: '2–10 ký tự' }]}
                          >
                            <Input spellCheck={false} placeholder="HTX" />
                          </Form.Item>
                        </Col>
                      </Row>

                      {sensitiveChanged ? (
                        <Popconfirm
                          title="Lưu thay đổi VietQR / bảo mật PIN?"
                          description="Cập nhật tài khoản nhận tiền hoặc công tắc PIN sẽ áp dụng ngay trên Website & Cổng QR Phòng."
                          okText="Xác nhận lưu"
                          cancelText="Kiểm tra lại"
                          onConfirm={() => form.submit()}
                        >
                          <Button
                            type="primary"
                            disabled={Boolean(loadError)}
                            loading={saving}
                            icon={<Save className="w-4 h-4" />}
                          >
                            Lưu cấu hình
                          </Button>
                        </Popconfirm>
                      ) : (
                        <Button
                          type="primary"
                          htmlType="submit"
                          disabled={Boolean(loadError)}
                          loading={saving}
                          icon={<Save className="w-4 h-4" />}
                        >
                          Lưu cấu hình
                        </Button>
                      )}
                    </Form>
                  )}
                </div>
              ),
            },
            {
              key: 'notifications',
              label: 'Thông báo & Nhật ký',
              children: (
                <div className="space-y-5 pt-1">
                  {notifError && (
                    <Alert
                      type="error"
                      showIcon
                      title="Không thể tải cấu hình thông báo"
                      description={notifError}
                      action={
                        <Button size="small" onClick={loadNotifConfig}>
                          Thử lại
                        </Button>
                      }
                    />
                  )}

                  {notifLoading ? (
                    <Skeleton active paragraph={{ rows: 5 }} />
                  ) : (
                    <Form
                      form={notifForm}
                      layout="vertical"
                      onFinish={handleSaveNotif}
                      onValuesChange={() => setNotifDirty(true)}
                    >
                      <Row gutter={16}>
                        <Col xs={24} md={8}>
                          <Form.Item label="Chuông cảnh báo đơn QR mới">
                            <Space size="middle">
                              <Form.Item name="soundAlertEnabled" valuePropName="checked" noStyle>
                                <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                              </Form.Item>
                              <Button
                                size="small"
                                icon={<Volume2 className="w-3.5 h-3.5" />}
                                onClick={() => {
                                  const ok = playNotificationChime();
                                  if (!ok) showToast('warning', 'Trình duyệt đang chặn phát âm thanh');
                                }}
                              >
                                Nghe thử
                              </Button>
                            </Space>
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item name="emailEnabled" label="Email xác nhận đặt phòng" valuePropName="checked">
                            <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item label="Kênh Zalo OA">
                            <Space size="small">
                              <Form.Item name="zaloEnabled" valuePropName="checked" noStyle>
                                <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                              </Form.Item>
                              <Tag color={zaloEnabledWatch ? 'processing' : 'default'} className="m-0">
                                {zaloEnabledWatch ? 'Đang bật' : 'Chưa kết nối OA'}
                              </Tag>
                            </Space>
                          </Form.Item>
                        </Col>
                      </Row>

                      <Row gutter={16}>
                        <Col xs={24} md={12}>
                          <Form.Item
                            name="emailFrom"
                            label="Email gửi đi"
                            rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
                          >
                            <Input type="email" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item
                            name="lowRatingAlertEmail"
                            label="Email nhận cảnh báo đánh giá ≤ 3★"
                            rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
                          >
                            <Input type="email" placeholder="devnmarketvn@gmail.com" />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Button
                        type="primary"
                        htmlType="submit"
                        disabled={Boolean(notifError)}
                        loading={notifSaving}
                        icon={<Save className="w-4 h-4" />}
                      >
                        Lưu cấu hình thông báo
                      </Button>
                    </Form>
                  )}

                  <Divider titlePlacement="left">Nhật ký gửi thông báo</Divider>

                  {deliveriesError && (
                    <Alert
                      type="error"
                      showIcon
                      title="Không thể tải nhật ký gửi thông báo"
                      description={deliveriesError}
                      action={
                        <Button size="small" onClick={loadDeliveries}>
                          Thử lại
                        </Button>
                      }
                    />
                  )}

                  <div className="flex justify-end">
                    <Button
                      size="small"
                      icon={<RefreshCw className="w-3.5 h-3.5" />}
                      loading={logsLoading}
                      onClick={loadDeliveries}
                    >
                      Làm mới
                    </Button>
                  </div>

                  <Table
                    size="middle"
                    loading={logsLoading}
                    rowKey="id"
                    columns={logColumns}
                    dataSource={deliveries}
                    scroll={{ x: 'max-content' }}
                    pagination={buildPagination(page, pageSize, total, (p, ps) => {
                      setPage(p);
                      setPageSize(ps);
                    })}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};
