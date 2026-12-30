import React, { Suspense, lazy } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider, App as AntdApp, Spin, theme as antdTheme } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, AuthGuard, RoleGuard, useAuth } from './context/AuthContext';
import { LiveOpsProvider } from './context/LiveOpsContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AdminLayout } from './components/layout/AdminLayout';

function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await loader();
      sessionStorage.removeItem('hotelix_chunk_reloaded');
      return mod;
    } catch (err) {
      const hasReloaded = sessionStorage.getItem('hotelix_chunk_reloaded') === '1';
      if (!hasReloaded) {
        sessionStorage.setItem('hotelix_chunk_reloaded', '1');
        window.location.reload();
        return new Promise<{ default: T }>(() => undefined);
      }
      throw err;
    }
  });
}

const LoginPage = lazyWithRetry(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazyWithRetry(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const OperationsPage = lazyWithRetry(() => import('./pages/OperationsPage').then((m) => ({ default: m.OperationsPage })));
const ReservationsPage = lazyWithRetry(() => import('./pages/ReservationsPage').then((m) => ({ default: m.ReservationsPage })));
const RoomsPage = lazyWithRetry(() => import('./pages/RoomsPage').then((m) => ({ default: m.RoomsPage })));
const TablesPage = lazyWithRetry(() => import('./pages/TablesPage').then((m) => ({ default: m.TablesPage })));
const ServicesPage = lazyWithRetry(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const QrStudioPage = lazyWithRetry(() => import('./pages/QrStudioPage').then((m) => ({ default: m.QrStudioPage })));
const FinancePage = lazyWithRetry(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const VouchersPage = lazyWithRetry(() => import('./pages/VouchersPage').then((m) => ({ default: m.VouchersPage })));
const ContentPage = lazyWithRetry(() => import('./pages/ContentPage').then((m) => ({ default: m.ContentPage })));
const StaffPage = lazyWithRetry(() => import('./pages/StaffPage').then((m) => ({ default: m.StaffPage })));
const SettingsPage = lazyWithRetry(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ProfilePage = lazyWithRetry(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

const PageLoader: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center">
    <Spin size="large" />
  </div>
);

const HomeEntry: React.FC = () => {
  const { hasPermission, getDefaultPath } = useAuth();
  if (hasPermission('dashboard')) {
    return <DashboardPage />;
  }
  return <Navigate to={getDefaultPath()} replace />;
};

const AdminAppContent: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <ConfigProvider
      locale={viVN}
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: isDark ? '#818cf8' : '#4f46e5',
          colorInfo: isDark ? '#60a5fa' : '#2563eb',
          colorSuccess: isDark ? '#34d399' : '#10b981',
          colorWarning: isDark ? '#fbbf24' : '#f59e0b',
          colorError: isDark ? '#f87171' : '#ef4444',
          colorBgBase: isDark ? '#090d16' : '#ffffff',
          colorBgLayout: isDark ? '#090d16' : '#f8fafc',
          colorBgContainer: isDark ? '#141d2e' : '#ffffff',
          colorBgElevated: isDark ? '#1a2438' : '#ffffff',
          colorBorder: isDark ? '#2e3d54' : '#e2e8f0',
          colorBorderSecondary: isDark ? '#222f42' : '#f1f5f9',
          colorText: isDark ? '#f8fafc' : '#1e293b',
          colorTextSecondary: isDark ? '#cbd5e1' : '#475569',
          colorTextTertiary: isDark ? '#94a3b8' : '#64748b',
          colorTextPlaceholder: isDark ? '#94a3b8' : '#64748b',
          fontFamily: "'Be Vietnam Pro', 'Plus Jakarta Sans', sans-serif",
          borderRadius: 8,
          fontSize: 13,
          wireframe: false,
        },
        components: {
          Table: {
            headerBg: isDark ? '#0d131f' : '#f8fafc',
            headerColor: isDark ? '#f8fafc' : '#334155',
            headerSortActiveBg: isDark ? '#1e2d44' : '#f1f5f9',
            headerSortHoverBg: isDark ? '#1e2d44' : '#f1f5f9',
            rowHoverBg: isDark ? '#1e2b40' : '#f8fafc',
            borderColor: isDark ? '#222f42' : '#e2e8f0',
            cellPaddingBlock: 12,
            cellPaddingInline: 16,
          },
          Card: {
            colorBorderSecondary: isDark ? '#222f42' : '#e2e8f0',
            colorBgContainer: isDark ? '#141d2e' : '#ffffff',
          },
          Button: {
            borderRadius: 6,
            fontWeight: 500,
          },
          Modal: {
            contentBg: isDark ? '#141d2e' : '#ffffff',
            headerBg: isDark ? '#141d2e' : '#ffffff',
            titleColor: isDark ? '#f8fafc' : '#1e293b',
            borderRadiusLG: 12,
          },
          Input: {
            colorBgContainer: isDark ? '#0d131f' : '#ffffff',
            colorBorder: isDark ? '#2e3d54' : '#cbd5e1',
            colorText: isDark ? '#f8fafc' : '#1e293b',
          },
          InputNumber: {
            colorBgContainer: isDark ? '#0d131f' : '#ffffff',
            colorBorder: isDark ? '#2e3d54' : '#cbd5e1',
            colorText: isDark ? '#f8fafc' : '#1e293b',
          },
          Select: {
            colorBgContainer: isDark ? '#0d131f' : '#ffffff',
            colorBorder: isDark ? '#2e3d54' : '#cbd5e1',
            colorText: isDark ? '#f8fafc' : '#1e293b',
            optionSelectedBg: isDark ? '#2e3d54' : '#e0e7ff',
          },
          Tabs: {
            itemColor: isDark ? '#cbd5e1' : '#64748b',
            itemSelectedColor: isDark ? '#818cf8' : '#4f46e5',
            itemHoverColor: isDark ? '#ffffff' : '#334155',
          },
          Descriptions: {
            labelBg: isDark ? '#0d131f' : '#f8fafc',
            titleColor: isDark ? '#f8fafc' : '#1e293b',
            contentColor: isDark ? '#e2e8f0' : '#334155',
          },
          Pagination: {
            itemBg: isDark ? '#141d2e' : '#ffffff',
            itemActiveBg: isDark ? '#6366f1' : '#4f46e5',
            itemActiveColor: '#ffffff',
          },
        },
      }}
    >
      <AntdApp>
        <ToastProvider>
          <ErrorBoundary>
            <HashRouter>
              <AuthProvider>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route element={<AuthGuard />}>
                      <Route
                        path="/"
                        element={
                          <LiveOpsProvider>
                            <AdminLayout />
                          </LiveOpsProvider>
                        }
                      >
                        <Route index element={<HomeEntry />} />
                        <Route path="dashboard" element={<Navigate to="/" replace />} />
                        <Route
                          path="operations"
                          element={
                            <RoleGuard feature="operations">
                              <OperationsPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="reservations"
                          element={
                            <RoleGuard feature="reservations">
                              <ReservationsPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="rooms"
                          element={
                            <RoleGuard feature="rooms">
                              <RoomsPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="tables"
                          element={
                            <RoleGuard feature="tables">
                              <TablesPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="services"
                          element={
                            <RoleGuard feature="services">
                              <ServicesPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="qr-studio"
                          element={
                            <RoleGuard feature="qr_studio">
                              <QrStudioPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="finance"
                          element={
                            <RoleGuard feature="finance">
                              <FinancePage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="vouchers"
                          element={
                            <RoleGuard feature="vouchers">
                              <VouchersPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="content"
                          element={
                            <RoleGuard feature="content">
                              <ContentPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="staff"
                          element={
                            <RoleGuard feature="staff">
                              <StaffPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="settings"
                          element={
                            <RoleGuard feature="settings">
                              <SettingsPage />
                            </RoleGuard>
                          }
                        />
                        <Route
                          path="settings/notifications"
                          element={<Navigate to="/settings?tab=notifications" replace />}
                        />
                        <Route
                          path="notifications"
                          element={<Navigate to="/settings?tab=notifications" replace />}
                        />
                        <Route path="profile" element={<ProfilePage />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                      </Route>
                    </Route>
                  </Routes>
                </Suspense>
              </AuthProvider>
            </HashRouter>
          </ErrorBoundary>
        </ToastProvider>
      </AntdApp>
    </ConfigProvider>
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <AdminAppContent />
  </ThemeProvider>
);

export default App;
