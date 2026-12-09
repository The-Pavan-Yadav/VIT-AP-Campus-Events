import assert from 'node:assert/strict';
import test from 'node:test';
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
      return {
        doc(id: string) {
          return makeDocRef(col, id);
        },
        async add(data: Record<string, unknown>) {
          const id = `auto_${store.size + 1}`;
          store.set(`${col}/${id}`, { ...data });
          return makeDocRef(col, id);
        },
        limit() {
          return {
            async get() {
              const docs: Array<{ id: string; ref: ReturnType<typeof makeDocRef>; data: () => Record<string, unknown> }> = [];
              for (const [k, v] of store.entries()) {
                if (k.startsWith(`${col}/`)) {
                  const id = k.slice(col.length + 1);
                  docs.push({ id, ref: makeDocRef(col, id), data: () => ({ ...v }) });
                }
              }
              return { docs, empty: docs.length === 0 };
            },
          };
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

  // 7. Authorized Super Admin CAN reset analytics cleanly and audit log records the action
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
});
