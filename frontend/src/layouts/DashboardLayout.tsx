import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  Images,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Star,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import BrandLogo from '../components/common/BrandLogo';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import {
  fetchUnreadNotificationCount,
  UNREAD_COUNT_UPDATED_EVENT,
} from '../services/notification.service';
import type { UserRole } from '../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  soon?: boolean;
}

const ROLE_THEME: Record<
  UserRole,
  {
    sidebarBg: string;
    activeClass: string;
    badgeClass: string;
    roleLabel: string;
  }
> = {
  ADMIN: {
    sidebarBg: 'bg-studio-charcoal',
    activeClass: 'bg-brand-500 text-white shadow-glow',
    badgeClass: 'bg-brand-500/15 text-brand-300 border-brand-400/30',
    roleLabel: 'Studio Administrator',
  },
  PHOTOGRAPHER: {
    sidebarBg: 'bg-slate-900',
    activeClass: 'bg-studio-amethyst text-white shadow-md',
    badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/30',
    roleLabel: 'Photographer & Editor',
  },
  CUSTOMER: {
    sidebarBg: 'bg-studio-navy',
    activeClass: 'bg-brand-500 text-white shadow-glow',
    badgeClass: 'bg-brand-500/15 text-brand-200 border-brand-400/30',
    roleLabel: 'Customer Portal',
  },
};

function getNotificationsPath(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return '/admin/notifications';
    case 'PHOTOGRAPHER':
      return '/photographer/notifications';
    case 'CUSTOMER':
      return '/customer/notifications';
  }
}

function getNavItems(role: UserRole, unreadCount: number): NavItem[] {
  switch (role) {
    case 'ADMIN':
      return [
        { label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
        { label: 'Notifications', to: '/admin/notifications', icon: Bell, badge: unreadCount },
        { label: 'Users & Staff', to: '/admin/users', icon: Users },
        { label: 'Services', to: '/admin/services', icon: Camera },
        { label: 'Packages', to: '/admin/packages', icon: Package },
        { label: 'Bookings', to: '/admin/bookings', icon: CalendarDays },
        { label: 'Quotations', to: '/admin/quotations', icon: FileSpreadsheet },
        { label: 'Contracts', to: '/admin/contracts', icon: FileCheck2 },
        { label: 'Invoices', to: '/admin/invoices', icon: FileText },
        { label: 'Payments', to: '/admin/payments', icon: Receipt },
        { label: 'Expenses', to: '/admin/expenses', icon: Wallet },
        { label: 'Photography Jobs', to: '/admin/jobs', icon: Briefcase },
        { label: 'Galleries', to: '/admin/galleries', icon: Images },
        { label: 'Customer Feedback', to: '/admin/feedback', icon: Star },
        { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
        { label: 'Audit Logs', to: '/admin/audit-logs', icon: History },
        { label: 'Studio Settings', to: '/admin/settings', icon: Settings },
        { label: 'Bank Accounts', to: '/admin/bank-accounts', icon: Building2 },
        { label: 'My Profile', to: '/profile', icon: UserIcon },
      ];
    case 'PHOTOGRAPHER':
      return [
        { label: 'Workspace', to: '/photographer', icon: LayoutDashboard },
        {
          label: 'Notifications',
          to: '/photographer/notifications',
          icon: Bell,
          badge: unreadCount,
        },
        { label: 'Assigned Jobs', to: '/photographer/jobs', icon: Briefcase },
        { label: 'Photo Uploads', to: '/photographer/uploads', icon: Images },
        { label: 'My Profile', to: '/profile', icon: UserIcon },
      ];
    case 'CUSTOMER':
      return [
        { label: 'Dashboard', to: '/customer', icon: LayoutDashboard },
        {
          label: 'Notifications',
          to: '/customer/notifications',
          icon: Bell,
          badge: unreadCount,
        },
        { label: 'Services & Packages', to: '/customer/services', icon: Camera },
        { label: 'My Bookings', to: '/customer/bookings', icon: CalendarDays },
        { label: 'Invoices & Transfers', to: '/customer/invoices', icon: FileText },
        { label: 'My Galleries', to: '/customer/galleries', icon: Images },
        { label: 'Feedback', to: '/customer/feedback', icon: MessageSquareHeart },
        { label: 'My Profile', to: '/profile', icon: UserIcon },
      ];
  }
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (!user || user.mustChangePassword) return;
    try {
      const count = await fetchUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      // Ignore background unread badge polling errors
    }
  }, [user]);

  useEffect(() => {
    void refreshUnread();
    const timer = window.setInterval(() => {
      void refreshUnread();
    }, 60000);

    const handleBadgeUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ unreadCount?: number }>;
      if (typeof custom.detail?.unreadCount === 'number') {
        setUnreadCount(custom.detail.unreadCount);
      } else {
        void refreshUnread();
      }
    };

    window.addEventListener(UNREAD_COUNT_UPDATED_EVENT, handleBadgeUpdate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(UNREAD_COUNT_UPDATED_EVENT, handleBadgeUpdate);
    };
  }, [refreshUnread, location.pathname]);

  if (!user) return null;

  const theme = ROLE_THEME[user.role];
  const navItems = getNavItems(user.role, unreadCount);
  const dashboardHome = getRoleDashboardPath(user.role);
  const notificationsPath = getNotificationsPath(user.role);

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out securely.');
    navigate('/login');
  };

  const SidebarContent = (
    <div className={`flex h-full flex-col ${theme.sidebarBg} text-slate-200`}>
      <div className="flex items-center justify-between px-5 py-6 border-b border-white/10">
        <BrandLogo to={dashboardHome} variant="dark" />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-5 pt-4 pb-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${theme.badgeClass}`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {theme.roleLabel}
        </span>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          if (item.soon) {
            return (
              <div
                key={item.to}
                title="Planned in next frontend stage"
                className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-400/80 cursor-default"
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                  Next
                </span>
              </div>
            );
          }

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === dashboardHome}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? theme.activeClass
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-brand-300 font-bold text-sm">
            {user.fullName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <NavLink
            to="/change-password"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 px-2.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Password
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 px-2.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-studio-canvas">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Deva Photography Studio
              </p>
              <p className="text-sm font-semibold text-studio-navy">{theme.roleLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NavLink
              to={notificationsPath}
              aria-label="Notifications"
              className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 transition"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-brand-500 px-1 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </NavLink>
            <NavLink
              to="/profile"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-white">
                {user.fullName.charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:inline">{user.fullName}</span>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
