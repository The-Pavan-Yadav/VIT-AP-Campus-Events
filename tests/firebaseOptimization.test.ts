import assert from 'node:assert/strict';
import test from 'node:test';
import { AUTHORIZED_SUPER_ADMIN_UID } from '../src/lib/authRoles.ts';
import {
  invalidatePublicBootstrapCache,
  resetPublicSyncTimerForTest,
  handleApiRequest,
} from '../server/superAdminServer.mjs';
import {
  cachedFetch,
  claimScheduledSyncWindow,
  claimSessionEventView,
  getFirestoreMetrics,
  invalidateCache,
  isQuotaOrUnavailableError,
  resetFirestoreMetrics,
  resetQuotaBackoff,
  resetTrackedViewsForTest,
} from '../src/lib/firestoreCache.ts';

test('cachedFetch deduplicates concurrent fetches and reuses TTL cache across reads (>90% reduction)', async () => {
  invalidateCache();
  resetQuotaBackoff();
  resetFirestoreMetrics();

  let actualFirestoreCalls = 0;
  const fetcher = async () => {
    actualFirestoreCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return [{ id: 'ev-1' }, { id: 'ev-2' }];
  };

  // Simulate 20 concurrent/subsequent page renders & reloads reading the same catalog
  const firstWave = await Promise.all(
    Array.from({ length: 10 }, () =>
      cachedFetch('events:public', 3 * 60_000, fetcher, { estimatedDocCount: 10 }),
    ),
  );
  const secondWave = await Promise.all(
    Array.from({ length: 10 }, () =>
      cachedFetch('events:public', 3 * 60_000, fetcher, { estimatedDocCount: 10 }),
    ),
  );

  assert.equal(actualFirestoreCalls, 1);
  assert.equal(firstWave[0].length, 2);
  assert.equal(secondWave[9].length, 2);

  const m = getFirestoreMetrics();
  const baselineReadsWithoutCache = 20 * 10; // 200 reads
  const optimizedReads = m.reads; // 10 reads (1 fetch of 10 docs)
  const reductionPct = ((baselineReadsWithoutCache - optimizedReads) / baselineReadsWithoutCache) * 100;
  assert.ok(reductionPct >= 90, `Expected >=90% read reduction, got ${reductionPct}%`);
});

test('cachedFetch falls back cleanly on resource-exhausted without failing cached callers', async () => {
  invalidateCache();
  resetQuotaBackoff();
  resetFirestoreMetrics();

  await cachedFetch('public_config:global', 1, async () => ({ maintenanceMode: false }), {
    estimatedDocCount: 1,
  });

  // Wait > 1ms so TTL expires, then simulate Firestore RESOURCE_EXHAUSTED
  await new Promise((r) => setTimeout(r, 5));
  let calls = 0;
  const staleFallback = await cachedFetch(
    'public_config:global',
    1,
    async () => {
      calls += 1;
      const err = new Error('8 RESOURCE_EXHAUSTED: Quota exceeded.');
      (err as Error & { code: string }).code = 'resource-exhausted';
      throw err;
    },
    { estimatedDocCount: 1 },
  );

  assert.equal(calls, 1);
  assert.deepEqual(staleFallback, { maintenanceMode: false });
  assert.equal(getFirestoreMetrics().quotaBackoffs, 1);

  // Subsequent call within backoff window returns stale cache without hitting Firestore
  const skippedRetry = await cachedFetch(
    'public_config:global',
    1,
    async () => {
      calls += 1;
      return { maintenanceMode: true };
    },
    { estimatedDocCount: 1 },
  );
  assert.equal(calls, 1);
  assert.deepEqual(skippedRetry, { maintenanceMode: false });
});

test('isQuotaOrUnavailableError identifies quota and transient Firestore outages', () => {
  assert.equal(isQuotaOrUnavailableError({ code: 'resource-exhausted' }), true);
  assert.equal(isQuotaOrUnavailableError({ code: 'unavailable' }), true);
  assert.equal(isQuotaOrUnavailableError(new Error('8 RESOURCE_EXHAUSTED: Quota exceeded.')), true);
  assert.equal(isQuotaOrUnavailableError({ code: 'permission-denied' }), false);
});

test('claimSessionEventView eliminates EventDetailsPage repeated-render view write loops', () => {
  resetTrackedViewsForTest();
  resetFirestoreMetrics();

  let writeCount = 0;
  for (let i = 0; i < 50; i += 1) {
    if (claimSessionEventView('event-123')) {
      writeCount += 1;
    }
  }
  assert.equal(writeCount, 1);
  const reductionPct = ((50 - writeCount) / 50) * 100;
  assert.ok(reductionPct >= 95);
});

test('claimScheduledSyncWindow debounces scheduled publish scans across route transitions', () => {
  resetTrackedViewsForTest();
  resetFirestoreMetrics();

  const t0 = 1_700_000_000_000;
  let scans = 0;
  for (let i = 0; i < 20; i += 1) {
    if (claimScheduledSyncWindow(5 * 60_000, t0 + i * 5_000)) {
      scans += 1;
    }
  }
  assert.equal(scans, 1);
  assert.equal(getFirestoreMetrics().syncSkipped, 19);

  // After 5 minutes cooldown expires, next scan is permitted once
  assert.equal(claimScheduledSyncWindow(5 * 60_000, t0 + 5 * 60_000 + 1), true);
});

function createInstrumentedFirestore() {
  const store = new Map<string, Record<string, unknown>>([
    ['events/ev-pub-1', { title: 'VITopia Hackathon', publishState: 'Published', views: 5, clicks: 1 }],
    ['events/ev-draft-1', { title: 'Internal Draft', publishState: 'Draft', views: 0, clicks: 0 }],
    ['clubs/club-1', { name: 'ACM VIT-AP', publishState: 'Published' }],
    ['categories/cat-1', { name: 'Hackathons', enabled: true }],
    ['public_config/global', { bannerEnabled: true, bannerText: 'Registrations Open', maintenanceMode: false }],
    ['public_config/featured', { featuredEventOrder: ['ev-pub-1'], featuredAutoplayIntervalSec: 5 }],
  ]);

  const counts = { reads: 0, writes: 0, deletes: 0, dailyWrites: 0 };

  const applyPatch = (prev: Record<string, unknown>, patch: Record<string, unknown>) => {
    const next = { ...prev };
    for (const [k, v] of Object.entries(patch)) {
      if (v && typeof v === 'object' && 'operand' in v && typeof (v as { operand?: unknown }).operand === 'number') {
        next[k] = (typeof next[k] === 'number' ? Number(next[k]) : 0) + Number((v as { operand: number }).operand);
      } else {
        next[k] = v;
      }
    }
    return next;
  };

  const makeDocRef = (col: string, id: string) => {
    const key = `${col}/${id}`;
    return {
      id,
      async get() {
        counts.reads += 1;
        const data = store.get(key);
        return { id, exists: Boolean(data), ref: makeDocRef(col, id), data: () => (data ? { ...data } : undefined) };
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        counts.writes += 1;
        if (col === 'platform_analytics_daily') counts.dailyWrites += 1;
        const prev = opts?.merge ? store.get(key) ?? {} : {};
        store.set(key, applyPatch(prev, data));
      },
      async update(data: Record<string, unknown>) {
        counts.writes += 1;
        if (col === 'platform_analytics_daily') counts.dailyWrites += 1;
        const prev = store.get(key) ?? {};
        store.set(key, applyPatch(prev, data));
      },
      async create(data: Record<string, unknown>) {
        if (store.has(key)) {
          const err = new Error('6 ALREADY_EXISTS');
          (err as Error & { code?: number }).code = 6;
          throw err;
        }
        counts.writes += 1;
        store.set(key, { ...data });
      },
      async delete() {
        counts.deletes += 1;
        store.delete(key);
      },
    };
  };

  const db = {
    _store: store,
    _counts: counts,
    collection(col: string) {
      const makeQuery = (filters: Array<{ field: string; val: unknown }> = [], maxDocs = 100) => ({
        where(field: string, _op: string, val: unknown) {
          return makeQuery([...filters, { field, val }], maxDocs);
        },
        orderBy() {
          return makeQuery(filters, maxDocs);
        },
        limit(n: number) {
          return makeQuery(filters, n);
        },
        doc(id?: string) {
          return makeDocRef(col, id ?? `auto-${store.size + 1}`);
        },
        async add(data: Record<string, unknown>) {
          const ref = makeDocRef(col, `auto-${store.size + 1}`);
          await ref.set(data);
          return ref;
        },
        async get() {
          const matched: Array<{ id: string; ref: ReturnType<typeof makeDocRef>; data: () => Record<string, unknown> }> = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(`${col}/`)) continue;
            const ok = filters.every((f) => v[f.field] === f.val);
            if (!ok) continue;
            const id = k.slice(col.length + 1);
            matched.push({ id, ref: makeDocRef(col, id), data: () => ({ ...v }) });
            if (matched.length >= maxDocs) break;
          }
          counts.reads += Math.max(1, matched.length);
          return { docs: matched, empty: matched.length === 0, size: matched.length };
        },
      });
      return makeQuery();
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) {
          ops.push(() => ref.set(data, opts));
        },
        update(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
          ops.push(() => ref.update(data));
        },
        delete(ref: ReturnType<typeof makeDocRef>) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const fn of ops) await fn();
        },
      };
    },
  };
  return db;
}

async function invokeServer(
  db: ReturnType<typeof createInstrumentedFirestore>,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown,
) {
  const rawBody = body === undefined ? '' : JSON.stringify(body);
  const req = new (await import('node:stream')).Readable({
    read() {
      if (rawBody) this.push(rawBody);
      this.push(null);
    },
  }) as unknown as import('node:http').IncomingMessage;
  req.method = method;
  req.url = path;
  req.headers = { 'user-agent': 'Mozilla/5.0 TestBrowser', ...headers };
  req.socket = { remoteAddress: '203.0.113.10' } as unknown as import('node:net').Socket;

  let statusCode = 200;
  let resHeaders: Record<string, string> = {};
  let responseBody = '';
  const res = {
    writeHead(status: number, hdrs: Record<string, string>) {
      statusCode = status;
      resHeaders = hdrs;
    },
    end(chunk?: string) {
      if (chunk) responseBody += chunk;
    },
  } as unknown as import('node:http').ServerResponse;

  const authStub = {
    async verifyIdToken(token: string) {
      if (token === 'student-token') {
        return { uid: 'stu-1', role: 'student', email: 'test@vitapstudent.ac.in', email_verified: true };
      }
      if (token === 'super-token') {
        return { uid: AUTHORIZED_SUPER_ADMIN_UID, role: 'super_admin', super_admin: true, email: 'owner@vitap.ac.in' };
      }
      return { uid: 'admin-uid-1', role: 'admin', admin: true, email: 'mod@vitap.ac.in' };
    },
  };
  db._store.set('admins/admin-uid-1', { id: 'ADM-001', status: 'Active', name: 'Moderator' });

  await handleApiRequest(req, res, {
    adminDb: db as unknown as import('firebase-admin/firestore').Firestore,
    adminAuth: authStub as unknown as import('firebase-admin/auth').Auth,
    messaging: { send: async () => 'msg-1', sendEachForMulticast: async () => ({ successCount: 0, failureCount: 0, responses: [] }) } as unknown as import('firebase-admin/messaging').Messaging,
    env: { ALLOWED_ORIGIN: 'https://vitap-campus-events.vercel.app' },
  });

  return {
    statusCode,
    headers: resHeaders,
    json: responseBody ? JSON.parse(responseBody) : null,
  };
}

test('Shared public bootstrap server cache & ETag coalesces 50 public loads into 1 Firestore batch (>95% read reduction)', async () => {
  invalidatePublicBootstrapCache();
  const db = createInstrumentedFirestore();

  // Cold concurrent wave of 25 public visitors
  const wave1 = await Promise.all(
    Array.from({ length: 25 }, () => invokeServer(db, 'GET', '/api/public/bootstrap')),
  );
  // Warm sequential wave of 25 public visitors
  const wave2 = await Promise.all(
    Array.from({ length: 25 }, () => invokeServer(db, 'GET', '/api/public/bootstrap')),
  );

  assert.equal(wave1[0].statusCode, 200);
  assert.match(wave1[0].headers['Cache-Control'] ?? '', /s-maxage=300/);
  assert.equal(wave1[0].headers['Vary'], undefined);
  assert.equal(wave1[0].headers['Access-Control-Allow-Origin'], '*');
  assert.ok(wave1[0].headers.ETag);
  assert.equal(wave1[0].json.events.length, 1);
  assert.equal(wave1[0].json.events[0].id, 'ev-pub-1');
  assert.equal(wave1[0].json.clubs.length, 1);

  const etag = wave1[0].headers.ETag;
  const notModified = await invokeServer(db, 'GET', '/api/public/bootstrap', {
    'if-none-match': etag,
  });
  assert.equal(notModified.statusCode, 304);

  // Without shared bootstrap caching: 50 visitors * 5 reads = 250 reads. With server cache: strictly 5 reads.
  assert.equal(db._counts.reads, 5);
  assert.equal(wave2[24].json.events[0].id, 'ev-pub-1');

  // Student cannot invalidate server cache; only verified Admin / Super Admin can
  const deniedInv = await invokeServer(
    db,
    'POST',
    '/api/admin/cache/invalidate',
    { authorization: 'Bearer student-token' },
    {},
  );
  assert.equal(deniedInv.statusCode, 403);

  // Verify admin cache invalidation forces fresh read on next bootstrap call
  db._store.set('events/ev-pub-2', { title: 'Cloud Workshop', publishState: 'Published', views: 0, clicks: 0 });
  const invRes = await invokeServer(
    db,
    'POST',
    '/api/admin/cache/invalidate',
    { authorization: 'Bearer valid-admin-token' },
    {},
  );
  assert.equal(invRes.statusCode, 200);

  const refreshed = await invokeServer(db, 'GET', '/api/public/bootstrap');
  assert.equal(refreshed.statusCode, 200);
  assert.equal(refreshed.json.events.length, 2);
});

test('Public event tracking & analytics collector skip redundant reads and platform_analytics_daily writes', async () => {
  invalidatePublicBootstrapCache();
  const db = createInstrumentedFirestore();

  // Warm bootstrap cache so publishedEventExistsCache knows ev-pub-1 exists
  await invokeServer(db, 'GET', '/api/public/bootstrap');
  const readsAfterBootstrap = db._counts.reads;
  db._counts.writes = 0;

  // Track 1 event view + 1 registration click -> 0 Firestore reads (cached existence) and strictly 1 write each
  const viewRes = await invokeServer(
    db,
    'POST',
    '/api/public/events/ev-pub-1/track',
    {},
    { type: 'view', idempotencyKey: 'sess-view-1' },
  );
  const clickRes = await invokeServer(
    db,
    'POST',
    '/api/public/events/ev-pub-1/track',
    {},
    { type: 'click', idempotencyKey: 'sess-click-1' },
  );
  assert.equal(viewRes.statusCode, 200);
  assert.equal(clickRes.statusCode, 200);
  assert.equal(db._counts.reads, readsAfterBootstrap, 'Track should perform 0 Firestore reads when bootstrap cache is warm');
  assert.equal(db._counts.writes, 2, 'Should write only to events/{id}, never platform_analytics_daily');
  assert.equal(db._counts.dailyWrites, 0);

  // Page-view collector should also avoid writing unused platform_analytics_daily documents
  const collectRes = await invokeServer(
    db,
    'POST',
    '/api/public/analytics/collect',
    {},
    {
      visitorId: 'visitor-opt-1',
      pageViews: [{ path: '/events/ev-pub-1', key: 'pv-opt-1', ts: Date.now() }],
    },
  );
  assert.equal(collectRes.statusCode, 200);
  assert.equal(db._counts.dailyWrites, 0);
});

test('POST /api/public/sync-scheduled uses cross-instance lease and single Published query per cycle', async () => {
  resetPublicSyncTimerForTest();
  const db = createInstrumentedFirestore();
  // Seed 20 published events to measure collection scan savings clearly
  for (let i = 2; i <= 20; i += 1) {
    db._store.set(`events/ev-pub-${i}`, {
      title: `Campus Event ${i}`,
      publishState: 'Published',
      isoDate: '2028-12-31',
      endIsoDate: '2028-12-31',
      views: 0,
      clicks: 0,
    });
  }
  db._counts.reads = 0;
  db._counts.writes = 0;

  // Cold serverless instance #1 runs full cycle ONCE (shares 1 Published query instead of 2)
  const firstRun = await invokeServer(db, 'POST', '/api/public/sync-scheduled');
  assert.equal(firstRun.statusCode, 200);
  assert.equal(firstRun.json.skipped, undefined);
  const readsOnInitialCycle = db._counts.reads;
  // Without optimization: Scheduled(1) + SchedNotif(1) + Settings(2) + ClosingSoon(20) + Cleanup(20) = ~44+ reads.
  // With shared snapshot + prefetchedSettings: Scheduled(1) + Settings(1) + SchedNotif(1) + PublishedShared(20) + lease = ~25 reads.
  assert.ok(readsOnInitialCycle < 30, `Expected <30 reads on initial cycle, got ${readsOnInitialCycle}`);

  // Warm hits on instance #1 cost strictly 0 Firestore reads
  const warmHit = await invokeServer(db, 'POST', '/api/public/sync-scheduled');
  assert.equal(warmHit.statusCode, 200);
  assert.equal(warmHit.json.skipped, true);
  assert.equal(db._counts.reads, readsOnInitialCycle);

  // Cold serverless instances #2..#10 hit distributed lease (1 single-doc read each, 0 writes, 0 collection scans)
  for (let inst = 2; inst <= 10; inst += 1) {
    resetPublicSyncTimerForTest();
    const res = await invokeServer(db, 'POST', '/api/public/sync-scheduled');
    assert.equal(res.statusCode, 200);
    assert.equal(res.json.skipped, true);
    assert.equal(res.json.leaseActive, true);
  }
  assert.equal(
    db._counts.reads - readsOnInitialCycle,
    9,
    '9 cold instances should perform exactly 1 lease doc read each (9 total)',
  );
  assert.equal(db._counts.writes, 1, 'Only initial lease acquisition should write');
});

test('POST /api/student/devices/register skips Firestore writes when token metadata is unchanged', async () => {
  const db = createInstrumentedFirestore();
  db._store.set('students/stu-1', { id: 'stu-1', status: 'Active', regNo: '23BCE0001' });
  db._counts.reads = 0;
  db._counts.writes = 0;

  const payload = {
    fcmToken: 'fcm_token_example_abcdef_1234567890_abcdef',
    platform: 'android',
    deviceId: 'pixel-8-pro',
    osVersion: '15',
    subscribedTopics: ['all_students', 'closing_soon'],
  };

  // Initial registration writes once
  const first = await invokeServer(
    db,
    'POST',
    '/api/student/devices/register',
    { authorization: 'Bearer student-token' },
    payload,
  );
  assert.equal(first.statusCode, 200);
  assert.equal(db._counts.writes, 1);

  // 10 subsequent Android app opens with identical token metadata perform 0 additional writes
  for (let i = 0; i < 10; i += 1) {
    const repeat = await invokeServer(
      db,
      'POST',
      '/api/student/devices/register',
      { authorization: 'Bearer student-token' },
      { ...payload, subscribedTopics: ['closing_soon', 'all_students'] },
    );
    assert.equal(repeat.statusCode, 200);
    assert.equal(repeat.json.unchanged, true);
  }
  assert.equal(db._counts.writes, 1, 'Unchanged device registrations must not rewrite Firestore');
});

test('Public sync maintenance cooldown skips 200-doc Published scans when recently cleaned while cron runs unconditionally', async () => {
  resetPublicSyncTimerForTest();
  const db = createInstrumentedFirestore();
  for (let i = 2; i <= 25; i += 1) {
    db._store.set(`events/ev-pub-${i}`, {
      title: `Campus Event ${i}`,
      publishState: 'Published',
      isoDate: '2028-12-31',
      endIsoDate: '2028-12-31',
      views: 0,
      clicks: 0,
    });
  }
  // Lease expired for 15m scheduled-publish window, but maintenance ran 20 min ago (<2h cooldown)
  const now = Date.now();
  db._store.set('fcm_dispatch_locks/public_scheduled_sync_lease', {
    lastRunAtMs: now - 20 * 60_000,
    nextAllowedMs: now - 5 * 60_000,
    lastMaintenanceAtMs: now - 20 * 60_000,
  });
  db._counts.reads = 0;
  db._counts.writes = 0;

  const publicSyncRes = await invokeServer(db, 'POST', '/api/public/sync-scheduled');
  assert.equal(publicSyncRes.statusCode, 200);
  assert.equal(publicSyncRes.json.skipped, undefined);
  // Strictly reads lease + empty Scheduled events + empty Scheduled notifications (NO 25-event Published scan!)
  assert.ok(db._counts.reads <= 5, `Expected <=5 reads without maintenance scan, got ${db._counts.reads}`);

  // Cron endpoint (Admin/CRON_SECRET) still executes full maintenance when explicitly invoked
  const readsBeforeCron = db._counts.reads;
  const cronRes = await invokeServer(
    db,
    'POST',
    '/api/cron/publish-scheduled',
    { authorization: 'Bearer valid-admin-token' },
    {},
  );
  assert.equal(cronRes.statusCode, 200);
  assert.ok(db._counts.reads - readsBeforeCron >= 25, 'Cron cycle executes full Published maintenance pass');
});

test('Admin actor, announcements, notifications overview, and settings cache reduce repeated Firestore reads & double writes', async () => {
  invalidatePublicBootstrapCache();
  const db = createInstrumentedFirestore();
  db._store.set('students/stu-1', { id: 'stu-1', status: 'Active', regNo: '23BCE0001' });
  db._store.set('announcements/ann-1', { text: 'Initial banner', status: 'Published', createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-10T10:00:00Z' });
  db._store.set('notification_logs/log-1', { title: 'Test Push', sentAt: '2026-12-11T09:00:00Z', status: 'Sent' });
  db._store.set('scheduled_notifications/sch-1', { title: 'Queued Push', scheduledAtIso: '2028-01-01T10:00:00Z', status: 'Scheduled' });
  db._store.set('notification_settings/global', { notificationsEnabled: true, allowAdminSending: true, adminSendPermissionOverrides: { 'admin-uid-1': true } });
  db._counts.reads = 0;
  db._counts.writes = 0;

  // 0. Regular admin is strictly rejected (403) on restricted endpoints
  for (const [m, p, b] of [
    ['GET', '/api/admin/notifications/overview', undefined],
    ['GET', '/api/admin/announcements', undefined],
    ['POST', '/api/admin/announcements', { text: 'Blocked' }],
    ['PATCH', '/api/admin/students/stu-1/status', { status: 'Suspended' }],
  ] as const) {
    const denied = await invokeServer(db, m, p, { authorization: 'Bearer valid-admin-token' }, b);
    assert.equal(denied.statusCode, 403, `Regular admin must receive 403 on ${m} ${p}`);
  }

  db._counts.reads = 0;
  db._counts.writes = 0;

  // 1. Call GET /api/admin/notifications/overview + GET /api/admin/announcements 5 times each as Super Admin
  for (let i = 0; i < 5; i += 1) {
    const ov = await invokeServer(db, 'GET', '/api/admin/notifications/overview', { authorization: 'Bearer super-token' });
    assert.equal(ov.statusCode, 200);
    assert.equal(ov.json.stats.totalSent, 1);
    assert.equal(ov.json.canSend, true);

    const ann = await invokeServer(db, 'GET', '/api/admin/announcements', { authorization: 'Bearer super-token' });
    assert.equal(ann.statusCode, 200);
    assert.equal(ann.json.announcements.length, 1);
  }
  // Baseline uncached across 10 Super Admin requests: 5*4 overview reads + 5 announcements reads = 25 reads.
  // Cached: 4 overview reads + 1 announcements read = 5 reads (<=7).
  assert.ok(db._counts.reads <= 7, `Expected <=7 Firestore reads across 10 requests, got ${db._counts.reads}`);

  // 2. Same-status student patch performs 0 writes (Super Admin only)
  const writesBefore = db._counts.writes;
  const noopRes = await invokeServer(
    db,
    'PATCH',
    '/api/admin/students/stu-1/status',
    { authorization: 'Bearer super-token' },
    { status: 'Active' },
  );
  assert.equal(noopRes.statusCode, 200);
  assert.equal(noopRes.json.unchanged, true);
  assert.equal(db._counts.writes, writesBefore);

  // 3. Super Admin settings/announcements POST invalidates both announcements cache & public bootstrap cache immediately
  const b1 = await invokeServer(db, 'GET', '/api/public/bootstrap');
  assert.equal(b1.json.globalConfig.maintenanceMode, false);

  const createAnn = await invokeServer(
    db,
    'POST',
    '/api/admin/announcements',
    { authorization: 'Bearer super-token' },
    { text: 'Exam Hall Tickets Live', publishNow: true, sendNotification: false },
  );
  assert.equal(createAnn.statusCode, 201);

  const annAfter = await invokeServer(db, 'GET', '/api/admin/announcements', { authorization: 'Bearer super-token' });
  assert.equal(annAfter.json.announcements.length, 2, 'Announcements cache invalidated after POST');

  const b2 = await invokeServer(db, 'GET', '/api/public/bootstrap');
  assert.equal(b2.json.globalConfig.bannerText, 'Exam Hall Tickets Live', 'Public bootstrap cache invalidated after announcement POST');
});

test('Split public sub-caches isolate /api/public/clubs and /api/public/events?month without reading 82 clubs unnecessarily', async () => {
  invalidatePublicBootstrapCache();
  const db = createInstrumentedFirestore();
  for (let i = 1; i <= 82; i += 1) {
    db._store.set(`clubs/club-${i}`, {
      name: `Club ${i}`,
      publishState: 'Published',
      recruitmentStatus: 'Not Announced',
    });
  }
  for (let i = 1; i <= 16; i += 1) {
    db._store.set(`events/ev-${i}`, {
      title: `Event ${i}`,
      publishState: 'Published',
      lifecycleStatus: i <= 3 ? 'Completed' : 'Upcoming',
      isoDate: `2026-12-${String(12 + (i % 15)).padStart(2, '0')}`,
    });
  }
  db._store.set('events/ev-pub-1', {
    title: 'Featured Fest',
    publishState: 'Published',
    lifecycleStatus: 'Upcoming',
    isoDate: '2026-12-15',
  });
  db._counts.reads = 0;
  db._counts.writes = 0;

  const origInfo = console.info;
  const diagLogs: Array<Record<string, unknown>> = [];
  console.info = (...args: unknown[]) => {
    if (args[0] === '[firestore-diag]' && typeof args[1] === 'string') {
      diagLogs.push(JSON.parse(args[1]) as Record<string, unknown>);
    }
  };

  try {
    // 1. Cold /api/public/clubs reads strictly the 82 published clubs (0 events/categories/config)
    const clubsRes = await invokeServer(db, 'GET', '/api/public/clubs');
    assert.equal(clubsRes.statusCode, 200);
    assert.equal(clubsRes.json.clubs.length, 82);
    assert.match(clubsRes.headers['Cache-Control'] ?? '', /s-maxage=900/);
    assert.equal(db._counts.reads, 82, 'Cold /api/public/clubs should read only 82 club docs');

    // 2. Subsequent /api/public/bootstrap reuses warm clubs sub-cache with 0 additional club reads
    const readsBeforeBootstrap = db._counts.reads;
    const bootRes = await invokeServer(db, 'GET', '/api/public/bootstrap');
    assert.equal(bootRes.statusCode, 200);
    assert.equal(bootRes.json.clubs.length, 82);
    assert.equal(bootRes.json.events.length, 17);
    const bootstrapExtraReads = db._counts.reads - readsBeforeBootstrap;
    assert.equal(bootstrapExtraReads, 20, 'Bootstrap should reuse warm 82 clubs (17 events + 1 featured + 1 cat + 1 global = 20 reads)');

    // 3. Invalidate and hit /api/public/events?month=2026-12 cold -> skips ALL 82 clubs & global/categories
    invalidatePublicBootstrapCache();
    db._counts.reads = 0;
    const monthRes = await invokeServer(db, 'GET', '/api/public/events?month=2026-12');
    assert.equal(monthRes.statusCode, 200);
    assert.equal(monthRes.json.month, '2026-12');
    assert.equal(monthRes.json.events.length, 17);
    assert.equal(db._counts.reads, 18, 'Cold month query must read only 17 events + 1 featured config (0 clubs)');

    // Warm repeat & ETag 304 -> 0 reads
    const monthWarm = await invokeServer(db, 'GET', '/api/public/events?month=2026-12');
    assert.equal(monthWarm.statusCode, 200);
    const month304 = await invokeServer(db, 'GET', '/api/public/events?month=2026-12', {
      'if-none-match': String(monthRes.headers.ETag || ''),
    });
    assert.equal(month304.statusCode, 304);
    assert.equal(db._counts.reads, 18);

    // 4. Verify non-PII structured diagnostics
    assert.ok(diagLogs.length >= 4);
    for (const entry of diagLogs) {
      assert.deepEqual(
        Object.keys(entry).sort(),
        ['cacheStatus', 'collection', 'docsReturned', 'endpoint', 'estReads', 'estWrites', 'querySource'],
      );
    }
  } finally {
    console.info = origInfo;
  }
});

test('Measured read/write budgets across all 8 production user workflows', async () => {
  invalidatePublicBootstrapCache();
  const db = createInstrumentedFirestore();
  for (let i = 1; i <= 82; i += 1) {
    db._store.set(`clubs/club-${i}`, { name: `Club ${i}`, publishState: 'Published' });
  }
  for (let i = 1; i <= 16; i += 1) {
    db._store.set(`events/ev-${i}`, {
      title: `Event ${i}`,
      publishState: 'Published',
      lifecycleStatus: i <= 2 ? 'Completed' : 'Upcoming',
      isoDate: `2026-12-${String(10 + (i % 15)).padStart(2, '0')}`,
    });
  }
  for (let i = 1; i <= 25; i += 1) {
    db._store.set(`admin_logs/log-${i}`, {
      timestamp: `2026-12-${String(25 - Math.floor(i / 2)).padStart(2, '0')}T10:${String(i).padStart(2, '0')}:00Z`,
      adminId: 'ADMIN-1',
      event: `Action ${i}`,
    });
  }

  // Workflow 1 & 2 & 3: Homepage + Browsing Clubs/Events + Search/Filter
  db._counts.reads = 0;
  db._counts.writes = 0;
  const home = await invokeServer(db, 'GET', '/api/public/bootstrap');
  assert.equal(home.statusCode, 200);
  const w1ColdReads = db._counts.reads; // 17 events + 82 clubs + 1 cat + 2 config = 102 reads cold
  const homeWarm = await invokeServer(db, 'GET', '/api/public/bootstrap');
  const clubsWarm = await invokeServer(db, 'GET', '/api/public/clubs');
  const eventsWarm = await invokeServer(db, 'GET', '/api/public/events');
  assert.equal(homeWarm.statusCode, 200);
  assert.equal(clubsWarm.json.clubs.length, 82);
  assert.equal(eventsWarm.json.events.length, 17);
  assert.equal(db._counts.reads - w1ColdReads, 0, 'Warm browsing across home/clubs/events consumes 0 reads');

  // Workflow 4: Calendar navigation across Dec/Nov/Jan hits warm events sub-cache -> 0 extra reads
  const calDec = await invokeServer(db, 'GET', '/api/public/events?month=2026-12');
  const calNov = await invokeServer(db, 'GET', '/api/public/events?month=2026-11');
  assert.equal(calDec.json.events.length, 16);
  assert.equal(calNov.json.events.length, 0);
  assert.equal(db._counts.reads - w1ColdReads, 0, 'Calendar navigation across months consumes 0 reads when warm');

  // Workflow 6: Admin / Super Admin freshness check reads strictly 1 latest audit log
  const rBeforeFresh = db._counts.reads;
  const freshRes = await invokeServer(db, 'GET', '/api/admin/freshness', {
    authorization: 'Bearer super-token',
  });
  assert.equal(freshRes.statusCode, 200);
  assert.equal(db._counts.reads - rBeforeFresh, 1, 'Freshness endpoint reads strictly 1 doc');

  // Workflow 7: Super Admin Audit Logs first page reads <= 21 docs (never 300+)
  const rBeforeLogs = db._counts.reads;
  const logsPage1 = await invokeServer(db, 'GET', '/api/super-admin/audit-logs?limit=20', {
    authorization: 'Bearer super-token',
  });
  assert.equal(logsPage1.statusCode, 200);
  assert.equal(logsPage1.json.logs.length, 20);
  assert.equal(logsPage1.json.hasMore, true);
  assert.ok(db._counts.reads - rBeforeLogs <= 23, `Audit log page 1 must read <=21 logs (+admin lookup if needed), got ${db._counts.reads - rBeforeLogs}`);

  // Workflow 5 & 8: Idle session / cooldown sync check & auth listener non-cascade guards
  await invokeServer(db, 'POST', '/api/public/sync-scheduled');
  const readsBeforeCooldownSync = db._counts.reads;
  const writesBeforeCooldownSync = db._counts.writes;
  const cooldownSync = await invokeServer(db, 'POST', '/api/public/sync-scheduled');
  assert.equal(cooldownSync.statusCode, 200);
  assert.equal(cooldownSync.json.skipped, true);
  assert.equal(db._counts.reads, readsBeforeCooldownSync);
  assert.equal(db._counts.writes, writesBeforeCooldownSync);
});
