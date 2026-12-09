const PERMANENT_AUTH_ERROR_CODES = new Set([
  'auth/user-disabled',
  'auth/user-not-found',
  'auth/user-token-expired',
  'auth/invalid-user-token',
  'auth/requires-recent-login',
  'auth/user-signed-out',
]);

const PERMANENT_FIRESTORE_ERROR_CODES = new Set([
  'permission-denied',
  'unauthenticated',
]);

export function extractErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

/**
 * Returns true only for permanent Firebase Auth revocation, deletion, or
 * account-disable errors. Network failures and transient backend errors return false
 * so active sessions are not unexpectedly logged out.
 */
export function isPermanentAuthError(err: unknown): boolean {
  const code = extractErrorCode(err);
  return PERMANENT_AUTH_ERROR_CODES.has(code);
}

/**
 * Classifies Firestore listener failures: permission-denied / unauthenticated
 * require re-checking claims, whereas unavailable, resource-exhausted, aborted,
 * deadline-exceeded, or offline errors are transient and must preserve login state.
 */
export function isTransientFirestoreError(err: unknown): boolean {
  const code = extractErrorCode(err);
  if (!code) return true;
  return !PERMANENT_FIRESTORE_ERROR_CODES.has(code);
}

/**
 * Returns true when the Firebase ID token has expired or is within the refresh buffer
 * (default 5 minutes before expirationTime).
 */
export function shouldRefreshIdToken(
  tokenResult: { expirationTime?: string } | null | undefined,
  nowMs = Date.now(),
  bufferMs = 5 * 60 * 1000,
): boolean {
  if (!tokenResult?.expirationTime) return true;
  const expiresAtMs = Date.parse(tokenResult.expirationTime);
  if (Number.isNaN(expiresAtMs)) return true;
  return expiresAtMs - nowMs <= bufferMs;
}

/**
 * Evaluates a Firestore admins/{uid} snapshot safely:
 * - Cache misses (!exists && fromCache) must NEVER revoke an authenticated admin.
 * - Only server-confirmed document deletion or non-Active status revokes access.
 */
export function evaluateAdminProfileSnapshot(
  exists: boolean,
  fromCache: boolean,
  status?: unknown,
): { revoked: boolean; reason?: string } {
  if (!exists) {
    if (fromCache) {
      return { revoked: false };
    }
    return {
      revoked: true,
      reason: 'Your administrator account has been removed from the directory.',
    };
  }

  if (status !== 'Active') {
    return {
      revoked: true,
      reason: 'Your administrator account is suspended or no longer active.',
    };
  }

  return { revoked: false };
}
