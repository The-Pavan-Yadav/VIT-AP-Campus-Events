import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cachedFetch,
  invalidateCache,
  setCacheEntry,
} from '../src/lib/firestoreCache.ts';
import {
  createPublicPageViewTracker,
  detectCorruptedHistoricalViews,
  isEligiblePublicAnalyticsVisit,
} from '../src/lib/analyticsTracker.ts';
import {
  createAnalyticsCollectorState,
  detectInflatedEventViews,
  isAutomatedTrafficUserAgent,
  isPublicTrafficPathServer,
  sanitizePageViewBatch,
} from '../server/analyticsService.mjs';
import { handleApiRequest } from '../server/superAdminServer.mjs';

function createInMemoryFirestore(seedEvents: Array<{ id: string; views: number; clicks: number; publishState: string }> = []) {
  const store = new Map<string, Record<string, unknown>>();
  for (const ev of seedEvents) {
    store.set(`events/${ev.id}`, { ...ev });
  }

  const applyFieldValue = (prev: Record<string, unknown>, patch: Record<string, unknown>) => {
    const next = { ...prev };
    for (const [k, v] of Object.entries(patch)) {
      if (v && typeof v === 'object' && 'operand' in v && typeof (v as { operand?: unknown }).operand === 'number') {
        const cur = typeof next[k] === 'number' ? (next[k] as number) : 0;
        next[k] = cur + Number((v as { operand: number }).operand);
      } else if (v && typeof v === 'object' && v.constructor?.name === 'NumericIncrementTransform') {
        // Fallback if real FieldValue.increment is serialized differently
        const cur = typeof next[k] === 'number' ? (next[k] as number) : 0;
        next[k] = cur + Number((v as { operand?: number }).operand ?? 1);
      } else {
        next[k] = v;
      }
    }
    return next;
  };

  const applyWrite = (key: string, data: Record<string, unknown>, merge: boolean) => {
    const prev = merge ? store.get(key) ?? {} : {};
    store.set(key, applyFieldValue(prev, data));
  };

  const makeDocRef = (col: string, id: string) => {
    const key = `${col}/${id}`;
    return {
      id,
      refKey: key,
      async get() {
        const data = store.get(key);
        return {
          id,
          exists: Boolean(data),
          ref: makeDocRef(col, id),
          data: () => (data ? { ...data } : undefined),
        };
      },
      async create(data: Record<string, unknown>) {
        if (store.has(key)) {
          const err = new Error('6 ALREADY_EXISTS');
          (err as Error & { code?: number }).code = 6;
          throw err;
        }
        store.set(key, { ...data });
      },
    };
  };

  const db = {
    _store: store,
    collection(col: string) {
      const makeQuery = (filters: Array<{ field: string; op: string; val: unknown }> = [], sortDir: 'asc' | 'desc' | null = null, sortField = '') => ({
        where(field: string, op: string, val: unknown) {
          return makeQuery([...filters, { field, op, val }], sortDir, sortField);
        },
        orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
          return makeQuery(filters, dir, field);
        },
        limit(max = 100) {
          return {
            async get() {
              const list: Array<{ id: string; ref: ReturnType<typeof makeDocRef>; raw: Record<string, unknown> }> = [];
              for (const [k, v] of store.entries()) {
                if (!k.startsWith(`${col}/`)) continue;
                const id = k.slice(col.length + 1);
                let ok = true;
                for (const f of filters) {
                  if (f.op === '<' && !(String(v[f.field] ?? '') < String(f.val))) ok = false;
                  if (f.op === '==' && v[f.field] !== f.val) ok = false;
                }
                if (ok) list.push({ id, ref: makeDocRef(col, id), raw: { ...v } });
              }
              if (sortField) {
                list.sort((a, b) => {
                  const av = String(a.raw[sortField] ?? '');
                  const bv = String(b.raw[sortField] ?? '');
                  return sortDir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
                });
              }
              const sliced = list.slice(0, max);
              const docs = sliced.map((entry) => ({
                id: entry.id,
                ref: entry.ref,
                data: () => ({ ...entry.raw }),
              }));
              return { docs, empty: docs.length === 0 };
            },
          };
        },
      });

      return {
        doc(id: string) {
          return makeDocRef(col, id);
        },
        async add(data: Record<string, unknown>) {
          const id = `auto_${store.size + 1}`;
          store.set(`${col}/${id}`, { ...data });
          return makeDocRef(col, id);
        },
        orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
          return makeQuery([], dir, field);
        },
        where(field: string, op: string, val: unknown) {
          return makeQuery([{ field, op, val }]);
        },
        limit(max = 100) {
          return makeQuery().limit(max);
        },
      };
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        set(ref: { refKey: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) {
          ops.push(() => applyWrite(ref.refKey, data, Boolean(opts?.merge)));
        },
        update(ref: { refKey: string }, data: Record<string, unknown>) {
          ops.push(() => {
            if (!store.has(ref.refKey)) throw new Error('NOT_FOUND');
            applyWrite(ref.refKey, data, true);
          });
        },
        delete(ref: { refKey: string }) {
          ops.push(() => {
            store.delete(ref.refKey);
          });
        },
        async commit() {
          for (const op of ops) op();
        },
      };
    },
  };

  return db;
}

function createMockReqRes({
  method,
  url,
  body,
  headers = {},
  ip = '203.0.113.10',
}: {
  method: string;
  url: string;
  body?: unknown;
  headers?: Record<string, string>;
  ip?: string;
}) {
  let status = 200;
  let jsonBody: unknown = null;
  const req = {
    method,
    url,
    body,
    headers: {
      host: 'vitap-campus-events.vercel.app',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36',
      ...headers,
    },
    socket: { remoteAddress: ip },
  };
  const res = {
    setHeader() {},
    writeHead(code: number) {
      status = code;
    },
    end(raw?: string) {
      jsonBody = raw ? JSON.parse(raw) : null;
    },
  };
  return {
    req,
    res,
    result: () => ({ status, body: jsonBody as Record<string, unknown> }),
  };
}

test('Opening a public page 10 distinct times records strictly 10 page views, while StrictMode double-mounts deduplicate', async () => {
  const flushed: Array<{ visitorId: string; paths: string[]; viewIds: string[] }> = [];
  const tracker = createPublicPageViewTracker((visitorId, batch) => {
    flushed.push({
      visitorId,
      paths: batch.map((b) => b.path),
      viewIds: batch.map((b) => b.viewId),
    });
  });

  // StrictMode mounts the identical route key twice immediately
  const firstMount = tracker.recordRouteVisit({
    pathname: '/',
    locationKey: 'k_strict',
    visitorId: 'visitor_abc12345',
    nowMs: 1000,
    eligible: true,
  });
  const secondStrictMount = tracker.recordRouteVisit({
    pathname: '/',
    locationKey: 'k_strict',
    visitorId: 'visitor_abc12345',
    nowMs: 1005,
    eligible: true,
  });

  assert.equal(firstMount, true);
  assert.equal(secondStrictMount, false);

  // Remaining 9 genuine page visits across separate page loads / navigations
  for (let i = 2; i <= 10; i++) {
    const ok = tracker.recordRouteVisit({
      pathname: '/',
      locationKey: `visit_${i}`,
      visitorId: 'visitor_abc12345',
      nowMs: 1000 + i * 2000,
      eligible: true,
    });
    assert.equal(ok, true);
  }

  const flushedCount = await tracker.flush('visitor_abc12345');
  assert.equal(flushedCount, 10);
  assert.equal(flushed[0].paths.length, 10);
});

test('Excludes Admin CMS, Super Admin, Student auth/profile, dev hosts, privileged sessions, and bots from analytics', () => {
  const blockedCases = [
    { pathname: '/admin', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: false },
    { pathname: '/admin/analytics', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: false },
    { pathname: '/super-admin', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: false },
    { pathname: '/student/login', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: false },
    { pathname: '/student/profile', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: false },
    { pathname: '/', hostname: 'localhost', isDev: true, isPrivilegedSession: false },
    { pathname: '/', hostname: '127.0.0.1', isDev: false, isPrivilegedSession: false },
    { pathname: '/', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: true },
    { pathname: '/', hostname: 'vitap-campus-events.vercel.app', isDev: false, isPrivilegedSession: false, isAutomated: true },
  ];

  for (const ctx of blockedCases) {
    assert.equal(isEligiblePublicAnalyticsVisit(ctx), false, `Expected excluded: ${JSON.stringify(ctx)}`);
  }

  assert.equal(
    isEligiblePublicAnalyticsVisit({
      pathname: '/events/ev-hack-2026',
      hostname: 'vitap-campus-events.vercel.app',
      isDev: false,
      isPrivilegedSession: false,
    }),
    true,
  );

  assert.equal(isPublicTrafficPathServer('/admin/events'), false);
  assert.equal(isPublicTrafficPathServer('/super-admin/analytics'), false);
  assert.equal(isPublicTrafficPathServer('/events/vitap-hackathon'), true);
  assert.equal(isAutomatedTrafficUserAgent('UptimeRobot/2.0'), true);
  assert.equal(isAutomatedTrafficUserAgent('curl/8.4.0'), true);
  assert.equal(isAutomatedTrafficUserAgent('Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'), false);
  assert.equal(
    sanitizePageViewBatch([
      { path: '/', viewId: 'v1' },
      { path: '/admin', viewId: 'v2' },
    ]).length,
    1,
  );
});

test('Detects corrupted historical inflation cleanly without flagging realistic ratios', () => {
  assert.equal(detectCorruptedHistoricalViews(7444, 0), true);
  assert.equal(detectInflatedEventViews(7444, 0), true);
  assert.equal(detectCorruptedHistoricalViews(120, 8), false);
  assert.equal(detectInflatedEventViews(120, 8), false);
});

test('Backend analytics collector records 10 real visits accurately, deduplicates replays, blocks bots, rate-limits bursts, and protects reset strictly for Super Admin', async () => {
  const adminDb = createInMemoryFirestore([
    { id: 'ev_1', views: 7444, clicks: 0, publishState: 'Published' },
  ]);
  const analyticsState = createAnalyticsCollectorState();

  const adminAuth = {
    async verifyIdToken(token: string) {
      if (token === 'super-token') {
        return { uid: 'UIrYD9I1iVdDxjgzsP04vUi8i1M2', role: 'super_admin', super_admin: true };
      }
      if (token === 'admin-token') {
        return { uid: 'normal-admin-uid', role: 'admin', admin: true };
      }
      throw new Error('invalid');
    },
  };

  // 1. 10 legitimate public page visits from one visitor session
  const pageViews = Array.from({ length: 10 }, (_, idx) => ({
    path: idx % 2 === 0 ? '/' : '/events/ev_1',
    viewId: `pv_legit_${idx + 1}`,
  }));

  const collect1 = createMockReqRes({
    method: 'POST',
    url: '/api/public/analytics/collect',
    body: { visitorId: 'visitor_session_1234', pageViews },
  });
  await handleApiRequest(collect1.req, collect1.res, { adminDb, adminAuth, analyticsState });
  assert.equal(collect1.result().status, 200);
  assert.equal(collect1.result().body.recorded, 10);
  assert.equal(collect1.result().body.uniqueVisitorRecorded, true);

  const summaryAfter10 = adminDb._store.get('platform_analytics/summary');
  assert.equal(summaryAfter10?.totalPageViews, 10);
  assert.equal(summaryAfter10?.uniqueVisitors, 1);

  // 2. Replaying identical batch must be idempotent (0 extra views)
  const replay = createMockReqRes({
    method: 'POST',
    url: '/api/public/analytics/collect',
    body: { visitorId: 'visitor_session_1234', pageViews },
  });
  await handleApiRequest(replay.req, replay.res, { adminDb, adminAuth, analyticsState });
  assert.equal(replay.result().status, 200);
  assert.equal(replay.result().body.duplicate, true);
  assert.equal(adminDb._store.get('platform_analytics/summary')?.totalPageViews, 10);

  // 3. Automated health-check bot must be ignored without writing
  const botReq = createMockReqRes({
    method: 'POST',
    url: '/api/public/analytics/collect',
    headers: { 'user-agent': 'vercel-cron/1.0' },
    body: { visitorId: 'bot_12345678', pageViews: [{ path: '/', viewId: 'bot_pv_1' }] },
  });
  await handleApiRequest(botReq.req, botReq.res, { adminDb, adminAuth, analyticsState });
  assert.equal(botReq.result().status, 200);
  assert.equal(botReq.result().body.ignored, true);
  assert.equal(adminDb._store.get('platform_analytics/summary')?.totalPageViews, 10);

  // 4. Rate limit bursts from single IP after 30 requests/min
  for (let i = 0; i < 28; i++) {
    const r = createMockReqRes({
      method: 'POST',
      url: '/api/public/analytics/collect',
      ip: '203.0.113.10',
      body: { visitorId: 'visitor_session_1234', pageViews: [{ path: '/', viewId: `burst_${i}` }] },
    });
    await handleApiRequest(r.req, r.res, { adminDb, adminAuth, analyticsState });
    assert.equal(r.result().status, 200);
  }
  const rateLimited = createMockReqRes({
    method: 'POST',
    url: '/api/public/analytics/collect',
    ip: '203.0.113.10',
    body: { visitorId: 'visitor_session_1234', pageViews: [{ path: '/', viewId: 'burst_overflow' }] },
  });
  await handleApiRequest(rateLimited.req, rateLimited.res, { adminDb, adminAuth, analyticsState });
  assert.equal(rateLimited.result().status, 429);

  // 5. Event view idempotency deduplicates double fires
  const evTrack1 = createMockReqRes({
    method: 'POST',
    url: '/api/public/events/ev_1/track',
    ip: '203.0.113.55',
    body: { type: 'view', idempotencyKey: 'view_ev_1_sess1' },
  });
  await handleApiRequest(evTrack1.req, evTrack1.res, { adminDb, adminAuth, analyticsState });
  assert.equal(evTrack1.result().status, 200);
  assert.equal(adminDb._store.get('events/ev_1')?.views, 7445);

  const evTrackDup = createMockReqRes({
    method: 'POST',
    url: '/api/public/events/ev_1/track',
    ip: '203.0.113.55',
    body: { type: 'view', idempotencyKey: 'view_ev_1_sess1' },
  });
  await handleApiRequest(evTrackDup.req, evTrackDup.res, { adminDb, adminAuth, analyticsState });
  assert.equal(evTrackDup.result().body.duplicate, true);
  assert.equal(adminDb._store.get('events/ev_1')?.views, 7445);

  // 6. Normal Admin MUST NOT be able to reset analytics (403 Forbidden)
  const adminResetAttempt = createMockReqRes({
    method: 'POST',
    url: '/api/super-admin/analytics/reset',
    headers: { authorization: 'Bearer admin-token' },
    body: { resetEventCounters: true },
  });
  await handleApiRequest(adminResetAttempt.req, adminResetAttempt.res, {
    adminDb,
    adminAuth,
    analyticsState,
  });
  assert.equal(adminResetAttempt.result().status, 403);

  // 7. Seed users, admins, and prior audit logs to prove Reset NEVER deletes events, users, or audit logs
  adminDb._store.set('students/stu_1', { id: 'stu_1', name: 'Aarav', regNo: '23BCE0001' });
  adminDb._store.set('admins/adm_1', { id: 'ADM-1001', name: 'Moderator' });
  adminDb._store.set('admin_logs/prior_1', {
    timestamp: '2026-12-09T09:00:00.000Z',
    adminId: 'SUPER-ADMIN',
    event: 'Existing historical audit record',
    targetIp: '127.0.0.1',
  });

  // Track a click before reset to verify registrationClicks also tracks cleanly
  const clickTrack = createMockReqRes({
    method: 'POST',
    url: '/api/public/events/ev_1/track',
    ip: '203.0.113.56',
    body: { type: 'click', idempotencyKey: 'click_ev_1_sess1' },
  });
  await handleApiRequest(clickTrack.req, clickTrack.res, { adminDb, adminAuth, analyticsState });
  assert.equal(clickTrack.result().status, 200);
  assert.equal(adminDb._store.get('events/ev_1')?.clicks, 1);

  // Authorized Super Admin CAN reset analytics cleanly without deleting events, users, or audit logs
  const superReset = createMockReqRes({
    method: 'POST',
    url: '/api/super-admin/analytics/reset',
    headers: { authorization: 'Bearer super-token' },
    body: { resetEventCounters: true },
  });
  await handleApiRequest(superReset.req, superReset.res, {
    adminDb,
    adminAuth,
    analyticsState,
  });
  assert.equal(superReset.result().status, 200);
  assert.equal(superReset.result().body.resetEventsCount, 1);
  assert.equal(adminDb._store.get('platform_analytics/summary')?.totalPageViews, 0);
  assert.equal(adminDb._store.get('platform_analytics/summary')?.uniqueVisitors, 0);
  assert.equal(adminDb._store.get('events/ev_1')?.views, 0);
  assert.equal(adminDb._store.get('events/ev_1')?.clicks, 0);
  assert.equal(adminDb._store.has('events/ev_1'), true);
  assert.equal(adminDb._store.has('students/stu_1'), true);
  assert.equal(adminDb._store.has('admins/adm_1'), true);
  assert.equal(adminDb._store.has('admin_logs/prior_1'), true);

  // 8. After reset, same visitor on a new genuine visit is counted cleanly from zero
  const postResetVisit = createMockReqRes({
    method: 'POST',
    url: '/api/public/analytics/collect',
    ip: '203.0.113.99',
    body: { visitorId: 'visitor_session_1234', pageViews: [{ path: '/', viewId: 'pv_post_reset_1' }] },
  });
  await handleApiRequest(postResetVisit.req, postResetVisit.res, { adminDb, adminAuth, analyticsState });
  assert.equal(postResetVisit.result().status, 200);
  assert.equal(adminDb._store.get('platform_analytics/summary')?.totalPageViews, 1);
  assert.equal(adminDb._store.get('platform_analytics/summary')?.uniqueVisitors, 1);
});

test('Audit logs API paginates cleanly beyond query limits via before cursor', async () => {
  const adminDb = createInMemoryFirestore();
  const adminAuth = {
    async verifyIdToken() {
      return { uid: 'UIrYD9I1iVdDxjgzsP04vUi8i1M2', role: 'super_admin', super_admin: true };
    },
  };
  for (let i = 1; i <= 5; i++) {
    adminDb._store.set(`admin_logs/log_${i}`, {
      timestamp: `2026-12-09T0${i}:00:00.000Z`,
      adminId: 'SUPER-ADMIN',
      event: `Log entry ${i}`,
      targetIp: '127.0.0.1',
    });
  }

  const page1 = createMockReqRes({
    method: 'GET',
    url: '/api/super-admin/audit-logs?limit=2',
    headers: { authorization: 'Bearer super-token' },
  });
  await handleApiRequest(page1.req, page1.res, { adminDb, adminAuth });
  assert.equal(page1.result().status, 200);
  assert.equal((page1.result().body.logs as Array<{ id: string }>).length, 2);
  assert.equal(page1.result().body.hasMore, true);

  const cursor = String(page1.result().body.nextCursor);
  const page2 = createMockReqRes({
    method: 'GET',
    url: `/api/super-admin/audit-logs?limit=2&before=${encodeURIComponent(cursor)}`,
    headers: { authorization: 'Bearer super-token' },
  });
  await handleApiRequest(page2.req, page2.res, { adminDb, adminAuth });
  assert.equal(page2.result().status, 200);
  const logs2 = page2.result().body.logs as Array<{ event: string }>;
  assert.equal(logs2.length, 2);
  assert.equal(logs2[0].event, 'Log entry 3');
  assert.equal(logs2[1].event, 'Log entry 2');
});

test('Cache invalidation and paginated cache updates maintain freshness after admin updates', async () => {
  invalidateCache();
  let fetchCount = 0;
  const v1 = await cachedFetch('public_config:global', 60_000, async () => {
    fetchCount += 1;
    return { bannerText: 'Initial Banner' };
  });
  assert.equal(v1.bannerText, 'Initial Banner');

  // Within TTL returns cached
  const cached = await cachedFetch('public_config:global', 60_000, async () => {
    fetchCount += 1;
    return { bannerText: 'Should Not Fetch' };
  });
  assert.equal(cached.bannerText, 'Initial Banner');
  assert.equal(fetchCount, 1);

  // Admin updates announcement/settings -> invalidation forces fresh read
  invalidateCache('public_config:');
  const fresh = await cachedFetch('public_config:global', 60_000, async () => {
    fetchCount += 1;
    return { bannerText: 'Updated Announcement' };
  });
  assert.equal(fresh.bannerText, 'Updated Announcement');
  assert.equal(fetchCount, 2);

  // Appending paginated page updates cache entry in place
  setCacheEntry('events:public', { items: [{ id: 'e1' }, { id: 'e2' }], hasMore: false }, false);
  const afterPage2 = await cachedFetch<{ items: Array<{ id: string }>; hasMore: boolean }>(
    'events:public',
    60_000,
    async () => ({ items: [{ id: 'e1' }], hasMore: true }),
  );
  assert.equal(afterPage2.items.length, 2);
  invalidateCache();
});
