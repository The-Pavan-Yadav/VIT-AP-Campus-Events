import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  canAttemptRedirectFallback,
  classifyGoogleSignInError,
  clearRedirectPending,
  GOOGLE_REDIRECT_COOLDOWN_MS,
  GOOGLE_REDIRECT_TTL_MS,
  isRedirectAttemptFresh,
  markRedirectPending,
  shouldFallbackToRedirect,
  type StorageLike,
} from '../src/lib/googleAuthHelpers.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('classifyGoogleSignInError separates popup-blocked from user cancellation and domain errors', () => {
  assert.equal(classifyGoogleSignInError({ code: 'auth/popup-blocked' }), 'popup-blocked');
  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-blocked' }), true);

  assert.equal(classifyGoogleSignInError({ code: 'auth/popup-closed-by-user' }), 'user-cancelled');
  assert.equal(classifyGoogleSignInError({ code: 'auth/cancelled-popup-request' }), 'user-cancelled');
  assert.equal(classifyGoogleSignInError({ code: 'auth/user-cancelled' }), 'user-cancelled');
  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-closed-by-user' }), false);

  assert.equal(classifyGoogleSignInError({ code: 'auth/unauthorized-domain' }), 'unauthorized-domain');
  assert.equal(shouldFallbackToRedirect({ code: 'auth/unauthorized-domain' }), false);

  assert.equal(classifyGoogleSignInError({ code: 'auth/network-request-failed' }), 'other');
  assert.equal(shouldFallbackToRedirect(new Error('unknown')), false);
});

test('redirect fallback guard prevents loops and clears cleanly', () => {
  const storage = createMemoryStorage();
  const t0 = 1_700_000_000_000;

  assert.equal(canAttemptRedirectFallback(storage, t0), true);
  assert.equal(isRedirectAttemptFresh(storage, t0), false);

  markRedirectPending(storage, t0);
  assert.equal(canAttemptRedirectFallback(storage, t0 + 1_000), false);
  assert.equal(isRedirectAttemptFresh(storage, t0 + 1_000), true);

  // After cooldown, a fresh user-initiated attempt may fall back again
  assert.equal(canAttemptRedirectFallback(storage, t0 + GOOGLE_REDIRECT_COOLDOWN_MS + 1), true);
  // After TTL expires, stale marker is no longer treated as fresh
  assert.equal(isRedirectAttemptFresh(storage, t0 + GOOGLE_REDIRECT_TTL_MS + 1), false);

  clearRedirectPending(storage);
  assert.equal(canAttemptRedirectFallback(storage, t0 + 1_000), true);
  assert.equal(isRedirectAttemptFresh(storage, t0 + 1_000), false);
});

test('StudentAuthContext calls signInWithPopup without preceding await setPersistence and wires redirect fallback', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/StudentAuthContext.tsx'),
    'utf8',
  );

  const fnStart = src.indexOf('const signInWithGoogle');
  assert.ok(fnStart >= 0, 'signInWithGoogle must exist');
  const fnEnd = src.indexOf('const signInWithEmail', fnStart);
  const fnBody = src.slice(fnStart, fnEnd);

  const popupIdx = fnBody.indexOf('signInWithPopup(auth, provider)');
  const setPersistenceIdx = fnBody.indexOf('setPersistence(');
  assert.ok(popupIdx >= 0, 'signInWithGoogle must call signInWithPopup');
  assert.equal(
    setPersistenceIdx,
    -1,
    'signInWithGoogle must not call await setPersistence before signInWithPopup (preserves user activation)',
  );
  assert.match(fnBody, /signInWithRedirect\(auth, provider\)/);
  assert.match(src, /getRedirectResult\(auth\)/);
});

test('vercel.json proxies /__/auth/* to Firebase Auth handler with SAMEORIGIN iframe header', () => {
  const vercelRaw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8');
  const config = JSON.parse(vercelRaw) as {
    rewrites: Array<{ source: string; destination: string }>;
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };

  const authRewrite = config.rewrites.find((r) => r.source === '/__/auth/:path*');
  assert.ok(authRewrite, 'Missing /__/auth/:path* proxy rewrite');
  assert.equal(
    authRewrite.destination,
    'https://vit-ap-campus-events.firebaseapp.com/__/auth/:path*',
  );

  const spaRewrite = config.rewrites.find((r) => r.destination === '/index.html');
  assert.ok(spaRewrite && spaRewrite.source.includes('__/auth/'), 'SPA fallback must exclude /__/auth/');

  const authHeader = config.headers.find((h) => h.source === '/__/auth/(.*)');
  assert.ok(
    authHeader?.headers.some((x) => x.key === 'X-Frame-Options' && x.value === 'SAMEORIGIN'),
    '/__/auth/(.*) must allow SAMEORIGIN framing for Firebase Auth helper iframe',
  );
});

test('StudentAuthContext eliminates silent catch, deduplicates redirect check, awaits persistence, and does not treat null redirect as failure', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/StudentAuthContext.tsx'),
    'utf8',
  );
  const loginSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/student/StudentLoginPage.tsx'),
    'utf8',
  );
  const signUpSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/student/StudentSignUpPage.tsx'),
    'utf8',
  );

  // Deduplicated atomic session loader shared by popup, redirect, and onAuthStateChanged
  assert.match(src, /const applyAuthenticatedStudent = useCallback/);
  assert.match(src, /profileApplyInFlightRef\.current\.get\(firebaseUser\.uid\)/);
  assert.match(src, /runSingleRedirectResultCheck/);
  assert.match(src, /await authPersistenceReady/);
  assert.match(src, /if \(redirectInFlightRef\.current && redirectResultCheckPromise\)/);
  assert.match(src, /await auth\.authStateReady\(\)/);
  assert.doesNotMatch(src, /blocking cross-site storage/);
  assert.match(src, /console\.warn\('\[student-auth:redirect\] empty-result'/);
  assert.match(src, /console\.error\('\[student-auth:session\]', code\)/);
  assert.doesNotMatch(src, /catch\s*\{\s*if \(!active\) return;\s*setUser\(null\)/);

  // Clear loading UX while Google auth / redirect resolves
  assert.match(loginSrc, /Signing you in\.\.\./);
  assert.match(signUpSrc, /Signing you in\.\.\./);
});
