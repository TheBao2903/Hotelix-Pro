import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router-dom';
import { Alert, Button, Result, Space, Spin } from 'antd';
import { api, ApiError, tokenStore } from '@/services/api';

export interface AuthUser {
  id: string;
  hotelId: number | null;
  employeeCode: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  roles?: string[];
  departmentCode: string;
  shift: string;
  avatar: string;
  permissions?: string[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  error: string;
  reload: () => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (feature: string) => boolean;
  getDefaultPath: () => string;
}

const DEFAULT_ROLE_PERMS: Record<string, string[]> = {
  super_admin: ['dashboard', 'operations', 'reservations', 'rooms', 'tables', 'services', 'qr_studio', 'finance', 'vouchers', 'content', 'staff', 'settings'],
  hotel_owner: ['dashboard', 'operations', 'reservations', 'rooms', 'tables', 'services', 'qr_studio', 'finance', 'vouchers', 'content', 'staff', 'settings'],
  manager: ['dashboard', 'operations', 'reservations', 'rooms', 'tables', 'services', 'qr_studio', 'finance', 'vouchers', 'content', 'staff', 'settings'],
  front_desk: ['dashboard', 'operations', 'reservations', 'rooms', 'tables', 'services', 'qr_studio', 'finance', 'content'],
  housekeeping: ['operations', 'rooms', 'tables'],
  fnb: ['operations', 'tables', 'services'],
  maintenance: ['operations', 'rooms'],
  spa: ['operations', 'services'],
  accounting: ['dashboard', 'reservations', 'rooms', 'tables', 'finance'],
};

const FEATURE_ROUTES: Array<{ feature: string; path: string }> = [
  { feature: 'dashboard', path: '/' },
  { feature: 'operations', path: '/operations' },
  { feature: 'rooms', path: '/rooms' },
  { feature: 'tables', path: '/tables' },
  { feature: 'reservations', path: '/reservations' },
  { feature: 'finance', path: '/finance' },
  { feature: 'services', path: '/services' },
  { feature: 'qr_studio', path: '/qr-studio' },
  { feature: 'vouchers', path: '/vouchers' },
  { feature: 'content', path: '/content' },
  { feature: 'staff', path: '/staff' },
  { feature: 'settings', path: '/settings' },
];

const AuthContext = createContext<AuthContextValue>(null!);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api<AuthUser>('/auth/me')
      .then((u) => {
        if (alive) setUser(u);
      })
      .catch((e) => {
        if (alive) {
          setUser(null);
          if (!(e instanceof ApiError && e.status === 401)) {
            setError(e.message);
          }
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [revision]);

  useEffect(() => {
    const expired = () => setUser(null);
    window.addEventListener('hotelix-auth-expired', expired);
    return () => window.removeEventListener('hotelix-auth-expired', expired);
  }, []);

  const login = async (username: string, password: string) => {
    const data = await api<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    tokenStore.set(data.token);
    setUser(data.user);
    setError('');
  };

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      tokenStore.clear();
      setUser(null);
    }
  };

  const hasPermission = useCallback(
    (feature: string) => {
      if (!user) return false;
      const roleList = (Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role || '']).map((r) =>
        r.toLowerCase()
      );
      if (roleList.includes('super_admin') || roleList.includes('hotel_owner')) return true;
      if (Array.isArray(user.permissions) && user.permissions.length > 0) {
        if (user.permissions.includes(feature)) return true;
        if (feature === 'tables' && (user.permissions.includes('operations') || user.permissions.includes('finance'))) {
          return true;
        }
        return false;
      }
      return roleList.some((r) => (DEFAULT_ROLE_PERMS[r] || ['dashboard', 'operations']).includes(feature));
    },
    [user]
  );

  const getDefaultPath = useCallback(() => {
    for (const item of FEATURE_ROUTES) {
      if (hasPermission(item.feature)) {
        return item.path;
      }
    }
    return '/profile';
  }, [hasPermission]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        reload: () => setRevision((x) => x + 1),
        login,
        logout,
        hasPermission,
        getDefaultPath,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export function AuthGuard() {
  const { user, loading, error, reload, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#f8fafc] dark:bg-slate-950">
        <Spin size="large" />
        <p className="text-xs text-slate-500 dark:text-slate-400 m-0">Đang kiểm tra phiên đăng nhập...</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f8fafc] dark:bg-slate-950">
        <div className="max-w-lg w-full">
          <Alert
            type="error"
            showIcon
            title="Không thể kiểm tra phiên đăng nhập"
            description={error}
            action={
              <Space direction="vertical" size={6}>
                <Button size="small" type="primary" onClick={reload}>
                  Thử lại
                </Button>
                <Button
                  size="small"
                  onClick={async () => {
                    await logout();
                    navigate('/login', { replace: true });
                  }}
                >
                  Đăng nhập lại
                </Button>
              </Space>
            }
          />
        </div>
      </div>
    );
  }
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

export const RoleGuard: React.FC<{ feature: string; children: React.ReactNode }> = ({ feature, children }) => {
  const { hasPermission, getDefaultPath } = useAuth();
  const navigate = useNavigate();

  if (!hasPermission(feature)) {
    return (
      <Result
        status="403"
        title="Không có quyền truy cập"
        subTitle="Tài khoản của bạn chưa được cấp quyền sử dụng phân hệ này theo ma trận phân quyền RBAC."
        extra={
          <Button type="primary" onClick={() => navigate(getDefaultPath(), { replace: true })}>
            Về trang chính
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
};
