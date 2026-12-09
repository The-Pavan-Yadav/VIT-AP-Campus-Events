import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Modal } from '../../components/common/Modal';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';

export function StudentLoginPage() {
  const {
    user,
    isStudent,
    emailVerified,
    needsOnboarding,
    loading,
    authError,
    verificationPendingEmail,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    resendVerificationEmail,
    refreshVerificationStatus,
    sendStudentPasswordReset,
    signOutStudent,
  } = useStudentAuth();
  const { showToast } = useAppState();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from || '/';

  useEffect(() => {
    if (!loading && user && isStudent && emailVerified) {
      if (needsOnboarding) {
        navigate('/student/onboarding', { replace: true });
      } else {
        navigate(fromPath.startsWith('/student/login') ? '/' : fromPath, { replace: true });
      }
    }
  }, [loading, user, isStudent, emailVerified, needsOnboarding, fromPath, navigate]);

  const handleGoogleSignIn = async () => {
    if (submitting) return;
    setVerifyNotice(null);
    setSubmitting(true);
    const outcome = await signInWithGoogle();
    setSubmitting(false);
    if (outcome === 'onboarding') {
      navigate('/student/onboarding', { replace: true });
    } else if (outcome === 'ok') {
      showToast('Signed in to Student Portal', 'success');
      navigate(fromPath.startsWith('/student/login') ? '/' : fromPath, { replace: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setVerifyNotice(null);
    setSubmitting(true);
    const outcome = await signInWithEmail(email, password);
    setSubmitting(false);
    if (outcome === 'onboarding') {
      setPassword('');
      navigate('/student/onboarding', { replace: true });
    } else if (outcome === 'ok') {
      setPassword('');
      showToast('Signed in to Student Portal', 'success');
      navigate(fromPath.startsWith('/student/login') ? '/' : fromPath, { replace: true });
    }
  };

  const handleResend = async () => {
    setVerifyBusy(true);
    setVerifyNotice(null);
    const ok = await resendVerificationEmail();
    setVerifyBusy(false);
    if (ok) {
      setVerifyNotice('Verification email sent. Check your @vitapstudent.ac.in inbox.');
    }
  };

  const handleCheckVerified = async () => {
    setVerifyBusy(true);
    setVerifyNotice(null);
    const res = await refreshVerificationStatus();
    setVerifyBusy(false);
    if (res === 'onboarding') {
      navigate('/student/onboarding', { replace: true });
    } else if (res === 'ok') {
      showToast('Email verified and signed in', 'success');
      navigate('/', { replace: true });
    }
  };

  const openForgotPassword = () => {
    clearAuthError();
    setResetEmail(email);
    setResetSentMsg(null);
    setResetOpen(true);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetSending) return;
    setResetSending(true);
    const ok = await sendStudentPasswordReset(resetEmail);
    setResetSending(false);
    if (ok) {
      setResetSentMsg(`Password reset email sent to ${resetEmail.trim().toLowerCase()}.`);
    }
  };

  const showVerifyPanel = Boolean(
    (user && isStudent && !emailVerified) || verificationPendingEmail,
  );

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      <header className="h-12 md:h-16 px-3 md:px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-1.5 md:gap-gutter-sm min-w-0">
          <BrandLogo size="sm" rounded="rounded" className="md:hidden" />
          <BrandLogo size="md" rounded="rounded" className="hidden md:inline-flex" />
          <span className="font-title text-[13px] md:text-title-md truncate">VIT AP Campus Events</span>
        </Link>
        <div className="flex items-center gap-gutter-sm">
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
            to="/student/signup"
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
          >
            Sign up
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-gutter-lg">
        <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs text-center items-center">
            <BrandLogo size="lg" rounded="rounded-lg" />
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-2">
              Welcome back
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Sign in with your <span className="font-mono">@vitapstudent.ac.in</span> email to sync your profile and preferences.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <span>{authError}</span>
            </div>
          )}

          {showVerifyPanel && (
            <div className="p-gutter-md rounded border border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container/40 dark:bg-dark-primary-container/30 flex flex-col gap-2">
              <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Verify your VIT-AP email ({verificationPendingEmail ?? user?.email})
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Open the verification link sent to your inbox, then continue.
              </p>
              {verifyNotice && (
                <p className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                  {verifyNotice}
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleCheckVerified()}
                  className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
                >
                  {verifyBusy ? 'Checking...' : "I've Verified — Continue"}
                </button>
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleResend()}
                  className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-50"
                >
                  Resend Link
                </button>
                <button
                  type="button"
                  onClick={() => void signOutStudent()}
                  className="px-3 py-1.5 rounded font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline"
                >
                  Use another account
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={submitting || loading}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-outline dark:hover:border-dark-outline font-label text-label-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />
            <span className="px-3 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              or with email
            </span>
            <div className="flex-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">VIT-AP Student Email</span>
              <input
                required
                type="email"
                autoComplete="email"
                disabled={submitting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder="name.24bce0000@vitapstudent.ac.in"
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60"
              />
            </label>

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md">Password</span>
                <button
                  type="button"
                  onClick={openForgotPassword}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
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
                  className="w-full pr-10 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60"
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
            </div>

            <button
              type="submit"
              disabled={submitting || loading}
              className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
            >
              {submitting && (
                <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
              )}
              <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </form>

          <p className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            New to VIT AP Campus Events?{' '}
            <Link
              to="/student/signup"
              className="font-label text-light-primary dark:text-dark-primary underline"
            >
              Create account
            </Link>
          </p>
        </div>
      </main>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Student Password"
        subtitle="Enter your @vitapstudent.ac.in email to receive a reset link."
      >
        <form onSubmit={handleResetSubmit} className="flex flex-col gap-gutter-md">
          {authError && resetOpen && (
            <div
              role="alert"
              className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
            >
              {authError}
            </div>
          )}
          {resetSentMsg && (
            <div className="p-gutter-sm rounded border border-light-success dark:border-dark-success bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-body text-body-sm">
              {resetSentMsg}
            </div>
          )}
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">VIT-AP Student Email *</span>
            <input
              required
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="name.24bce0000@vitapstudent.ac.in"
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResetOpen(false)}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={resetSending}
              className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
            >
              {resetSending ? 'Sending...' : 'Send Reset Link'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
