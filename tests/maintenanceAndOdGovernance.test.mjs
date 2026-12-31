import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  DEFAULT_MAINTENANCE_DESCRIPTION,
  DEFAULT_MAINTENANCE_HEADING,
  describeSettingsAuditEvent,
  extractMaintenanceConfig,
  normalizeMaintenanceMode,
  sanitizePublicGlobalConfig,
  validatePlatformSettingsPatch,
} from '../server/maintenanceHelper.mjs';
import {
  handleApiRequest,
  invalidatePublicBootstrapCache,
  matchesIfNoneMatch,
} from '../server/superAdminServer.mjs';
import { AUTHORIZED_SUPER_ADMIN_UID } from '../server/superAdminAuthGuard.mjs';

function createMockDb(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, { ...v }]));
  const counts = { reads: 0, writes: 0, batchCommits: 0, queryLimits: [] };

  const makeSnap = (key) => {
    const data = store.get(key);
    return {
      id: key.split('/').pop(),
      exists: data !== undefined,
      data: () => (data ? { ...data } : undefined),
    };
  };

  const makeDocRef = (col, id) => {
    const key = `${col}/${id}`;
    return {
      _key: key,
      id: id || `auto-${Date.now()}-${Math.random()}`,
      get: async () => {
        counts.reads += 1;
        return makeSnap(key);
      },
      set: async (data, opts) => {
        counts.writes += 1;
        const prev = opts?.merge ? store.get(key) || {} : {};
        store.set(key, { ...prev, ...data });
      },
      update: async (data) => {
        counts.writes += 1;
        const prev = store.get(key) || {};
        store.set(key, { ...prev, ...data });
      },
    };
  };

  let autoCounter = 0;

  return {
    _store: store,
    _counts: counts,
    collection: (col) => ({
      doc: (id) => makeDocRef(col, id || `auto-${++autoCounter}`),
      add: async (data) => {
        counts.writes += 1;
        const id = `log-${store.size + 1}`;
        store.set(`${col}/${id}`, { ...data });
        return { id };
      },
      limit: (n) => {
        counts.queryLimits.push({ col, limit: n });
        return {
          get: async () => {
            const docs = [];
            for (const [k, v] of store.entries()) {
              if (k.startsWith(`${col}/`)) {
                counts.reads += 1;
                docs.push({ id: k.split('/').pop(), ref: makeDocRef(col, k.split('/').pop()), data: () => ({ ...v }) });
                if (docs.length >= n) break;
              }
            }
            return { docs };
          },
        };
      },
      where: () => ({
        limit: (n) => {
          counts.queryLimits.push({ col, limit: n });
          return {
            get: async () => {
              const docs = [];
              for (const [k, v] of store.entries()) {
                if (k.startsWith(`${col}/`)) {
                  counts.reads += 1;
                  const docId = k.split('/').pop();
                  docs.push({ id: docId, ref: makeDocRef(col, docId), data: () => ({ ...v }) });
                  if (docs.length >= n) break;
                }
              }
              return { docs };
            },
          };
        },
        get: async () => {
          counts.queryLimits.push({ col, limit: null });
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(`${col}/`)) {
              counts.reads += 1;
              const docId = k.split('/').pop();
              docs.push({ id: docId, ref: makeDocRef(col, docId), data: () => ({ ...v }) });
            }
          }
          return { docs };
        },
      }),
    }),
    batch: () => {
      const ops = [];
      return {
        set: (ref, data, opts) => ops.push({ type: 'set', ref, data, opts }),
        update: (ref, data) => ops.push({ type: 'update', ref, data }),
        commit: async () => {
          counts.batchCommits += 1;
          for (const op of ops) {
            counts.writes += 1;
            const prev = op.type === 'update' || op.opts?.merge ? store.get(op.ref._key) || {} : {};
            store.set(op.ref._key, { ...prev, ...op.data });
          }
        },
      };
    },
  };
}

function createMockAuth() {
  return {
    verifyIdToken: async (token) => {
      if (token === 'super-token') {
        return {
          uid: AUTHORIZED_SUPER_ADMIN_UID,
          role: 'super_admin',
          super_admin: true,
          email: 'owner@vitap.ac.in',
        };
      }
      if (token === 'admin-token') {
        return {
          uid: 'admin-123',
          role: 'admin',
          admin: true,
          email: 'mod@vitap.ac.in',
        };
      }
      if (token === 'student-token') {
        return {
          uid: 'stu-456',
          role: 'student',
          email: 'student@vitapstudent.ac.in',
          email_verified: true,
        };
      }
      const err = new Error('Invalid token');
      err.code = 'auth/argument-error';
      throw err;
    },
  };
}

async function invokeHandler(
  deps,
  { method, url, token, body, rawBody: rawInput, headers = {}, ip = '127.0.0.1' },
) {
  const payload =
    rawInput !== undefined
      ? Buffer.from(rawInput)
      : body !== undefined
        ? Buffer.from(JSON.stringify(body))
        : Buffer.alloc(0);
  const req = Readable.from(payload.length > 0 ? [payload] : []);
  req.method = method;
  req.url = url;
  req.headers = {
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...headers,
  };
  req.socket = { remoteAddress: ip };
  let statusCode = 200;
  let resHeaders = {};
  let rawBody = '';
  const res = {
    writeHead(code, h = {}) {
      statusCode = code;
      resHeaders = h;
    },
    end(chunk = '') {
      rawBody += chunk;
    },
  };
  await handleApiRequest(req, res, {
    ...deps,
    env: { ALLOWED_ORIGIN: 'https://vitap-campus-events.vercel.app' },
  });
  return {
    statusCode,
    headers: resHeaders,
    rawBody,
    json: rawBody ? JSON.parse(rawBody) : null,
  };
}

test('normalizeMaintenanceMode maps legacy booleans and strings safely', () => {
  assert.equal(normalizeMaintenanceMode('off'), 'off');
  assert.equal(normalizeMaintenanceMode('banner'), 'banner');
  assert.equal(normalizeMaintenanceMode('fullscreen'), 'fullscreen');
  assert.equal(normalizeMaintenanceMode(true), 'banner'); // never accidentally locks out visitors
  assert.equal(normalizeMaintenanceMode(false), 'off');
  assert.equal(normalizeMaintenanceMode(undefined), 'off');
  assert.equal(normalizeMaintenanceMode('bogus'), 'off');
});

test('deprecated odVerificationRequired and maintenanceExpectedBackAt are stripped and ignored', () => {
  const sanitized = sanitizePublicGlobalConfig({
    odVerificationRequired: true,
    maintenanceExpectedBackAt: '2027-01-01T11:00:00Z',
    maintenanceMode: false,
    studentSubmissionsOpen: true,
  });
  assert.equal('odVerificationRequired' in sanitized, false);
  assert.equal('maintenanceExpectedBackAt' in sanitized, false);
  assert.equal(sanitized.maintenanceMode, 'off');
  assert.equal(sanitized.studentSubmissionsOpen, true);

  const patchRes = validatePlatformSettingsPatch(
    { odVerificationRequired: true, maintenanceExpectedBackAt: '2027-01-01T11:00:00Z' },
    {
      odVerificationRequired: true,
      maintenanceExpectedBackAt: '2026-12-31T00:00:00Z',
      maintenanceMode: 'off',
    },
  );
  assert.equal(patchRes.ok, true);
  assert.deepEqual(patchRes.changedKeys, []);
});

test('validatePlatformSettingsPatch enforces enum, text limits, and diffing', () => {
  assert.equal(validatePlatformSettingsPatch({ maintenanceMode: 'invalid' }, {}).ok, false);
  assert.equal(
    validatePlatformSettingsPatch({ maintenanceBannerMessage: 'a'.repeat(301) }, {}).ok,
    false,
  );
  assert.equal(
    validatePlatformSettingsPatch({ maintenanceHeading: 'a'.repeat(121) }, {}).ok,
    false,
  );
  assert.equal(
    validatePlatformSettingsPatch({ maintenanceDescription: 'a'.repeat(501) }, {}).ok,
    false,
  );

  // Clean valid update with mutual exclusivity & control char stripping
  const okRes = validatePlatformSettingsPatch(
    {
      maintenanceMode: 'fullscreen',
      maintenanceHeading: '  Scheduled upgrade\u0007  ',
    },
    { maintenanceMode: 'banner', maintenanceHeading: DEFAULT_MAINTENANCE_HEADING },
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.changedPatch.maintenanceMode, 'fullscreen');
  assert.equal(okRes.changedPatch.maintenanceHeading, 'Scheduled upgrade');
  assert.equal('maintenanceExpectedBackAt' in okRes.changedPatch, false);
  assert.equal(
    describeSettingsAuditEvent(okRes.changedPatch, okRes.changedKeys),
    'Enabled Full-Screen Maintenance Mode (maintenanceHeading)',
  );

  // Re-submitting identical values produces zero changes (0 Firestore writes)
  const noopRes = validatePlatformSettingsPatch(
    {
      maintenanceMode: 'fullscreen',
      maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
      maintenanceHeading: 'Scheduled upgrade',
      maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
    },
    {
      maintenanceMode: 'fullscreen',
      maintenanceHeading: 'Scheduled upgrade',
    },
  );
  assert.equal(noopRes.ok, true);
  assert.deepEqual(noopRes.changedKeys, []);
});

test('extractMaintenanceConfig restores exact defaults without maintenanceExpectedBackAt', () => {
  const cfg = extractMaintenanceConfig({
    maintenanceExpectedBackAt: '2027-01-01T11:00:00Z',
  });
  assert.deepEqual(cfg, {
    maintenanceMode: 'off',
    maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
    maintenanceHeading: DEFAULT_MAINTENANCE_HEADING,
    maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
  });
  assert.equal('maintenanceExpectedBackAt' in cfg, false);
});

test('matchesIfNoneMatch handles strong, weak, multi-value, and wildcard ETags', () => {
  assert.equal(matchesIfNoneMatch('"abc123"', '"abc123"'), true);
  assert.equal(matchesIfNoneMatch('W/"abc123"', '"abc123"'), true);
  assert.equal(matchesIfNoneMatch('"other", W/"abc123"', '"abc123"'), true);
  assert.equal(matchesIfNoneMatch('*', '"abc123"'), true);
  assert.equal(matchesIfNoneMatch('"different"', '"abc123"'), false);
  assert.equal(matchesIfNoneMatch('', '"abc123"'), false);
});

test('Vercel-rewritten routes receive exact CDN, private no-store, CORS, ETag, and 204 headers', async () => {
  invalidatePublicBootstrapCache();
  const db = createMockDb({
    'public_config/global': {
      maintenanceMode: 'banner',
      maintenanceBannerMessage: 'Edge cache test banner.',
      studentSubmissionsOpen: true,
    },
    'platform_settings/global': {
      maintenanceMode: 'banner',
      maintenanceBannerMessage: 'Edge cache test banner.',
      studentSubmissionsOpen: true,
    },
  });
  const deps = { adminDb: db, adminAuth: createMockAuth() };

  // Rewritten public GET /api/public/maintenance
  const pubRes = await invokeHandler(deps, {
    method: 'GET',
    url: '/api/index.mjs?__route=public/maintenance',
    headers: { origin: 'https://evil.example' },
  });
  assert.equal(pubRes.statusCode, 200);
  assert.equal(pubRes.headers['Access-Control-Allow-Origin'], '*');
  assert.equal(pubRes.headers.Vary, undefined);
  assert.match(pubRes.headers['Access-Control-Allow-Headers'], /If-None-Match/);
  assert.equal(pubRes.headers['Access-Control-Expose-Headers'], 'ETag');
  assert.equal(pubRes.headers['X-Content-Type-Options'], 'nosniff');
  assert.match(pubRes.headers['Cache-Control'], /max-age=0/);
  assert.match(pubRes.headers['Cache-Control'], /s-maxage=10/);
  assert.match(pubRes.headers['Cache-Control'], /stale-while-revalidate=5/);
  assert.equal('maintenanceExpectedBackAt' in pubRes.json, false);

  // Weak ETag 304 check on rewritten public route
  const weak304 = await invokeHandler(deps, {
    method: 'GET',
    url: '/api/index.mjs?__route=public/maintenance',
    headers: { 'if-none-match': `W/${pubRes.headers.ETag}` },
  });
  assert.equal(weak304.statusCode, 304);
  assert.equal(weak304.headers['X-Content-Type-Options'], 'nosniff');

  // Rewritten private route MUST send private, no-store and omit disallowed origins
  const privRes = await invokeHandler(deps, {
    method: 'PATCH',
    url: '/api/index.mjs?__route=super-admin/settings',
    headers: { origin: 'https://evil.example' },
    body: { maintenanceMode: 'off' },
  });
  assert.equal(privRes.statusCode, 401);
  assert.equal(privRes.headers['Cache-Control'], 'private, no-store');
  assert.equal(privRes.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(privRes.headers['Access-Control-Allow-Origin'], undefined);

  // OPTIONS preflight returns 204 with empty body
  const optRes = await invokeHandler(deps, {
    method: 'OPTIONS',
    url: '/api/index.mjs?__route=public/maintenance',
  });
  assert.equal(optRes.statusCode, 204);
  assert.equal(optRes.rawBody, '');
  assert.equal(optRes.headers['Access-Control-Allow-Origin'], '*');
});

test('malformed JSON returns 400 and internal errors never leak details', async () => {
  invalidatePublicBootstrapCache();
  const db = createMockDb({});
  const deps = { adminDb: db, adminAuth: createMockAuth() };

  const badJson = await invokeHandler(deps, {
    method: 'POST',
    url: '/api/public/contact',
    rawBody: '{not valid json',
  });
  assert.equal(badJson.statusCode, 400);
  assert.equal(badJson.json.error, 'Invalid JSON payload.');

  const arrayJson = await invokeHandler(deps, {
    method: 'POST',
    url: '/api/public/contact',
    rawBody: '["unexpected"]',
  });
  assert.equal(arrayJson.statusCode, 400);
  assert.equal(arrayJson.json.error, 'Request body must be a JSON object.');

  // Simulated internal Firestore crash must NOT leak stack/secret/env names
  const crashingDb = {
    collection: () => ({
      doc: () => ({
        get: async () => {
          throw new Error('SECRET_KEY=abc123 /etc/firebase/key.json failed');
        },
      }),
    }),
  };
  const crashRes = await invokeHandler(
    { adminDb: crashingDb, adminAuth: createMockAuth() },
    { method: 'GET', url: '/api/public/maintenance' },
  );
  assert.equal(crashRes.statusCode, 500);
  assert.equal(crashRes.json.error, 'Internal server error.');
  assert.doesNotMatch(JSON.stringify(crashRes.json), /SECRET_KEY|firebase\/key/);
});

test('POST /api/public/contact validates input, drops honeypot, supports guest/auth, and rate limits', async () => {
  const db = createMockDb({});
  const deps = { adminDb: db, adminAuth: createMockAuth() };

  // Invalid short message
  const invalidRes = await invokeHandler(deps, {
    method: 'POST',
    url: '/api/public/contact',
    ip: '10.0.0.10',
    body: {
      senderName: 'Test Student',
      senderEmail: 'student@vitap.ac.in',
      category: 'Feedback',
      subject: 'Hi',
      message: 'short',
    },
  });
  assert.equal(invalidRes.statusCode, 400);

  // Honeypot silently dropped with 0 writes
  const writesBefore = db._counts.writes;
  const botRes = await invokeHandler(deps, {
    method: 'POST',
    url: '/api/public/contact',
    ip: '10.0.0.10',
    body: {
      senderName: 'Bot',
      senderEmail: 'bot@example.com',
      category: 'Feedback',
      subject: 'Buy stuff',
      message: 'Spam spam spam message text',
      website: 'https://spam.example',
    },
  });
  assert.equal(botRes.statusCode, 200);
  assert.equal(db._counts.writes, writesBefore);

  // Valid guest submission writes Unread record
  const guestRes = await invokeHandler(deps, {
    method: 'POST',
    url: '/api/public/contact',
    ip: '10.0.0.11',
    body: {
      senderName: 'Asha\u0007 Rao',
      senderEmail: 'asha@vitapstudent.ac.in',
      category: 'Club Onboarding',
      subject: 'Register our club',
      message: 'We would like to onboard our robotics club to VIT-AP Events.',
    },
  });
  assert.equal(guestRes.statusCode, 201);
  assert.equal(guestRes.json.ok, true);
  assert.equal(guestRes.headers['Cache-Control'], 'private, no-store');
  const saved = db._store.get(`contact_messages/${guestRes.json.id}`);
  assert.equal(saved.status, 'Unread');
  assert.equal(saved.senderName, 'Asha Rao');
  assert.equal(saved.senderUid, undefined);

  // Valid signed-in submission attaches senderUid
  const authRes = await invokeHandler(deps, {
    method: 'POST',
    url: '/api/public/contact',
    ip: '10.0.0.12',
    token: 'student-token',
    body: {
      senderName: 'Rohan',
      senderEmail: 'rohan@vitapstudent.ac.in',
      category: 'Feedback',
      subject: 'Great calendar view',
      message: 'Thank you for updating the campus calendar with past events!',
    },
  });
  assert.equal(authRes.statusCode, 201);
  assert.equal(db._store.get(`contact_messages/${authRes.json.id}`).senderUid, 'stu-456');

  // Rate limit triggers after 5 requests from same IP
  let saw429 = false;
  for (let i = 0; i < 6; i++) {
    const r = await invokeHandler(deps, {
      method: 'POST',
      url: '/api/public/contact',
      ip: '10.0.0.99',
      body: {
        senderName: 'Flood User',
        senderEmail: `flood${i}@vitapstudent.ac.in`,
        category: 'Feedback',
        subject: 'Testing limit',
        message: 'Testing server-side rate limiting protection cleanly.',
      },
    });
    if (r.statusCode === 429) saw429 = true;
  }
  assert.equal(saw429, true);
});

test('in-flight maintenance read cannot poison cache after invalidation', async () => {
  invalidatePublicBootstrapCache();
  let callCount = 0;
  let releaseFirst;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });

  const db = {
    collection: () => ({
      doc: () => ({
        get: async () => {
          callCount += 1;
          if (callCount === 1) {
            await firstGate;
            return { exists: true, data: () => ({ maintenanceMode: 'off' }) };
          }
          return { exists: true, data: () => ({ maintenanceMode: 'fullscreen' }) };
        },
      }),
    }),
  };
  const deps = { adminDb: db, adminAuth: createMockAuth() };

  // Start slow first read (sees 'off')
  const p1 = invokeHandler(deps, { method: 'GET', url: '/api/public/maintenance' });
  await new Promise((r) => setTimeout(r, 15));

  // Invalidate cache mid-flight (simulates PATCH enabling fullscreen)
  invalidatePublicBootstrapCache();

  // Second request MUST NOT coalesce onto stale p1
  const res2 = await invokeHandler(deps, { method: 'GET', url: '/api/public/maintenance' });
  assert.equal(res2.json.maintenanceMode, 'fullscreen');

  // Completing stale p1 MUST NOT overwrite fresh 'fullscreen' cache
  releaseFirst();
  await p1;

  const res3 = await invokeHandler(deps, { method: 'GET', url: '/api/public/maintenance' });
  assert.equal(res3.json.maintenanceMode, 'fullscreen');
});

test('unpublishOtherAnnouncements uses bounded pagination and handles >50 published docs', async () => {
  const serverSrc = fs.readFileSync(
    new URL('../server/superAdminServer.mjs', import.meta.url),
    'utf8',
  );
  assert.match(
    serverSrc,
    /const PAGE_SIZE = 50;[\s\S]*?const MAX_PAGES = 10;[\s\S]*?collection\('announcements'\)\s*\.where\('status',\s*'==',\s*'Published'\)\s*\.limit\(PAGE_SIZE\)\s*\.get\(\)/,
  );

  // Runtime test: 62 existing published announcements must ALL be unpublished across 2 bounded pages
  const initial = {};
  for (let i = 1; i <= 62; i += 1) {
    initial[`announcements/ann-${i}`] = {
      text: `Announcement ${i}`,
      linkText: '',
      linkHref: '',
      status: 'Published',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
  }
  const db = createMockDb(initial);
  const origWhere = db.collection;
  db.collection = (col) => {
    const ref = origWhere(col);
    if (col !== 'announcements') return ref;
    const origW = ref.where;
    return {
      ...ref,
      where: (field, op, val) => ({
        limit: (n) => {
          db._counts.queryLimits.push({ col, limit: n });
          return {
            get: async () => {
              const docs = [];
              for (const [k, v] of db._store.entries()) {
                if (k.startsWith('announcements/') && v[field] === val) {
                  db._counts.reads += 1;
                  const docId = k.split('/').pop();
                  docs.push({ id: docId, ref: ref.doc(docId), data: () => ({ ...v }) });
                  if (docs.length >= n) break;
                }
              }
              return { docs };
            },
          };
        },
        get: origW(field, op, val).get,
      }),
    };
  };

  const res = await invokeHandler(
    { adminDb: db, adminAuth: createMockAuth() },
    {
      method: 'POST',
      url: '/api/admin/announcements',
      token: 'super-token',
      body: {
        text: 'New Live Announcement',
        linkText: '',
        linkHref: '/',
        publishNow: true,
        sendNotification: false,
      },
    },
  );
  assert.equal(res.statusCode, 201);
  const remainingPublished = [];
  for (const [k, v] of db._store.entries()) {
    if (k.startsWith('announcements/') && v.status === 'Published') remainingPublished.push(k);
  }
  assert.equal(remainingPublished.length, 1, `Expected only 1 Published, got ${remainingPublished.length}`);
  assert.ok(remainingPublished[0].endsWith(res.json.announcement.id));
  assert.ok(db._counts.batchCommits >= 2, 'Should have committed >=2 bounded batches');

  const appStateSrc = fs.readFileSync(
    new URL('../src/context/AppStateContext.tsx', import.meta.url),
    'utf8',
  );
  assert.match(appStateSrc, /delete nonMaintenanceConfig\.maintenanceMode;/);
  assert.match(appStateSrc, /getDocFromServer\(doc\(db, 'public_config', 'global'\)\)/);
  assert.match(appStateSrc, /publicMetricsApi\.submitContactMessage/);
});

test('PATCH /api/super-admin/settings enforces Super Admin auth, atomic batch writes, audit dedup, and GET /api/public/maintenance caching', async () => {
  invalidatePublicBootstrapCache();
  const db = createMockDb({
    'platform_settings/global': {
      bannerEnabled: false,
      bannerText: '',
      bannerLinkText: '',
      bannerLinkHref: '/',
      maintenanceMode: false,
      studentSubmissionsOpen: true,
      odVerificationRequired: true,
      maintenanceExpectedBackAt: '2026-12-31T00:00:00Z',
      privacySummary: 'Privacy',
      termsSummary: 'Terms',
    },
    'public_config/global': {
      bannerEnabled: false,
      bannerText: '',
      bannerLinkText: '',
      bannerLinkHref: '/',
      maintenanceMode: false,
      studentSubmissionsOpen: true,
    },
  });
  const handler = {
    adminDb: db,
    adminAuth: createMockAuth(),
  };

  // Unauthenticated rejected
  const unauth = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/super-admin/settings',
    body: { maintenanceMode: 'banner' },
  });
  assert.equal(unauth.statusCode, 401);

  // Regular admin rejected
  const adminRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/super-admin/settings',
    token: 'admin-token',
    body: { maintenanceMode: 'banner' },
  });
  assert.equal(adminRes.statusCode, 403);

  // Super Admin enables Maintenance Banner atomically
  const bannerRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/super-admin/settings',
    token: 'super-token',
    body: {
      maintenanceMode: 'banner',
      maintenanceBannerMessage: 'Database upgrade underway.',
      odVerificationRequired: true, // must be ignored
      maintenanceExpectedBackAt: '2027-02-01T10:00:00Z', // must be ignored
    },
  });
  assert.equal(bannerRes.statusCode, 200);
  assert.equal(bannerRes.json.settings.maintenanceMode, 'banner');
  assert.equal('odVerificationRequired' in bannerRes.json.settings, false);
  assert.equal('maintenanceExpectedBackAt' in bannerRes.json.settings, false);
  assert.equal(db._counts.batchCommits, 1);
  assert.equal(db._store.get('public_config/global').maintenanceMode, 'banner');
  assert.equal(db._store.get('platform_settings/global').maintenanceMode, 'banner');

  // Identical re-save causes 0 additional batch commits & 0 extra writes
  const writesBefore = db._counts.writes;
  const noopRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/super-admin/settings',
    token: 'super-token',
    body: { maintenanceMode: 'banner', maintenanceBannerMessage: 'Database upgrade underway.' },
  });
  assert.equal(noopRes.statusCode, 200);
  assert.equal(noopRes.json.unchanged, true);
  assert.equal(db._counts.writes, writesBefore);

  // Lightweight GET /api/public/maintenance returns warm cached state with 0 Firestore reads & ETag 304
  const readsBefore = db._counts.reads;
  const get1 = await invokeHandler(handler, {
    method: 'GET',
    url: '/api/public/maintenance',
  });
  assert.equal(get1.statusCode, 200);
  assert.equal(get1.json.maintenanceMode, 'banner');
  assert.equal(get1.json.maintenanceBannerMessage, 'Database upgrade underway.');
  assert.equal('maintenanceExpectedBackAt' in get1.json, false);
  assert.equal(db._counts.reads, readsBefore);
  assert.ok(get1.headers.ETag);
  assert.match(get1.headers['Cache-Control'], /max-age=0/);
  assert.match(get1.headers['Cache-Control'], /s-maxage=10/);
  assert.match(get1.headers['Cache-Control'], /stale-while-revalidate=5/);

  const get304 = await invokeHandler(handler, {
    method: 'GET',
    url: '/api/public/maintenance',
    headers: { 'if-none-match': get1.headers.ETag },
  });
  assert.equal(get304.statusCode, 304);

  // Switching to fullscreen atomically overrides banner (mutual exclusivity)
  const fsRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/super-admin/settings',
    token: 'super-token',
    body: { maintenanceMode: 'fullscreen' },
  });
  assert.equal(fsRes.statusCode, 200);
  assert.equal(db._store.get('public_config/global').maintenanceMode, 'fullscreen');
  assert.equal(db._store.get('platform_settings/global').maintenanceMode, 'fullscreen');

  const get2 = await invokeHandler(handler, {
    method: 'GET',
    url: '/api/public/maintenance',
  });
  assert.equal(get2.json.maintenanceMode, 'fullscreen');

  // Disabling restores 'off'
  const offRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/super-admin/settings',
    token: 'super-token',
    body: { maintenanceMode: 'off' },
  });
  assert.equal(offRes.statusCode, 200);
  assert.equal(db._store.get('public_config/global').maintenanceMode, 'off');
});
