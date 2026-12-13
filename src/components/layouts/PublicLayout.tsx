import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo } from '../common/BrandLogo';

interface PublicLayoutProps {
  children: React.ReactNode;
  hideFooterOnMobile?: boolean;
}

export function PublicLayout({ children, hideFooterOnMobile = false }: PublicLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const { savedEventIds, platformSettings } = useAppState();
  const { user, isStudent, emailVerified, needsOnboarding, studentProfile } = useStudentAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'text-light-on-surface dark:text-dark-on-surface border-b-2 border-light-primary dark:border-dark-primary py-gutter-md font-label text-label-lg whitespace-nowrap'
      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface py-gutter-md transition-colors duration-state-change font-label text-label-lg whitespace-nowrap';

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Maintenance Mode Notice */}
      {platformSettings.maintenanceMode && (
        <div
          role="status"
          className="bg-light-warning-container dark:bg-dark-warning-container border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-1.5 text-center"
        >
          <span className="font-label text-label-sm text-light-on-warning-container dark:text-dark-on-warning-container">
            Platform Maintenance Notice: Public updates may be limited while administrators perform scheduled maintenance.
          </span>
        </div>
      )}

      {/* Announcement Banner */}
      {platformSettings.bannerEnabled && platformSettings.bannerText && (
        <div className="bg-light-primary-container dark:bg-dark-primary-container border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-1.5 text-center">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">
              {platformSettings.bannerText}
            </span>
            {platformSettings.bannerLinkText && (
              <Link
                to={platformSettings.bannerLinkHref}
                className="font-label text-label-md text-light-primary dark:text-dark-primary underline underline-offset-2 hover:opacity-80"
              >
                {platformSettings.bannerLinkText}
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 h-12 md:h-16 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-7xl mx-auto h-full px-2.5 sm:px-3 md:px-gutter-lg flex items-center justify-between gap-1.5 md:gap-gutter-md">
          <div className="flex items-center gap-gutter-md lg:gap-gutter-xl min-w-0 flex-1 md:flex-initial">
            <Link to="/" className="flex items-center gap-1.5 md:gap-gutter-sm min-w-0">
              <BrandLogo size="sm" rounded="rounded" className="md:hidden" />
              <BrandLogo size="md" rounded="rounded" className="hidden md:inline-flex" />
              <span className="font-title text-[13px] sm:text-[14px] lg:text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                VIT AP Campus Events
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-md lg:gap-gutter-lg">
              <NavLink to="/" end className={navLinkClass}>
                Discover
              </NavLink>
              <NavLink to="/calendar" className={navLinkClass}>
                Calendar
              </NavLink>
              <NavLink to="/clubs" className={navLinkClass}>
                Clubs
              </NavLink>
              <NavLink to="/saved-events" className={navLinkClass}>
                Saved Events
                {savedEventIds.length > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {savedEventIds.length}
                  </span>
                )}
              </NavLink>
              <NavLink to="/submit-event" className={navLinkClass}>
                Submit an Event
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-gutter-sm shrink-0">
            <Link
              to="/download"
              className="md:hidden inline-flex items-center gap-1 h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-burgundy-soft dark:hover:opacity-95 transition-colors duration-state-change whitespace-nowrap font-label text-[11px] sm:text-[12px]"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                download
              </span>
              <span>Get App</span>
            </Link>

            <Link
              to="/download"
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container/60 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary transition-colors duration-state-change whitespace-nowrap font-label text-label-md"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                smartphone
              </span>
              <span>Get the App</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            {hasActiveStudentSession ? (
              <Link
                to={studentTargetPath}
                aria-label="Student Profile"
                className="inline-flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
              >
                <span className="font-label text-[11px] md:text-label-md">{studentInitials}</span>
              </Link>
            ) : (
              <Link
                to="/student/login"
                className="inline-flex items-center justify-center h-8 px-2.5 md:h-9 md:px-gutter-md rounded-lg md:rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change whitespace-nowrap font-label text-[12px] md:text-label-md"
              >
                Log in
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden relative z-50 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-4 py-3 flex flex-col gap-1 shadow-md max-h-[calc(100dvh-3rem)] overflow-y-auto">
            {[
              { to: '/', label: 'Discover Events', end: true },
              { to: '/calendar', label: 'Calendar' },
              { to: '/clubs', label: 'Clubs' },
              { to: '/saved-events', label: `Saved Events (${savedEventIds.length})` },
              { to: '/submit-event', label: 'Submit an Event' },
              { to: '/download', label: 'Get the App' },
              { to: '/about', label: 'About Us' },
              { to: '/contact-us', label: 'Contact Us' },
              { to: '/report-issue', label: 'Report an Issue' },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2 rounded font-label text-label-lg transition-colors duration-state-change ${
                    isActive
                      ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/60 text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <div className="mt-1 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="w-full px-3 py-2 rounded flex items-center justify-between font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
              >
                <span className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                  </span>
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">
                  {theme}
                </span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0 scroll-pt-14 md:scroll-pt-20">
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
              <ul className="flex flex-col gap-gutter-xs">
                <li>
                  <Link
                    to="/about"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    About Us
                  </Link>
                </li>
                <li>
                  <Link
                    to="/"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Discover Events
                  </Link>
                </li>
                <li>
                  <Link
                    to="/calendar"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Event Calendar
                  </Link>
                </li>
                <li>
                  <Link
                    to="/clubs"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Campus Clubs
                  </Link>
                </li>
                <li>
                  <Link
                    to="/submit-event"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Submit an Event
                  </Link>
                </li>
                <li>
                  <Link
                    to="/download"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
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
              <ul className="flex flex-col gap-gutter-xs">
                <li>
                  <Link
                    to="/privacy-policy"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/terms-and-conditions"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Terms and Conditions
                  </Link>
                </li>
                <li>
                  <Link
                    to="/cookie-policy"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Cookie Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/contact-us"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link
                    to="/report-issue"
                    className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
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

      {/* Mobile Bottom 4-Tab Navigation */}
      <nav
        aria-label="Mobile navigation"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <div className="h-[52px] grid grid-cols-5">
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
                `relative flex flex-col items-center justify-center gap-0.5 ${
                  isActive
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 w-7 h-0.5 rounded-b-full bg-light-primary dark:bg-dark-primary" />
                  )}
                  <span
                    className={`material-symbols-outlined text-[19px] ${
                      isActive ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {tab.icon}
                  </span>
                  <span className="font-label text-[10px] leading-3 font-medium tracking-tight truncate max-w-full px-0.5">
                    {tab.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
