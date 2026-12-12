import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildStudentActionCodeSettings,
  getNextVerificationPollDelayMs,
  getPendingChangeEmailTarget,
  getResendCooldownSecondsRemaining,
  mapActionCodeError,
  markVerificationEmailSent,
  MAX_VERIFICATION_POLL_ATTEMPTS,
  RESEND_COOLDOWN_SECONDS,
  resolveApprovedContinueOrigin,
  setPendingChangeEmailTarget,
  validateApprovedContinueUrl,
} from '../src/lib/studentAuthActions.ts';

function installMockSessionStorage() {
  const store = new Map<string, string>();
  const mock = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
  };
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: mock,
    configurable: true,
  });
  return store;
}

test('Resend cooldown enforces 60-second timer across reloads and pending change-email target persists per UID', () => {
  installMockSessionStorage();

  const startMs = 1_700_000_000_000;
  assert.equal(getResendCooldownSecondsRemaining('stu-uid-1', startMs), 0);

  const initialCooldown = markVerificationEmailSent('stu-uid-1', startMs);
  assert.equal(initialCooldown, RESEND_COOLDOWN_SECONDS);
  assert.equal(RESEND_COOLDOWN_SECONDS, 60);

  // Immediately and 25s later
  assert.equal(getResendCooldownSecondsRemaining('stu-uid-1', startMs), 60);
  assert.equal(getResendCooldownSecondsRemaining('stu-uid-1', startMs + 25_000), 35);
  assert.equal(getResendCooldownSecondsRemaining('stu-uid-1', startMs + 60_000), 0);

  // Pending Change Email target storage
  setPendingChangeEmailTarget('stu-uid-1', 'Updated@Example.com ');
  assert.equal(getPendingChangeEmailTarget('stu-uid-1'), 'updated@example.com');
  setPendingChangeEmailTarget('stu-uid-1', null);
  assert.equal(getPendingChangeEmailTarget('stu-uid-1'), null);
});

test('Verification polling uses progressive backoff delays and terminates after bounded attempts', () => {
  const first = getNextVerificationPollDelayMs(0);
  const mid = getNextVerificationPollDelayMs(3);
  const capped = getNextVerificationPollDelayMs(10);
  assert.ok(first !== null && mid !== null && capped !== null);
  assert.ok(first < mid && mid <= capped);
  assert.equal(capped, 30_000);
  assert.equal(getNextVerificationPollDelayMs(MAX_VERIFICATION_POLL_ATTEMPTS), null);
});

test('Action link redirect validator rejects open redirects, admin routes, and unsafe protocols', () => {
  const origin = 'https://vitap-campus-events.vercel.app';
  assert.equal(
    validateApprovedContinueUrl('https://vitap-campus-events.vercel.app/student/onboarding', origin),
    '/student/onboarding',
  );
  assert.equal(validateApprovedContinueUrl('/student/profile', origin), '/student/profile');

  // Unsafe or disallowed targets must safely fall back
  assert.equal(validateApprovedContinueUrl('https://evil.example/phish', origin), '/student/onboarding');
  assert.equal(validateApprovedContinueUrl('//evil.example/phish', origin), '/student/onboarding');
  assert.equal(validateApprovedContinueUrl('javascript:alert(1)', origin), '/student/onboarding');
  assert.equal(validateApprovedContinueUrl('/admin/events', origin), '/student/onboarding');
  assert.equal(validateApprovedContinueUrl('/auth/action?flow=verify', origin), '/student/onboarding');

  const defaultSettings = buildStudentActionCodeSettings(origin);
  assert.equal(defaultSettings.url, 'https://vitap-campus-events.vercel.app/student/verify-email?verified=1');
  assert.equal(defaultSettings.handleCodeInApp, false);

  // Unknown preview hosts fall back to approved production origin without breaking Firebase continueUrl
  assert.equal(
    resolveApprovedContinueOrigin('https://vit-ap-campus-events-git-preview.vercel.app'),
    'https://vitap-campus-events.vercel.app',
  );
  assert.equal(resolveApprovedContinueOrigin('http://localhost:5173'), 'http://localhost:5173');
});

test('Action code error mapper handles expired, used, and invalid links gracefully', () => {
  const expired = mapActionCodeError({ code: 'auth/expired-action-code' });
  assert.equal(expired.expiredOrUsed, true);
  assert.match(expired.title, /expired/i);

  const used = mapActionCodeError({ code: 'auth/invalid-action-code' });
  assert.equal(used.expiredOrUsed, true);
  assert.match(used.title, /already used|invalid/i);

  const net = mapActionCodeError({ code: 'auth/network-request-failed' });
  assert.equal(net.expiredOrUsed, false);
});

test('Student auth pages implement dedicated verification route, auto-reload, no manual verify button, and branded action handler', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(rel), 'utf8');
  const signup = read('src/pages/student/StudentSignUpPage.tsx');
  const login = read('src/pages/student/StudentLoginPage.tsx');
  const verify = read('src/pages/student/StudentVerifyEmailPage.tsx');
  const action = read('src/pages/student/StudentAuthActionPage.tsx');
  const guard = read('src/components/auth/RequireStudent.tsx');
  const authCtx = read('src/context/StudentAuthContext.tsx');
  const appTsx = read('src/App.tsx');

  // Registration redirects directly to dedicated full-screen verify-email page & prevents duplicates
  assert.match(signup, /submitLockRef/);
  assert.match(signup, /\/student\/verify-email/);
  assert.equal(signup.includes("I've Verified"), false);
  assert.equal(login.includes("I've Verified"), false);

  // Verify page has required UI, cooldown, change email, focus/visibility auto-check, and no manual verify button
  assert.match(verify, /Check your email/);
  assert.match(verify, /Waiting for verification/);
  assert.match(verify, /Resend Email/);
  assert.match(verify, /Change Email/);
  assert.match(verify, /Email verified successfully/);
  assert.match(verify, /visibilitychange/);
  assert.match(verify, /focus/);
  assert.equal(verify.includes("I've Verified"), false);

  // Branded /auth/action validates oobCode, handles resetPassword & verifyEmail
  assert.match(action, /applyActionCode/);
  assert.match(action, /verifyPasswordResetCode/);
  assert.match(action, /confirmPasswordReset/);
  assert.match(action, /validateApprovedContinueUrl/);

  // Auth context reloads Firebase Auth user directly before reading Firestore once verified
  assert.match(authCtx, /verifyBeforeUpdateEmail/);
  assert.match(authCtx, /checkVerificationSilently/);
  assert.match(authCtx, /registerInFlightRef/);

  // Route guard & App routing
  assert.match(guard, /\/student\/verify-email/);
  assert.match(appTsx, /path="\/student\/verify-email"/);
  assert.match(appTsx, /path="\/auth\/action"/);
});
