import React, { useState } from 'react';
import { Alert, Button, Card, Divider, Form, Input, Tag } from 'antd';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { ROLE_LABELS } from '@/utils/format';
import logoLight from '@/assets/logo.png';
import logoDark from '@/assets/logo-dark.png';

const DEMO_ACCOUNTS = [
  { username: 'admin', role: 'hotel_owner' },
  { username: 'manager', role: 'manager' },
  { username: 'letan1', role: 'front_desk' },
  { username: 'buongphong1', role: 'housekeeping' },
  { username: 'bep1', role: 'fnb' },
  { username: 'kythuat1', role: 'maintenance' },
  { username: 'ketoan1', role: 'accounting' },
];

export const LoginPage: React.FC = () => {
  const { user, login, getDefaultPath } = useAuth();
  const { theme } = useTheme();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedUser, setSelectedUser] = useState('admin');

  if (user) {
    return <Navigate to={getDefaultPath()} replace />;
  }

  const handleFinish = async (values: { username: string; password: string }) => {
    setBusy(true);
    setError('');
    try {
      await login(values.username, values.password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePickAccount = async (username: string) => {
    setSelectedUser(username);
    setError('');
    form.setFieldsValue({ username, password: '12345678' });
    await handleFinish({ username, password: '12345678' });
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 flex flex-col items-center justify-center p-5 relative">
      <div className="fixed top-4 right-4">
        <ThemeToggle />
      </div>

      <Card className="w-full max-w-md shadow-sm">
        <div className="flex flex-col items-start gap-2.5 mb-5">
          <img
            src={theme === 'dark' ? logoDark : logoLight}
            alt="DevnMarket"
            className="h-10 w-auto object-contain"
          />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white m-0">Quản trị Hotelix Đà Lạt</h1>
        </div>

        {error && <Alert className="mb-4" type="error" showIcon title={error} />}

        <Form
          form={form}
          layout="vertical"
          initialValues={{ username: 'admin', password: '12345678' }}
          onFinish={handleFinish}
        >
          <Form.Item
            name="username"
            label="Tên đăng nhập hoặc email"
            rules={[{ required: true, message: 'Vui lòng nhập tài khoản.' }]}
          >
            <Input
              placeholder="admin"
              autoComplete="username"
              spellCheck={false}
              autoFocus
              onChange={(e) => setSelectedUser(e.target.value.trim())}
            />
          </Form.Item>
          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }]}
          >
            <Input.Password placeholder="••••••••" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy} size="large">
            Đăng nhập
          </Button>
        </Form>

        <Divider className="my-4 text-xs text-slate-500 dark:text-slate-400">
          Bấm chọn vai trò để đăng nhập ngay (MK: 12345678)
        </Divider>

        <div className="grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((acc) => {
            const meta = ROLE_LABELS[acc.role] || { label: acc.role, color: 'default' };
            const active = selectedUser === acc.username;
            return (
              <button
                key={acc.username}
                type="button"
                disabled={busy}
                onClick={() => handlePickAccount(acc.username)}
                className={`text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer disabled:opacity-60 ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-400/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <Tag color={meta.color} className="m-0 text-[11px]">
                    {meta.label}
                  </Tag>
                </div>
                <div className="mt-1 text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate">
                  {acc.username} / 12345678
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
};
