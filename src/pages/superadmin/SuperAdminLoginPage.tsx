import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { useTheme } from '../../context/ThemeContext';

export function SuperAdminLoginPage() {
  const {
    user,
    isSuperAdmin,
    loading,
    authError,
    clearAuthError,
    signInSuperAdmin,
  } = useSuperAdminAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const redirectedUnauthorized = Boolean(
    (location.state as { unauthorized?: boolean } | null)?.unauthorized,
  );

  useEffect(() => {
    if (!loading && user && isSuperAdmin) {
      navigate('/super-admin', { replace: true });
    }
  }, [loading, user, isSuperAdmin, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await signInSuperAdmin(email, password);
    setSubmitting(false);
    if (ok) {
      setPassword('');
      navigate('/super-admin', { replace: true });
    }
  };

  const displayedError =
    authError ??
    (redirectedUnauthorized
      ? 'Access denied. Only the single authorized Super Admin account may access this portal.'
      : null);

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      <header className="h-16 px-3 md:px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 md:gap-gutter-sm min-w-0">
          <BrandLogo size="md" />
          <span className="font-title text-[14px] md:text-title-md truncate">
            VIT AP Campus Events
          </span>
        </Link>
        <div className="flex items-center gap-2 md:gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant"
          >
            <span className="material-symbols-outlined text-[18px]">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
          <Link
            to="/admin/login"
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
          >
            Admin Login
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-gutter-lg">
        <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col items-center text-center gap-gutter-xs">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[22px]">key</span>
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-1">
              Super Admin
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Platform governance &amp; administrator lifecycle controls. Authorized Super Admin access only.
            </p>
          </div>

          {displayedError && (
            <div
              role="alert"
              className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5" aria-hidden="true">
                lock
              </span>
              <span>{displayedError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Login ID</span>
              <input
                required
                type="email"
                autoComplete="username"
                disabled={submitting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder="superadmin@vitapcampus.edu"
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md disabled:opacity-60"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Password</span>
              <div className="relative flex items-center">
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={submitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  placeholder="Enter password"
                  className="w-full pr-10 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPass ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting || loading}
              className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
            >
              {submitting && (
                <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
              )}
              <span>{submitting ? 'Authenticating...' : 'Sign In to Super Admin Portal'}</span>
            </button>
          </form>

          <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-start font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Link to="/" className="hover:underline">
              ← Back to Campus Events
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
