import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  Images,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquareHeart,
  Package,
  Receipt,
  Search,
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
  clearApiReadCache,
  RATE_LIMIT_CLEAR_EVENT,
  RATE_LIMIT_EVENT,
} from '../services/api';
import {
  fetchUnreadNotificationCount,
  UNREAD_COUNT_UPDATED_EVENT,
} from '../services/notification.service';
import type { User, UserRole } from '../types';

interface NavSubItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavItem {
  id?: string;
  label: string;
  to?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  soon?: boolean;
  children?: NavSubItem[];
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

// In-memory per-role sidebar scroll position cache: preserves exact scroll across SPA
// route transitions while naturally resetting to top (0) on full browser refresh or logout.
const sidebarScrollTopByRole: Partial<Record<UserRole, number>> = {};

const DashboardShellContext = createContext(false);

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
      // Exactly 10 main navigation items so all fit on a desktop viewport without scrolling
      return [
        { id: 'dashboard', label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
        {
          id: 'bookings',
          label: 'Bookings',
          icon: CalendarDays,
          children: [
            { label: 'Bookings', to: '/admin/bookings', icon: CalendarDays },
            { label: 'Quotations', to: '/admin/quotations', icon: FileSpreadsheet },
            { label: 'Contracts', to: '/admin/contracts', icon: FileCheck2 },
          ],
        },
        { id: 'jobs', label: 'Photography Jobs', to: '/admin/jobs', icon: Briefcase },
        { id: 'users', label: 'Users & Staff', to: '/admin/users', icon: Users },
        {
          id: 'services-packages',
          label: 'Services & Packages',
          icon: Camera,
          children: [
            { label: 'Services', to: '/admin/services', icon: Camera },
            { label: 'Packages', to: '/admin/packages', icon: Package },
          ],
        },
        {
          id: 'finance',
          label: 'Finance',
          icon: Wallet,
          children: [
            { label: 'Invoices', to: '/admin/invoices', icon: FileText },
            { label: 'Payments', to: '/admin/payments', icon: Receipt },
            { label: 'Expenses', to: '/admin/expenses', icon: Wallet },
            { label: 'Bank Accounts', to: '/admin/bank-accounts', icon: Building2 },
          ],
        },
        { id: 'galleries', label: 'Galleries', to: '/admin/galleries', icon: Images },
        { id: 'feedback', label: 'Customer Feedback', to: '/admin/feedback', icon: Star },
        {
          id: 'reports-audit',
          label: 'Reports & Audit Logs',
          icon: BarChart3,
          children: [
            { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
            { label: 'Audit Logs', to: '/admin/audit-logs', icon: History },
          ],
        },
        { id: 'settings', label: 'Studio Settings', to: '/admin/settings', icon: Settings },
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

function getSearchableNavItems(role: UserRole, navItems: NavItem[], unreadCount: number) {
  const flat: Array<{ label: string; to: string; icon: React.ComponentType<{ className?: string }> }> =
    [];
  for (const item of navItems) {
    if (item.to) {
      flat.push({ label: item.label, to: item.to, icon: item.icon });
    }
    if (item.children) {
      for (const child of item.children) {
        flat.push({ label: child.label, to: child.to, icon: child.icon });
      }
    }
  }
  if (role === 'ADMIN') {
    flat.push({
      label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications',
      to: '/admin/notifications',
      icon: Bell,
    });
    flat.push({ label: 'My Profile', to: '/profile', icon: UserIcon });
  }
  return flat;
}

function isRouteMatching(pathname: string, to: string, exactOnly = false): boolean {
  if (exactOnly) return pathname === to;
  return pathname === to || pathname.startsWith(`${to}/`);
}

interface SidebarContentPanelProps {
  user: User;
  theme: (typeof ROLE_THEME)[UserRole];
  navItems: NavItem[];
  dashboardHome: string;
  currentPathname: string;
  expandedGroups: Record<string, boolean>;
  onToggleGroup: (groupKey: string) => void;
  navRef: React.RefObject<HTMLElement>;
  onNavScroll: (scrollTop: number) => void;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
  onLogout: () => void;
}

function SidebarContentPanel({
  user,
  theme,
  navItems,
  dashboardHome,
  currentPathname,
  expandedGroups,
  onToggleGroup,
  navRef,
  onNavScroll,
  onNavigate,
  onCloseMobile,
  onLogout,
}: SidebarContentPanelProps) {
  const isAdmin = user.role === 'ADMIN';

  return (
    <div className={`flex h-full flex-col ${theme.sidebarBg} text-slate-200`}>
      <div
        className={`flex items-center justify-between border-b border-white/10 ${
          isAdmin ? 'px-4 py-3.5' : 'px-5 py-6'
        }`}
      >
        <BrandLogo to={dashboardHome} variant="dark" />
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className={isAdmin ? 'px-4 pt-2.5 pb-1' : 'px-5 pt-4 pb-2'}>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${theme.badgeClass}`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {theme.roleLabel}
        </span>
      </div>

      <nav
        ref={navRef}
        onScroll={(e) => onNavScroll(e.currentTarget.scrollTop)}
        aria-label="Workspace navigation"
        className={`flex-1 overflow-y-auto px-3 ${
          isAdmin ? 'space-y-0.5 py-2' : 'space-y-1 py-3'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const itemKey = item.id ?? item.to ?? item.label;

          if (item.children && item.children.length > 0) {
            const isExpanded = Boolean(expandedGroups[itemKey]);
            const isChildActive = item.children.some((child) =>
              isRouteMatching(currentPathname, child.to)
            );
            const parentStateClass = isChildActive
              ? isExpanded
                ? 'bg-brand-500/15 text-brand-300 border border-brand-400/25'
                : theme.activeClass
              : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent';

            return (
              <div key={itemKey}>
                <button
                  type="button"
                  onClick={() => onToggleGroup(itemKey)}
                  aria-expanded={isExpanded}
                  aria-controls={`submenu-${itemKey}`}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 ${
                    isAdmin ? 'py-2 text-[13px]' : 'py-2.5 text-sm'
                  } font-medium transition ${parentStateClass}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  )}
                </button>

                {isExpanded && (
                  <div
                    id={`submenu-${itemKey}`}
                    className="mt-0.5 ml-3.5 pl-2.5 border-l border-brand-400/25 space-y-0.5"
                  >
                    {item.children.map((sub) => {
                      const SubIcon = sub.icon;
                      return (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          onClick={onNavigate}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                              isActive
                                ? theme.activeClass
                                : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`
                          }
                        >
                          <SubIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (item.soon || !item.to) {
            return (
              <div
                key={itemKey}
                title="Planned in next frontend stage"
                className={`flex items-center justify-between rounded-xl px-3 ${
                  isAdmin ? 'py-2 text-[13px]' : 'py-2.5 text-sm'
                } font-medium text-slate-400/80 cursor-default`}
              >
                <span className="flex items-center gap-2.5">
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
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2.5 rounded-xl px-3 ${
                  isAdmin ? 'py-2 text-[13px]' : 'py-2.5 text-sm'
                } font-medium transition ${
                  isActive
                    ? theme.activeClass
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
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

      <div className={`border-t border-white/10 ${isAdmin ? 'p-3 space-y-2' : 'p-4 space-y-2'}`}>
        <div
          className={`flex items-center gap-2.5 rounded-xl bg-white/5 ${
            isAdmin ? 'px-2.5 py-2' : 'px-3 py-2.5'
          }`}
        >
          <div
            className={`flex shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-brand-300 font-bold ${
              isAdmin ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-sm'
            }`}
          >
            {user.fullName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <NavLink
            to="/change-password"
            onClick={onNavigate}
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-white/10 px-2.5 ${
              isAdmin ? 'py-1.5' : 'py-2'
            } text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Password
          </NavLink>
          <button
            type="button"
            onClick={onLogout}
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-white/10 px-2.5 ${
              isAdmin ? 'py-1.5' : 'py-2'
            } text-xs font-medium text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition`}
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Persistent route layout wrapper: keeps the role sidebar and top header mounted across
 * child route transitions while lazy-loaded pages swap solely inside `<main>`.
 *
 * NOTE: `DashboardShellContext.Provider` MUST wrap the inner `<Outlet />` (inside
 * `<DashboardLayout>`), NOT `<DashboardLayout>` itself — otherwise the outer shell
 * would read `isInsideShell === true` and suppress the sidebar and header.
 */
export function PersistentDashboardShell() {
  return (
    <DashboardLayout>
      <DashboardShellContext.Provider value={true}>
        <Suspense
          fallback={
            <div className="flex min-h-[50vh] items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
                <p className="text-xs font-medium uppercase tracking-[0.18em]">
                  Loading view…
                </p>
              </div>
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </DashboardShellContext.Provider>
    </DashboardLayout>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const isInsideShell = useContext(DashboardShellContext);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [rateLimitNotice, setRateLimitNotice] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    if (!user || user.role !== 'ADMIN') return {};
    const initial: Record<string, boolean> = {};
    for (const item of getNavItems('ADMIN', 0)) {
      if (item.id && item.children?.some((c) => isRouteMatching(location.pathname, c.to))) {
        initial[item.id] = true;
      }
    }
    return initial;
  });

  const desktopNavRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const refreshUnread = useCallback(async () => {
    if (!user || user.mustChangePassword || isInsideShell) return;
    try {
      const count = await fetchUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      // Ignore background unread badge polling errors
    }
  }, [user, isInsideShell]);

  useEffect(() => {
    if (isInsideShell) return;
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
  }, [refreshUnread, isInsideShell]);

  // Show a subtle non-blocking inline banner only when a genuine HTTP 429 occurs
  useEffect(() => {
    if (isInsideShell) return;
    const handleRateLimit = () => setRateLimitNotice(true);
    const handleRateLimitClear = () => setRateLimitNotice(false);
    window.addEventListener(RATE_LIMIT_EVENT, handleRateLimit);
    window.addEventListener(RATE_LIMIT_CLEAR_EVENT, handleRateLimitClear);
    return () => {
      window.removeEventListener(RATE_LIMIT_EVENT, handleRateLimit);
      window.removeEventListener(RATE_LIMIT_CLEAR_EVENT, handleRateLimitClear);
    };
  }, [isInsideShell]);

  // Auto-expand matching Admin submenu group when navigating into one of its child routes
  useEffect(() => {
    if (isInsideShell || !user || user.role !== 'ADMIN') return;
    const adminItems = getNavItems('ADMIN', 0);
    const matchingGroup = adminItems.find(
      (item) =>
        item.id && item.children?.some((child) => isRouteMatching(location.pathname, child.to))
    );
    if (matchingGroup?.id) {
      const groupId = matchingGroup.id;
      setExpandedGroups((prev) => (prev[groupId] ? prev : { ...prev, [groupId]: true }));
    }
  }, [isInsideShell, user, location.pathname]);

  // Close top profile dropdown on outside click or Escape key
  useEffect(() => {
    if (isInsideShell || !profileMenuOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isInsideShell, profileMenuOpen]);

  // Synchronously restore saved desktop sidebar scroll position before browser paint
  useLayoutEffect(() => {
    if (isInsideShell || !user) return;
    const saved = sidebarScrollTopByRole[user.role];
    if (typeof saved === 'number' && desktopNavRef.current) {
      desktopNavRef.current.scrollTop = saved;
    }
  }, [isInsideShell, user, location.pathname]);

  // Restore mobile drawer scroll position when drawer opens
  useLayoutEffect(() => {
    if (isInsideShell || !user || !sidebarOpen) return;
    const saved = sidebarScrollTopByRole[user.role];
    if (typeof saved === 'number' && mobileNavRef.current) {
      mobileNavRef.current.scrollTop = saved;
    }
  }, [isInsideShell, user, sidebarOpen]);

  // When rendered inside PersistentDashboardShell, avoid duplicating the outer chrome
  if (isInsideShell) {
    return <>{children}</>;
  }

  if (!user) return null;

  const theme = ROLE_THEME[user.role];
  const navItems = getNavItems(user.role, unreadCount);
  const dashboardHome = getRoleDashboardPath(user.role);
  const notificationsPath = getNotificationsPath(user.role);
  const isAdmin = user.role === 'ADMIN';
  const searchableItems = getSearchableNavItems(user.role, navItems, unreadCount);
  const normalizedQuery = quickSearch.trim().toLowerCase();
  const matchingNavItems = normalizedQuery
    ? searchableItems
        .filter((item) => item.label.toLowerCase().includes(normalizedQuery))
        .slice(0, 6)
    : [];

  const handleToggleGroup = (groupKey: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const handleSaveScroll = (scrollTop: number) => {
    sidebarScrollTopByRole[user.role] = scrollTop;
  };

  const handleDesktopNavigate = () => {
    if (desktopNavRef.current) {
      sidebarScrollTopByRole[user.role] = desktopNavRef.current.scrollTop;
    }
    setSidebarOpen(false);
  };

  const handleMobileNavigate = () => {
    if (mobileNavRef.current) {
      sidebarScrollTopByRole[user.role] = mobileNavRef.current.scrollTop;
    }
    setSidebarOpen(false);
  };

  const handleLogout = async () => {
    delete sidebarScrollTopByRole[user.role];
    clearApiReadCache();
    await logout();
    toast.success('Signed out securely.');
    navigate('/login');
  };

  return (
    <div className={`min-h-screen flex ${isAdmin ? 'bg-white' : 'bg-studio-canvas'}`}>
      {/* Desktop sidebar — stays mounted inside PersistentDashboardShell */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 sticky top-0 h-screen">
        <SidebarContentPanel
          user={user}
          theme={theme}
          navItems={navItems}
          dashboardHome={dashboardHome}
          currentPathname={location.pathname}
          expandedGroups={expandedGroups}
          onToggleGroup={handleToggleGroup}
          navRef={desktopNavRef}
          onNavScroll={handleSaveScroll}
          onNavigate={handleDesktopNavigate}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            <SidebarContentPanel
              user={user}
              theme={theme}
              navItems={navItems}
              dashboardHome={dashboardHome}
              currentPathname={location.pathname}
              expandedGroups={expandedGroups}
              onToggleGroup={handleToggleGroup}
              navRef={mobileNavRef}
              onNavScroll={handleSaveScroll}
              onNavigate={handleMobileNavigate}
              onCloseMobile={() => setSidebarOpen(false)}
              onLogout={handleLogout}
            />
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`sticky top-0 z-30 flex items-center justify-between border-b px-4 sm:px-6 ${
            isAdmin
              ? 'h-14 border-slate-100 bg-white'
              : 'h-16 border-slate-200/80 bg-white/90 backdrop-blur lg:px-8'
          }`}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            {isAdmin ? (
              <div className="relative hidden sm:block w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => {
                    window.setTimeout(() => setSearchFocused(false), 150);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && matchingNavItems.length > 0) {
                      navigate(matchingNavItems[0].to);
                      setQuickSearch('');
                      setSearchFocused(false);
                    }
                  }}
                  placeholder="Search anything..."
                  aria-label="Quick jump search"
                  className="w-full rounded-full border border-slate-200/80 bg-slate-50/80 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 transition focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
                />
                {searchFocused && normalizedQuery.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-40">
                    {matchingNavItems.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-slate-400">
                        No matching sections found.
                      </p>
                    ) : (
                      matchingNavItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.to}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              navigate(item.to);
                              setQuickSearch('');
                              setSearchFocused(false);
                            }}
                            className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-brand-50 hover:text-slate-900"
                          >
                            <Icon className="h-3.5 w-3.5 text-brand-500 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden sm:block">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Deva Photography Studio
                </p>
                <p className="text-sm font-semibold text-studio-navy">{theme.roleLabel}</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <NavLink
              to={notificationsPath}
              aria-label="Notifications"
              className={`relative inline-flex items-center justify-center rounded-xl transition ${
                isAdmin
                  ? 'p-2 text-slate-600 hover:bg-slate-50'
                  : 'border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[17px] items-center justify-center rounded-full bg-rose-500 px-1 py-0.5 text-[10px] font-bold text-white shadow-sm">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </NavLink>
            {isAdmin ? (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-label="Administrator profile menu"
                  className="inline-flex items-center gap-2 rounded-full px-1.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-200/80 text-xs font-bold text-brand-900">
                    {user.fullName.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline font-semibold text-slate-800">
                    {theme.roleLabel}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                      profileMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Administrator account options"
                    className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200/90 bg-white py-1.5 shadow-lg z-40"
                  >
                    <div className="border-b border-slate-100 px-3.5 py-2">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {user.fullName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/profile');
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-brand-50/70 hover:text-slate-900"
                      >
                        <UserIcon className="h-3.5 w-3.5 text-brand-600" />
                        My Profile
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/admin/notifications');
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-brand-50/70 hover:text-slate-900"
                      >
                        <span className="flex items-center gap-2.5">
                          <Bell className="h-3.5 w-3.5 text-brand-600" />
                          Notifications
                        </span>
                        {unreadCount > 0 && (
                          <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/change-password');
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-brand-50/70 hover:text-slate-900"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-brand-600" />
                        Change Password
                      </button>
                    </div>

                    <div className="border-t border-slate-100 pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void handleLogout();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                to="/profile"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-white">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline">{user.fullName}</span>
              </NavLink>
            )}
          </div>
        </header>

        <main className={`flex-1 ${isAdmin ? 'px-4 py-3 sm:px-6 sm:py-4' : 'p-4 sm:p-6 lg:p-8'}`}>
          {rateLimitNotice && (
            <div
              role="status"
              className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-900"
            >
              <span>
                You are navigating rapidly. Some requests are temporarily paused — please wait a few seconds and refresh if a section is still loading.
              </span>
              <button
                type="button"
                onClick={() => setRateLimitNotice(false)}
                aria-label="Dismiss notice"
                className="shrink-0 rounded-md p-0.5 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
