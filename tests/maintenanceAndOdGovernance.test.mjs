import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  DEFAULT_MAINTENANCE_DESCRIPTION,
  DEFAULT_MAINTENANCE_HEADING,
  describeSettingsAuditEvent,
  extractMaintenanceConfig,
  normalizeExpectedBackAt,
  normalizeMaintenanceMode,
  sanitizePublicGlobalConfig,
  validatePlatformSettingsPatch,
} from '../server/maintenanceHelper.mjs';
import {
  handleApiRequest,
  invalidatePublicBootstrapCache,
} from '../server/superAdminServer.mjs';
import { AUTHORIZED_SUPER_ADMIN_UID } from '../server/superAdminAuthGuard.mjs';

function createMockDb(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, { ...v }]));
  const counts = { reads: 0, writes: 0, batchCommits: 0 };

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
      get: async () => {
        counts.reads += 1;
        return makeSnap(key);
      },
      set: async (data, opts) => {
        counts.writes += 1;
        const prev = opts?.merge ? store.get(key) || {} : {};
        store.set(key, { ...prev, ...data });
      },
    };
  };

  return {
    _store: store,
    _counts: counts,
    collection: (col) => ({
      doc: (id) => makeDocRef(col, id || `auto-${Date.now()}-${Math.random()}`),
      add: async (data) => {
        counts.writes += 1;
        const id = `log-${store.size + 1}`;
        store.set(`${col}/${id}`, { ...data });
        return { id };
      },
      limit: () => ({
        get: async () => {
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(`${col}/`)) {
              counts.reads += 1;
              docs.push({ id: k.split('/').pop(), data: () => ({ ...v }) });
            }
          }
          return { docs };
        },
      }),
      where: () => ({
        limit: () => ({
          get: async () => {
            const docs = [];
            for (const [k, v] of store.entries()) {
              if (k.startsWith(`${col}/`)) {
                counts.reads += 1;
                docs.push({ id: k.split('/').pop(), data: () => ({ ...v }) });
              }
            }
            return { docs };
          },
        }),
      }),
    }),
    batch: () => {
      const ops = [];
      return {
        set: (ref, data, opts) => ops.push({ ref, data, opts }),
        commit: async () => {
          counts.batchCommits += 1;
          for (const op of ops) {
            counts.writes += 1;
            const prev = op.opts?.merge ? store.get(op.ref._key) || {} : {};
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
      const err = new Error('Invalid token');
      err.code = 'auth/argument-error';
      throw err;
    },
  };
}

async function invokeHandler(deps, { method, url, token, body, headers = {} }) {
  const payload = body !== undefined ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
  const req = Readable.from(payload.length > 0 ? [payload] : []);
  req.method = method;
  req.url = url;
  req.headers = {
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...headers,
  };
  req.socket = { remoteAddress: '127.0.0.1' };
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

test('deprecated odVerificationRequired is stripped and ignored even if previously enabled', () => {
  const sanitized = sanitizePublicGlobalConfig({
    odVerificationRequired: true,
    maintenanceMode: false,
    studentSubmissionsOpen: true,
  });
  assert.equal('odVerificationRequired' in sanitized, false);
  assert.equal(sanitized.maintenanceMode, 'off');
  assert.equal(sanitized.studentSubmissionsOpen, true);

  const patchRes = validatePlatformSettingsPatch(
    { odVerificationRequired: true },
    { odVerificationRequired: true, maintenanceMode: 'off' },
  );
  assert.equal(patchRes.ok, true);
  assert.deepEqual(patchRes.changedKeys, []);
});

test('validatePlatformSettingsPatch enforces enum, text limits, ETA validation, and diffing', () => {
  assert.equal(
    validatePlatformSettingsPatch({ maintenanceMode: 'invalid' }, {}).ok,
    false,
  );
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
  assert.equal(
    validatePlatformSettingsPatch({ maintenanceExpectedBackAt: 'not-a-date' }, {}).ok,
    false,
  );

  // Clean valid update with mutual exclusivity & control char stripping
  const okRes = validatePlatformSettingsPatch(
    {
      maintenanceMode: 'fullscreen',
      maintenanceHeading: '  Scheduled upgrade\u0007  ',
      maintenanceExpectedBackAt: '2027-01-01T11:00:00Z',
    },
    { maintenanceMode: 'banner', maintenanceHeading: DEFAULT_MAINTENANCE_HEADING },
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.changedPatch.maintenanceMode, 'fullscreen');
  assert.equal(okRes.changedPatch.maintenanceHeading, 'Scheduled upgrade');
  assert.equal(okRes.changedPatch.maintenanceExpectedBackAt, '2027-01-01T11:00:00.000Z');
  assert.equal(
    describeSettingsAuditEvent(okRes.changedPatch, okRes.changedKeys),
    'Enabled Full-Screen Maintenance Mode (maintenanceHeading, maintenanceExpectedBackAt)',
  );

  // Re-submitting identical values produces zero changes (0 Firestore writes)
  const noopRes = validatePlatformSettingsPatch(
    {
      maintenanceMode: 'fullscreen',
      maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
      maintenanceHeading: 'Scheduled upgrade',
      maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
      maintenanceExpectedBackAt: '2027-01-01T11:00:00.000Z',
    },
    {
      maintenanceMode: 'fullscreen',
      maintenanceHeading: 'Scheduled upgrade',
      maintenanceExpectedBackAt: '2027-01-01T11:00:00.000Z',
    },
  );
  assert.equal(noopRes.ok, true);
  assert.deepEqual(noopRes.changedKeys, []);
});

test('extractMaintenanceConfig restores exact defaults when empty', () => {
  const cfg = extractMaintenanceConfig({});
  assert.deepEqual(cfg, {
    maintenanceMode: 'off',
    maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
    maintenanceHeading: DEFAULT_MAINTENANCE_HEADING,
    maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
    maintenanceExpectedBackAt: '',
  });
  assert.equal(normalizeExpectedBackAt(''), '');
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
    },
  });
  assert.equal(bannerRes.statusCode, 200);
  assert.equal(bannerRes.json.settings.maintenanceMode, 'banner');
  assert.equal('odVerificationRequired' in bannerRes.json.settings, false);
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
  assert.equal(db._counts.reads, readsBefore);
  assert.ok(get1.headers.ETag);
  assert.match(get1.headers['Cache-Control'], /max-age=0/);
  assert.match(get1.headers['Cache-Control'], /s-maxage=15/);
  assert.match(get1.headers['Cache-Control'], /stale-while-revalidate=10/);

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
