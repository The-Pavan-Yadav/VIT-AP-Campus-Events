import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAppState } from '../../context/AppStateContext';
import { PortalShellProvider, ShellHeaderMeta, usePortalShell } from '../../context/PortalShellContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo } from '../common/BrandLogo';
import { usePersistentSidebarScroll } from './usePersistentSidebarScroll';

interface AdminLayoutProps {
  title: string;
  breadcrumb?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  isOutletHost?: boolean;
}

const ADMIN_SIDEBAR_SCROLL_KEY = 'vitap-admin-sidebar-scroll';

function AdminWorkspaceFallback() {
  return (
    <div className="min-h-[45vh] flex flex-col items-center justify-center gap-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
      <span className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary animate-pulse">
        hourglass_top
      </span>
      <span className="font-body text-body-sm">Loading...</span>
    </div>
  );
}

export function AdminPortalOutlet() {
  return (
    <AdminLayout title="Dashboard Overview" breadcrumb="Dashboard" isOutletHost>
      <Suspense fallback={<AdminWorkspaceFallback />}>
        <Outlet />
      </Suspense>
    </AdminLayout>
  );
}

interface SidebarNavItem {
  to: string;
  icon: string;
  label: string;
  end?: boolean;
  badge?: number;
  badgeTone?: 'burgundy' | 'warning' | 'neutral';
}

export function AdminLayout({
  title,
  breadcrumb,
  subtitle,
  actions,
  children,
  isOutletHost = false,
}: AdminLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    shellMode,
    isSuperAdminShell,
    setHeaderMeta: setOuterHeaderMeta,
    actionsSlot: outerActionsSlot,
  } = usePortalShell();
  const {
    events,
    clubs,
    featuredConfig,
    orderedFeaturedEvents,
    submissions,
    issues,
    messages,
    dashboardStats,
    isScopeLoaded,
    hasMoreEvents,
    hasMoreClubs,
    hasMoreSubmissions,
    hasMoreIssues,
    hasMoreMessages,
    showToast,
  } = useAppState();
  const { adminProfile, signOutAdmin } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [skeletonMode, setSkeletonMode] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [headerMeta, setHeaderMetaState] = useState<ShellHeaderMeta>({
    title,
    breadcrumb,
    subtitle,
  });
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const isInsideAdminShell = !isOutletHost && shellMode === 'admin';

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
    if (isInsideAdminShell) {
      setOuterHeaderMeta?.({ title, breadcrumb, subtitle });
    }
  }, [isInsideAdminShell, setOuterHeaderMeta, title, breadcrumb, subtitle]);

  const { setDesktopNavRef, setMobileNavRef, handleNavScroll } = usePersistentSidebarScroll(
    ADMIN_SIDEBAR_SCROLL_KEY,
    [location.pathname, collapsed, drawerOpen],
  );

  // Scroll the main workspace back to top on route navigation without touching sidebar scroll.
  useEffect(() => {
    if (isInsideAdminShell || isSuperAdminShell) return;
    mainRef.current?.scrollTo({ top: 0 });
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0 });
    }
  }, [location.pathname, isInsideAdminShell, isSuperAdminShell]);

  const shellContextValue = useMemo(
    () => ({
      shellMode: 'admin' as const,
      isSuperAdminShell: false,
      routeBase: '/admin' as const,
      setHeaderMeta,
      actionsSlot,
    }),
    [setHeaderMeta, actionsSlot],
  );

  const effectiveTitle = isOutletHost ? headerMeta.title ?? title : title;
  const effectiveBreadcrumb = isOutletHost ? headerMeta.breadcrumb ?? breadcrumb : breadcrumb;

  const featuredCount = isScopeLoaded('events')
    ? orderedFeaturedEvents.length
    : featuredConfig.featuredEventOrder.length;
  const draftsCount =
    isScopeLoaded('events') && !hasMoreEvents
      ? events.filter((e) => e.publishState === 'Draft').length
      : isScopeLoaded('dashboard_stats')
        ? dashboardStats.eventsDraft
        : events.filter((e) => e.publishState === 'Draft').length;
  const clubsBadgeCount =
    isScopeLoaded('clubs') && !hasMoreClubs
      ? clubs.length
      : isScopeLoaded('dashboard_stats')
        ? dashboardStats.clubsTotal
        : clubs.length;
  const recruitingClubsCount = clubs.filter((c) => c.recruitmentStatus === 'Recruiting Now').length;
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

  const groups: { heading: string; items: SidebarNavItem[] }[] = [
    {
      heading: 'Overview',
      items: [
        { to: '/admin', icon: 'dashboard', label: 'Dashboard', end: true },
        { to: '/admin/analytics', icon: 'monitoring', label: 'Analytics' },
      ],
    },
    {
      heading: 'Event Management',
      items: [
        { to: '/admin/events', icon: 'event_note', label: 'All Events' },
        {
          to: '/admin/featured-events',
          icon: 'star',
          label: 'Featured Events',
          badge: featuredCount,
          badgeTone: 'burgundy',
        },
        { to: '/admin/events/new', icon: 'add_circle', label: 'Create Event' },
        { to: '/admin/events/import', icon: 'auto_awesome', label: 'AI Event Import' },
        { to: '/admin/future-events', icon: 'upcoming', label: 'Future Events' },
        { to: '/admin/published-events', icon: 'public', label: 'Published Events' },
        {
          to: '/admin/drafts',
          icon: 'edit_document',
          label: 'Drafts',
          badge: draftsCount,
          badgeTone: 'neutral',
        },
        { to: '/admin/past-events', icon: 'history', label: 'Past Events' },
        { to: '/admin/od', icon: 'verified_user', label: 'OD Management' },
      ],
    },
    {
      heading: 'Club Management',
      items: [
        {
          to: '/admin/clubs',
          icon: 'groups',
          label: 'All Clubs',
          end: true,
          badge: clubsBadgeCount,
          badgeTone: 'neutral',
        },
        { to: '/admin/clubs/new', icon: 'add_business', label: 'Add Club' },
        {
          to: '/admin/clubs/recruitment',
          icon: 'badge',
          label: 'Recruitment',
          badge: recruitingClubsCount,
          badgeTone: 'burgundy',
        },
      ],
    },
    {
      heading: 'Community',
      items: [
        {
          to: '/admin/submissions',
          icon: 'inbox',
          label: 'Event Submissions',
          badge: pendingSubmissions,
          badgeTone: 'burgundy',
        },
        {
          to: '/admin/issues',
          icon: 'bug_report',
          label: 'Reported Issues',
          badge: openIssues,
          badgeTone: 'warning',
        },
        {
          to: '/admin/messages',
          icon: 'mail',
          label: 'Contact Messages',
          badge: unreadMessages,
          badgeTone: 'burgundy',
        },
        { to: '/admin/students', icon: 'group', label: 'Student Management' },
      ],
    },
    {
      heading: 'Notifications',
      items: [
        { to: '/admin/notifications/send', icon: 'send', label: 'Send Notification' },
        {
          to: '/admin/notifications/history',
          icon: 'notifications_active',
          label: 'Notification History',
        },
      ],
    },
    {
      heading: 'Platform',
      items: [
        { to: '/admin/categories', icon: 'category', label: 'Categories' },
        { to: '/admin/announcements', icon: 'campaign', label: 'Announcements' },
        { to: '/admin/legal', icon: 'gavel', label: 'Legal Pages' },
        { to: '/admin/settings', icon: 'settings', label: 'Settings' },
      ],
    },
  ];

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setDrawerOpen(false);
    showToast('Signed out of Admin Portal');
    try {
      await signOutAdmin();
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const badgeStyle = (tone: SidebarNavItem['badgeTone']) => {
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
        {/* Sidebar Header */}
        <div className="h-14 px-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-xs shrink-0">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <BrandLogo size="md" />
            {(!collapsed || isMobile) && (
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                  Admin CMS
                </span>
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
              className="inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant"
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

        {/* Grouped Navigation */}
        <nav
          ref={isMobile ? setMobileNavRef : setDesktopNavRef}
          onScroll={handleNavScroll}
          aria-label="Admin navigation"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain sidebar-scrollbar px-gutter-sm py-gutter-sm flex flex-col gap-gutter-sm"
        >
          {groups.map((group, idx) => (
            <div key={group.heading} className="flex flex-col gap-0.5">
              {(!collapsed || isMobile) && (
                <span className="px-gutter-sm pb-1 font-label text-[11px] uppercase tracking-wider text-light-outline dark:text-dark-outline">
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
                    `w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded transition-colors duration-state-change ${
                      isActive
                        ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-medium'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`
                  }
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className="material-symbols-outlined text-[18px] shrink-0"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    {(!collapsed || isMobile) && (
                      <span className="font-label text-label-md truncate">{item.label}</span>
                    )}
                  </span>
                  {(!collapsed || isMobile) &&
                    item.badge !== undefined &&
                    item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] leading-none tabular-nums ${badgeStyle(
                          item.badgeTone,
                        )}`}
                      >
                        {item.badge}
                      </span>
                    )}
                </NavLink>
              ))}

              {/* Sign Out sits at the bottom of the Platform group */}
              {idx === groups.length - 1 && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  title={collapsed && !isMobile ? (signingOut ? 'Signing out...' : 'Sign Out') : undefined}
                  className="w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/40 text-left transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className={`material-symbols-outlined text-[18px] shrink-0 ${
                        signingOut ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    >
                      {signingOut ? 'progress_activity' : 'logout'}
                    </span>
                    {(!collapsed || isMobile) && (
                      <span className="font-label text-label-md truncate">
                        {signingOut ? 'Signing out...' : 'Sign Out'}
                      </span>
                    )}
                  </span>
                </button>
              )}
            </div>
          ))}
        </nav>
      </div>

      {/* Sidebar Footer: Admin Profile & Public Site Link */}
      <div className="p-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs shrink-0">
        <div
          className={`flex items-center px-gutter-xs py-1 ${
            collapsed && !isMobile ? 'flex-col gap-1.5' : 'justify-between gap-gutter-xs'
          }`}
        >
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-7 h-7 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center font-label text-label-sm text-light-on-surface dark:text-dark-on-surface shrink-0">
              {adminProfile?.initials ?? 'AD'}
            </div>
            {(!collapsed || isMobile) && (
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {adminProfile?.name ?? 'Administrator'}
                </span>
                <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {adminProfile?.email ?? '—'} · {adminProfile?.role ?? 'Admin'}
                </span>
              </div>
            )}
          </div>
          <div className="relative group shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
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
          className="flex items-center gap-gutter-sm px-gutter-xs py-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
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

  if (isSuperAdminShell) {
    return (
      <div className="space-y-gutter-md">
        {(title || actions || subtitle) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="min-w-0">
              <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {title}
              </h1>
              {subtitle && (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && (
              <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">{actions}</div>
            )}
          </div>
        )}
        {children}
      </div>
    );
  }

  if (isInsideAdminShell) {
    return (
      <>
        {actions && outerActionsSlot ? createPortal(actions, outerActionsSlot) : null}
        {subtitle && breadcrumb !== 'Dashboard' && (
          <div className="mb-gutter-md">
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col h-full overflow-hidden bg-light-surface dark:bg-dark-surface border-r border-light-outline-variant dark:border-dark-outline-variant shrink-0 transition-[width] duration-state-change ${
            collapsed ? 'w-16' : 'w-64'
          }`}
        >
          {sidebarContent(false)}
        </aside>

        {/* Mobile Drawer */}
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

        {/* Main Content Wrapper */}
        <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-hidden">
          {/* Mobile Header */}
          <header className="lg:hidden sticky top-0 z-30 h-14 shrink-0 px-4 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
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
                to="/admin/events/new"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  add
                </span>
                Create
              </Link>
            </div>
          </header>

          {/* Desktop Header */}
          <header className="hidden lg:flex z-20 shrink-0 h-14 bg-light-surface/95 dark:bg-dark-surface/95 border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-xl items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Admin CMS
              </span>
              <span className="text-light-outline dark:text-dark-outline">/</span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                {effectiveBreadcrumb ?? effectiveTitle}
              </span>
              <span className="ml-gutter-sm inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                <span>Local State Synced</span>
              </span>
            </div>

            <div className="flex items-center gap-gutter-sm">
              <div ref={setActionsSlot} className="flex items-center gap-gutter-sm empty:hidden" />
              {!isOutletHost && actions}
              <button
                type="button"
                onClick={() => setSkeletonMode((s) => !s)}
                className={`px-gutter-sm py-1.5 rounded border font-label text-label-sm transition-colors duration-state-change ${
                  skeletonMode
                    ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {skeletonMode ? 'Exit Skeleton' : 'Preview Skeleton'}
              </button>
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
                to="/admin/events/new"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                <span className="font-label text-label-md">Create Event</span>
              </Link>
            </div>
          </header>

          {/* Main Workspace */}
          <main
            ref={mainRef}
            className="flex-1 min-h-0 lg:overflow-y-auto sidebar-scrollbar p-gutter-md sm:p-gutter-lg lg:p-gutter-xl"
          >
            <div className="max-w-7xl w-full mx-auto">
              {skeletonMode ? (
                <div className="space-y-gutter-lg animate-pulse" aria-label="Loading skeleton preview">
                  <div className="h-8 w-56 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-20 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-gutter-md flex flex-col justify-between"
                      >
                        <div className="h-3 w-24 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                        <div className="h-6 w-12 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                    <div className="lg:col-span-7 h-52 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface" />
                    <div className="lg:col-span-5 h-52 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface" />
                  </div>
                </div>
              ) : (
                <>
                  {!isOutletHost && subtitle && breadcrumb !== 'Dashboard' && (
                    <div className="mb-gutter-md">
                      <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        {title}
                      </h1>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {subtitle}
                      </p>
                    </div>
                  )}
                  {children}
                </>
              )}
            </div>
          </main>
        </div>
      </div>
    </PortalShellProvider>
  );
}
