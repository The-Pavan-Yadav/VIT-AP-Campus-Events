import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo } from '../common/BrandLogo';

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

export function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useAppState();
  const { user, signOutSuperAdmin } = useSuperAdminAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    showToast('Signed out of Super Admin Portal');
    try {
      await signOutSuperAdmin();
      navigate('/super-admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      <header className="sticky top-0 z-30 h-16 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <BrandLogo size="md" />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Super Admin Portal
                </span>
                <span className="px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary font-mono text-[10px] uppercase tracking-wider">
                  Governance
                </span>
              </div>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate hidden sm:block">
                {user?.email ?? 'Authenticated Super Admin'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <Link
              to="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline font-label text-label-md"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                dashboard
              </span>
              Admin CMS
            </Link>
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline font-label text-label-md"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                public
              </span>
              Public Site
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign Out"
              title="Sign Out"
              className="inline-flex items-center gap-1.5 h-9 px-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 font-label text-label-md transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  signingOut ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                {signingOut ? 'progress_activity' : 'logout'}
              </span>
              <span className="hidden sm:inline">
                {signingOut ? 'Signing out...' : 'Sign Out'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-gutter-lg">{children}</main>
    </div>
  );
}
