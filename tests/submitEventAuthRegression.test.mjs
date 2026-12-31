import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const studentAuthSrc = readFileSync(
  new URL('../src/context/StudentAuthContext.tsx', import.meta.url),
  'utf8',
);
const submitEventSrc = readFileSync(
  new URL('../src/pages/public/SubmitEventPage.tsx', import.meta.url),
  'utf8',
);
const loginSrc = readFileSync(
  new URL('../src/pages/student/StudentLoginPage.tsx', import.meta.url),
  'utf8',
);
const verifySrc = readFileSync(
  new URL('../src/pages/student/StudentVerifyEmailPage.tsx', import.meta.url),
  'utf8',
);
const onboardingSrc = readFileSync(
  new URL('../src/pages/student/StudentOnboardingPage.tsx', import.meta.url),
  'utf8',
);

test('StudentAuthContext never bumps authSessionSeqRef inside applyAuthenticatedStudent resets', () => {
  const fnStart = studentAuthSrc.indexOf('const applyAuthenticatedStudent = useCallback(');
  const fnEnd = studentAuthSrc.indexOf('const finalizeGoogleCredential = useCallback(');
  assert.ok(fnStart !== -1 && fnEnd > fnStart, 'applyAuthenticatedStudent block not found');
  const body = studentAuthSrc.slice(fnStart, fnEnd);

  assert.equal(
    /resetStudentState\(\s*\)/.test(body),
    false,
    'applyAuthenticatedStudent must call resetStudentState({ bumpSeq: false }) so onAuthStateChanged does not skip setLoading(false)',
  );
  assert.match(body, /resetStudentState\(\{\s*bumpSeq:\s*false\s*\}\)/);
});

test('StudentAuthContext onAuthStateChanged always clears loading in finally and waits on redirect check', () => {
  const effectStart = studentAuthSrc.indexOf('const unsubAuth = onAuthStateChanged(');
  assert.ok(effectStart !== -1);
  const block = studentAuthSrc.slice(effectStart, effectStart + 1600);

  assert.match(block, /await redirectResultCheckPromise\.catch/);
  assert.match(block, /finally\s*\{[\s\S]*?if\s*\(active && seq === authSessionSeqRef\.current\)\s*\{\s*setLoading\(false\);/);
  assert.match(studentAuthSrc, /withTimeout\(/);
  assert.match(studentAuthSrc, /retryStudentAuth/);
});

test('SubmitEventPage redirects logged-out guests, guides unverified students, and handles auth timeout with Retry', () => {
  assert.match(submitEventSrc, /AUTH_TIMEOUT_MS/);
  assert.match(submitEventSrc, /authLoading && authTimedOut/);
  assert.match(submitEventSrc, /handleRetryAuth/);
  assert.match(
    submitEventSrc,
    /!isAdmin && !user && !\(studentAuthError && auth\.currentUser\)\s*\?\s*\(\s*<Navigate\s+to="\/student\/login"\s+replace\s+state=\{\{\s*from:\s*'\/submit-event'\s*\}\}\s*\/>/,
  );
  assert.match(submitEventSrc, /to="\/student\/verify-email"/);
  assert.match(submitEventSrc, /to="\/student\/onboarding"/);
  assert.match(submitEventSrc, /!platformSettings\.studentSubmissionsOpen/);
});

test('Student auth pages preserve safe return path through login, verify-email, and onboarding', () => {
  assert.match(loginSrc, /rawFrom\.startsWith\('\/'\)\s*&&\s*!rawFrom\.startsWith\('\/\/'\)/);
  assert.match(loginSrc, /navigate\('\/student\/onboarding',\s*\{\s*replace:\s*true,\s*state:\s*\{\s*from:\s*fromPath\s*\}\s*\}\)/);
  assert.match(verifySrc, /state:\s*outcome === 'onboarding'\s*\?\s*\{\s*from:\s*returnPath\s*\}\s*:\s*undefined/);
  assert.match(onboardingSrc, /useLocation/);
  assert.match(onboardingSrc, /navigate\(needsOnboarding\s*\?\s*safeFromPath\s*:\s*'\/student\/profile'/);
});
