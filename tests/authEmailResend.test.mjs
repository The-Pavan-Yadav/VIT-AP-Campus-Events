import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  AUTH_EMAIL_RATE_LIMIT_COLLECTION,
  GENERIC_PASSWORD_RESET_MESSAGE,
  getPublicAuthEmailStatus,
  resetPreviewEmailTestRateLimit,
} from '../server/authEmailService.mjs';
import { handleApiRequest } from '../server/superAdminServer.mjs';
import { AUTHORIZED_SUPER_ADMIN_UID } from '../server/superAdminAuthGuard.mjs';

function createMockDb() {
  const store = new Map();
  let writes = 0;

  const makeRef = (col, id) => {
    const key = `${col}/${id}`;
    return {
      id,
      async get() {
        const data = store.get(key);
        return {
          exists: data !== undefined,
          id,
          data: () => (data ? structuredClone(data) : undefined),
        };
      },
      async set(data, opts) {
        writes += 1;
        if (opts?.merge && store.has(key)) {
          store.set(key, { ...store.get(key), ...structuredClone(data) });
        } else {
          store.set(key, structuredClone(data));
        }
      },
      async update(patch) {
        writes += 1;
        const curr = store.get(key) || {};
        store.set(key, { ...curr, ...structuredClone(patch) });
      },
    };
  };

  return {
    _store: store,
    get _writes() {
      return writes;
    },
    collection(name) {
      return {
        doc: (id) => makeRef(name, id),
      };
    },
    async runTransaction(fn) {
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data, opts) => ref.set(data, opts),
        update: (ref, patch) => ref.update(patch),
      };
      return fn(tx);
    },
  };
}

function createMockAuth(users = {}) {
  const generatedLinks = [];
  return {
    _generatedLinks: generatedLinks,
    async verifyIdToken(token) {
      if (token === 'student-token') {
        return { uid: 'stu-1', email: 'real-firebase@example.com', email_verified: false };
      }
      if (token === 'verified-student-token') {
        return { uid: 'stu-verified', email: 'verified@example.com', email_verified: true };
      }
      if (token === 'admin-token') {
        return { uid: 'admin-1', role: 'admin', admin: true, email: 'admin@example.com' };
      }
      if (token === 'super-token') {
        return {
          uid: AUTHORIZED_SUPER_ADMIN_UID,
          role: 'super_admin',
          super_admin: true,
          email: 'super@example.com',
        };
      }
      throw new Error('invalid token');
    },
    async getUser(uid) {
      if (users[uid]) return users[uid];
      throw Object.assign(new Error('not found'), { code: 'auth/user-not-found' });
    },
    async getUserByEmail(email) {
      const found = Object.values(users).find((u) => u.email?.toLowerCase() === email.toLowerCase());
      if (found) return found;
      throw Object.assign(new Error('not found'), { code: 'auth/user-not-found' });
    },
    async generateEmailVerificationLink(email, settings) {
      const link = `https://vit-ap-campus-events.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=SECRET_VERIFY_CODE_${email.length}&continueUrl=${encodeURIComponent(settings?.url || '')}`;
      generatedLinks.push({ type: 'verify', email, link, settings });
      return link;
    },
    async generatePasswordResetLink(email, settings) {
      const link = `https://vit-ap-campus-events.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=SECRET_RESET_CODE_${email.length}&continueUrl=${encodeURIComponent(settings?.url || '')}`;
      generatedLinks.push({ type: 'reset', email, link, settings });
      return link;
    },
  };
}

function createMockResend({ failNext = false } = {}) {
  const sent = [];
  let shouldFail = failNext;
  return {
    _sent: sent,
    setFailNext(flag) {
      shouldFail = flag;
    },
    emails: {
      async send(payload, options) {
        if (shouldFail) {
          shouldFail = false;
          return { data: null, error: { message: 'Resend temporary failure' } };
        }
        sent.push({ payload, options });
        return { data: { id: `email_${sent.length}` }, error: null };
      },
    },
  };
}

async function invokeApi(deps, method, path, headers = {}, body = undefined, ip = '203.0.113.10') {
  const rawBody = body === undefined ? '' : JSON.stringify(body);
  const req = Readable.from(rawBody ? [Buffer.from(rawBody)] : []);
  req.method = method;
  req.url = path;
  req.headers = {
    'content-type': 'application/json',
    'x-forwarded-for': ip,
    ...headers,
  };
  req.socket = { remoteAddress: ip };

  let statusCode = 200;
  let resHeaders = {};
  let responseBody = '';
  const res = {
    headersSent: false,
    writeHead(code, hdrs) {
      statusCode = code;
      resHeaders = hdrs || {};
      this.headersSent = true;
    },
    end(chunk) {
      if (chunk) responseBody += String(chunk);
    },
  };

  await handleApiRequest(req, res, deps);
  return {
    statusCode,
    headers: resHeaders,
    json: responseBody ? JSON.parse(responseBody) : null,
  };
}

const ENABLED_ENV = {
  CUSTOM_EMAIL_DELIVERY_ENABLED: 'true',
  RESEND_API_KEY: 're_mock_secret_key_never_log',
  RESEND_FROM_EMAIL: 'VIT-AP Campus Events <no-reply@example.edu>',
  AUTH_EMAIL_SITE_URL: 'https://vitap-campus-events.vercel.app',
  RESEND_TEST_MODE: 'false',
  RATE_LIMIT_SALT: 'test-salt-123',
};

const BASE_USERS = {
  'stu-1': {
    uid: 'stu-1',
    email: 'real-firebase@example.com',
    displayName: 'Aarav Sharma',
    emailVerified: false,
    disabled: false,
  },
  'stu-verified': {
    uid: 'stu-verified',
    email: 'verified@example.com',
    displayName: 'Priya Nair',
    emailVerified: true,
    disabled: false,
  },
  'stu-disabled': {
    uid: 'stu-disabled',
    email: 'disabled@example.com',
    displayName: 'Suspended Student',
    emailVerified: true,
    disabled: true,
  },
};

test('Custom email delivery stays disabled by default and status never exposes secrets', async () => {
  const db = createMockDb();
  const auth = createMockAuth(BASE_USERS);
  const resend = createMockResend();
  const defaultEnv = {};

  const publicStatus = getPublicAuthEmailStatus(defaultEnv);
  assert.deepEqual(publicStatus, {
    customDeliveryEnabled: false,
    configured: false,
    testMode: false,
  });

  const statusRes = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: defaultEnv },
    'GET',
    '/api/auth/email/status',
  );
  assert.equal(statusRes.statusCode, 200);
  assert.equal(statusRes.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(statusRes.json, publicStatus);

  const verifyRes = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: defaultEnv },
    'POST',
    '/api/auth/email/verify',
    { authorization: 'Bearer student-token' },
    {},
  );
  assert.equal(verifyRes.statusCode, 200);
  assert.equal(verifyRes.json.fallbackToFirebase, true);
  assert.equal(resend._sent.length, 0);

  const resetRes = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: defaultEnv },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'real-firebase@example.com' },
  );
  assert.equal(resetRes.statusCode, 200);
  assert.equal(resetRes.json.fallbackToFirebase, true);
  assert.equal(resend._sent.length, 0);
});

test('Verification flow requires auth, derives email from Firebase, renders React Email HTML/text, and never logs links or secrets', async () => {
  const db = createMockDb();
  const auth = createMockAuth(BASE_USERS);
  const resend = createMockResend();
  const capturedLogs = [];
  const origInfo = console.info;
  console.info = (...args) => capturedLogs.push(args.join(' '));

  try {
    // 1. Unauthenticated rejected (401)
    const unauth = await invokeApi(
      { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV },
      'POST',
      '/api/auth/email/verify',
      {},
      {},
    );
    assert.equal(unauth.statusCode, 401);

    // 2. Privileged accounts rejected (403)
    for (const tok of ['admin-token', 'super-token']) {
      const denied = await invokeApi(
        { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV },
        'POST',
        '/api/auth/email/verify',
        { authorization: `Bearer ${tok}` },
        {},
      );
      assert.equal(denied.statusCode, 403);
    }

    // 3. Already verified user skipped with 0 sends
    const already = await invokeApi(
      { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV },
      'POST',
      '/api/auth/email/verify',
      { authorization: 'Bearer verified-student-token' },
      {},
    );
    assert.equal(already.statusCode, 200);
    assert.equal(already.json.alreadyVerified, true);
    assert.equal(already.json.sent, false);
    assert.equal(resend._sent.length, 0);

    // 4. Spoofed body email ignored; Firebase Auth email used exclusively
    const okRes = await invokeApi(
      {
        adminDb: db,
        adminAuth: auth,
        resendClient: resend,
        env: ENABLED_ENV,
        nowMs: 1_700_000_000_000,
      },
      'POST',
      '/api/auth/email/verify',
      { authorization: 'Bearer student-token' },
      { email: 'attacker@evil.example' },
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.json.ok, true);
    assert.equal(okRes.json.sent, true);
    assert.equal(okRes.headers['Cache-Control'], 'private, no-store');
    assert.equal(JSON.stringify(okRes.json).includes('SECRET_VERIFY_CODE'), false);
    assert.equal(JSON.stringify(okRes.json).includes('oobCode'), false);

    assert.equal(resend._sent.length, 1);
    const { payload, options } = resend._sent[0];
    assert.deepEqual(payload.to, ['real-firebase@example.com']);
    assert.equal(payload.from, ENABLED_ENV.RESEND_FROM_EMAIL);
    assert.match(payload.html, /Verify Email Address/);
    assert.match(payload.html, /#7C1D2E/);
    assert.match(payload.html, /brand-logo-v2\.jpg/);
    assert.match(payload.html, /SECRET_VERIFY_CODE/);
    assert.match(payload.text, /Verify Email Address/);
    assert.match(payload.text, /SECRET_VERIFY_CODE/);
    assert.ok(options?.idempotencyKey && options.idempotencyKey.length >= 20);

    // Rate-limit doc keys are SHA-256 hashes (no raw email/UID/IP PII)
    const keys = Array.from(db._store.keys());
    assert.ok(keys.every((k) => k.startsWith(`${AUTH_EMAIL_RATE_LIMIT_COLLECTION}/`)));
    assert.ok(keys.every((k) => !k.includes('real-firebase') && !k.includes('stu-1') && !k.includes('203.0.113.10')));

    // No sensitive data leaked in logs
    const joinedLogs = capturedLogs.join('\n');
    assert.equal(joinedLogs.includes('SECRET_VERIFY_CODE'), false);
    assert.equal(joinedLogs.includes('re_mock_secret_key'), false);
    assert.equal(joinedLogs.includes('real-firebase@example.com'), false);

    // 5. Duplicate click inside 60s blocked persistently (429 + Retry-After)
    const dup = await invokeApi(
      {
        adminDb: db,
        adminAuth: auth,
        resendClient: resend,
        env: ENABLED_ENV,
        nowMs: 1_700_000_015_000,
      },
      'POST',
      '/api/auth/email/verify',
      { authorization: 'Bearer student-token' },
      {},
    );
    assert.equal(dup.statusCode, 429);
    assert.ok(Number(dup.headers['Retry-After']) >= 40);
    assert.equal(resend._sent.length, 1);

    // 6. Hourly target cap (max 3/hr) enforced after cooldowns pass
    for (const offset of [65_000, 130_000]) {
      const r = await invokeApi(
        {
          adminDb: db,
          adminAuth: auth,
          resendClient: resend,
          env: ENABLED_ENV,
          nowMs: 1_700_000_000_000 + offset,
        },
        'POST',
        '/api/auth/email/verify',
        { authorization: 'Bearer student-token' },
        {},
      );
      assert.equal(r.statusCode, 200);
    }
    const fourth = await invokeApi(
      {
        adminDb: db,
        adminAuth: auth,
        resendClient: resend,
        env: ENABLED_ENV,
        nowMs: 1_700_000_200_000,
      },
      'POST',
      '/api/auth/email/verify',
      { authorization: 'Bearer student-token' },
      {},
    );
    assert.equal(fourth.statusCode, 429);
    assert.equal(resend._sent.length, 3);
  } finally {
    console.info = origInfo;
  }
});

test('Password reset returns generic 200 across existing, missing, disabled, and throttled targets without leaking links', async () => {
  const db = createMockDb();
  const auth = createMockAuth(BASE_USERS);
  const resend = createMockResend();
  const t0 = 1_700_001_000_000;

  // Invalid syntax returns 400
  const invalid = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'not-an-email' },
  );
  assert.equal(invalid.statusCode, 400);

  // Existing user -> generic 200 + sends branded reset email
  const existing = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'Real-Firebase@Example.com' },
  );
  assert.equal(existing.statusCode, 200);
  assert.deepEqual(existing.json, { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE });
  assert.equal(resend._sent.length, 1);
  assert.match(resend._sent[0].payload.html, /Reset Password/);
  assert.match(resend._sent[0].payload.html, /SECRET_RESET_CODE/);
  assert.match(resend._sent[0].payload.text, /Reset Password/);

  // Duplicate reset within 60s -> identical generic 200, NO second email sent
  const duplicate = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 + 10_000 },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'real-firebase@example.com' },
  );
  assert.equal(duplicate.statusCode, 200);
  assert.deepEqual(duplicate.json, existing.json);
  assert.equal(resend._sent.length, 1);

  // Nonexistent user -> identical generic 200, NO email sent
  const missing = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'nobody@example.com' },
    '203.0.113.11',
  );
  assert.equal(missing.statusCode, 200);
  assert.deepEqual(missing.json, existing.json);
  assert.equal(resend._sent.length, 1);

  // Disabled user -> identical generic 200, NO email sent
  const disabled = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'disabled@example.com' },
    '203.0.113.12',
  );
  assert.equal(disabled.statusCode, 200);
  assert.deepEqual(disabled.json, existing.json);
  assert.equal(resend._sent.length, 1);
});

test('Resend test mode restricts delivery strictly to RESEND_TEST_RECIPIENT', async () => {
  const db = createMockDb();
  const auth = createMockAuth({
    ...BASE_USERS,
    'stu-owner': {
      uid: 'stu-owner',
      email: 'owner@example.com',
      displayName: 'Owner',
      emailVerified: false,
      disabled: false,
    },
  });
  const resend = createMockResend();
  const testModeEnv = {
    ...ENABLED_ENV,
    RESEND_TEST_MODE: 'true',
    RESEND_TEST_RECIPIENT: 'Owner@Example.com',
  };

  // Non-owner verification falls back safely without sending via Resend
  const nonOwnerVerify = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: testModeEnv },
    'POST',
    '/api/auth/email/verify',
    { authorization: 'Bearer student-token' },
    {},
  );
  assert.equal(nonOwnerVerify.statusCode, 200);
  assert.equal(nonOwnerVerify.json.fallbackToFirebase, true);
  assert.equal(nonOwnerVerify.json.reason, 'test_mode_restricted');
  assert.equal(resend._sent.length, 0);

  // Non-owner password reset returns generic 200 without sending or querying user
  const nonOwnerReset = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: testModeEnv },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'real-firebase@example.com' },
  );
  assert.equal(nonOwnerReset.statusCode, 200);
  assert.deepEqual(nonOwnerReset.json, { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE });
  assert.equal(resend._sent.length, 0);

  // Owner email succeeds in test mode (case-insensitive match)
  const ownerReset = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: testModeEnv },
    'POST',
    '/api/auth/email/password-reset',
    {},
    { email: 'owner@example.com' },
  );
  assert.equal(ownerReset.statusCode, 200);
  assert.equal(resend._sent.length, 1);
  assert.deepEqual(resend._sent[0].payload.to, ['owner@example.com']);
});

test('Transient Resend provider failure clears target cooldown for retry while keeping attempt counters', async () => {
  const db = createMockDb();
  const auth = createMockAuth(BASE_USERS);
  const resend = createMockResend({ failNext: true });
  const t0 = 1_700_002_000_000;

  // First attempt fails at Resend (502)
  const failed = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 },
    'POST',
    '/api/auth/email/verify',
    { authorization: 'Bearer student-token' },
    {},
  );
  assert.equal(failed.statusCode, 502);
  assert.equal(resend._sent.length, 0);

  // Immediate retry succeeds because cooldown was cleared on transient provider error
  const retried = await invokeApi(
    { adminDb: db, adminAuth: auth, resendClient: resend, env: ENABLED_ENV, nowMs: t0 + 5_000 },
    'POST',
    '/api/auth/email/verify',
    { authorization: 'Bearer student-token' },
    {},
  );
  assert.equal(retried.statusCode, 200);
  assert.equal(retried.json.sent, true);
  assert.equal(resend._sent.length, 1);
});

test('Preview-only email test works without Firebase credentials, blocks Production, requires secret, and locks recipient', async () => {
  resetPreviewEmailTestRateLimit();
  const resend = createMockResend();
  const previewEnv = {
    VERCEL: '1',
    VERCEL_ENV: 'preview',
    CUSTOM_EMAIL_DELIVERY_ENABLED: 'true',
    RESEND_API_KEY: 're_preview_secret',
    RESEND_FROM_EMAIL: 'VIT-AP Campus Events <onboarding@resend.dev>',
    RESEND_TEST_MODE: 'true',
    RESEND_TEST_RECIPIENT: 'Owner@Example.com',
    PREVIEW_EMAIL_TEST_SECRET: 'super-long-preview-secret-token',
    // Explicitly NO Firebase service account credentials!
  };

  // 1. Blocked on Production (404)
  const prodRes = await invokeApi(
    { resendClient: resend, env: { ...previewEnv, VERCEL_ENV: 'production' } },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer super-long-preview-secret-token' },
    { template: 'both' },
  );
  assert.equal(prodRes.statusCode, 404);
  assert.equal(resend._sent.length, 0);

  // 2. Fails closed (503) when secret is missing
  const noSecretRes = await invokeApi(
    { resendClient: resend, env: { ...previewEnv, PREVIEW_EMAIL_TEST_SECRET: '' } },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer anything' },
    { template: 'both' },
  );
  assert.equal(noSecretRes.statusCode, 503);

  // 3. Unauthorized without/with wrong bearer token (401)
  const unauthRes = await invokeApi(
    { resendClient: resend, env: previewEnv },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer wrong-secret' },
    { template: 'both' },
  );
  assert.equal(unauthRes.statusCode, 401);

  // 4. Fails closed (403) if RESEND_TEST_MODE is not strictly true
  const unsafeModeRes = await invokeApi(
    { resendClient: resend, env: { ...previewEnv, RESEND_TEST_MODE: 'false' } },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer super-long-preview-secret-token' },
    { template: 'both' },
  );
  assert.equal(unsafeModeRes.statusCode, 403);
  assert.equal(resend._sent.length, 0);

  // 5. Dry-run succeeds with ZERO sends & ZERO Firebase creds
  const dryRes = await invokeApi(
    { resendClient: resend, env: previewEnv, nowMs: 1_700_005_000_000 },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer super-long-preview-secret-token' },
    { template: 'both', dryRun: true, to: 'attacker@evil.example' },
  );
  assert.equal(dryRes.statusCode, 200);
  assert.equal(dryRes.headers['Cache-Control'], 'private, no-store');
  assert.equal(dryRes.json.dryRun, true);
  assert.equal(dryRes.json.results.length, 2);
  assert.equal(dryRes.json.recipient, 'ow***@example.com');
  assert.equal(resend._sent.length, 0);

  // 6. Real Preview send dispatches BOTH templates strictly to RESEND_TEST_RECIPIENT with mock links
  const sendRes = await invokeApi(
    { resendClient: resend, env: previewEnv, nowMs: 1_700_005_000_000 },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer super-long-preview-secret-token' },
    { template: 'both', email: 'attacker@evil.example', to: 'attacker@evil.example' },
  );
  assert.equal(sendRes.statusCode, 200);
  assert.equal(sendRes.json.previewOnly, true);
  assert.equal(sendRes.json.mockLinksUsed, true);
  assert.equal(sendRes.json.results.length, 2);
  assert.equal(resend._sent.length, 2);

  for (const s of resend._sent) {
    assert.deepEqual(s.payload.to, ['owner@example.com']);
    assert.match(s.payload.subject, /^\[PREVIEW TEST\]/);
    assert.match(s.payload.html, /PREVIEW_TEST_NOT_A_REAL_CODE/);
    assert.match(s.payload.text, /PREVIEW_TEST_NOT_A_REAL_CODE/);
    assert.ok(s.options?.idempotencyKey);
  }
  assert.match(resend._sent[0].payload.html, /Verify Email Address/);
  assert.match(resend._sent[1].payload.html, /Reset Password/);

  // 7. Cooldown blocks immediate duplicate resend (429)
  const dupRes = await invokeApi(
    { resendClient: resend, env: previewEnv, nowMs: 1_700_005_010_000 },
    'POST',
    '/api/preview/email-test',
    { authorization: 'Bearer super-long-preview-secret-token' },
    { template: 'both' },
  );
  assert.equal(dupRes.statusCode, 429);
  assert.equal(resend._sent.length, 2);
});
