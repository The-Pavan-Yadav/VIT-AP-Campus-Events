import type { ActionCodeSettings } from 'firebase/auth';

export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_VERIFICATION_POLL_ATTEMPTS = 24;

export const VERIFICATION_BACKOFF_DELAYS_MS = [
  4000,
  5000,
  7000,
  10000,
  14000,
  20000,
  30000,
] as const;

export const ALLOWED_ACTION_CONTINUE_PATHS = new Set<string>([
  '/',
  '/student/verify-email',
  '/student/onboarding',
  '/student/profile',
  '/student/login',
  '/saved-events',
  '/auth/action',
]);

const RESEND_STORAGE_PREFIX = 'vitap_verify_sent_at:';
const PENDING_CHANGE_EMAIL_PREFIX = 'vitap_pending_change_email:';

function normalizeCooldownKey(emailOrUid: string | null | undefined): string {
  return String(emailOrUid ?? 'default').trim().toLowerCase() || 'default';
}

export function getNextVerificationPollDelayMs(attemptIndex: number): number | null {
  if (!Number.isFinite(attemptIndex) || attemptIndex < 0) return VERIFICATION_BACKOFF_DELAYS_MS[0];
  if (attemptIndex >= MAX_VERIFICATION_POLL_ATTEMPTS) return null;
  const idx = Math.min(attemptIndex, VERIFICATION_BACKOFF_DELAYS_MS.length - 1);
  return VERIFICATION_BACKOFF_DELAYS_MS[idx];
}

export function getResendCooldownSecondsRemaining(
  emailOrUid: string | null | undefined,
  nowMs = Date.now(),
): number {
  if (typeof sessionStorage === 'undefined' || !emailOrUid) return 0;
  try {
    const raw = sessionStorage.getItem(`${RESEND_STORAGE_PREFIX}${normalizeCooldownKey(emailOrUid)}`);
    if (!raw) return 0;
    const sentAt = Number(raw);
    if (!Number.isFinite(sentAt) || sentAt <= 0) return 0;
    const elapsedSec = Math.floor((nowMs - sentAt) / 1000);
    return Math.max(0, RESEND_COOLDOWN_SECONDS - elapsedSec);
  } catch {
    return 0;
  }
}

export const VERIFICATION_SENT_EVENT = 'vitap:verify-email-sent';

export function markVerificationEmailSent(
  emailOrUid: string | null | undefined,
  nowMs = Date.now(),
): number {
  if (typeof sessionStorage !== 'undefined' && emailOrUid) {
    try {
      sessionStorage.setItem(
        `${RESEND_STORAGE_PREFIX}${normalizeCooldownKey(emailOrUid)}`,
        String(nowMs),
      );
    } catch {
      // ignore storage errors in private browsing
    }
  }
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent(VERIFICATION_SENT_EVENT));
  }
  return RESEND_COOLDOWN_SECONDS;
}

export function setPendingChangeEmailTarget(uid: string | null | undefined, email: string | null): void {
  if (typeof sessionStorage === 'undefined' || !uid) return;
  const key = `${PENDING_CHANGE_EMAIL_PREFIX}${uid}`;
  try {
    if (!email) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, email.trim().toLowerCase());
    }
  } catch {
    // ignore storage errors
  }
}

export function getPendingChangeEmailTarget(uid: string | null | undefined): string | null {
  if (typeof sessionStorage === 'undefined' || !uid) return null;
  try {
    const val = sessionStorage.getItem(`${PENDING_CHANGE_EMAIL_PREFIX}${uid}`);
    return val ? val.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

export function validateApprovedContinueUrl(
  rawContinueUrl: string | null | undefined,
  currentOrigin?: string,
  fallbackPath = '/student/onboarding',
): string {
  const safeFallback = ALLOWED_ACTION_CONTINUE_PATHS.has(fallbackPath) ? fallbackPath : '/';
  const raw = String(rawContinueUrl ?? '').trim();
  if (!raw) return safeFallback;

  if (raw.startsWith('//') || raw.includes('\\')) {
    return safeFallback;
  }

  try {
    const base =
      currentOrigin ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://vitap-campus-events.vercel.app');
    const parsed = new URL(raw, base);
    if (parsed.origin !== new URL(base).origin) {
      return safeFallback;
    }
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return safeFallback;
    }
    if (!ALLOWED_ACTION_CONTINUE_PATHS.has(parsed.pathname)) {
      return safeFallback;
    }
    // Never redirect back into /auth/action loop
    if (parsed.pathname === '/auth/action') {
      return safeFallback;
    }
    return parsed.pathname;
  } catch {
    return safeFallback;
  }
}

export const APPROVED_PRODUCTION_ORIGIN = 'https://vitap-campus-events.vercel.app';

export function resolveApprovedContinueOrigin(currentOrigin?: string): string {
  const rawOrigin = (
    currentOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : APPROVED_PRODUCTION_ORIGIN)
  )
    .trim()
    .replace(/\/$/, '');
  try {
    const parsed = new URL(rawOrigin);
    if (
      parsed.origin === APPROVED_PRODUCTION_ORIGIN ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back to approved production domain
  }
  return APPROVED_PRODUCTION_ORIGIN;
}

export function buildStudentActionCodeSettings(
  origin?: string,
  continuePath = '/student/verify-email?verified=1',
): ActionCodeSettings {
  const resolvedOrigin = resolveApprovedContinueOrigin(origin);
  const cleanPath = continuePath.startsWith('/') ? continuePath : `/${continuePath}`;
  return {
    url: `${resolvedOrigin}${cleanPath}`,
    handleCodeInApp: false,
  };
}

export interface ActionCodeErrorInfo {
  code: string;
  title: string;
  message: string;
  expiredOrUsed: boolean;
}

export function mapActionCodeError(err: unknown): ActionCodeErrorInfo {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/expired-action-code':
      return {
        code,
        title: 'Verification link expired',
        message:
          'This email link has expired. Return to the verification screen to request a fresh link.',
        expiredOrUsed: true,
      };
    case 'auth/invalid-action-code':
      return {
        code,
        title: 'Link invalid or already used',
        message:
          'This verification link has already been used or is no longer valid.',
        expiredOrUsed: true,
      };
    case 'auth/user-disabled':
      return {
        code,
        title: 'Account suspended',
        message: 'This student account has been suspended. Contact Student Welfare or an administrator.',
        expiredOrUsed: false,
      };
    case 'auth/user-not-found':
      return {
        code,
        title: 'Account not found',
        message: 'No student account matches this action link.',
        expiredOrUsed: false,
      };
    case 'auth/weak-password':
      return {
        code,
        title: 'Password too weak',
        message: 'Use a stronger password with at least 8 characters.',
        expiredOrUsed: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        title: 'Connection error',
        message: 'Unable to reach Firebase Authentication. Check your network and try again.',
        expiredOrUsed: false,
      };
    default:
      return {
        code: code || 'auth/unknown-action-error',
        title: 'Unable to complete verification',
        message: err instanceof Error ? err.message : 'Unable to process this email link.',
        expiredOrUsed: false,
      };
  }
}
