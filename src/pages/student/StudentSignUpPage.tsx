import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';

export function StudentSignUpPage() {
  const {
    user,
    isStudent,
    emailVerified,
    needsOnboarding,
    loading,
    authError,
    verificationPendingEmail,
    clearAuthError,
    registerWithEmail,
    signInWithGoogle,
    resendVerificationEmail,
    refreshVerificationStatus,
    signOutStudent,
  } = useStudentAuth();
  const { showToast } = useAppState();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifySentEmail, setVerifySentEmail] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && isStudent && emailVerified) {
      navigate(needsOnboarding ? '/student/onboarding' : '/student/profile', {
        replace: true,
      });
    }
  }, [loading, user, isStudent, emailVerified, needsOnboarding, navigate]);

  const handleGoogleSignUp = async () => {
    if (submitting) return;
    setSubmitting(true);
    const outcome = await signInWithGoogle();
    setSubmitting(false);
    if (outcome === 'onboarding') {
      navigate('/student/onboarding', { replace: true });
    } else if (outcome === 'ok') {
      showToast('Signed in to Student Portal', 'success');
      navigate('/', { replace: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setResendNotice(null);
    const outcome = await registerWithEmail(name, email, password);
    setSubmitting(false);
    if (outcome === 'verify-sent') {
      setPassword('');
      setVerifySentEmail(email.trim().toLowerCase());
      showToast('Verification link sent to your VIT-AP email', 'success');
    }
  };

  const handleResend = async () => {
    setVerifyBusy(true);
    setResendNotice(null);
    const ok = await resendVerificationEmail();
    setVerifyBusy(false);
    if (ok) {
      setResendNotice('Verification email resent. Please check your VIT-AP inbox.');
    }
  };

  const handleContinueAfterVerify = async () => {
    setVerifyBusy(true);
    setResendNotice(null);
    const res = await refreshVerificationStatus();
    setVerifyBusy(false);
    if (res === 'onboarding') {
      navigate('/student/onboarding', { replace: true });
    } else if (res === 'ok') {
      navigate('/student/profile', { replace: true });
    }
  };

  const pendingAddress =
    verifySentEmail || verificationPendingEmail || (user && isStudent && !emailVerified ? user.email : null);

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
            to="/student/login"
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-gutter-lg">
        <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs text-center items-center">
            <BrandLogo size="lg" rounded="rounded-lg" />
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-2">
              {pendingAddress ? 'Verify your VIT-AP email' : 'Create student account'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {pendingAddress
                ? 'Confirm ownership of your @vitapstudent.ac.in address before completing profile onboarding.'
                : 'Exclusive to VIT-AP students with an @vitapstudent.ac.in email address.'}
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

          {pendingAddress ? (
            <div className="flex flex-col gap-gutter-md p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5">
                  mark_email_unread
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-title text-title-sm">Verification email sent</span>
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary break-all">
                    {pendingAddress}
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                    Click the verification link in your inbox, then press the button below to continue to profile onboarding.
                  </p>
                </div>
              </div>

              {resendNotice && (
                <p className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                  {resendNotice}
                </p>
              )}

              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleContinueAfterVerify()}
                className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50"
              >
                {verifyBusy ? 'Checking Verification...' : "I've Verified — Continue"}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleResend()}
                  className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline disabled:opacity-50"
                >
                  Resend verification email
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setVerifySentEmail(null);
                    await signOutStudent();
                  }}
                  className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline"
                >
                  Use another email
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting || loading}
                onClick={() => void handleGoogleSignUp()}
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
                Sign up with Google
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
                  <span className="font-label text-label-md">Full Name *</span>
                  <input
                    required
                    type="text"
                    autoComplete="name"
                    disabled={submitting}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (authError) clearAuthError();
                    }}
                    placeholder="e.g. Siddharth Kulkarni"
                    className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md disabled:opacity-60"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">VIT-AP Student Email *</span>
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
                    className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md disabled:opacity-60"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Create Password *</span>
                  <div className="relative flex items-center">
                    <input
                      required
                      minLength={8}
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      disabled={submitting}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (authError) clearAuthError();
                      }}
                      placeholder="Minimum 8 characters"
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
                  <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
                </button>
              </form>
            </>
          )}

          <p className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Already registered?{' '}
            <Link
              to="/student/login"
              className="font-label text-light-primary dark:text-dark-primary underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
