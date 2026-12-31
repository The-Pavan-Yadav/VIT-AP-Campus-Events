import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { auth } from '../../lib/firebase';
import {
  getNextVerificationPollDelayMs,
  getResendCooldownSecondsRemaining,
  RESEND_COOLDOWN_SECONDS,
  VERIFICATION_SENT_EVENT,
} from '../../lib/studentAuthActions';

export function StudentVerifyEmailPage() {
  const {
    user,
    isStudent,
    emailVerified,
    needsOnboarding,
    loading,
    authError,
    verificationPendingEmail,
    clearAuthError,
    resendVerificationEmail,
    changeVerificationEmail,
    checkVerificationSilently,
    signOutStudent,
  } = useStudentAuth();
  const { showToast } = useAppState();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const returnedVerifiedFlag = searchParams.get('verified') === '1';
  const returnPath = (location.state as { from?: string } | null)?.from || '/';
  const pendingEmail = verificationPendingEmail || user?.email || '';
  const cooldownKey = user?.uid || pendingEmail;

  const [cooldownSec, setCooldownSec] = useState<number>(() =>
    getResendCooldownSecondsRemaining(cooldownKey),
  );
  const [resending, setResending] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [changeEmailOpen, setChangeEmailOpen] = useState(false);
  const [nextEmail, setNextEmail] = useState('');
  const [changingEmail, setChangingEmail] = useState(false);

  const verifiedDoneRef = useRef(false);
  const signingOutRef = useRef(false);
  const activePollRef = useRef(false);
  const lastCheckMsRef = useRef(0);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncCooldown = () => {
      setCooldownSec(getResendCooldownSecondsRemaining(cooldownKey));
    };
    syncCooldown();
    window.addEventListener(VERIFICATION_SENT_EVENT, syncCooldown);
    return () => window.removeEventListener(VERIFICATION_SENT_EVENT, syncCooldown);
  }, [cooldownKey]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec(getResendCooldownSecondsRemaining(cooldownKey));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownKey, cooldownSec]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const triggerVerifiedRedirect = useCallback(
    (outcome: 'onboarding' | 'ok') => {
      if (verifiedDoneRef.current) return;
      verifiedDoneRef.current = true;
      setVerifiedSuccess(true);
      setStatusNotice(null);
      clearAuthError();
      const target =
        outcome === 'onboarding'
          ? '/student/onboarding'
          : returnPath.startsWith('/student/') || returnPath.startsWith('/auth/')
            ? '/'
            : returnPath;
      redirectTimerRef.current = window.setTimeout(() => {
        navigate(target, {
          replace: true,
          state: outcome === 'onboarding' ? { from: returnPath } : undefined,
        });
      }, 950);
    },
    [clearAuthError, navigate, returnPath],
  );

  // Redirect cleanly when auth state settles without an unverified pending student
  useEffect(() => {
    if (loading || verifiedDoneRef.current || signingOutRef.current) return;
    if (user && isStudent && emailVerified) {
      triggerVerifiedRedirect(needsOnboarding ? 'onboarding' : 'ok');
      return;
    }
    if (!user && !verificationPendingEmail) {
      if (returnedVerifiedFlag) {
        // Never assert verification solely from an unauthenticated query param;
        // send the user directly to sign in so Firebase verifies the live session.
        navigate('/student/login', { replace: true });
        return;
      }
      navigate('/student/login', { replace: true });
    }
  }, [
    emailVerified,
    isStudent,
    loading,
    navigate,
    needsOnboarding,
    returnedVerifiedFlag,
    triggerVerifiedRedirect,
    user,
    verificationPendingEmail,
  ]);

  // Automatic verification monitor:
  // - Uses Firebase Auth current.reload() ONLY (zero Firestore reads while waiting)
  // - Immediately rechecks on tab focus / visibilitychange
  // - Uses bounded periodic backoff checks while the tab is visible
  // - Stops immediately on verification, logout, or unmount
  useEffect(() => {
    if (loading || verifiedDoneRef.current) return;
    if (!user || !isStudent || emailVerified) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    let attemptIndex = 0;

    const clearScheduledPoll = () => {
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
    };

    const runVerificationProbe = async (isFocusTrigger: boolean) => {
      if (cancelled || verifiedDoneRef.current || activePollRef.current) return;
      if (!auth.currentUser) {
        clearScheduledPoll();
        return;
      }
      const now = Date.now();
      if (isFocusTrigger && now - lastCheckMsRef.current < 1800) {
        return;
      }
      lastCheckMsRef.current = now;
      activePollRef.current = true;
      try {
        const outcome = await checkVerificationSilently();
        if (cancelled || verifiedDoneRef.current) return;
        if (outcome === 'onboarding' || outcome === 'ok') {
          clearScheduledPoll();
          triggerVerifiedRedirect(outcome);
          return;
        }
        if (outcome === 'signed-out') {
          clearScheduledPoll();
          navigate('/student/login', { replace: true });
        }
      } finally {
        activePollRef.current = false;
      }
    };

    const scheduleNextPoll = () => {
      clearScheduledPoll();
      if (cancelled || verifiedDoneRef.current || !auth.currentUser) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const delayMs = getNextVerificationPollDelayMs(attemptIndex);
      if (delayMs === null) return;
      pollTimer = window.setTimeout(async () => {
        attemptIndex += 1;
        await runVerificationProbe(false);
        scheduleNextPoll();
      }, delayMs);
    };

    const handleVisibilityOrFocus = () => {
      if (cancelled || verifiedDoneRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        clearScheduledPoll();
        return;
      }
      void runVerificationProbe(true).then(() => {
        scheduleNextPoll();
      });
    };

    void runVerificationProbe(false).then(() => {
      scheduleNextPoll();
    });

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      clearScheduledPoll();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [checkVerificationSilently, emailVerified, isStudent, loading, navigate, triggerVerifiedRedirect, user]);

  const handleResend = async () => {
    if (resending || cooldownSec > 0 || verifiedSuccess) return;
    setResending(true);
    setStatusNotice(null);
    const ok = await resendVerificationEmail();
    setResending(false);
    if (ok) {
      setCooldownSec(RESEND_COOLDOWN_SECONDS);
      setStatusNotice('A new verification link has been sent. Please check your inbox and spam folder.');
      showToast('Verification email sent', 'success');
    }
  };

  const handleChangeEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (changingEmail || verifiedSuccess) return;
    setChangingEmail(true);
    setStatusNotice(null);
    const outcome = await changeVerificationEmail(nextEmail);
    setChangingEmail(false);
    if (outcome === 'sent') {
      const target = nextEmail.trim().toLowerCase();
      setCooldownSec(RESEND_COOLDOWN_SECONDS);
      setChangeEmailOpen(false);
      setNextEmail('');
      setStatusNotice(`Verification link sent to ${target}. Open it to complete the email update.`);
      showToast('Updated verification email sent', 'success');
    }
  };

  const handleSignOutSwitch = async () => {
    signingOutRef.current = true;
    await signOutStudent();
    navigate('/student/signup', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      <header className="h-12 md:h-16 px-3 md:px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-1.5 md:gap-gutter-sm min-w-0">
          <BrandLogo size="sm" rounded="rounded" className="md:hidden" />
          <BrandLogo size="md" rounded="rounded" className="hidden md:inline-flex" />
          <span className="font-title text-[13px] md:text-title-md truncate">
            VIT AP Campus Events
          </span>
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
          <button
            type="button"
            onClick={() => void handleSignOutSwitch()}
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:border-light-outline dark:hover:border-dark-outline"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-gutter-lg">
        <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg md:p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <BrandLogo size="lg" rounded="rounded-lg" />

          {verifiedSuccess ? (
            <div
              role="status"
              aria-live="polite"
              className="w-full flex flex-col items-center gap-3 py-3"
            >
              <div className="w-16 h-16 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                  verified
                </span>
              </div>
              <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Email verified successfully
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {user
                  ? 'Your session is confirmed. Taking you to the next step...'
                  : 'Your email address is verified. Sign in to complete setup.'}
              </p>
              <div className="w-5 h-5 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin mt-1" />
            </div>
          ) : (
            <>
              <div className="relative flex items-center justify-center w-16 h-16 rounded-2xl bg-light-primary-container/70 dark:bg-dark-primary-container/50 text-light-primary dark:text-dark-primary mt-1">
                <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                  mark_email_unread
                </span>
                <span
                  className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-light-primary dark:bg-dark-primary animate-pulse"
                  aria-hidden="true"
                />
              </div>

              <div className="space-y-1.5">
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Check your email
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  We sent a verification link to confirm your student account.
                </p>
              </div>

              {pendingEmail && (
                <div className="w-full px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-mono-sm text-light-primary dark:text-dark-primary break-all">
                  {pendingEmail}
                </div>
              )}

              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin"
                  aria-hidden="true"
                />
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Waiting for verification
                </span>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="w-full p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-start gap-2 text-left"
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5" aria-hidden="true">
                    error
                  </span>
                  <span>{authError}</span>
                </div>
              )}

              {statusNotice && (
                <div className="w-full p-gutter-sm rounded border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container/40 dark:bg-dark-primary-container/25 text-light-on-surface dark:text-dark-on-surface font-body text-body-sm text-left">
                  {statusNotice}
                </div>
              )}

              <div className="w-full flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={resending || cooldownSec > 0}
                  onClick={() => void handleResend()}
                  className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {resending && (
                    <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  )}
                  <span>
                    {resending
                      ? 'Sending Email...'
                      : cooldownSec > 0
                        ? `Resend Email (${cooldownSec}s)`
                        : 'Resend Email'}
                  </span>
                </button>

                {!changeEmailOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setChangeEmailOpen(true);
                    }}
                    className="w-full py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline"
                  >
                    Change Email
                  </button>
                ) : (
                  <form
                    onSubmit={handleChangeEmailSubmit}
                    className="w-full p-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-2.5 text-left"
                  >
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">New Email Address</span>
                      <input
                        required
                        type="email"
                        autoComplete="email"
                        disabled={changingEmail}
                        value={nextEmail}
                        onChange={(e) => {
                          setNextEmail(e.target.value);
                          if (authError) clearAuthError();
                        }}
                        placeholder="newname@example.com"
                        className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                      />
                    </label>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={changingEmail}
                        onClick={() => {
                          setChangeEmailOpen(false);
                          setNextEmail('');
                          clearAuthError();
                        }}
                        className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={changingEmail}
                        className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
                      >
                        {changingEmail ? 'Updating...' : 'Update & Send Link'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="w-full pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 text-body-sm">
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Wrong account?
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOutSwitch()}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                >
                  Use another account
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
