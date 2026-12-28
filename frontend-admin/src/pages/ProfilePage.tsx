import React, { useState, useEffect } from 'react';
import { Card, Form, Input, Button, Tabs, Tag, Descriptions } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { adminApi } from '@/services/adminApi';
import { ROLE_LABELS } from '@/utils/format';

export const ProfilePage: React.FC = () => {
  const { user, reload } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'info' | 'security'>(
    searchParams.get('tab') === 'security' ? 'security' : 'info'
  );
  const [infoForm] = Form.useForm();
  const [pwForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setActiveTab(searchParams.get('tab') === 'security' ? 'security' : 'info');
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      infoForm.setFieldsValue({
        fullName: user.fullName || '',
        phone: user.phone || '',
      });
    }
  }, [infoForm, user]);

  const handleProfile = async (values: any) => {
    setSaving(true);
    try {
      await adminApi.updateProfile(values);
      reload();
      showToast('success', 'Cập nhật hồ sơ thành công');
    } catch (e) {
      showToast('error', 'Cập nhật thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handlePassword = async (values: { currentPassword: string; newPassword: string }) => {
    setSaving(true);
    try {
      await adminApi.changePassword(values.currentPassword, values.newPassword);
      pwForm.resetFields();
      showToast('success', 'Đổi mật khẩu thành công');
    } catch (e) {
      showToast('error', 'Đổi mật khẩu thất bại', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-bold text-slate-900 dark:text-white m-0">Hồ Sơ Cá Nhân</h1>

      <Card>
        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} className="mb-5">
          <Descriptions.Item label="Mã nhân sự">{user?.employeeCode}</Descriptions.Item>
          <Descriptions.Item label="Tài khoản">@{user?.username}</Descriptions.Item>
          <Descriptions.Item label="Vai trò">
            <div className="flex flex-wrap gap-1">
              {(user?.roles && user.roles.length > 0 ? user.roles : [user?.role || ''])
                .filter(Boolean)
                .map((r) => (
                  <Tag key={r} color={ROLE_LABELS[r]?.color} className="m-0">
                    {ROLE_LABELS[r]?.label || r}
                  </Tag>
                ))}
            </div>
          </Descriptions.Item>
          <Descriptions.Item label="Ca trực">{user?.shift || 'Toàn thời gian'}</Descriptions.Item>
        </Descriptions>

        <Tabs
          activeKey={activeTab}
          onChange={(k) => {
            const nextKey = k === 'security' ? 'security' : 'info';
            setActiveTab(nextKey);
            const nextParams = new URLSearchParams(searchParams);
            if (nextKey === 'security') nextParams.set('tab', 'security');
            else nextParams.delete('tab');
            setSearchParams(nextParams, { replace: true });
          }}
          items={[
            {
              key: 'info',
              label: 'Thông tin cơ bản',
              children: (
                <Form form={infoForm} layout="vertical" onFinish={handleProfile}>
                  <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, message: 'Nhập họ và tên' }]}>
                    <Input autoComplete="name" />
                  </Form.Item>
                  <Form.Item name="phone" label="Số điện thoại">
                    <Input type="tel" autoComplete="tel" />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" loading={saving}>
                    Lưu thông tin
                  </Button>
                </Form>
              ),
            },
            {
              key: 'security',
              label: 'Đổi mật khẩu',
              children: (
                <Form form={pwForm} layout="vertical" onFinish={handlePassword}>
                  <Form.Item
                    name="currentPassword"
                    label="Mật khẩu hiện tại"
                    rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}
                  >
                    <Input.Password autoComplete="current-password" />
                  </Form.Item>
                  <Form.Item
                    name="newPassword"
                    label="Mật khẩu mới (tối thiểu 6 ký tự)"
                    rules={[{ required: true, min: 6, message: 'Mật khẩu mới tối thiểu 6 ký tự' }]}
                  >
                    <Input.Password autoComplete="new-password" />
                  </Form.Item>
                  <Form.Item
                    name="confirmPassword"
                    label="Xác nhận mật khẩu mới"
                    dependencies={['newPassword']}
                    rules={[
                      { required: true, message: 'Vui lòng nhập lại mật khẩu mới' },
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          if (!value || getFieldValue('newPassword') === value) {
                            return Promise.resolve();
                          }
                          return Promise.reject(new Error('Mật khẩu xác nhận không khớp'));
                        },
                      }),
                    ]}
                  >
                    <Input.Password autoComplete="new-password" />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" loading={saving}>
                    Cập nhật mật khẩu
                  </Button>
                </Form>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};
