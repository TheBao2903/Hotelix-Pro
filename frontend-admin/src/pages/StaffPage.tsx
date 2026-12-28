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
  Switch,
  Tabs,
  Popconfirm,
  Checkbox,
  Row,
  Col,
  Alert,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Plus, Search, Edit2, KeyRound, Trash2, ShieldCheck, RefreshCw } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { CredentialHandoffModal, CredentialHandoffData } from '@/components/common/CredentialHandoffModal';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIsDesktopLg } from '@/hooks/useViewport';
import { ROLE_LABELS, buildPagination } from '@/utils/format';

const PERMISSION_FEATURES = [
  { key: 'dashboard', label: 'Tổng quan vận hành' },
  { key: 'operations', label: 'Yêu cầu QR phòng' },
  { key: 'reservations', label: 'Đặt phòng trực tuyến' },
  { key: 'rooms', label: 'Phòng & Lưu trú' },
  { key: 'services', label: 'Dịch vụ nội khu' },
  { key: 'qr_studio', label: 'QR Studio' },
  { key: 'finance', label: 'Tài chính & Giao dịch' },
  { key: 'vouchers', label: 'Ưu đãi & Voucher' },
  { key: 'content', label: 'Nội dung Website (CMS)' },
  { key: 'staff', label: 'Nhân sự & Phân quyền' },
  { key: 'settings', label: 'Cài đặt khách sạn' },
];

const MATRIX_ROLES = ['hotel_owner', 'manager', 'front_desk', 'housekeeping', 'fnb', 'maintenance', 'accounting'];
const OWNER_ASSIGNABLE_ROLES = ['manager', 'front_desk', 'housekeeping', 'fnb', 'maintenance', 'accounting'];
const MANAGER_ASSIGNABLE_ROLES = ['front_desk', 'housekeeping', 'fnb', 'maintenance', 'accounting'];

export const StaffPage: React.FC = () => {
  const { user, reload: reloadAuth } = useAuth();
  const { showToast } = useToast();
  const isDesktopLg = useIsDesktopLg();
  const currentUserRoles = useMemo(
    () => (Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role || '']),
    [user?.role, user?.roles]
  );
  const isTopAdmin = currentUserRoles.some((r) => ['super_admin', 'hotel_owner'].includes(r));

  const [activeTab, setActiveTab] = useState<'list' | 'matrix'>('list');
  const [loading, setLoading] = useState(false);
  const [staff, setStaff] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, 300);
  const [roleFilter, setRoleFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<CredentialHandoffData | null>(null);

  const [permError, setPermError] = useState('');
  const [matrixDirty, setMatrixDirty] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, string[]>>({
    hotel_owner: PERMISSION_FEATURES.map((f) => f.key),
    manager: PERMISSION_FEATURES.map((f) => f.key),
    front_desk: ['dashboard', 'operations', 'reservations', 'rooms', 'services', 'qr_studio', 'finance', 'content'],
    housekeeping: ['operations', 'rooms'],
    fnb: ['operations', 'services'],
    maintenance: ['operations', 'rooms'],
    accounting: ['dashboard', 'reservations', 'rooms', 'finance'],
  });

  useEffect(() => {
    if (!matrixDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [matrixDirty]);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listStaff({
        q: debouncedQuery.trim() || undefined,
        role: roleFilter,
      });
      setStaff(res || []);
    } catch (e) {
      showToast('error', 'Không thể tải danh sách nhân sự', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, roleFilter, showToast]);

  const loadPermissions = useCallback(async () => {
    setPermError('');
    try {
      const res = await adminApi.getPermissions();
      if (res?.permissions && Object.keys(res.permissions).length > 0) {
        setPermissions((prev) => ({ ...prev, ...res.permissions }));
      }
      setMatrixDirty(false);
    } catch (e) {
      setPermError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    loadPermissions();
  }, [loadPermissions]);

  const openModal = useCallback(
    (row?: any) => {
      setEditing(row || null);
      if (row) {
        const rowRoles = Array.isArray(row.roles) && row.roles.length > 0 ? row.roles : [row.role || 'front_desk'];
        form.setFieldsValue({ ...row, roles: rowRoles });
      } else {
        form.resetFields();
        form.setFieldsValue({
          roles: ['front_desk'],
          shift: 'Ca Ngày (07:00 - 16:00)',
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
        roles: Array.isArray(values.roles) && values.roles.length > 0 ? values.roles : ['front_desk'],
      };
      if (editing) {
        await adminApi.updateStaff(editing.id, payload);
        showToast('success', 'Đã cập nhật tài khoản nhân sự');
      } else {
        await adminApi.createStaff(payload);
        showToast('success', 'Đã tạo tài khoản nhân sự mới');
      }
      setModalOpen(false);
      loadStaff();
    } catch (e) {
      showToast('error', 'Lưu nhân sự thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleInlineRolesChange = useCallback(
    async (row: any, nextRoles: string[]) => {
      if (!nextRoles || nextRoles.length === 0) {
        showToast('warning', 'Nhân sự cần ít nhất 1 vai trò');
        return;
      }
      const prevStaff = staff;
      setStaff((list) =>
        list.map((item) => (item.id === row.id ? { ...item, role: nextRoles[0], roles: nextRoles } : item))
      );
      setBusyId(row.id);
      try {
        const updated = await adminApi.updateStaff(row.id, { roles: nextRoles });
        setStaff((list) =>
          list.map((item) =>
            item.id === row.id
              ? {
                  ...item,
                  role: updated?.role || nextRoles[0],
                  roles: Array.isArray(updated?.roles) ? updated.roles : nextRoles,
                }
              : item
          )
        );
        if (row.id === user?.id) {
          reloadAuth();
        }
        showToast('success', `Đã cập nhật vai trò cho ${row.fullName}`);
      } catch (e) {
        setStaff(prevStaff);
        showToast('error', 'Cập nhật vai trò thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [reloadAuth, showToast, staff, user?.id]
  );

  const handleResetPw = useCallback(
    async (row: any) => {
      setBusyId(row.id);
      try {
        const res = await adminApi.resetStaffPassword(row.id);
        setHandoff({
          kind: 'password',
          title: 'Đã đặt lại mật khẩu nhân sự',
          subtitle: 'Phiên đăng nhập cũ đã bị thu hồi. Gửi mật khẩu tạm bên dưới để nhân sự đổi lại.',
          credentialLabel: 'MẬT KHẨU TẠM MỚI',
          credentialValue: String(res.password || ''),
          guestOrStaffName: row.fullName,
          username: row.username,
        });
      } catch (e) {
        showToast('error', 'Đặt lại mật khẩu thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [showToast]
  );

  const handleToggle = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await adminApi.toggleStaff(id);
        showToast('success', 'Đã cập nhật trạng thái hoạt động');
        loadStaff();
      } catch (e) {
        showToast('error', 'Cập nhật trạng thái thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [loadStaff, showToast]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await adminApi.deleteStaff(id);
        showToast('success', 'Đã xóa tài khoản');
        loadStaff();
      } catch (e) {
        showToast('error', 'Xóa tài khoản thất bại', (e as Error).message);
      } finally {
        setBusyId(null);
      }
    },
    [loadStaff, showToast]
  );

  const handleSaveMatrix = async () => {
    setSaving(true);
    try {
      await adminApi.savePermissions(permissions);
      setMatrixDirty(false);
      reloadAuth();
      showToast('success', 'Đã lưu & áp dụng ma trận phân quyền');
    } catch (e) {
      showToast('error', 'Lưu ma trận thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleTabSwitch = (nextKey: string) => {
    if (activeTab === 'matrix' && matrixDirty && nextKey !== 'matrix') {
      Modal.confirm({
        title: 'Ma trận phân quyền chưa được lưu',
        content: 'Nếu chuyển tab bây giờ, các thay đổi vừa tích chọn sẽ không được áp dụng.',
        okText: 'Bỏ thay đổi',
        cancelText: 'Ở lại để lưu',
        onOk: () => {
          loadPermissions();
          setActiveTab(nextKey as 'list' | 'matrix');
        },
      });
      return;
    }
    setActiveTab(nextKey as 'list' | 'matrix');
  };

  const assignableOptions = useMemo(
    () =>
      (isTopAdmin ? OWNER_ASSIGNABLE_ROLES : MANAGER_ASSIGNABLE_ROLES).map((r) => ({
        value: r,
        label: ROLE_LABELS[r]?.label || r,
      })),
    [isTopAdmin]
  );

  const columns = useMemo<ColumnsType<any>>(
    () => [
      {
        title: 'Mã NV',
        dataIndex: 'employeeCode',
        key: 'employeeCode',
        width: 88,
        render: (v: string) => <span className="font-mono font-semibold text-xs">{v}</span>,
      },
      {
        title: 'Nhân sự',
        key: 'fullName',
        render: (_: any, r: any) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {r.fullName}
              {r.id === user?.id && (
                <Tag color="blue" className="ml-1.5 m-0">
                  Bạn
                </Tag>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              @{r.username} · {r.email}
            </div>
          </div>
        ),
      },
      {
        title: 'Vai trò',
        dataIndex: 'roles',
        key: 'roles',
        width: 280,
        render: (_: any, r: any) => {
          const rowRoles: string[] = Array.isArray(r.roles) && r.roles.length > 0 ? r.roles : [r.role || 'front_desk'];
          const rowLocked = rowRoles.includes('hotel_owner') || (!isTopAdmin && rowRoles.includes('manager'));
          if (rowLocked) {
            return (
              <div className="flex flex-wrap gap-1 px-1">
                {rowRoles.map((roleKey) => (
                  <Tag key={roleKey} color={ROLE_LABELS[roleKey]?.color} className="m-0">
                    {ROLE_LABELS[roleKey]?.label || roleKey}
                  </Tag>
                ))}
              </div>
            );
          }

          return (
            <Select
              mode="multiple"
              size="small"
              variant="borderless"
              aria-label={`Chọn vai trò cho ${r.fullName}`}
              value={rowRoles}
              loading={busyId === r.id}
              disabled={busyId === r.id}
              options={assignableOptions}
              placeholder="Chọn vai trò"
              className="w-full min-w-[200px] border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 rounded-md px-1 transition-colors"
              onChange={(vals: string[]) => handleInlineRolesChange(r, vals)}
              tagRender={(props) => {
                const val = String(props.value);
                const meta = ROLE_LABELS[val] || { label: val, color: 'default' };
                const canClose = props.closable && rowRoles.length > 1;
                return (
                  <Tag
                    color={meta.color}
                    closable={canClose}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClose={props.onClose}
                    className="m-0 mr-1 my-0.5"
                  >
                    {meta.label}
                  </Tag>
                );
              }}
            />
          );
        },
      },
      {
        title: 'Ca trực',
        dataIndex: 'shift',
        key: 'shift',
        width: 175,
        render: (v: string) => <span className="text-xs text-slate-600 dark:text-slate-300">{v}</span>,
      },
      {
        title: 'Hoạt động',
        dataIndex: 'isActive',
        key: 'isActive',
        width: 92,
        render: (active: boolean, r: any) => {
          const rowRoles: string[] = Array.isArray(r.roles) ? r.roles : [r.role];
          const isProtected =
            rowRoles.includes('hotel_owner') || (!isTopAdmin && rowRoles.includes('manager')) || r.id === user?.id;
          return (
            <Switch
              checked={active}
              disabled={isProtected}
              loading={busyId === r.id}
              aria-label={`Bật hoặc khóa tài khoản ${r.fullName}`}
              size="small"
              onChange={() => handleToggle(r.id)}
            />
          );
        },
      },
      {
        title: 'Thao tác',
        key: 'actions',
        fixed: isDesktopLg ? 'right' : undefined,
        width: 126,
        render: (_: any, r: any) => {
          const rowRoles: string[] = Array.isArray(r.roles) ? r.roles : [r.role];
          const canManageRow = isTopAdmin || (!rowRoles.includes('hotel_owner') && !rowRoles.includes('manager'));
          const isProtected = rowRoles.includes('hotel_owner') || r.id === user?.id;
          if (!canManageRow) {
            return <span className="text-xs text-slate-400">—</span>;
          }
          return (
            <Space size="small">
              <Tooltip title="Cập nhật thông tin nhân sự">
                <Button
                  size="small"
                  aria-label={`Sửa nhân sự ${r.fullName}`}
                  icon={<Edit2 className="w-3.5 h-3.5" />}
                  onClick={() => openModal(r)}
                />
              </Tooltip>
              <Popconfirm
                title={`Đặt lại mật khẩu cho ${r.fullName}?`}
                description="Tài khoản sẽ bị đăng xuất khỏi các thiết bị hiện tại."
                onConfirm={() => handleResetPw(r)}
              >
                <Tooltip title="Đặt lại mật khẩu">
                  <Button
                    size="small"
                    loading={busyId === r.id}
                    aria-label={`Đặt lại mật khẩu ${r.fullName}`}
                    icon={<KeyRound className="w-3.5 h-3.5" />}
                  />
                </Tooltip>
              </Popconfirm>
              {!isProtected && (
                <Popconfirm title={`Xóa tài khoản ${r.fullName}?`} onConfirm={() => handleDelete(r.id)}>
                  <Tooltip title="Xóa tài khoản">
                    <Button
                      size="small"
                      danger
                      loading={busyId === r.id}
                      aria-label={`Xóa tài khoản ${r.fullName}`}
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                    />
                  </Tooltip>
                </Popconfirm>
              )}
            </Space>
          );
        },
      },
    ],
    [
      assignableOptions,
      busyId,
      handleDelete,
      handleInlineRolesChange,
      handleResetPw,
      handleToggle,
      isDesktopLg,
      isTopAdmin,
      openModal,
      user?.id,
    ]
  );

  const editingIsOwner = Boolean(
    editing && ((Array.isArray(editing.roles) && editing.roles.includes('hotel_owner')) || editing.role === 'hotel_owner')
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Nhân Sự & Phân Quyền</h1>
        {activeTab === 'list' ? (
          <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
            Cấp tài khoản nhân sự
          </Button>
        ) : (
          <Space>
            {matrixDirty && <Tag color="warning">Chưa lưu</Tag>}
            <Button
              type="primary"
              icon={<ShieldCheck className="w-4 h-4" />}
              loading={saving}
              disabled={Boolean(permError)}
              onClick={handleSaveMatrix}
            >
              Lưu & Áp dụng
            </Button>
          </Space>
        )}
      </div>

      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Tabs
          activeKey={activeTab}
          onChange={handleTabSwitch}
          items={[
            { key: 'list', label: 'Danh sách nhân sự' },
            {
              key: 'matrix',
              label: matrixDirty ? 'Ma trận phân quyền *' : 'Ma trận phân quyền',
            },
          ]}
          className="mb-3"
        />

        {activeTab === 'list' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <Space wrap className="w-full sm:w-auto">
                <Input
                  allowClear
                  aria-label="Tìm nhân sự"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tìm tên, tài khoản, email…"
                  prefix={<Search className="w-3.5 h-3.5 text-slate-400" />}
                  className="w-full sm:w-60"
                />
                <Select
                  aria-label="Lọc theo vai trò"
                  value={roleFilter}
                  onChange={(v) => {
                    setRoleFilter(v);
                    setPage(1);
                  }}
                  className="w-44"
                  options={[
                    { value: 'all', label: 'Mọi vai trò' },
                    ...MATRIX_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r]?.label || r })),
                  ]}
                />
              </Space>

              <Button icon={<RefreshCw className="w-3.5 h-3.5" />} loading={loading} onClick={loadStaff}>
                Làm mới
              </Button>
            </div>

            <Table
              size="middle"
              loading={loading}
              rowKey="id"
              columns={columns}
              dataSource={staff}
              scroll={{ x: 'max-content' }}
              pagination={buildPagination(page, pageSize, staff.length, (p, ps) => {
                setPage(p);
                setPageSize(ps);
              })}
            />
          </>
        ) : (
          <div className="space-y-3">
            {permError && (
              <Alert
                type="error"
                showIcon
                title="Không thể tải ma trận phân quyền"
                description={permError}
                action={
                  <Button size="small" onClick={loadPermissions}>
                    Thử lại
                  </Button>
                }
              />
            )}
            <Table
              size="small"
              pagination={false}
              rowKey="key"
              scroll={{ x: 'max-content' }}
              dataSource={PERMISSION_FEATURES}
              columns={[
                {
                  title: 'Phân hệ chức năng',
                  dataIndex: 'label',
                  key: 'label',
                  fixed: isDesktopLg ? 'left' : undefined,
                  width: 210,
                },
                ...MATRIX_ROLES.map((role) => ({
                  title: ROLE_LABELS[role]?.label || role,
                  key: role,
                  align: 'center' as const,
                  render: (_: any, feat: { key: string; label: string }) => {
                    const checked = (permissions[role] || []).includes(feat.key);
                    return (
                      <Checkbox
                        checked={checked}
                        disabled={role === 'hotel_owner' || (!isTopAdmin && role === 'manager')}
                        aria-label={`Quyền ${feat.label} cho vai trò ${ROLE_LABELS[role]?.label || role}`}
                        onChange={(e) => {
                          const list = permissions[role] || [];
                          const next = e.target.checked
                            ? Array.from(new Set([...list, feat.key]))
                            : list.filter((k) => k !== feat.key);
                          setPermissions((prev) => ({ ...prev, [role]: next }));
                          setMatrixDirty(true);
                        }}
                      />
                    );
                  },
                })),
              ]}
            />
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={editing ? 'Cập nhật nhân sự' : 'Cấp tài khoản nhân sự mới'}
        width={600}
        footer={
          <Space>
            <Button onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              {editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, message: 'Nhập họ tên' }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="username"
                label="Tên đăng nhập"
                rules={[{ required: true, message: 'Nhập tên đăng nhập' }]}
              >
                <Input spellCheck={false} disabled={Boolean(editing)} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[{ required: true, type: 'email', message: 'Email không hợp lệ' }]}
              >
                <Input type="email" spellCheck={false} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="phone" label="Số điện thoại">
                <Input type="tel" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={14}>
              <Form.Item
                name="roles"
                label="Vai trò"
                rules={[{ required: true, type: 'array', min: 1, message: 'Chọn ít nhất 1 vai trò' }]}
              >
                <Select
                  mode="multiple"
                  disabled={editingIsOwner}
                  placeholder="Chọn một hoặc nhiều vai trò"
                  options={
                    editingIsOwner
                      ? MATRIX_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r]?.label || r }))
                      : assignableOptions
                  }
                  tagRender={(props) => {
                    const val = String(props.value);
                    const meta = ROLE_LABELS[val] || { label: val, color: 'default' };
                    return (
                      <Tag
                        color={meta.color}
                        closable={props.closable && !editingIsOwner}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onClose={props.onClose}
                        className="m-0 mr-1 my-0.5"
                      >
                        {meta.label}
                      </Tag>
                    );
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="shift" label="Ca trực">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="password"
            label={editing ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo'}
            rules={editing ? [] : [{ min: 6, message: 'Mật khẩu tối thiểu 6 ký tự' }]}
          >
            <Input.Password placeholder="Tối thiểu 6 ký tự…" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>

      <CredentialHandoffModal data={handoff} onClose={() => setHandoff(null)} />
    </div>
  );
};
