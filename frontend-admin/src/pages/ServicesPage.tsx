import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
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
  Tabs,
  Popconfirm,
  Row,
  Col,
  Tooltip,
  Image,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Plus, Search, Edit2, Trash2, Upload, Image as ImageIcon, X } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useTableSettings, TableCustomizer } from '@/components/common/TableSettings';
import { VndInputNumber } from '@/components/common/VndInputNumber';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIsDesktopLg } from '@/hooks/useViewport';
import { DEPARTMENT_LABELS, formatVnd, buildPagination, resolveAdminAssetUrl } from '@/utils/format';

export const ServicesPage: React.FC = () => {
  const { showToast } = useToast();
  const isDesktopLg = useIsDesktopLg();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [groupTab, setGroupTab] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const isFreeWatch = Form.useWatch('isFree', form);
  const imageUrlWatch = Form.useWatch('imageUrl', form);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listServices({
        pricing_group: groupTab,
        category_id: categoryFilter,
        department: deptFilter,
        q: debouncedQuery.trim() || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setCategories(res.categories || []);
      setTotal(res.total || 0);
    } catch (e) {
      showToast('error', 'Lỗi tải danh sách dịch vụ', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [groupTab, categoryFilter, deptFilter, debouncedQuery, page, pageSize, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = useCallback(
    (item?: any) => {
      setEditing(item || null);
      if (item) {
        form.setFieldsValue({
          ...item,
          imageUrl: item.imageUrl || '',
          availableFrom: item.availableFrom ? String(item.availableFrom).slice(0, 5) : '',
          availableTo: item.availableTo ? String(item.availableTo).slice(0, 5) : '',
        });
      } else {
        form.resetFields();
        form.setFieldsValue({
          categoryId: categories[0]?.id,
          departmentCode: 'fnb',
          imageUrl: '',
          price: 0,
          slaMinutes: 15,
          isActive: true,
          isFree: false,
          isFeatured: false,
          requiresSchedule: false,
          availableFrom: '',
          availableTo: '',
        });
      }
      setModalOpen(true);
    },
    [categories, form]
  );

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminApi.uploadImage(file);
      form.setFieldValue('imageUrl', res.url);
      showToast('success', 'Đã tải ảnh dịch vụ lên thành công');
    } catch (err) {
      showToast('error', 'Tải ảnh thất bại', (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (values: any) => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        nameEn: values.nameEn ? String(values.nameEn).trim() : String(values.nameVi || '').trim(),
        serviceType: editing?.serviceType || 'product',
        imageUrl: values.imageUrl ? String(values.imageUrl).trim() : '',
        price: values.isFree ? 0 : Number(values.price || 0),
        availableFrom: values.availableFrom ? String(values.availableFrom).trim() : null,
        availableTo: values.availableTo ? String(values.availableTo).trim() : null,
      };
      if (editing) {
        await adminApi.updateService(editing.id, payload);
        showToast('success', 'Đã cập nhật dịch vụ');
      } else {
        await adminApi.createService(payload);
        showToast('success', 'Đã thêm dịch vụ mới');
      }
      setModalOpen(false);
      load();
    } catch (e) {
      showToast('error', 'Lưu dịch vụ thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        await adminApi.toggleService(id);
        showToast('success', 'Đã đổi trạng thái bán');
        load();
      } catch (e) {
        showToast('error', 'Thao tác thất bại', (e as Error).message);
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
        await adminApi.deleteService(id);
        showToast('success', 'Đã xóa dịch vụ');
        load();
      } catch (e) {
        showToast('error', 'Xóa thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [load, showToast]
  );

  const rawColumns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Ảnh',
        dataIndex: 'imageUrl',
        key: 'imageUrl',
        width: 82,
        render: (url: string, r: any) =>
          url ? (
            <Image
              src={resolveAdminAssetUrl(url)}
              alt={r.nameVi}
              width={60}
              height={46}
              className="rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-[60px] h-[46px] rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
              <ImageIcon className="w-4 h-4" />
            </div>
          ),
      },
      {
        title: 'Dịch vụ (VI / EN)',
        key: 'name',
        render: (_: any, r: any) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
              <span>{r.nameVi}</span>
              {r.isFeatured && (
                <Tag color="gold" className="m-0 text-[11px] leading-tight">
                  Nổi bật
                </Tag>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{r.nameEn}</div>
          </div>
        ),
      },
      {
        title: 'Danh mục',
        dataIndex: 'categoryNameVi',
        key: 'categoryNameVi',
        width: 155,
      },
      {
        title: 'Bộ phận',
        dataIndex: 'departmentCode',
        key: 'departmentCode',
        width: 120,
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
        title: 'Đơn giá',
        key: 'price',
        align: 'right',
        width: 120,
        render: (_: any, r: any) =>
          r.isFree ? (
            <Tag color="success" className="m-0">
              Miễn phí
            </Tag>
          ) : (
            <span className="font-semibold tabular-nums">{formatVnd(r.price)}</span>
          ),
      },
      {
        title: 'Khung giờ / SLA',
        key: 'schedule',
        width: 135,
        render: (_: any, r: any) => (
          <div className="text-xs tabular-nums">
            <div>
              {r.availableFrom && r.availableTo
                ? `${String(r.availableFrom).slice(0, 5)} – ${String(r.availableTo).slice(0, 5)}`
                : '24/7'}
            </div>
            <div className="text-slate-500 dark:text-slate-400">SLA {r.slaMinutes} phút</div>
          </div>
        ),
      },
      {
        title: 'Mở bán',
        dataIndex: 'isActive',
        key: 'isActive',
        width: 82,
        render: (active: boolean, r: any) => (
          <Switch
            checked={active}
            loading={busyId === r.id}
            aria-label={`Bật hoặc tắt dịch vụ ${r.nameVi}`}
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
            <Tooltip title="Chỉnh sửa dịch vụ">
              <Button
                size="small"
                aria-label={`Chỉnh sửa ${r.nameVi}`}
                icon={<Edit2 className="w-3.5 h-3.5" />}
                onClick={() => openModal(r)}
              />
            </Tooltip>
            <Popconfirm title={`Xóa dịch vụ "${r.nameVi}"?`} onConfirm={() => handleDelete(r.id)}>
              <Tooltip title="Xóa dịch vụ">
                <Button
                  size="small"
                  danger
                  loading={busyId === r.id}
                  aria-label={`Xóa ${r.nameVi}`}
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

  const { size, setSize, columns, columnMetas, toggleColumn, resetColumns } = useTableSettings({
    tableKey: 'services_catalog_v2',
    columns: rawColumns,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Danh Mục Dịch Vụ Nội Khu</h1>
        <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
          Thêm dịch vụ
        </Button>
      </div>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={groupTab}
          onChange={(k) => {
            setGroupTab(k);
            setPage(1);
          }}
          items={[
            { key: 'all', label: 'Tất cả dịch vụ' },
            { key: 'paid', label: 'Dịch vụ có phí' },
            { key: 'free', label: 'Tiện ích miễn phí' },
          ]}
          className="mb-3"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Space wrap className="w-full sm:w-auto">
            <Input
              allowClear
              aria-label="Tìm tên dịch vụ"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên dịch vụ…"
              prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
              className="w-full sm:w-56"
            />
            <Select
              aria-label="Lọc theo danh mục dịch vụ"
              value={categoryFilter}
              onChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
              className="w-48"
              options={[
                { value: 'all', label: 'Tất cả danh mục' },
                ...categories.map((c) => ({ value: String(c.id), label: c.nameVi })),
              ]}
            />
            <Select
              aria-label="Lọc theo bộ phận tiếp nhận"
              value={deptFilter}
              onChange={(v) => {
                setDeptFilter(v);
                setPage(1);
              }}
              className="w-40"
              options={[
                { value: 'all', label: 'Mọi bộ phận' },
                ...Object.entries(DEPARTMENT_LABELS).map(([k, v]) => ({ value: k, label: v.label })),
              ]}
            />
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
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa dịch vụ' : 'Thêm dịch vụ nội khu'}
        width={680}
        footer={
          <Space>
            <Button onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              {editing ? 'Lưu thay đổi' : 'Tạo dịch vụ'}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item label="Hình ảnh" className="mb-4">
            <Form.Item name="imageUrl" noStyle>
              <Input type="hidden" />
            </Form.Item>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Chọn ảnh món ăn hoặc dịch vụ"
              className="sr-only"
              onChange={handleUploadImage}
            />

            {imageUrlWatch ? (
              <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 h-44">
                <img
                  src={resolveAdminAssetUrl(imageUrlWatch)}
                  alt="Xem trước ảnh dịch vụ"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <Button
                    size="small"
                    loading={uploading}
                    icon={<Upload className="w-3.5 h-3.5" />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Đổi ảnh
                  </Button>
                  <Tooltip title="Xóa ảnh">
                    <Button
                      size="small"
                      danger
                      aria-label="Xóa ảnh hiện tại"
                      icon={<X className="w-3.5 h-3.5" />}
                      onClick={() => form.setFieldValue('imageUrl', '')}
                    />
                  </Tooltip>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 py-6 px-4 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-5 h-5 text-indigo-500" />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {uploading ? 'Đang tải ảnh lên…' : 'Bấm để tải ảnh lên'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">JPG, PNG, WEBP · tối đa 5MB</span>
              </button>
            )}
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="nameVi"
                label="Tên tiếng Việt"
                rules={[{ required: true, message: 'Nhập tên tiếng Việt' }]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="nameEn" label="Tên tiếng Anh">
                <Input placeholder="Để trống nếu dùng tên tiếng Việt" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="categoryId" label="Danh mục" rules={[{ required: true }]}>
                <Select options={categories.map((c) => ({ value: c.id, label: c.nameVi }))} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="departmentCode" label="Bộ phận xử lý" rules={[{ required: true }]}>
                <Select options={Object.entries(DEPARTMENT_LABELS).map(([k, v]) => ({ value: k, label: v.label }))} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item name="price" label="Giá bán (VNĐ)">
                <VndInputNumber min={0} step={5000} disabled={Boolean(isFreeWatch)} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item name="unitVi" label="Đơn vị (VD: phần, kg)">
                <Input />
              </Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item name="slaMinutes" label="SLA cam kết (phút)">
                <InputNumber min={5} max={180} className="w-full" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={12} sm={12}>
              <Form.Item
                name="availableFrom"
                label="Giờ mở phục vụ"
                rules={[{ pattern: /^$|^([01]\d|2[0-3]):[0-5]\d$/, message: 'VD: 06:30' }]}
              >
                <Input placeholder="06:30 (trống = 24/7)" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={12}>
              <Form.Item
                name="availableTo"
                label="Giờ đóng phục vụ"
                rules={[{ pattern: /^$|^([01]\d|2[0-3]):[0-5]\d$/, message: 'VD: 22:00' }]}
              >
                <Input placeholder="22:00 (trống = 24/7)" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="shortDescVi" label="Mô tả ngắn (VI)">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="shortDescEn" label="Mô tả ngắn (EN)">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={8}>
              <Form.Item name="isFree" label="Miễn phí (0đ)" valuePropName="checked">
                <Switch
                  onChange={(checked) => {
                    if (checked) form.setFieldValue('price', 0);
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={8}>
              <Form.Item name="requiresSchedule" label="Cần chọn lịch giờ" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={8}>
              <Form.Item name="isFeatured" label="Nổi bật Trang chủ" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
};
