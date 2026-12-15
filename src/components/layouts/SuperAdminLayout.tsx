import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { PortalShellProvider, ShellHeaderMeta, usePortalShell } from '../../context/PortalShellContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo } from '../common/BrandLogo';
import { usePersistentSidebarScroll } from './usePersistentSidebarScroll';

interface SuperAdminLayoutProps {
  title?: string;
  breadcrumb?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  isOutletHost?: boolean;
}

const SUPER_ADMIN_SIDEBAR_SCROLL_KEY = 'vitap-superadmin-sidebar-scroll';

function SuperAdminWorkspaceFallback() {
  return (
    <div className="min-h-[45vh] flex flex-col items-center justify-center gap-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
      <span className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary animate-pulse">
        hourglass_top
      </span>
      <span className="font-body text-body-sm">Loading...</span>
    </div>
  );
}

export function SuperAdminPortalOutlet() {
  return (
    <SuperAdminLayout title="Dashboard" breadcrumb="Dashboard" isOutletHost>
      <Suspense fallback={<SuperAdminWorkspaceFallback />}>
        <Outlet />
      </Suspense>
    </SuperAdminLayout>
  );
}

export function SuperAdminShellBreadcrumb({
  breadcrumb,
  children,
}: {
  breadcrumb: string;
  children: React.ReactNode;
}) {
  const { setHeaderMeta } = usePortalShell();
  useLayoutEffect(() => {
    setHeaderMeta?.({ title: breadcrumb, breadcrumb });
  }, [setHeaderMeta, breadcrumb]);
  return <>{children}</>;
}

interface SidebarItem {
  to: string;
  icon: string;
  label: string;
  end?: boolean;
  badge?: number;
  badgeTone?: 'burgundy' | 'warning' | 'neutral';
}

export function SuperAdminLayout({
  title = 'Dashboard',
  breadcrumb,
  subtitle,
  actions,
  children,
  isOutletHost = false,
}: SuperAdminLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    shellMode,
    setHeaderMeta: setOuterHeaderMeta,
    actionsSlot: outerActionsSlot,
  } = usePortalShell();
  const {
    admins,
    clubs,
    featuredConfig,
    orderedFeaturedEvents,
    submissions,
    issues,
    messages,
    dashboardStats,
    isScopeLoaded,
    hasMoreClubs,
    hasMoreSubmissions,
    hasMoreIssues,
    hasMoreMessages,
    showToast,
  } = useAppState();
  const { user, signOutSuperAdmin } = useSuperAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [headerMeta, setHeaderMetaState] = useState<ShellHeaderMeta>({
    title,
    breadcrumb,
    subtitle,
  });
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const isInsideSuperAdminShell = !isOutletHost && shellMode === 'super-admin';

  const setHeaderMeta = useCallback((next: ShellHeaderMeta) => {
    setHeaderMetaState((prev) => {
      if (
        prev.title === next.title &&
        prev.breadcrumb === next.breadcrumb &&
        prev.subtitle === next.subtitle
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    if (isInsideSuperAdminShell) {
      setOuterHeaderMeta?.({ title, breadcrumb, subtitle });
    }
  }, [isInsideSuperAdminShell, setOuterHeaderMeta, title, breadcrumb, subtitle]);

  const { setDesktopNavRef, setMobileNavRef, handleNavScroll } = usePersistentSidebarScroll(
    SUPER_ADMIN_SIDEBAR_SCROLL_KEY,
    [location.pathname, collapsed, drawerOpen],
  );

  // Reset main content scroll on route transitions without affecting the sidebar nav.
  useEffect(() => {
    if (isInsideSuperAdminShell) return;
    mainRef.current?.scrollTo({ top: 0 });
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0 });
    }
  }, [location.pathname, isInsideSuperAdminShell]);

  const shellContextValue = useMemo(
    () => ({
      shellMode: 'super-admin' as const,
      isSuperAdminShell: true,
      routeBase: '/super-admin' as const,
      setHeaderMeta,
      actionsSlot,
    }),
    [setHeaderMeta, actionsSlot],
  );

  const effectiveTitle = isOutletHost ? headerMeta.title ?? title : title;
  const effectiveBreadcrumb = isOutletHost ? headerMeta.breadcrumb ?? breadcrumb : breadcrumb;

  const suspendedAdmins = admins.filter((a) => a.status === 'Suspended').length;
  const featuredCount = isScopeLoaded('events')
    ? orderedFeaturedEvents.length
    : featuredConfig.featuredEventOrder.length;
  const clubsBadgeCount =
    isScopeLoaded('clubs') && !hasMoreClubs
      ? clubs.length
      : isScopeLoaded('dashboard_stats')
        ? dashboardStats.clubsTotal
        : clubs.length;
  const pendingSubmissions =
    isScopeLoaded('submissions') && !hasMoreSubmissions
      ? submissions.filter((s) => s.status === 'Pending Review').length
      : isScopeLoaded('dashboard_stats')
        ? dashboardStats.pendingSubmissions
        : submissions.filter((s) => s.status === 'Pending Review').length;
  const openIssues =
    isScopeLoaded('issues') && !hasMoreIssues
      ? issues.filter((i) => i.status !== 'Resolved').length
      : isScopeLoaded('dashboard_stats')
        ? dashboardStats.unresolvedIssues
        : issues.filter((i) => i.status !== 'Resolved').length;
  const unreadMessages =
    isScopeLoaded('messages') && !hasMoreMessages
      ? messages.filter((m) => m.status === 'Unread').length
      : isScopeLoaded('dashboard_stats')
        ? dashboardStats.unreadMessages
        : messages.filter((m) => m.status === 'Unread').length;

  const groups: { heading: string; items: SidebarItem[] }[] = [
    {
      heading: 'Overview',
      items: [
        { to: '/super-admin', icon: 'dashboard', label: 'Dashboard', end: true },
        { to: '/super-admin/analytics', icon: 'monitoring', label: 'Platform Analytics' },
      ],
    },
    {
      heading: 'Administrator Management',
      items: [
        {
          to: '/super-admin/admins',
          icon: 'admin_panel_settings',
          label: 'All Administrators',
          end: true,
          badge: admins.length,
          badgeTone: 'neutral',
        },
        {
          to: '/super-admin/admins/new',
          icon: 'person_add',
          label: 'Create Admin Account',
        },
        {
          to: '/super-admin/admins/suspended',
          icon: 'block',
          label: 'Suspended Administrators',
          badge: suspendedAdmins,
          badgeTone: 'warning',
        },
      ],
    },
    {
      heading: 'Platform Management',
      items: [
        { to: '/super-admin/events', icon: 'event_note', label: 'Event Management' },
        { to: '/super-admin/events/import', icon: 'auto_awesome', label: 'AI Event Import' },
        {
          to: '/super-admin/clubs',
          icon: 'groups',
          label: 'Club Management',
          end: true,
          badge: clubsBadgeCount,
          badgeTone: 'neutral',
        },
        { to: '/super-admin/clubs/new', icon: 'add_business', label: 'Add Club' },
        { to: '/super-admin/clubs/recruitment', icon: 'badge', label: 'Recruitment Management' },
        { to: '/super-admin/students', icon: 'group', label: 'Student Management' },
        {
          to: '/super-admin/featured-events',
          icon: 'star',
          label: 'Featured Events',
          badge: featuredCount,
          badgeTone: 'burgundy',
        },
        { to: '/super-admin/announcements', icon: 'campaign', label: 'Announcements' },
        { to: '/super-admin/categories', icon: 'category', label: 'Categories' },
        { to: '/super-admin/homepage', icon: 'web', label: 'Homepage Settings' },
        { to: '/super-admin/app-updates', icon: 'smartphone', label: 'App Updates' },
        { to: '/super-admin/settings', icon: 'tune', label: 'Global Settings' },
        { to: '/super-admin/legal', icon: 'gavel', label: 'Legal Pages' },
      ],
    },
    {
      heading: 'Notifications',
      items: [
        {
          to: '/super-admin/notifications',
          icon: 'notifications',
          label: 'Notification Management',
          end: true,
        },
        {
          to: '/super-admin/notifications/send',
          icon: 'send',
          label: 'Send Notification',
        },
        {
          to: '/super-admin/notifications/history',
          icon: 'notifications_active',
          label: 'Notification History',
        },
      ],
    },
    {
      heading: 'Monitoring & Security',
      items: [
        { to: '/super-admin/activity', icon: 'history', label: 'Recent Admin Activity' },
        { to: '/super-admin/logs', icon: 'receipt_long', label: 'Activity Logs' },
        { to: '/super-admin/login-history', icon: 'passkey', label: 'Administrator Login History' },
        { to: '/super-admin/security', icon: 'verified_user', label: 'Security Centre' },
        { to: '/super-admin/health', icon: 'health_and_safety', label: 'Platform Health' },
      ],
    },
    {
      heading: 'Support',
      items: [
        {
          to: '/super-admin/submissions',
          icon: 'inbox',
          label: 'Event Submissions',
          badge: pendingSubmissions,
          badgeTone: 'burgundy',
        },
        {
          to: '/super-admin/issues',
          icon: 'bug_report',
          label: 'Reported Issues',
          badge: openIssues,
          badgeTone: 'warning',
        },
        {
          to: '/super-admin/messages',
          icon: 'mail',
          label: 'Contact Messages',
          badge: unreadMessages,
          badgeTone: 'burgundy',
        },
      ],
    },
  ];

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setDrawerOpen(false);
    showToast('Signed out of Super Admin Portal');
    try {
      await signOutSuperAdmin();
      navigate('/super-admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const badgeStyle = (tone: SidebarItem['badgeTone']) => {
    if (tone === 'burgundy') {
      return 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary';
    }
    if (tone === 'warning') {
      return 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container';
    }
    return 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
  };

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full justify-between">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Sidebar Brand Header */}
        <div className="h-14 px-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-xs shrink-0">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <BrandLogo size="md" />
            {(!collapsed || isMobile) && (
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                    Super Admin
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary font-mono text-[9px] uppercase tracking-wider shrink-0">
                    Owner
                  </span>
                </div>
                <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  VIT AP Campus Events
                </span>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                dock_to_right
              </span>
            </button>
          )}
        </div>

        {/* Scrollable Navigation Groups */}
        <nav
          ref={isMobile ? setMobileNavRef : setDesktopNavRef}
          onScroll={handleNavScroll}
          aria-label="Super Admin navigation"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain sidebar-scrollbar px-gutter-sm py-gutter-sm flex flex-col gap-gutter-sm"
        >
          {groups.map((group) => (
            <div key={group.heading} className="flex flex-col gap-0.5">
              {(!collapsed || isMobile) && (
                <span className="px-gutter-sm pb-1 pt-1 font-label text-[10px] font-semibold uppercase tracking-wider text-light-outline dark:text-dark-outline">
                  {group.heading}
                </span>
              )}
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setDrawerOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={({ isActive }) =>
                    `w-full flex items-center justify-between gap-gutter-xs px-gutter-sm py-1.5 rounded-md transition-colors duration-state-change ${
                      isActive
                        ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-medium'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`
                  }
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className="material-symbols-outlined text-[17px] shrink-0"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    {(!collapsed || isMobile) && (
                      <span className="font-label text-[13px] truncate">{item.label}</span>
                    )}
                  </span>
                  {(!collapsed || isMobile) &&
                    item.badge !== undefined &&
                    item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] leading-none tabular-nums shrink-0 ${badgeStyle(
                          item.badgeTone,
                        )}`}
                      >
                        {item.badge}
                      </span>
                    )}
                </NavLink>
              ))}
            </div>
          ))}

          {/* Account Group */}
          <div className="flex flex-col gap-0.5">
            {(!collapsed || isMobile) && (
              <span className="px-gutter-sm pb-1 pt-1 font-label text-[10px] font-semibold uppercase tracking-wider text-light-outline dark:text-dark-outline">
                Account
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              title={collapsed && !isMobile ? (signingOut ? 'Signing out...' : 'Sign Out') : undefined}
              className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-md text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 text-left transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span
                className={`material-symbols-outlined text-[17px] shrink-0 ${
                  signingOut ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                {signingOut ? 'progress_activity' : 'logout'}
              </span>
              {(!collapsed || isMobile) && (
                <span className="font-label text-[13px] truncate">
                  {signingOut ? 'Signing out...' : 'Sign Out'}
                </span>
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* Permanently Fixed Bottom-Left Profile Section, Logout Icon & View Public Site */}
      <div className="p-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs shrink-0 bg-light-surface dark:bg-dark-surface">
        <div
          className={`flex items-center px-gutter-xs py-1 ${
            collapsed && !isMobile ? 'flex-col gap-1.5' : 'justify-between gap-gutter-xs'
          }`}
        >
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-primary/30 dark:border-dark-primary/30 flex items-center justify-center font-label text-label-sm text-light-primary dark:text-dark-primary shrink-0">
              SA
            </div>
            {(!collapsed || isMobile) && (
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {user?.displayName || 'Super Admin'}
                </span>
                <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {user?.email ?? 'Owner'} · Super Admin
                </span>
              </div>
            )}
          </div>
          <div className="relative group shrink-0">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/40 active:scale-95 transition-all duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  signingOut ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                {signingOut ? 'progress_activity' : 'logout'}
              </span>
            </button>
            <span
              role="tooltip"
              className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full mb-1.5 px-2 py-1 rounded bg-light-on-surface dark:bg-dark-surface-container-highest text-light-surface dark:text-dark-on-surface font-label text-[11px] leading-none whitespace-nowrap shadow-sm border border-light-outline-variant/40 dark:border-dark-outline-variant z-50 ${
                collapsed && !isMobile ? 'left-1/2 -translate-x-1/2' : 'right-0'
              }`}
            >
              Sign Out
            </span>
          </div>
        </div>
        <Link
          to="/"
          onClick={() => setDrawerOpen(false)}
          title={collapsed && !isMobile ? 'View Public Site' : undefined}
          className={`flex items-center gap-gutter-sm px-gutter-xs py-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-state-change ${
            collapsed && !isMobile ? 'justify-center' : ''
          }`}
        >
          <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
            open_in_new
          </span>
          {(!collapsed || isMobile) && (
            <span className="font-label text-label-sm truncate">View Public Site</span>
          )}
        </Link>
      </div>
    </div>
  );

  if (isInsideSuperAdminShell) {
    return (
      <>
        {actions && outerActionsSlot ? createPortal(actions, outerActionsSlot) : null}
        {subtitle && (
          <div className="mb-gutter-md">
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {subtitle}
            </p>
          </div>
        )}
        {children}
      </>
    );
  }

  return (
    <PortalShellProvider value={shellContextValue}>
      <div className="min-h-screen overflow-x-clip lg:h-screen lg:overflow-hidden flex bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden lg:flex flex-col h-full overflow-hidden bg-light-surface dark:bg-dark-surface border-r border-light-outline-variant dark:border-dark-outline-variant shrink-0 transition-[width] duration-state-change ${
            collapsed ? 'w-16' : 'w-64'
          }`}
        >
          {sidebarContent(false)}
        </aside>

        {/* Tablet & Mobile Navigation Drawer */}
        {drawerOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-black/50 flex"
            onClick={() => setDrawerOpen(false)}
          >
            <aside
              className="w-72 max-w-[85vw] h-full flex flex-col overflow-hidden bg-light-surface dark:bg-dark-surface border-r border-light-outline-variant dark:border-dark-outline-variant"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-hidden">
          {/* Mobile / Tablet Sticky Header */}
          <header className="lg:hidden sticky top-0 z-30 h-14 shrink-0 px-4 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  menu
                </span>
              </button>
              <span className="font-title text-title-md truncate">
                {effectiveBreadcrumb ?? effectiveTitle}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                </span>
              </button>
              <Link
                to="/super-admin/admins/new"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  person_add
                </span>
                <span>Admin</span>
              </Link>
            </div>
          </header>

          {/* Desktop Linear/Vercel-style Sticky Header */}
          <header className="hidden lg:flex z-20 shrink-0 h-14 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-xl items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Super Admin
              </span>
              <span className="text-light-outline dark:text-dark-outline">/</span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                {effectiveBreadcrumb ?? effectiveTitle}
              </span>
              <span className="ml-gutter-xs inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                <span>Owner Guarded</span>
              </span>
            </div>

            <div className="flex items-center gap-gutter-sm shrink-0">
              <div ref={setActionsSlot} className="flex items-center gap-gutter-sm empty:hidden" />
              {!isOutletHost && actions}
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  open_in_new
                </span>
                <span>Admin CMS</span>
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                </span>
              </button>
              <Link
                to="/super-admin/admins/new"
                className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  person_add
                </span>
                <span>Create Admin</span>
              </Link>
            </div>
          </header>

          {/* Main Content Area */}
          <main
            ref={mainRef}
            className="flex-1 min-h-0 lg:overflow-y-auto sidebar-scrollbar p-gutter-md sm:p-gutter-lg lg:p-gutter-xl"
          >
            <div className="max-w-7xl w-full mx-auto">
              {!isOutletHost && subtitle && (
                <div className="mb-gutter-md">
                  <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    {title}
                  </h1>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {subtitle}
                  </p>
                </div>
              )}
              {children}
            </div>
          </main>
        </div>
      </div>
    </PortalShellProvider>
  );
}
