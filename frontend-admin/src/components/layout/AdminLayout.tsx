import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Badge, Drawer, Dropdown, Tooltip } from 'antd';
import {
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  BedDouble,
  UtensilsCrossed,
  Armchair,
  QrCode,
  Receipt,
  Gift,
  BookOpen,
  Users,
  Settings,
  Menu as MenuIcon,
  User,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  AlertTriangle,
} from 'lucide-react';
import { ThemeToggle } from '../common/ThemeToggle';
import { ToastContainer } from '../common/ToastContainer';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useLiveOps } from '@/context/LiveOpsContext';
import { ROLE_LABELS } from '@/utils/format';
import logoLight from '@/assets/logo.png';
import logoDark from '@/assets/logo-dark.png';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  feature: string;
  end?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'VẬN HÀNH KHÁCH SẠN',
    items: [
      { to: '/', label: 'Tổng Quan', icon: LayoutDashboard, feature: 'dashboard', end: true },
      { to: '/operations', label: 'Điều Phối Yêu Cầu', icon: ClipboardList, feature: 'operations' },
      { to: '/reservations', label: 'Đặt Phòng', icon: CalendarDays, feature: 'reservations' },
      { to: '/rooms', label: 'Phòng & Lưu Trú', icon: BedDouble, feature: 'rooms' },
      { to: '/tables', label: 'Quản Lý Bàn Ăn', icon: Armchair, feature: 'tables' },
    ],
  },
  {
    title: 'DỊCH VỤ & TÀI CHÍNH',
    items: [
      { to: '/services', label: 'Dịch Vụ Nội Khu', icon: UtensilsCrossed, feature: 'services' },
      { to: '/qr-studio', label: 'QR Studio', icon: QrCode, feature: 'qr_studio' },
      { to: '/finance', label: 'Tài Chính & Sổ Quỹ', icon: Receipt, feature: 'finance' },
      { to: '/vouchers', label: 'Ưu Đãi & Voucher', icon: Gift, feature: 'vouchers' },
    ],
  },
  {
    title: 'QUẢN TRỊ & HỆ THỐNG',
    items: [
      { to: '/content', label: 'Nội Dung Website', icon: BookOpen, feature: 'content' },
      { to: '/staff', label: 'Nhân Sự & Phân Quyền', icon: Users, feature: 'staff' },
      { to: '/settings', label: 'Cài Đặt Khách Sạn', icon: Settings, feature: 'settings' },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Tổng Quan',
  '/operations': 'Điều Phối Yêu Cầu',
  '/reservations': 'Đặt Phòng',
  '/rooms': 'Phòng & Lưu Trú',
  '/tables': 'Quản Lý Bàn Ăn',
  '/services': 'Dịch Vụ Nội Khu',
  '/qr-studio': 'QR Studio',
  '/finance': 'Tài Chính & Sổ Quỹ',
  '/vouchers': 'Ưu Đãi & Voucher',
  '/content': 'Nội Dung Website',
  '/staff': 'Nhân Sự & Phân Quyền',
  '/settings': 'Cài Đặt Khách Sạn',
  '/profile': 'Hồ Sơ Cá Nhân',
};

export const AdminLayout: React.FC = () => {
  const { user, logout, hasPermission } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const liveOps = useLiveOps();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('hotelix_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hotelix_sidebar_collapsed', next ? '1' : '0');
      } catch {
        return next;
      }
      return next;
    });
  };

  const userRole = (user?.role || 'front_desk').toLowerCase();
  const currentTitle = ROUTE_TITLES[location.pathname] || 'Hotelix Admin';

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => hasPermission(item.feature)),
  })).filter((section) => section.items.length > 0);

  const initials = (user?.fullName || 'HT')
    .split(' ')
    .map((p) => p[0])
    .slice(-2)
    .join('')
    .toUpperCase();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (e) {
      showToast('error', 'Đăng xuất thất bại', (e as Error).message);
    }
  };

  const profileMenuItems = [
    {
      key: 'profile',
      label: (
        <span className="flex items-center gap-2 text-xs">
          <User className="w-3.5 h-3.5" aria-hidden="true" /> Hồ sơ & Bảo mật
        </span>
      ),
      onClick: () => navigate('/profile'),
    },
    { type: 'divider' as const },
    {
      key: 'logout',
      danger: true,
      label: (
        <span className="flex items-center gap-2 text-xs">
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Đăng xuất
        </span>
      ),
      onClick: handleLogout,
    },
  ];

  const renderSidebarNav = (isCompact = false) => (
    <nav aria-label="Điều hướng quản trị" className={isCompact ? 'p-2 space-y-4' : 'p-3 space-y-5'}>
      {visibleSections.map((section) => (
        <div key={section.title}>
          {!isCompact && (
            <p className="px-3 mb-2 text-[11px] font-bold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              {section.title}
            </p>
          )}
          <div className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon;
              const showOpsBadge = item.to === '/operations' && liveOps.open > 0;
              const linkEl = (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={isCompact ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center ${isCompact ? 'justify-center px-2 py-2.5' : 'justify-between gap-2 px-3 py-2'} rounded-lg text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {isCompact && showOpsBadge ? (
                      <Badge dot color={liveOps.overdue > 0 ? '#ef4444' : '#4f46e5'}>
                        <Icon className="w-4 h-4 shrink-0" />
                      </Badge>
                    ) : (
                      <Icon className="w-4 h-4 shrink-0" />
                    )}
                    {!isCompact && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCompact && showOpsBadge && (
                    <Badge
                      count={liveOps.open}
                      size="small"
                      color={liveOps.overdue > 0 ? '#ef4444' : '#4f46e5'}
                    />
                  )}
                </NavLink>
              );

              if (isCompact) {
                return (
                  <Tooltip
                    key={item.to}
                    title={showOpsBadge ? `${item.label} (${liveOps.open} đơn mở)` : item.label}
                    placement="right"
                  >
                    {linkEl}
                  </Tooltip>
                );
              }
              return linkEl;
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-md focus:bg-indigo-600 focus:text-white focus:text-xs focus:font-semibold"
      >
        Bỏ qua đến nội dung chính
      </a>
      <ToastContainer />

      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 lg:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            aria-label="Mở menu điều hướng"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <MenuIcon className="w-5 h-5" aria-hidden="true" />
          </button>

          <Tooltip title="Mở website khách sạn Hotelix Đà Lạt">
            <a
              href="../client/"
              target="_blank"
              rel="noreferrer"
              aria-label="Mở website khách sạn Hotelix Đà Lạt"
              className="flex items-center gap-2.5 shrink-0 hover:opacity-85 transition-opacity"
            >
              <img
                src={theme === 'dark' ? logoDark : logoLight}
                alt="DevnMarket"
                width={108}
                height={32}
                className="h-8 w-auto object-contain"
              />
              <span className="hidden md:inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Hotelix Admin
              </span>
            </a>
          </Tooltip>

          <span className="sm:hidden text-xs font-semibold text-slate-700 dark:text-slate-200 truncate border-l border-slate-200 dark:border-slate-700 pl-2">
            {currentTitle}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasPermission('operations') && (
            <button
              type="button"
              onClick={() => navigate(liveOps.overdue > 0 ? '/operations?status=overdue' : '/operations')}
              title={liveOps.syncedAt ? `Cập nhật lúc ${liveOps.syncedAt}` : 'Trạng thái ca trực'}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                !liveOps.online || liveOps.overdue > 0
                  ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {liveOps.overdue > 0 ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="tabular-nums">{liveOps.overdue} đơn trễ SLA</span>
                </>
              ) : !liveOps.online ? (
                <span>Mất kết nối máy chủ</span>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="tabular-nums">
                    {liveOps.open > 0 ? `${liveOps.open} đơn QR mở` : 'Ca trực ổn định'}
                    {liveOps.syncedAt ? ` · ${liveOps.syncedAt}` : ''}
                  </span>
                </>
              )}
            </button>
          )}

          <ThemeToggle />

          <Dropdown menu={{ items: profileMenuItems }} trigger={['click']} placement="bottomRight">
            <button
              type="button"
              aria-label="Mở menu tài khoản cá nhân"
              className="flex items-center gap-2 pl-1.5 pr-2 sm:pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400 transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-md bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </span>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[120px] truncate m-0">
                  {user?.fullName}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 max-w-[140px] truncate m-0">
                  {(user?.roles && user.roles.length > 0 ? user.roles : [userRole])
                    .map((r) => ROLE_LABELS[r]?.label || r)
                    .join(' · ')}
                </p>
              </div>
            </button>
          </Dropdown>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside
          className={`no-print hidden lg:flex lg:flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-14 h-[calc(100vh-3.5rem)] transition-[width] duration-200 ${
            collapsed ? 'w-16' : 'w-60'
          }`}
        >
          <div className="flex-1 overflow-y-auto overscroll-contain min-h-0">
            {renderSidebarNav(collapsed)}
          </div>
          <div className={`shrink-0 border-t border-slate-200 dark:border-slate-800 ${collapsed ? 'p-2' : 'p-3'}`}>
            <Tooltip title={collapsed ? 'Mở rộng menu' : undefined} placement="right">
              <button
                type="button"
                aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                onClick={toggleCollapsed}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2 py-2' : 'justify-center gap-2 px-3 py-2'
                } rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer`}
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <>
                    <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Thu gọn menu</span>
                  </>
                )}
              </button>
            </Tooltip>
          </div>
        </aside>

        <Drawer
          title={
            <a
              href="../client/"
              target="_blank"
              rel="noreferrer"
              title="Mở website khách sạn Hotelix Đà Lạt"
              className="flex items-center gap-2 hover:opacity-85 transition-opacity"
            >
              <img
                src={theme === 'dark' ? logoDark : logoLight}
                alt="DevnMarket"
                width={96}
                height={28}
                className="h-7 w-auto object-contain"
              />
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {(user?.roles && user.roles.length > 0 ? user.roles : [userRole])
                  .map((r) => ROLE_LABELS[r]?.label || r)
                  .join(' · ')}
              </span>
            </a>
          }
          placement="left"
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          size="default"
          styles={{ body: { padding: 0 }, wrapper: { width: 272 } }}
        >
          {renderSidebarNav(false)}
        </Drawer>

        <main id="admin-main" className="flex-1 min-w-0 p-3 sm:p-4 lg:p-6 overflow-x-hidden">
          <div className="max-w-[1440px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
