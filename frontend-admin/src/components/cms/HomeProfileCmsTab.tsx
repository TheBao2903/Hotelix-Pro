import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Row, Col, Divider, Select, Space, Skeleton, Tooltip, Segmented, Popconfirm } from 'antd';
import { Save, Upload, X, Plus, Trash2, ArrowRight } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { resolveAdminAssetUrl } from '@/utils/format';

const ICON_OPTIONS = [
  { value: 'utensils', label: 'Ẩm thực' },
  { value: 'sparkles', label: 'Spa / Trải nghiệm' },
  { value: 'car', label: 'Xe đưa đón' },
  { value: 'shirt', label: 'Giặt ủi' },
  { value: 'coffee', label: 'Tiện ích phòng' },
  { value: 'headphones', label: 'Lễ tân / Hỗ trợ' },
  { value: 'wifi', label: 'Wi-Fi / Công nghệ' },
  { value: 'bed', label: 'Phòng nghỉ' },
];

export const HomeProfileCmsTab: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [form] = Form.useForm();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const amenitiesImageWatch = Form.useWatch('amenitiesImage', form);

  const [lang, setLang] = useState<'vi' | 'en'>('vi');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [siteEntry, setSiteEntry] = useState<any>(null);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listContent('site', { page: 1, page_size: 5 });
      const entry = res.items?.[0] || null;
      setSiteEntry(entry);
      const d = entry?.data || {};
      form.setFieldsValue({
        heroTitleVi: d.heroTitleVi || '',
        heroTitleEn: d.heroTitleEn || '',
        heroSubtitleVi: d.heroSubtitleVi || '',
        heroSubtitleEn: d.heroSubtitleEn || '',
        roomsTitleVi: d.roomsTitleVi || '',
        roomsTitleEn: d.roomsTitleEn || '',
        roomsSubtitleVi: d.roomsSubtitleVi || '',
        roomsSubtitleEn: d.roomsSubtitleEn || '',
        diningTitleVi: d.diningTitleVi || '',
        diningTitleEn: d.diningTitleEn || '',
        amenitiesTitleVi: d.amenitiesTitleVi || '',
        amenitiesTitleEn: d.amenitiesTitleEn || '',
        amenitiesSubtitleVi: d.amenitiesSubtitleVi || '',
        amenitiesSubtitleEn: d.amenitiesSubtitleEn || '',
        amenitiesImage: d.amenitiesImage || '',
        amenitiesList: Array.isArray(d.amenitiesList) ? d.amenitiesList : [],
        copyrightText: d.copyrightText || '',
      });
      setDirty(false);
    } catch (e) {
      showToast('error', 'Không thể tải cấu hình trang chủ', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [form, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminApi.uploadImage(file);
      form.setFieldValue('amenitiesImage', res.url);
      setDirty(true);
      showToast('success', 'Đã tải ảnh lên thành công');
    } catch (err) {
      showToast('error', 'Tải ảnh thất bại', (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (values: any) => {
    setSaving(true);
    try {
      const mergedData = {
        ...(siteEntry?.data || {}),
        ...values,
        amenitiesList: Array.isArray(values.amenitiesList) ? values.amenitiesList : [],
      };
      const saved = await adminApi.saveContent('site', siteEntry?.id || null, {
        titleVi: siteEntry?.titleVi || 'Thông tin Hotelix Đà Lạt',
        titleEn: siteEntry?.titleEn || 'Hotelix Da Lat Profile',
        slug: siteEntry?.slug || 'hotel-profile',
        status: 'published',
        sortOrder: 0,
        data: mergedData,
      });
      setSiteEntry(saved);
      setDirty(false);
      showToast('success', 'Đã lưu nội dung Trang chủ');
    } catch (e) {
      showToast('error', 'Lưu nội dung thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }

  return (
    <Form form={form} layout="vertical" onFinish={handleSave} onValuesChange={() => setDirty(true)}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <Segmented
          value={lang}
          onChange={(v) => setLang(v as 'vi' | 'en')}
          options={[
            { value: 'vi', label: 'Tiếng Việt' },
            { value: 'en', label: 'English' },
          ]}
        />
        <Button type="primary" htmlType="submit" loading={saving} icon={<Save className="w-4 h-4" />}>
          Lưu nội dung Trang chủ
        </Button>
      </div>

      <Divider titlePlacement="left" className="mt-0">
        Phần đầu Trang chủ (Hero)
      </Divider>
      <Row gutter={14}>
        <Col xs={24} className={lang === 'vi' ? '' : 'hidden'}>
          <Form.Item name="heroTitleVi" label="Tiêu đề chính H1 (VI)">
            <Input />
          </Form.Item>
          <Form.Item name="heroSubtitleVi" label="Mô tả ngắn mặc định (VI)">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Col>
        <Col xs={24} className={lang === 'en' ? '' : 'hidden'}>
          <Form.Item name="heroTitleEn" label="Hero H1 Title (EN)">
            <Input />
          </Form.Item>
          <Form.Item name="heroSubtitleEn" label="Default Subtitle (EN)">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Col>
      </Row>

      <Divider titlePlacement="left">Tiêu đề mục Phòng & Ẩm thực</Divider>
      <Row gutter={14}>
        <Col xs={24} md={12} className={lang === 'vi' ? '' : 'hidden'}>
          <Form.Item name="roomsTitleVi" label="Tiêu đề khu vực Phòng (VI)">
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} className={lang === 'vi' ? '' : 'hidden'}>
          <Form.Item name="diningTitleVi" label="Tiêu đề khu vực Ẩm thực (VI)">
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} className={lang === 'vi' ? '' : 'hidden'}>
          <Form.Item name="roomsSubtitleVi" label="Mô tả khu vực Phòng (VI)">
            <Input />
          </Form.Item>
        </Col>

        <Col xs={24} md={12} className={lang === 'en' ? '' : 'hidden'}>
          <Form.Item name="roomsTitleEn" label="Rooms Section Title (EN)">
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} className={lang === 'en' ? '' : 'hidden'}>
          <Form.Item name="diningTitleEn" label="Dining Section Title (EN)">
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} className={lang === 'en' ? '' : 'hidden'}>
          <Form.Item name="roomsSubtitleEn" label="Rooms Section Subtitle (EN)">
            <Input />
          </Form.Item>
        </Col>
      </Row>

      <Divider titlePlacement="left">Khối Tiện ích & Trải nghiệm</Divider>
      <Row gutter={14}>
        <Col xs={24} className={lang === 'vi' ? '' : 'hidden'}>
          <Form.Item name="amenitiesTitleVi" label="Tiêu đề mục Tiện ích (VI)">
            <Input />
          </Form.Item>
          <Form.Item name="amenitiesSubtitleVi" label="Mô tả mục Tiện ích (VI)">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Col>
        <Col xs={24} className={lang === 'en' ? '' : 'hidden'}>
          <Form.Item name="amenitiesTitleEn" label="Amenities Section Title (EN)">
            <Input />
          </Form.Item>
          <Form.Item name="amenitiesSubtitleEn" label="Amenities Section Subtitle (EN)">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item label="Ảnh minh họa mục Tiện ích">
        <Form.Item name="amenitiesImage" noStyle>
          <Input type="hidden" />
        </Form.Item>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Chọn ảnh minh họa mục tiện ích"
          className="sr-only"
          onChange={handleUploadImage}
        />
        {amenitiesImageWatch ? (
          <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 h-44 max-w-md">
            <img
              src={resolveAdminAssetUrl(amenitiesImageWatch)}
              alt="Ảnh mục tiện ích"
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
                  aria-label="Xóa ảnh mục tiện ích"
                  icon={<X className="w-3.5 h-3.5" />}
                  onClick={() => {
                    form.setFieldValue('amenitiesImage', '');
                    setDirty(true);
                  }}
                />
              </Tooltip>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full max-w-md rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 py-6 px-4 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
          >
            <Upload className="w-5 h-5 text-indigo-500" />
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {uploading ? 'Đang tải ảnh lên…' : 'Bấm để tải ảnh lên'}
            </span>
            <span className="text-[11px] text-slate-500">JPG, PNG, WEBP · tối đa 5MB</span>
          </button>
        )}
      </Form.Item>

      <Form.List name="amenitiesList">
        {(fields, { add, remove }) => (
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Danh sách tiện ích hiển thị ({fields.length})
              </span>
              <Button
                size="small"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  add({ icon: 'sparkles', titleVi: '', titleEn: '', descVi: '', descEn: '' });
                  setDirty(true);
                }}
              >
                Thêm tiện ích
              </Button>
            </div>
            {fields.map(({ key, name, ...restField }, idx) => (
              <div
                key={key}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/40 dark:bg-slate-900/30"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">Mục #{idx + 1}</span>
                  <Popconfirm
                    title="Xóa tiện ích này?"
                    okText="Xóa"
                    cancelText="Hủy"
                    onConfirm={() => {
                      remove(name);
                      setDirty(true);
                    }}
                  >
                    <Button size="small" danger type="text" icon={<Trash2 className="w-3.5 h-3.5" />}>
                      Xóa
                    </Button>
                  </Popconfirm>
                </div>
                <Row gutter={10}>
                  <Col xs={24} sm={6}>
                    <Form.Item {...restField} name={[name, 'icon']} label="Biểu tượng" className="mb-2">
                      <Select options={ICON_OPTIONS} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={18} className={lang === 'vi' ? '' : 'hidden'}>
                    <Form.Item
                      {...restField}
                      name={[name, 'titleVi']}
                      label="Tiêu đề (VI)"
                      rules={[{ required: true, message: 'Nhập tiêu đề' }]}
                      className="mb-2"
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={18} className={lang === 'en' ? '' : 'hidden'}>
                    <Form.Item {...restField} name={[name, 'titleEn']} label="Title (EN)" className="mb-2">
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24} className={lang === 'vi' ? '' : 'hidden'}>
                    <Form.Item {...restField} name={[name, 'descVi']} label="Mô tả (VI)" className="mb-0">
                      <Input.TextArea rows={2} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} className={lang === 'en' ? '' : 'hidden'}>
                    <Form.Item {...restField} name={[name, 'descEn']} label="Description (EN)" className="mb-0">
                      <Input.TextArea rows={2} />
                    </Form.Item>
                  </Col>
                </Row>
              </div>
            ))}
          </div>
        )}
      </Form.List>

      <Divider titlePlacement="left">Chân trang & Chính sách vận hành</Divider>
      <Row gutter={14} className="items-center">
        <Col xs={24} md={12}>
          <Form.Item name="copyrightText" label="Dòng bản quyền Footer">
            <Input />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>Giờ nhận/trả phòng, bữa sáng & tỷ lệ đặt cọc lấy trực tiếp từ Cài Đặt Khách Sạn.</span>
            <Button
              size="small"
              type="link"
              className="px-0 h-auto inline-flex items-center gap-1"
              onClick={() => navigate('/settings')}
            >
              Mở Cài đặt <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </Col>
      </Row>

      <Space className="mt-2">
        <Button type="primary" htmlType="submit" loading={saving} icon={<Save className="w-4 h-4" />}>
          Lưu nội dung Trang chủ
        </Button>
      </Space>
    </Form>
  );
};
