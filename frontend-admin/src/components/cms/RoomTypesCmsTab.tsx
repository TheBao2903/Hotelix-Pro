import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Table,
  Button,
  Tag,
  Space,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Switch,
  Row,
  Col,
  Tooltip,
  Image,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Plus, Edit2, Upload, X, Star, Image as ImageIcon, RefreshCw } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { VndInputNumber } from '@/components/common/VndInputNumber';
import { formatVnd, resolveAdminAssetUrl } from '@/utils/format';

const AMENITY_PRESETS = [
  'Wi-Fi tốc độ cao',
  'Ban công riêng',
  'Máy sưởi ấm',
  'Bồn tắm nằm',
  'Minibar',
  'Smart TV',
  'Ấm đun nước',
  'Máy sấy tóc',
  'Bàn làm việc',
  'Két sắt an toàn',
];

export const RoomTypesCmsTab: React.FC = () => {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listRoomTypes();
      setItems(Array.isArray(res) ? res : []);
    } catch (e) {
      showToast('error', 'Không thể tải danh sách hạng phòng', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = useCallback(
    (row?: any) => {
      setEditing(row || null);
      if (row) {
        form.setFieldsValue({
          nameVi: row.nameVi,
          nameEn: row.nameEn,
          basePrice: row.basePrice,
          areaSqm: row.areaSqm,
          maxGuests: row.maxGuests,
          bedTypeVi: row.bedTypeVi,
          bedTypeEn: row.bedTypeEn,
          viewVi: row.viewVi,
          viewEn: row.viewEn,
          amenities: Array.isArray(row.amenities) ? row.amenities : [],
          descriptionVi: row.descriptionVi || '',
          descriptionEn: row.descriptionEn || '',
          sortOrder: row.sortOrder || 0,
          isActive: row.isActive,
        });
        setImages(Array.isArray(row.images) ? row.images : []);
      } else {
        form.resetFields();
        form.setFieldsValue({
          basePrice: 1000000,
          areaSqm: 26,
          maxGuests: 2,
          bedTypeVi: '1 giường Queen',
          bedTypeEn: '1 Queen Bed',
          viewVi: 'Hướng đồi thông',
          viewEn: 'Pine Hill View',
          amenities: ['Wi-Fi tốc độ cao', 'Máy sưởi ấm', 'Smart TV'],
          sortOrder: items.length + 1,
          isActive: true,
        });
        setImages([]);
      }
      setModalOpen(true);
    },
    [form, items.length]
  );

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const res = await adminApi.uploadImage(file);
        if (res?.url) uploaded.push(res.url);
      }
      if (uploaded.length > 0) {
        setImages((prev) => [...prev, ...uploaded]);
        showToast('success', `Đã tải lên ${uploaded.length} ảnh phòng`);
      }
    } catch (err) {
      showToast('error', 'Tải ảnh thất bại', (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const setAsCover = (idx: number) => {
    setImages((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      return [picked, ...next];
    });
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (values: any) => {
    setSaving(true);
    try {
      await adminApi.saveRoomType(editing?.id || null, {
        ...values,
        images,
      });
      showToast('success', editing ? 'Đã cập nhật hạng phòng' : 'Đã tạo hạng phòng mới');
      setModalOpen(false);
      load();
    } catch (e) {
      showToast('error', 'Lưu hạng phòng thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        await adminApi.toggleRoomType(id);
        showToast('success', 'Đã đổi trạng thái hiển thị');
        load();
      } catch (e) {
        showToast('error', 'Cập nhật thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [load, showToast]
  );

  const columns: ColumnsType<any> = [
    {
      title: 'Ảnh',
      key: 'image',
      width: 96,
      render: (_: any, r: any) => {
        const cover = Array.isArray(r.images) ? r.images[0] : '';
        return cover ? (
          <Image
            src={resolveAdminAssetUrl(cover)}
            alt={r.nameVi}
            width={72}
            height={48}
            className="rounded-lg object-cover border border-slate-200 dark:border-slate-700"
          />
        ) : (
          <div className="w-[72px] h-[48px] rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
            <ImageIcon className="w-4 h-4" />
          </div>
        );
      },
    },
    {
      title: 'Hạng phòng (VI / EN)',
      key: 'name',
      render: (_: any, r: any) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">{r.nameVi}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{r.nameEn}</div>
        </div>
      ),
    },
    {
      title: 'Thông số',
      key: 'spec',
      render: (_: any, r: any) => (
        <div className="text-xs space-y-0.5">
          <div className="tabular-nums text-slate-800 dark:text-slate-200">
            {r.areaSqm} m² · Tối đa {r.maxGuests} khách · {r.bedTypeVi}
          </div>
          <div className="text-slate-500 dark:text-slate-400">
            {r.viewVi} · {Array.isArray(r.images) ? r.images.length : 0} ảnh
          </div>
        </div>
      ),
    },
    {
      title: 'Giá / đêm',
      dataIndex: 'basePrice',
      key: 'basePrice',
      align: 'right',
      width: 135,
      render: (v: number) => (
        <strong className="tabular-nums text-indigo-600 dark:text-indigo-400">{formatVnd(v)}</strong>
      ),
    },
    {
      title: 'Số phòng',
      dataIndex: 'totalRooms',
      key: 'totalRooms',
      align: 'center',
      width: 96,
      render: (n: number) => <Tag className="m-0 tabular-nums">{n} phòng</Tag>,
    },
    {
      title: 'Hiển thị',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 90,
      render: (active: boolean, r: any) => (
        <Switch
          size="small"
          aria-label={`Bật/tắt hiển thị ${r.nameVi}`}
          checked={active}
          loading={busyId === r.id}
          onChange={() => handleToggle(r.id)}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 76,
      render: (_: any, r: any) => (
        <Tooltip title="Chỉnh sửa hạng phòng">
          <Button
            size="small"
            aria-label={`Chỉnh sửa ${r.nameVi}`}
            icon={<Edit2 className="w-3.5 h-3.5" />}
            onClick={() => openModal(r)}
          />
        </Tooltip>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500 dark:text-slate-400">{items.length} hạng phòng đang cấu hình</div>
        <Space>
          <Button icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={load} loading={loading}>
            Làm mới
          </Button>
          <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
            Thêm hạng phòng
          </Button>
        </Space>
      </div>

      <Table
        size="middle"
        loading={loading}
        rowKey="id"
        columns={columns}
        dataSource={items}
        pagination={false}
        scroll={{ x: 'max-content' }}
      />

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={editing ? `Chỉnh sửa ${editing.nameVi}` : 'Thêm hạng phòng mới'}
        width={740}
        footer={
          <Space>
            <Button onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              Lưu hạng phòng
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item label="Album ảnh hạng phòng" className="mb-4">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              aria-label="Chọn ảnh hạng phòng"
              className="sr-only"
              onChange={handleUploadFiles}
            />

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 aspect-[4/3] bg-slate-100 dark:bg-slate-800"
                  >
                    <img
                      src={resolveAdminAssetUrl(url)}
                      alt={`Ảnh phòng ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <Tag color="geekblue" className="m-0 absolute top-1.5 left-1.5 text-[10px] leading-tight">
                        Ảnh bìa
                      </Tag>
                    )}
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                      {idx > 0 && (
                        <Tooltip title="Đặt làm ảnh bìa">
                          <Button
                            size="small"
                            aria-label="Đặt làm ảnh bìa"
                            icon={<Star className="w-3 h-3" />}
                            onClick={() => setAsCover(idx)}
                          />
                        </Tooltip>
                      )}
                      <Tooltip title="Xóa ảnh">
                        <Button
                          size="small"
                          danger
                          aria-label="Xóa ảnh phòng"
                          icon={<X className="w-3 h-3" />}
                          onClick={() => removeImage(idx)}
                        />
                      </Tooltip>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 py-5 px-4 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-5 h-5 text-indigo-500" />
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {uploading ? 'Đang tải ảnh lên…' : 'Bấm để tải ảnh phòng (chọn được nhiều ảnh)'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">JPG, PNG, WEBP · tối đa 5MB/ảnh</span>
            </button>
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="nameVi"
                label="Tên hạng phòng (VI)"
                rules={[{ required: true, message: 'Nhập tên hạng phòng' }]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="nameEn" label="Tên hạng phòng (EN)">
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item name="basePrice" label="Giá gốc / đêm (VNĐ)" rules={[{ required: true }]}>
                <VndInputNumber min={0} step={50000} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={5}>
              <Form.Item name="areaSqm" label="Diện tích (m²)" rules={[{ required: true }]}>
                <InputNumber min={10} max={500} className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={5}>
              <Form.Item name="maxGuests" label="Khách tối đa" rules={[{ required: true }]}>
                <InputNumber min={1} max={20} className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={6}>
              <Form.Item name="sortOrder" label="Thứ tự">
                <InputNumber min={0} className="w-full" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="bedTypeVi" label="Loại giường (VI)">
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="bedTypeEn" label="Loại giường (EN)">
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="viewVi" label="Hướng nhìn (VI)">
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="viewEn" label="Hướng nhìn (EN)">
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="amenities" label="Tiện nghi trong phòng">
            <Select
              mode="tags"
              placeholder="Chọn hoặc gõ thêm tiện nghi rồi nhấn Enter…"
              options={AMENITY_PRESETS.map((a) => ({ value: a, label: a }))}
            />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="descriptionVi" label="Mô tả chi tiết (VI)">
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="descriptionEn" label="Mô tả chi tiết (EN)">
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="isActive" label="Hiển thị trên Website" valuePropName="checked" className="mb-0">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
