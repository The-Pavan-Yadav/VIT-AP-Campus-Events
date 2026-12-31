import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { toSafeInternalOrExternalLink } from '../../lib/safeUrl';
import { BrandLogo } from '../common/BrandLogo';
import { MaintenanceBanner } from '../maintenance/MaintenanceBanner';

interface PublicLayoutProps {
  children: React.ReactNode;
  hideFooterOnMobile?: boolean;
  hideHeaderOnMobile?: boolean;
  hideBottomNavOnMobile?: boolean;
}

const DESKTOP_NAV_ITEMS = [
  { to: '/', label: 'Discover', end: true },
  { to: '/calendar', label: 'Calendar', end: false },
  { to: '/clubs', label: 'Clubs', end: false },
  { to: '/saved-events', label: 'Saved Events', end: false, isSaved: true },
  { to: '/submit-event', label: 'Submit an Event', end: false },
] as const;

const MOBILE_DRAWER_ITEMS = [
  { to: '/', label: 'Discover Events', icon: 'explore', end: true },
  { to: '/calendar', label: 'Calendar', icon: 'calendar_month', end: false },
  { to: '/clubs', label: 'Clubs', icon: 'groups', end: false },
  { to: '/saved-events', label: 'Saved Events', icon: 'bookmark', end: false, isSaved: true },
  { to: '/submit-event', label: 'Submit an Event', icon: 'add_circle', end: false },
  { to: '/download', label: 'Get the App', icon: 'smartphone', end: false },
  { to: '/about', label: 'About Us', icon: 'info', end: false },
  { to: '/contact-us', label: 'Contact Us', icon: 'mail', end: false },
  { to: '/report-issue', label: 'Report an Issue', icon: 'flag', end: false },
] as const;

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';

export function PublicLayout({
  children,
  hideFooterOnMobile = false,
  hideHeaderOnMobile = false,
  hideBottomNavOnMobile = false,
}: PublicLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const { savedEventIds, platformSettings } = useAppState();
  const { user, isStudent, emailVerified, needsOnboarding, studentProfile } = useStudentAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    visible: boolean;
  }>({ left: 0, width: 0, visible: false });
  const navRef = useRef<HTMLElement | null>(null);
  const hasMeasuredIndicatorRef = useRef(false);

  const hasActiveStudentSession = Boolean(user && isStudent && emailVerified);
  const studentTargetPath = needsOnboarding ? '/student/onboarding' : '/student/profile';
  const studentInitials =
    studentProfile?.initials ||
    (user?.displayName
      ? user.displayName
          .trim()
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : 'ST');

  // Subtle scroll-dependent shadow & border refinement (only updates state across threshold)
  useEffect(() => {
    const updateScrollState = () => {
      const next = window.scrollY > 4;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };
    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, []);

  // Close mobile drawer automatically on route navigation
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Close mobile drawer cleanly on Escape key
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const measureActiveIndicator = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
    if (!activeEl) {
      setIndicatorStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const navRect = navEl.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    if (navRect.width === 0 || activeRect.width === 0) return;
    const nextLeft = activeRect.left - navRect.left;
    const nextWidth = activeRect.width;
    setIndicatorStyle((prev) => {
      if (
        prev.visible &&
        Math.abs(prev.left - nextLeft) < 0.5 &&
        Math.abs(prev.width - nextWidth) < 0.5
      ) {
        return prev;
      }
      return { left: nextLeft, width: nextWidth, visible: true };
    });
    hasMeasuredIndicatorRef.current = true;
  }, []);

  useLayoutEffect(() => {
    measureActiveIndicator();
  }, [location.pathname, savedEventIds.length, measureActiveIndicator]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    window.addEventListener('resize', measureActiveIndicator);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureActiveIndicator);
      observer.observe(navEl);
    }
    return () => {
      window.removeEventListener('resize', measureActiveIndicator);
      observer?.disconnect();
    };
  }, [measureActiveIndicator]);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative h-full inline-flex items-center px-1.5 font-label text-[13.5px] font-medium tracking-[-0.01em] leading-none whitespace-nowrap rounded-sm transition-colors duration-200 ease-out active:scale-[0.97] ${FOCUS_RING_CLASS} ${
      isActive
        ? 'text-light-on-surface dark:text-dark-on-surface'
        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
    }`;

  return (
    <div className="min-h-[100dvh] flex flex-col overflow-x-clip bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Maintenance Banner (informational strip; website remains fully accessible) */}
      {platformSettings.maintenanceMode === 'banner' && (
        <MaintenanceBanner message={platformSettings.maintenanceBannerMessage} />
      )}

      {/* Announcement Banner */}
      {platformSettings.bannerEnabled && platformSettings.bannerText && (
        <div className="bg-light-primary-container dark:bg-dark-primary-container border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-1.5 text-center">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">
              {platformSettings.bannerText}
            </span>
            {platformSettings.bannerLinkText && (() => {
              const safeLink = toSafeInternalOrExternalLink(platformSettings.bannerLinkHref);
              if (!safeLink) return null;
              const cls =
                'font-label text-label-md text-light-primary dark:text-dark-primary underline underline-offset-2 hover:opacity-80';
              return safeLink.kind === 'external' ? (
                <a
                  href={safeLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cls}
                >
                  {platformSettings.bannerLinkText}
                </a>
              ) : (
                <Link to={safeLink.href} className={cls}>
                  {platformSettings.bannerLinkText}
                </Link>
              );
            })()}
          </div>
        </div>
      )}

      {/* Sticky Top Header */}
      <header
        className={`${
          hideHeaderOnMobile ? 'hidden md:block ' : ''
        }sticky top-0 z-40 h-14 md:h-[60px] backdrop-blur-md border-b transition-[background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none ${
          isScrolled
            ? 'bg-light-surface/95 dark:bg-dark-surface/95 border-light-outline-variant dark:border-dark-outline-variant shadow-[0_1px_2px_rgba(24,24,27,0.04),0_6px_16px_-10px_rgba(24,24,27,0.12)] dark:shadow-[0_1px_0_rgba(255,255,255,0.04),0_8px_20px_-10px_rgba(0,0,0,0.5)]'
            : 'bg-light-surface/95 dark:bg-dark-surface/95 border-light-outline-variant/80 dark:border-dark-outline-variant/80 shadow-none'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 lg:gap-6">
          <div className="flex items-center gap-6 xl:gap-8 min-w-0 shrink-0 h-full">
            <Link
              to="/"
              className={`group inline-flex items-center gap-2 md:gap-2.5 shrink-0 rounded-md py-1 transition-transform duration-200 ease-out active:scale-[0.98] ${FOCUS_RING_CLASS}`}
            >
              <BrandLogo
                size="md"
                rounded="rounded-[7px]"
                className="w-7 h-7 md:w-8 md:h-8 shrink-0 border-black/[0.08] dark:border-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform duration-200 ease-out group-hover:scale-[1.03]"
              />
              <span className="font-title text-[13.5px] sm:text-[14.5px] md:text-[15px] font-semibold tracking-[-0.02em] leading-none text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                <span className="sm:hidden">
                  VIT AP<span className="hidden min-[375px]:inline"> Events</span>
                </span>
                <span className="hidden sm:inline">VIT AP Campus Events</span>
              </span>
            </Link>

            <nav
              ref={navRef}
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-4 xl:gap-5 h-full relative"
            >
              {DESKTOP_NAV_ITEMS.map((item) => {
                const isSaved = 'isSaved' in item && item.isSaved;
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                    <span>{item.label}</span>
                    {isSaved && savedEventIds.length > 0 && (
                      <span className="ml-1.5 inline-flex items-center justify-center h-[18px] min-w-[18px] px-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[10px] font-medium leading-none text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {savedEventIds.length}
                      </span>
                    )}
                  </NavLink>
                );
              })}

              {/* Animated Burgundy Active-Tab Indicator */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-t-full bg-light-primary dark:bg-dark-primary motion-reduce:transition-none ${
                  hasMeasuredIndicatorRef.current
                    ? 'transition-[transform,width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
                    : 'transition-opacity duration-200 ease-out'
                }`}
                style={{
                  transform: `translateX(${indicatorStyle.left}px)`,
                  width: `${indicatorStyle.width}px`,
                  opacity: indicatorStyle.visible ? 1 : 0,
                }}
              />
            </nav>
          </div>

          <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
            <Link
              to="/download"
              className={`md:hidden relative inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-[7px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-burgundy-soft dark:hover:opacity-90 active:scale-[0.97] transition-[background-color,opacity,transform] duration-200 ease-out whitespace-nowrap font-label text-[11.5px] font-medium tracking-[-0.01em] leading-none shadow-[0_1px_2px_rgba(124,29,46,0.2)] after:absolute after:-inset-y-1.5 after:inset-x-0 ${FOCUS_RING_CLASS}`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                download
              </span>
              <span>Get App</span>
            </Link>

            <Link
              to="/download"
              className={`hidden md:inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[7px] border border-light-primary/25 dark:border-dark-primary/30 bg-light-primary-container/60 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary hover:bg-light-primary hover:text-light-on-primary hover:border-light-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary dark:hover:border-dark-primary active:scale-[0.97] transition-[background-color,color,border-color,transform] duration-200 ease-out whitespace-nowrap font-label text-[12.5px] font-medium tracking-[-0.01em] leading-none ${FOCUS_RING_CLASS}`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                smartphone
              </span>
              <span>Get the App</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className={`hidden md:inline-flex items-center justify-center w-8 h-8 rounded-[7px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 hover:border-light-outline/40 dark:hover:border-dark-outline/50 active:scale-[0.95] transition-[background-color,color,border-color,transform] duration-200 ease-out ${FOCUS_RING_CLASS}`}
            >
              <span
                className="material-symbols-outlined text-[17px] transition-transform duration-200 ease-out"
                aria-hidden="true"
              >
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            {hasActiveStudentSession ? (
              <Link
                to={studentTargetPath}
                aria-label="Student Profile"
                className={`relative inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-primary/20 dark:border-dark-primary/25 text-light-primary dark:text-dark-primary hover:border-light-primary dark:hover:border-dark-primary active:scale-[0.96] transition-[border-color,transform] duration-200 ease-out after:absolute after:-inset-1.5 md:after:hidden ${FOCUS_RING_CLASS}`}
              >
                <span className="font-label text-[11px] font-semibold tracking-tight leading-none">
                  {studentInitials}
                </span>
              </Link>
            ) : (
              <Link
                to="/student/login"
                className={`relative inline-flex items-center justify-center h-8 px-3 rounded-[7px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 hover:border-light-outline/40 dark:hover:border-dark-outline/50 active:scale-[0.97] transition-[background-color,border-color,transform] duration-200 ease-out whitespace-nowrap font-label text-[12.5px] font-medium tracking-[-0.01em] leading-none after:absolute after:-inset-y-1.5 after:inset-x-0 md:after:hidden ${FOCUS_RING_CLASS}`}
              >
                Log in
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className={`lg:hidden relative inline-flex items-center justify-center w-8 h-8 rounded-[7px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-[0.95] transition-[background-color,color,border-color,transform] duration-200 ease-out after:absolute after:-inset-1.5 lg:after:hidden ${FOCUS_RING_CLASS}`}
            >
              <span
                className={`material-symbols-outlined text-[18px] transition-transform duration-200 ease-out ${
                  mobileMenuOpen ? 'rotate-90' : 'rotate-0'
                }`}
                aria-hidden="true"
              >
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Dropdown Drawer with Smooth Transition & Backdrop */}
        <div
          className={`lg:hidden fixed inset-0 top-14 md:top-[60px] z-30 bg-black/25 dark:bg-black/50 backdrop-blur-[1px] transition-opacity duration-200 ease-out ${
            mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
        />
        <div
          id="mobile-nav-drawer"
          aria-hidden={!mobileMenuOpen}
          inert={!mobileMenuOpen ? true : undefined}
          className={`lg:hidden absolute inset-x-0 top-full z-40 origin-top border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface shadow-[0_12px_32px_-12px_rgba(24,24,27,0.18)] dark:shadow-[0_16px_36px_-12px_rgba(0,0,0,0.65)] transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            mobileMenuOpen
              ? 'opacity-100 translate-y-0 visible'
              : 'opacity-0 -translate-y-1.5 invisible pointer-events-none'
          }`}
        >
          <div className="px-3 py-2.5 flex flex-col gap-0.5 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
            {MOBILE_DRAWER_ITEMS.map((item) => {
              const isSaved = 'isSaved' in item && item.isSaved;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  tabIndex={mobileMenuOpen ? 0 : -1}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `px-3 h-10 rounded-[7px] flex items-center justify-between gap-3 font-label text-[13.5px] font-medium tracking-[-0.01em] transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.985] ${FOCUS_RING_CLASS} ${
                      isActive
                        ? 'bg-light-primary-container/70 dark:bg-dark-primary-container/60 text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container/75 dark:hover:bg-dark-surface-container/75'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`material-symbols-outlined text-[18px] shrink-0 ${
                            isActive
                              ? 'material-symbols-filled text-light-primary dark:text-dark-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {isSaved && (
                        <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[10.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {savedEventIds.length}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}

            <div className="mt-1.5 pt-2 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80">
              <button
                type="button"
                tabIndex={mobileMenuOpen ? 0 : -1}
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className={`w-full px-3 h-10 rounded-[7px] flex items-center justify-between font-label text-[13.5px] font-medium tracking-[-0.01em] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container/75 dark:hover:bg-dark-surface-container/75 active:scale-[0.985] transition-[background-color,transform] duration-200 ease-out ${FOCUS_RING_CLASS}`}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    aria-hidden="true"
                  >
                    {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                  </span>
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </span>
                <span className="font-mono text-[10.5px] font-medium px-2 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  {theme}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 ${
          hideBottomNavOnMobile || !hideFooterOnMobile
            ? 'pb-0'
            : 'pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0'
        } scroll-pt-14 md:scroll-pt-20`}
      >
        {children}
      </main>

      {/* Desktop / Tablet Footer with Discreet Admin Shield */}
      <footer
        className={`${
          hideFooterOnMobile ? 'hidden md:block' : 'block'
        } border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-0`}
      >
        <div className="max-w-7xl mx-auto px-4 md:px-gutter-lg py-gutter-xl">
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-gutter-lg pb-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="col-span-2 lg:col-span-5 flex flex-col gap-gutter-sm">
              <Link to="/" className="inline-flex items-center gap-gutter-sm w-fit">
                <BrandLogo size="lg" rounded="rounded-lg" />
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  VIT AP Campus Events
                </span>
              </Link>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                Your campus. Your opportunities.
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Designed and developed by students, for students.
              </p>
            </div>

            <div className="col-span-1 lg:col-span-3 flex flex-col gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Platform
              </h2>
              <ul className="flex flex-col md:gap-gutter-xs">
                <li>
                  <Link
                    to="/about"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    About Us
                  </Link>
                </li>
                <li>
                  <Link
                    to="/"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Discover Events
                  </Link>
                </li>
                <li>
                  <Link
                    to="/calendar"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Event Calendar
                  </Link>
                </li>
                <li>
                  <Link
                    to="/clubs"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Campus Clubs
                  </Link>
                </li>
                <li>
                  <Link
                    to="/submit-event"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Submit an Event
                  </Link>
                </li>
                <li>
                  <Link
                    to="/download"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Android App
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-1 lg:col-span-4 flex flex-col gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Legal &amp; Support
              </h2>
              <ul className="flex flex-col md:gap-gutter-xs">
                <li>
                  <Link
                    to="/privacy-policy"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/terms-and-conditions"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Terms and Conditions
                  </Link>
                </li>
                <li>
                  <Link
                    to="/cookie-policy"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Cookie Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/contact-us"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link
                    to="/report-issue"
                    className="inline-flex items-center min-h-[36px] md:min-h-0 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Report an Issue
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                © 2026 VIT AP Campus Events. All rights reserved.
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                An independent student-built platform, not officially affiliated with VIT-AP University.
              </span>
            </div>
            <Link
              to="/admin/login"
              aria-label="Admin Portal"
              title="Admin Portal"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change self-end sm:self-auto shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                shield
              </span>
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom 5-Tab Navigation */}
      {!hideBottomNavOnMobile && (
      <nav
        aria-label="Mobile navigation"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <div className="h-[56px] grid grid-cols-5">
          {[
            { to: '/', icon: 'explore', label: 'Discover', end: true },
            { to: '/calendar', icon: 'calendar_month', label: 'Calendar' },
            { to: '/clubs', icon: 'groups', label: 'Clubs' },
            { to: '/saved-events', icon: 'bookmark', label: 'Saved' },
            {
              to: hasActiveStudentSession ? studentTargetPath : '/student/login',
              icon: 'person',
              label: 'Profile',
            },
          ].map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] touch-manipulation transition-[color,transform] duration-200 ease-out active:scale-[0.95] ${FOCUS_RING_CLASS} ${
                  isActive
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 left-1/2 -translate-x-1/2 w-7 h-[2px] rounded-b-full bg-light-primary dark:bg-dark-primary transition-opacity duration-200 ease-out motion-reduce:transition-none ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <span
                    className={`material-symbols-outlined text-[20px] transition-transform duration-200 ease-out ${
                      isActive ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {tab.icon}
                  </span>
                  <span className="font-label text-[10.5px] leading-3 font-medium tracking-tight truncate max-w-full px-0.5">
                    {tab.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      )}
    </div>
  );
}
