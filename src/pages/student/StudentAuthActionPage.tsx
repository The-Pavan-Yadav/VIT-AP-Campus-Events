import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { BrandLogo } from '../../components/common/BrandLogo';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { auth } from '../../lib/firebase';
import {
  mapActionCodeError,
  validateApprovedContinueUrl,
} from '../../lib/studentAuthActions';

type ActionViewState =
  | 'processing'
  | 'verified'
  | 'reset-form'
  | 'reset-success'
  | 'error';

export function StudentAuthActionPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { checkVerificationSilently } = useStudentAuth();
  const { showToast } = useAppState();
  const { theme, toggleTheme } = useTheme();

  const mode = searchParams.get('mode')?.trim() ?? '';
  const oobCode = searchParams.get('oobCode')?.trim() ?? '';
  const flow = searchParams.get('flow')?.trim() ?? '';
  const continueDestination = validateApprovedContinueUrl(
    searchParams.get('continueUrl'),
    typeof window !== 'undefined' ? window.location.origin : undefined,
    '/student/onboarding',
  );

  const [viewState, setViewState] = useState<ActionViewState>('processing');
  const [statusTitle, setStatusTitle] = useState('Completing verification...');
  const [statusDetail, setStatusDetail] = useState('Validating your request with Firebase Authentication.');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFormError, setResetFormError] = useState<string | null>(null);
  const [nextDestination, setNextDestination] = useState<string>(continueDestination);

  const processedKeyRef = useRef<string | null>(null);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const actionKey = `${mode}|${oobCode}|${flow}`;
    if (processedKeyRef.current === actionKey) return;
    processedKeyRef.current = actionKey;

    let cancelled = false;

    const scheduleRedirect = (targetPath: string, delayMs = 1300) => {
      setNextDestination(targetPath);
      redirectTimerRef.current = window.setTimeout(() => {
        if (!cancelled) {
          navigate(targetPath, { replace: true });
        }
      }, delayMs);
    };

    const runAction = async () => {
      // Case 1: Post-Firebase action continue landing (?flow=verify without oobCode)
      if (!oobCode && flow === 'verify') {
        await auth.authStateReady();
        const outcome = await checkVerificationSilently();
        if (cancelled) return;
        if (outcome === 'onboarding' || outcome === 'ok') {
          setViewState('verified');
          setStatusTitle('Email verified successfully');
          setStatusDetail('Your student email is confirmed. Redirecting you now...');
          scheduleRedirect(outcome === 'onboarding' ? '/student/onboarding' : '/');
          return;
        }
        if (auth.currentUser) {
          setViewState('error');
          setStatusTitle('Waiting for confirmation');
          setStatusDetail(
            'Your email appears unverified in this session. Return to the verification page to resend or check status.',
          );
          return;
        }
        setViewState('verified');
        setStatusTitle('Email verified successfully');
        setStatusDetail('Your email address has been verified. Sign in to continue.');
        scheduleRedirect('/student/login', 1600);
        return;
      }

      if (!oobCode) {
        setViewState('error');
        setStatusTitle('Invalid action link');
        setStatusDetail('This link is missing a valid verification code.');
        return;
      }

      if (mode === 'verifyEmail' || mode === 'verifyAndChangeEmail') {
        try {
          await checkActionCode(auth, oobCode);
          await applyActionCode(auth, oobCode);
          await auth.authStateReady();
          const outcome = await checkVerificationSilently();
          if (cancelled) return;
          setViewState('verified');
          setStatusTitle('Email verified successfully');
          if (outcome === 'onboarding') {
            setStatusDetail('Redirecting to complete your student profile...');
            scheduleRedirect('/student/onboarding');
          } else if (outcome === 'ok') {
            setStatusDetail('Redirecting to VIT AP Campus Events...');
            scheduleRedirect(continueDestination === '/student/onboarding' ? '/' : continueDestination);
          } else {
            setStatusDetail('Your email is now verified. Sign in to continue.');
            scheduleRedirect('/student/login', 1800);
          }
        } catch (err) {
          if (cancelled) return;
          await auth.authStateReady().catch(() => undefined);
          if (auth.currentUser) {
            const outcome = await checkVerificationSilently();
            if (!cancelled && (outcome === 'onboarding' || outcome === 'ok')) {
              setViewState('verified');
              setStatusTitle('Email verified successfully');
              setStatusDetail('Your email is already verified. Redirecting you now...');
              scheduleRedirect(outcome === 'onboarding' ? '/student/onboarding' : '/');
              return;
            }
          }
          const mapped = mapActionCodeError(err);
          setViewState('error');
          setStatusTitle(mapped.title);
          setStatusDetail(mapped.message);
        }
        return;
      }

      if (mode === 'resetPassword') {
        try {
          const emailForReset = await verifyPasswordResetCode(auth, oobCode);
          if (cancelled) return;
          setResetEmail(emailForReset);
          setViewState('reset-form');
        } catch (err) {
          if (cancelled) return;
          const mapped = mapActionCodeError(err);
          setViewState('error');
          setStatusTitle(mapped.title);
          setStatusDetail(mapped.message);
        }
        return;
      }

      setViewState('error');
      setStatusTitle('Unsupported link action');
      setStatusDetail('This link action type is not supported.');
    };

    void runAction();

    return () => {
      cancelled = true;
    };
  }, [checkVerificationSilently, continueDestination, flow, mode, navigate, oobCode]);

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetBusy || !oobCode) return;
    setResetFormError(null);
    if (newPassword.length < 8) {
      setResetFormError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetFormError('Passwords do not match.');
      return;
    }
    setResetBusy(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setViewState('reset-success');
      showToast('Password updated. You can now sign in.', 'success');
    } catch (err) {
      const mapped = mapActionCodeError(err);
      setResetFormError(mapped.message);
    } finally {
      setResetBusy(false);
    }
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
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-gutter-lg">
        <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg md:p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <BrandLogo size="lg" rounded="rounded-lg" />

          {viewState === 'processing' && (
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="w-10 h-10 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin" />
              <h1 className="font-headline text-headline-md">{statusTitle}</h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {statusDetail}
              </p>
            </div>
          )}

          {viewState === 'verified' && (
            <div className="w-full flex flex-col items-center gap-3 py-2">
              <div className="w-16 h-16 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                  verified
                </span>
              </div>
              <h1 className="font-headline text-headline-md">{statusTitle}</h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {statusDetail}
              </p>
              <Link
                to={nextDestination}
                replace
                className="mt-2 px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90"
              >
                Continue
              </Link>
            </div>
          )}

          {viewState === 'reset-form' && (
            <form
              onSubmit={handlePasswordResetSubmit}
              className="w-full flex flex-col gap-gutter-md text-left"
            >
              <div className="text-center space-y-1">
                <h1 className="font-headline text-headline-md">Reset password</h1>
                {resetEmail && (
                  <p className="font-mono text-mono-sm text-light-primary dark:text-dark-primary break-all">
                    {resetEmail}
                  </p>
                )}
              </div>

              {resetFormError && (
                <div
                  role="alert"
                  className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
                >
                  {resetFormError}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">New Password *</span>
                <div className="relative flex items-center">
                  <input
                    required
                    minLength={8}
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pr-10 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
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

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Confirm Password *</span>
                <input
                  required
                  minLength={8}
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <button
                type="submit"
                disabled={resetBusy}
                className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50"
              >
                {resetBusy ? 'Updating Password...' : 'Save New Password'}
              </button>
            </form>
          )}

          {viewState === 'reset-success' && (
            <div className="w-full flex flex-col items-center gap-3 py-2">
              <div className="w-16 h-16 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                  lock_reset
                </span>
              </div>
              <h1 className="font-headline text-headline-md">Password updated</h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Your new password is active. Sign in to continue.
              </p>
              <Link
                to="/student/login"
                replace
                className="mt-2 px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90"
              >
                Go to Sign In
              </Link>
            </div>
          )}

          {viewState === 'error' && (
            <div className="w-full flex flex-col items-center gap-3 py-2">
              <div className="w-14 h-14 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                  link_off
                </span>
              </div>
              <h1 className="font-headline text-headline-md">{statusTitle}</h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {statusDetail}
              </p>
              <div className="w-full flex flex-col gap-2 pt-2">
                {auth.currentUser ? (
                  <Link
                    to="/student/verify-email"
                    replace
                    className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90"
                  >
                    Return to Verification Page
                  </Link>
                ) : (
                  <Link
                    to="/student/login"
                    replace
                    className="w-full py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
