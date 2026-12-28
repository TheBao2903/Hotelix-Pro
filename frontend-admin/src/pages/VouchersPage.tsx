import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Table,
  Button,
  Tag,
  Space,
  Card,
  Input,
  Select,
  Modal,
  Form,
  InputNumber,
  Switch,
  Popconfirm,
  Row,
  Col,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Plus, Search, Edit2, Trash2, RefreshCw } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { VndInputNumber } from '@/components/common/VndInputNumber';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIsDesktopLg } from '@/hooks/useViewport';
import { formatVnd, buildPagination } from '@/utils/format';

export const VouchersPage: React.FC = () => {
  const { showToast } = useToast();
  const isDesktopLg = useIsDesktopLg();

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);
  const [appliesFilter, setAppliesFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const discountTypeWatch = Form.useWatch('discountType', form) || 'percent';
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listVouchers({
        applies_to: appliesFilter,
        q: debouncedQuery.trim() || undefined,
      });
      setItems(res || []);
    } catch (e) {
      showToast('error', 'Không thể tải danh sách ưu đãi', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [appliesFilter, debouncedQuery, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = useCallback(
    (row?: any) => {
      setEditing(row || null);
      if (row) {
        form.setFieldsValue(row);
      } else {
        form.resetFields();
        form.setFieldsValue({
          discountType: 'percent',
          discountValue: 10,
          minOrderAmount: 0,
          appliesTo: 'service',
          isActive: true,
        });
      }
      setModalOpen(true);
    },
    [form]
  );

  const handleSave = async (values: any) => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        code: String(values.code || '').trim().toUpperCase(),
        maxDiscount: values.discountType === 'percent' ? values.maxDiscount : null,
      };
      if (editing) {
        await adminApi.updateVoucher(editing.id, payload);
        showToast('success', 'Đã cập nhật mã ưu đãi');
      } else {
        await adminApi.createVoucher(payload);
        showToast('success', 'Đã tạo mã ưu đãi mới');
      }
      setModalOpen(false);
      load();
    } catch (e) {
      showToast('error', 'Lưu mã ưu đãi thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        await adminApi.toggleVoucher(id);
        showToast('success', 'Đã cập nhật trạng thái ưu đãi');
        load();
      } catch (e) {
        showToast('error', 'Đổi trạng thái thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [load, showToast]
  );

  const handleDelete = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        await adminApi.deleteVoucher(id);
        showToast('success', 'Đã xóa mã ưu đãi');
        load();
      } catch (e) {
        showToast('error', 'Xóa mã ưu đãi thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [load, showToast]
  );

  const columns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Mã ưu đãi',
        dataIndex: 'code',
        key: 'code',
        width: 130,
        render: (c: string) => (
          <Tag color="geekblue" className="m-0 font-mono font-bold">
            {c}
          </Tag>
        ),
      },
      {
        title: 'Chương trình (VI / EN)',
        key: 'title',
        render: (_: any, r: any) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">{r.titleVi}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{r.titleEn}</div>
          </div>
        ),
      },
      {
        title: 'Mức giảm',
        key: 'value',
        width: 115,
        render: (_: any, r: any) => (
          <span className="font-semibold tabular-nums">
            {r.discountType === 'percent' ? `${r.discountValue}%` : formatVnd(r.discountValue)}
          </span>
        ),
      },
      {
        title: 'Đơn tối thiểu',
        dataIndex: 'minOrderAmount',
        key: 'minOrderAmount',
        align: 'right',
        width: 125,
        render: (v: number) => <span className="tabular-nums">{formatVnd(v)}</span>,
      },
      {
        title: 'Áp dụng',
        dataIndex: 'appliesTo',
        key: 'appliesTo',
        width: 115,
        render: (a: string) => (a === 'service' ? 'Dịch vụ QR' : a === 'reservation' ? 'Đặt phòng' : 'Tất cả'),
      },
      {
        title: 'Lượt dùng',
        key: 'usage',
        width: 96,
        render: (_: any, r: any) => (
          <span className="tabular-nums">
            {r.usedCount} / {r.usageLimit ?? '∞'}
          </span>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'isActive',
        key: 'isActive',
        width: 90,
        render: (active: boolean, r: any) => (
          <Switch
            checked={active}
            loading={busyId === r.id}
            aria-label={`Bật hoặc tắt mã ưu đãi ${r.code}`}
            size="small"
            onChange={() => handleToggle(r.id)}
          />
        ),
      },
      {
        title: 'Thao tác',
        key: 'actions',
        fixed: isDesktopLg ? 'right' : undefined,
        width: 98,
        render: (_: any, r: any) => (
          <Space size="small">
            <Tooltip title="Sửa mã ưu đãi">
              <Button
                size="small"
                aria-label={`Sửa mã ${r.code}`}
                icon={<Edit2 className="w-3.5 h-3.5" />}
                onClick={() => openModal(r)}
              />
            </Tooltip>
            <Popconfirm title={`Xóa mã ưu đãi ${r.code}?`} onConfirm={() => handleDelete(r.id)}>
              <Tooltip title="Xóa mã ưu đãi">
                <Button
                  size="small"
                  danger
                  loading={busyId === r.id}
                  aria-label={`Xóa mã ${r.code}`}
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                />
              </Tooltip>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [busyId, handleDelete, handleToggle, isDesktopLg, openModal]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Ưu Đãi & Mã Voucher</h1>
        <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
          Tạo voucher mới
        </Button>
      </div>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Space wrap className="w-full sm:w-auto">
            <Input
              allowClear
              aria-label="Tìm mã hoặc tên ưu đãi"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã hoặc tên ưu đãi…"
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
              className="w-full sm:w-60"
            />
            <Select
              aria-label="Lọc theo phạm vi áp dụng"
              value={appliesFilter}
              onChange={(v) => {
                setAppliesFilter(v);
                setPage(1);
              }}
              className="w-44"
              options={[
                { value: 'all', label: 'Mọi phạm vi' },
                { value: 'service', label: 'Dịch vụ QR' },
                { value: 'reservation', label: 'Đặt phòng' },
              ]}
            />
          </Space>
          <Button icon={<RefreshCw className="w-3.5 h-3.5" />} loading={loading} onClick={load}>
            Làm mới
          </Button>
        </div>

        <Table
          size="middle"
          loading={loading}
          rowKey="id"
          columns={columns}
          dataSource={items}
          scroll={{ x: 'max-content' }}
          pagination={buildPagination(page, pageSize, items.length, (p, ps) => {
            setPage(p);
            setPageSize(ps);
          })}
        />
      </Card>

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={editing ? 'Sửa mã ưu đãi' : 'Tạo mã ưu đãi mới'}
        footer={
          <Space>
            <Button onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              Lưu voucher
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="code"
                label="Mã Code"
                normalize={(v) => String(v || '').toUpperCase().replace(/\s+/g, '')}
                rules={[{ required: true, message: 'Nhập mã ưu đãi' }]}
              >
                <Input spellCheck={false} placeholder="DALAT15" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="appliesTo" label="Phạm vi áp dụng">
                <Select
                  options={[
                    { value: 'service', label: 'Dịch vụ QR tại phòng' },
                    { value: 'reservation', label: 'Đặt phòng trực tuyến' },
                    { value: 'all', label: 'Tất cả' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="titleVi"
            label="Tên chương trình (VI)"
            rules={[{ required: true, message: 'Nhập tên chương trình' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="titleEn" label="Tên chương trình (EN)">
            <Input />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item name="discountType" label="Loại giảm">
                <Select
                  options={[
                    { value: 'percent', label: 'Phần trăm (%)' },
                    { value: 'fixed', label: 'Số tiền (VNĐ)' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item
                name="discountValue"
                label={discountTypeWatch === 'percent' ? 'Mức giảm (1–100%)' : 'Số tiền giảm (VNĐ)'}
                rules={[
                  { required: true, message: 'Nhập giá trị giảm' },
                  ...(discountTypeWatch === 'percent'
                    ? [{ type: 'number' as const, min: 1, max: 100, message: 'Từ 1% đến 100%' }]
                    : [{ type: 'number' as const, min: 1000, message: 'Tối thiểu 1.000đ' }]),
                ]}
              >
                {discountTypeWatch === 'percent' ? (
                  <InputNumber min={1} max={100} step={5} className="w-full" />
                ) : (
                  <VndInputNumber min={1000} step={10000} />
                )}
              </Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item name="minOrderAmount" label="Đơn tối thiểu (VNĐ)">
                <VndInputNumber min={0} step={10000} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            {discountTypeWatch === 'percent' && (
              <Col xs={24} sm={12}>
                <Form.Item name="maxDiscount" label="Giảm tối đa (VNĐ)">
                  <VndInputNumber min={0} step={10000} />
                </Form.Item>
              </Col>
            )}
            <Col xs={24} sm={discountTypeWatch === 'percent' ? 12 : 24}>
              <Form.Item name="usageLimit" label="Giới hạn lượt dùng">
                <InputNumber min={1} className="w-full" placeholder="Để trống nếu không giới hạn" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
};
