import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Table,
  Button,
  Tag,
  Space,
  Card,
  Input,
  Modal,
  Form,
  Tabs,
  Select,
  Popconfirm,
  InputNumber,
  Tooltip,
  Descriptions,
  Row,
  Col,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Plus, Search, Edit2, Trash2, Upload, Eye, CheckCircle2, Image as ImageIcon, X, RefreshCw } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useToast } from '@/context/ToastContext';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIsDesktopLg } from '@/hooks/useViewport';
import { CONTENT_STATUS_LABELS, formatDateTime, buildPagination, resolveAdminAssetUrl } from '@/utils/format';
import { RoomTypesCmsTab } from '@/components/cms/RoomTypesCmsTab';
import { HomeProfileCmsTab } from '@/components/cms/HomeProfileCmsTab';

type CmsTabKey = 'room_types' | 'site' | 'hero_slide' | 'compendium' | 'contact_inquiry';

export const ContentPage: React.FC = () => {
  const { showToast } = useToast();
  const isDesktopLg = useIsDesktopLg();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<CmsTabKey>('room_types');
  const isListTab = activeTab === 'hero_slide' || activeTab === 'compendium' || activeTab === 'contact_inquiry';

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchQuery, setSearchQuery] = useState('');
  const [inquiryStatus, setInquiryStatus] = useState('all');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const imageUrlWatch = Form.useWatch('image', form);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [inquiryModal, setInquiryModal] = useState<any>(null);

  const load = useCallback(async () => {
    if (!isListTab) return;
    setLoading(true);
    try {
      const res = await adminApi.listContent(activeTab, {
        q: debouncedQuery.trim() || undefined,
        status: activeTab === 'contact_inquiry' && inquiryStatus !== 'all' ? inquiryStatus : undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (e) {
      showToast('error', 'Không thể tải nội dung', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [activeTab, isListTab, debouncedQuery, inquiryStatus, page, pageSize, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = useCallback(
    (row?: any) => {
      setEditing(row || null);
      if (row) {
        form.setFieldsValue({
          titleVi: row.titleVi,
          titleEn: row.titleEn,
          status: row.status,
          sortOrder: row.sortOrder,
          image: row.data?.image || '',
          captionVi: row.data?.captionVi || row.data?.bodyVi || '',
          captionEn: row.data?.captionEn || row.data?.bodyEn || '',
        });
      } else {
        form.resetFields();
        form.setFieldsValue({ status: 'published', sortOrder: items.length + 1, image: '' });
      }
      setModalOpen(true);
    },
    [form, items.length]
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminApi.uploadImage(file);
      form.setFieldValue('image', res.url);
      showToast('success', 'Đã tải ảnh lên thành công');
    } catch (err) {
      showToast('error', 'Tải ảnh thất bại', (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (values: any) => {
    if (!isListTab) return;
    setSaving(true);
    try {
      const dataObj =
        activeTab === 'hero_slide'
          ? { image: values.image || '', captionVi: values.captionVi || '', captionEn: values.captionEn || '' }
          : { bodyVi: values.captionVi || '', bodyEn: values.captionEn || '' };
      await adminApi.saveContent(activeTab, editing?.id || null, {
        titleVi: values.titleVi,
        titleEn: values.titleEn,
        status: values.status,
        sortOrder: values.sortOrder || 0,
        data: dataObj,
      });
      showToast('success', 'Đã lưu nội dung');
      setModalOpen(false);
      load();
    } catch (e) {
      showToast('error', 'Lưu thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkReplied = useCallback(
    async (row: any) => {
      setBusyId(row.id);
      try {
        await adminApi.saveContent('contact_inquiry', row.id, {
          titleVi: row.titleVi,
          titleEn: row.titleEn,
          status: 'replied',
          sortOrder: row.sortOrder || 0,
          data: { ...(row.data || {}), handled: true },
        });
        showToast('success', 'Đã đánh dấu đã phản hồi khách');
        setInquiryModal(null);
        load();
      } catch (e) {
        showToast('error', 'Cập nhật thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [load, showToast]
  );

  const handleDelete = useCallback(
    async (id: number) => {
      if (!isListTab) return;
      setBusyId(id);
      try {
        await adminApi.deleteContent(activeTab, id);
        showToast('success', 'Đã xóa nội dung');
        load();
      } catch (e) {
        showToast('error', 'Xóa nội dung thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [activeTab, isListTab, load, showToast]
  );

  const columns = useMemo<ColumnsType<any>>(
    () => [
      ...(activeTab === 'hero_slide'
        ? [
            {
              title: 'Ảnh',
              key: 'thumb',
              width: 96,
              render: (_: any, r: any) =>
                r.data?.image ? (
                  <img
                    src={resolveAdminAssetUrl(r.data.image)}
                    alt={r.titleVi}
                    className="w-20 h-12 rounded-md object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-20 h-12 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                ),
            },
          ]
        : []),
      {
        title: 'Tiêu đề (VI / EN)',
        key: 'title',
        render: (_: any, r: any) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">{r.titleVi}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{r.titleEn}</div>
          </div>
        ),
      },
      {
        title: 'Chi tiết',
        key: 'detail',
        render: (_: any, r: any) => {
          if (activeTab === 'contact_inquiry') {
            return (
              <div className="text-xs">
                <div>
                  <strong>{r.data?.fullName}</strong> · {r.data?.phone} {r.data?.email ? `· ${r.data.email}` : ''}
                </div>
                <div className="text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">{r.data?.message}</div>
              </div>
            );
          }
          return (
            <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
              {r.data?.captionVi || r.data?.bodyVi || '—'}
            </div>
          );
        },
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        key: 'status',
        width: 126,
        render: (s: string) => {
          const meta = CONTENT_STATUS_LABELS[s] || { label: s, color: 'default' };
          return (
            <Tag color={meta.color} className="m-0">
              {meta.label}
            </Tag>
          );
        },
      },
      {
        title: 'Cập nhật',
        dataIndex: 'updatedAt',
        key: 'updatedAt',
        width: 145,
        render: (v: string) => <span className="text-xs tabular-nums">{formatDateTime(v)}</span>,
      },
      {
        title: 'Thao tác',
        key: 'actions',
        fixed: isDesktopLg ? 'right' : undefined,
        width: 120,
        render: (_: any, r: any) => (
          <Space size="small">
            {activeTab === 'contact_inquiry' ? (
              <>
                <Tooltip title="Xem nội dung liên hệ">
                  <Button
                    size="small"
                    aria-label={`Xem liên hệ ${r.titleVi}`}
                    icon={<Eye className="w-3.5 h-3.5" />}
                    onClick={() => setInquiryModal(r)}
                  />
                </Tooltip>
                {r.status !== 'replied' && (
                  <Tooltip title="Đánh dấu đã phản hồi">
                    <Button
                      size="small"
                      loading={busyId === r.id}
                      aria-label={`Đánh dấu đã phản hồi ${r.titleVi}`}
                      icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                      onClick={() => handleMarkReplied(r)}
                    />
                  </Tooltip>
                )}
              </>
            ) : (
              <Tooltip title="Chỉnh sửa nội dung">
                <Button
                  size="small"
                  aria-label={`Chỉnh sửa ${r.titleVi}`}
                  icon={<Edit2 className="w-3.5 h-3.5" />}
                  onClick={() => openModal(r)}
                />
              </Tooltip>
            )}
            <Popconfirm title="Xóa mục nội dung này?" onConfirm={() => handleDelete(r.id)}>
              <Tooltip title="Xóa nội dung">
                <Button
                  size="small"
                  danger
                  loading={busyId === r.id}
                  aria-label={`Xóa ${r.titleVi}`}
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                />
              </Tooltip>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [activeTab, busyId, handleDelete, handleMarkReplied, isDesktopLg, openModal]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Nội Dung Website (CMS)</h1>
        {(activeTab === 'hero_slide' || activeTab === 'compendium') && (
          <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
            Thêm mục mới
          </Button>
        )}
      </div>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={activeTab}
          onChange={(k) => {
            setActiveTab(k as CmsTabKey);
            setPage(1);
          }}
          items={[
            { key: 'room_types', label: 'Hạng phòng & Bảng giá' },
            { key: 'site', label: 'Trang chủ & Tiện ích' },
            { key: 'hero_slide', label: 'Ảnh Hero Slideshow' },
            { key: 'compendium', label: 'Cẩm nang số (QR Phòng)' },
            { key: 'contact_inquiry', label: 'Hộp thư Liên hệ' },
          ]}
          className="mb-3"
        />

        {activeTab === 'room_types' ? (
          <RoomTypesCmsTab />
        ) : activeTab === 'site' ? (
          <HomeProfileCmsTab />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <Input
                  allowClear
                  aria-label="Tìm tiêu đề nội dung"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tìm tiêu đề…"
                  prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
                  className="w-full sm:w-64"
                />
                {activeTab === 'contact_inquiry' && (
                  <Select
                    aria-label="Lọc trạng thái liên hệ"
                    value={inquiryStatus}
                    onChange={(v) => {
                      setInquiryStatus(v);
                      setPage(1);
                    }}
                    className="w-44"
                    options={[
                      { value: 'all', label: 'Mọi trạng thái' },
                      { value: 'new', label: 'Chờ phản hồi' },
                      { value: 'replied', label: 'Đã phản hồi' },
                    ]}
                  />
                )}
              </div>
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
              pagination={buildPagination(page, pageSize, total, (p, ps) => {
                setPage(p);
                setPageSize(ps);
              })}
            />
          </>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa nội dung' : 'Thêm nội dung mới'}
        width={620}
        footer={
          <Space>
            <Button onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              Lưu nội dung
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          {activeTab === 'hero_slide' && (
            <Form.Item label="Hình ảnh slide" className="mb-4">
              <Form.Item name="image" noStyle>
                <Input type="hidden" />
              </Form.Item>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Chọn ảnh slide"
                className="sr-only"
                onChange={handleUpload}
              />
              {imageUrlWatch ? (
                <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 h-44">
                  <img
                    src={resolveAdminAssetUrl(imageUrlWatch)}
                    alt="Xem trước ảnh"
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
                        aria-label="Xóa ảnh slide"
                        icon={<X className="w-3.5 h-3.5" />}
                        onClick={() => form.setFieldValue('image', '')}
                      />
                    </Tooltip>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 py-6 px-4 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-5 h-5 text-indigo-500" />
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {uploading ? 'Đang tải ảnh lên…' : 'Bấm để tải ảnh lên'}
                  </span>
                  <span className="text-[11px] text-slate-500">JPG, PNG, WEBP · tối đa 5MB</span>
                </button>
              )}
            </Form.Item>
          )}
          <Form.Item
            name="titleVi"
            label="Tiêu đề tiếng Việt"
            rules={[{ required: true, message: 'Nhập tiêu đề tiếng Việt' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="titleEn" label="Tiêu đề tiếng Anh">
            <Input />
          </Form.Item>
          <Form.Item name="captionVi" label="Nội dung / Mô tả (VI)">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="captionEn" label="Nội dung / Mô tả (EN)">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={12}>
              <Form.Item name="status" label="Trạng thái">
                <Select
                  options={[
                    { value: 'published', label: 'Đang hiển thị' },
                    { value: 'draft', label: 'Bản nháp' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={12}>
              <Form.Item name="sortOrder" label="Thứ tự hiển thị">
                <InputNumber min={0} className="w-full" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        open={Boolean(inquiryModal)}
        onCancel={() => setInquiryModal(null)}
        title="Chi tiết liên hệ từ khách hàng"
        footer={
          <Space>
            {inquiryModal && inquiryModal.status !== 'replied' && (
              <Button
                type="primary"
                loading={busyId === inquiryModal.id}
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                onClick={() => handleMarkReplied(inquiryModal)}
              >
                Đánh dấu đã phản hồi
              </Button>
            )}
            <Button onClick={() => setInquiryModal(null)}>Đóng</Button>
          </Space>
        }
      >
        {inquiryModal && (
          <Descriptions bordered size="small" column={1}>
            <Descriptions.Item label="Họ tên">{inquiryModal.data?.fullName || '—'}</Descriptions.Item>
            <Descriptions.Item label="Số điện thoại">{inquiryModal.data?.phone || '—'}</Descriptions.Item>
            <Descriptions.Item label="Email">{inquiryModal.data?.email || '—'}</Descriptions.Item>
            <Descriptions.Item label="Thời gian gửi">{formatDateTime(inquiryModal.updatedAt)}</Descriptions.Item>
            <Descriptions.Item label="Trạng thái">
              <Tag color={CONTENT_STATUS_LABELS[inquiryModal.status]?.color}>
                {CONTENT_STATUS_LABELS[inquiryModal.status]?.label || inquiryModal.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Nội dung lời nhắn">
              <div className="whitespace-pre-wrap">{inquiryModal.data?.message || '—'}</div>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </div>
  );
};
