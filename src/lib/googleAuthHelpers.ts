export const GOOGLE_REDIRECT_PENDING_KEY = 'vitap_google_auth_redirect_pending_v1';
export const GOOGLE_REDIRECT_COOLDOWN_MS = 30_000;
export const GOOGLE_REDIRECT_TTL_MS = 5 * 60_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type GoogleSignInErrorKind =
  | 'popup-blocked'
  | 'user-cancelled'
  | 'unauthorized-domain'
  | 'other';

function extractFirebaseErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code)
    : '';
}

/**
 * Distinguishes browser pop-up blocking from explicit user cancellation and configuration errors
 * so we only trigger the redirect fallback for genuine browser pop-up blocks.
 */
export function classifyGoogleSignInError(err: unknown): GoogleSignInErrorKind {
  const code = extractFirebaseErrorCode(err);
  switch (code) {
    case 'auth/popup-blocked':
      return 'popup-blocked';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'user-cancelled';
    case 'auth/unauthorized-domain':
      return 'unauthorized-domain';
    default:
      return 'other';
  }
}

export function shouldFallbackToRedirect(err: unknown): boolean {
  return classifyGoogleSignInError(err) === 'popup-blocked';
}

export function canAttemptRedirectFallback(
  storage: StorageLike | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(GOOGLE_REDIRECT_PENDING_KEY);
    if (!raw) return true;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return true;
    // Prevent redirect loops if a redirect attempt was started very recently.
    return nowMs - parsed > GOOGLE_REDIRECT_COOLDOWN_MS;
  } catch {
    return true;
  }
}

export function isRedirectAttemptFresh(
  storage: StorageLike | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(GOOGLE_REDIRECT_PENDING_KEY);
    if (!raw) return false;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 && nowMs - parsed <= GOOGLE_REDIRECT_TTL_MS;
  } catch {
    return false;
  }
}

export function markRedirectPending(
  storage: StorageLike | null | undefined,
  nowMs = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(GOOGLE_REDIRECT_PENDING_KEY, String(nowMs));
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}

export function clearRedirectPending(storage: StorageLike | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}

export function getSafeSessionStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}
