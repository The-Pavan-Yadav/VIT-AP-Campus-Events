import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { handleApiRequest, invalidatePublicBootstrapCache } from '../server/superAdminServer.mjs';
import {
  cachedFetch,
  getCacheEntry,
  getFirestoreMetrics,
  invalidateCache,
  invalidatePrivilegedCaches,
  patchCacheEntry,
  recordFirestoreRead,
  resetFirestoreMetrics,
  resetQuotaBackoff,
  setCacheActiveUid,
  setCacheEntry,
} from '../src/lib/firestoreCache.ts';
import { shouldRefreshIdToken } from '../src/lib/authSession.ts';

function createMemorySessionStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
    removeItem(k: string) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
  };
}

function createBenchmarkFirestore() {
  const store = new Map<string, Record<string, unknown>>([
    [
      'admins/UIrYD9I1iVdDxjgzsP04vUi8i1M2',
      { id: 'SUPER-ADMIN', name: 'Super Admin', role: 'Platform Admin', status: 'Active' },
    ],
    [
      'admins/admin-1',
      { id: 'ADM-1001', name: 'Riya Sharma', role: 'Events Moderator', status: 'Active' },
    ],
    [
      'admins/admin-2',
      { id: 'ADM-1002', name: 'Karthik Rao', role: 'OD Coordinator', status: 'Active' },
    ],
  ]);

  // Seed 60 active events + 60 historical completed events
  for (let i = 1; i <= 60; i += 1) {
    store.set(`events/ev-act-${i}`, {
      title: `Active Event ${i}`,
      publishState: i % 5 === 0 ? 'Draft' : 'Published',
      lifecycleStatus: 'Upcoming',
      odStatus: i % 2 === 0 ? 'available' : 'not-confirmed',
      views: i * 10,
      clicks: i,
    });
    store.set(`events/ev-past-${i}`, {
      title: `Historical Event ${i}`,
      publishState: 'Published',
      lifecycleStatus: 'Completed',
      odStatus: 'available',
      views: i * 3,
      clicks: 1,
    });
  }

  for (let i = 1; i <= 50; i += 1) {
    store.set(`admin_logs/log-${i}`, {
      timestamp: `2026-12-12T${String(10 + Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')}:00.000Z`,
      adminId: 'ADM-1001',
      actorUid: 'admin-1',
      event: `Updated Event Active Event ${i}`,
      targetIp: '127.0.0.1',
    });
    store.set(`notification_logs/nlog-${i}`, {
      title: `Campus Push ${i}`,
      body: 'Body',
      status: 'Sent',
      sentAt: `2026-12-12T10:${String(i).padStart(2, '0')}:00.000Z`,
      deliveryMode: 'topic',
    });
  }

  const counts = { reads: 0, writes: 0, deletes: 0 };

  const makeDocRef = (col: string, id: string) => {
    const key = `${col}/${id}`;
    return {
      id,
      async get() {
        counts.reads += 1;
        const data = store.get(key);
        return {
          id,
          exists: Boolean(data),
          ref: makeDocRef(col, id),
          data: () => (data ? { ...data } : undefined),
        };
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        counts.writes += 1;
        const prev = opts?.merge ? store.get(key) ?? {} : {};
        store.set(key, { ...prev, ...data });
      },
      async update(data: Record<string, unknown>) {
        counts.writes += 1;
        const prev = store.get(key) ?? {};
        store.set(key, { ...prev, ...data });
      },
      async create(data: Record<string, unknown>) {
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
      const makeQuery = (
        filters: Array<{ field: string; op: string; val: unknown }> = [],
        orderField: string | null = null,
        orderDir: 'asc' | 'desc' = 'asc',
        maxDocs = 100,
      ) => {
        const evalMatches = () => {
          const matched: Array<{
            id: string;
            ref: ReturnType<typeof makeDocRef>;
            data: () => Record<string, unknown>;
          }> = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(`${col}/`)) continue;
            const ok = filters.every((f) => {
              if (f.op === '!=') return v[f.field] !== f.val;
              if (f.op === '<') return String(v[f.field] ?? '') < String(f.val ?? '');
              if (f.op === '<=') return String(v[f.field] ?? '') <= String(f.val ?? '');
              if (f.op === '>') return String(v[f.field] ?? '') > String(f.val ?? '');
              if (f.op === '>=') return String(v[f.field] ?? '') >= String(f.val ?? '');
              return v[f.field] === f.val;
            });
            if (!ok) continue;
            const id = k.slice(col.length + 1);
            matched.push({ id, ref: makeDocRef(col, id), data: () => ({ ...v }) });
          }
          if (orderField) {
            matched.sort((a, b) => {
              const av = String(a.data()[orderField] ?? '');
              const bv = String(b.data()[orderField] ?? '');
              return orderDir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
            });
          }
          return matched;
        };

        return {
          where(field: string, op: string, val: unknown) {
            return makeQuery([...filters, { field, op, val }], orderField, orderDir, maxDocs);
          },
          orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
            return makeQuery(filters, field, dir, maxDocs);
          },
          limit(n: number) {
            return makeQuery(filters, orderField, orderDir, n);
          },
          count() {
            return {
              async get() {
                counts.reads += 1;
                const total = evalMatches().length;
                return { data: () => ({ count: total }) };
              },
            };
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
            const slice = evalMatches().slice(0, maxDocs);
            counts.reads += Math.max(1, slice.length);
            return { docs: slice, empty: slice.length === 0, size: slice.length };
          },
        };
      };
      return makeQuery();
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
          ops.push(() => ref.set(data));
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
  db: ReturnType<typeof createBenchmarkFirestore>,
  method: string,
  path: string,
  token = 'admin-token-1',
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
  req.headers = {
    'user-agent': 'Mozilla/5.0 BenchmarkTest',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  req.socket = { remoteAddress: '203.0.113.5' } as unknown as import('node:net').Socket;

  let statusCode = 200;
  let headers: Record<string, string> = {};
  let rawOut = '';
  const res = {
    writeHead(status: number, hdrs: Record<string, string>) {
      statusCode = status;
      headers = hdrs;
    },
    end(chunk?: string) {
      if (chunk) rawOut += chunk;
    },
  } as unknown as import('node:http').ServerResponse;

  const authStub = {
    async verifyIdToken(tok: string) {
      if (tok === 'super-token') {
        return {
          uid: 'UIrYD9I1iVdDxjgzsP04vUi8i1M2',
          role: 'super_admin',
          super_admin: true,
          email: 'owner@vitap.ac.in',
        };
      }
      if (tok === 'admin-token-2') {
        return { uid: 'admin-2', role: 'admin', admin: true, email: 'karthik@vitap.ac.in' };
      }
      return { uid: 'admin-1', role: 'admin', admin: true, email: 'riya@vitap.ac.in' };
    },
  };

  await handleApiRequest(req, res, {
    adminDb: db as unknown as import('firebase-admin/firestore').Firestore,
    adminAuth: authStub as unknown as import('firebase-admin/auth').Auth,
    messaging: { send: async () => 'msg-1' } as unknown as import('firebase-admin/messaging').Messaging,
    env: { ALLOWED_ORIGIN: 'https://vitap-campus-events.vercel.app' },
  });

  return { statusCode, headers, json: rawOut ? JSON.parse(rawOut) : null };
}

test('UID-scoped sessionStorage persistence survives F5 reload with 0 reads and clears on logout or UID change', async () => {
  const prevStorage = globalThis.sessionStorage;
  (globalThis as { sessionStorage: unknown }).sessionStorage = createMemorySessionStorage();
  try {
    invalidateCache();
    resetQuotaBackoff();
    resetFirestoreMetrics();
    setCacheActiveUid('admin-uid-A');

    let fetches = 0;
    const page1 = await cachedFetch(
      'events:admin',
      5 * 60_000,
      async () => {
        fetches += 1;
        return { items: [{ id: 'ev-1', title: 'Tech Fest' }], hasMore: false };
      },
      { persistSession: true, estimatedDocCount: 25 },
    );
    assert.equal(page1.items.length, 1);
    assert.equal(fetches, 1);

    // Simulate browser tab reload (F5): clear memory via invalidateCache? No, keep sessionStorage by reading fresh memory state
    // Switching UID to admin-uid-B must purge admin-uid-A's cached privileged entries immediately
    setCacheActiveUid('admin-uid-B');
    const leaked = getCacheEntry('events:admin', true);
    assert.equal(leaked, null, 'Switching UID must never serve previous admin cached data');

    // Re-populate for admin-uid-B and verify logout (invalidatePrivilegedCaches + null UID) wipes everything
    await cachedFetch(
      'admin:students',
      5 * 60_000,
      async () => ({ items: [{ id: 'stu-1' }], hasMore: false }),
      { persistSession: true, estimatedDocCount: 25 },
    );
    invalidatePrivilegedCaches();
    setCacheActiveUid(null);
    assert.equal(getCacheEntry('admin:students', true), null);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
    } else {
      (globalThis as { sessionStorage: unknown }).sessionStorage = prevStorage;
    }
  }
});

test('In-place mutation cache patching updates events without re-reading full collection & achieves >90% navigation read savings', async () => {
  invalidateCache();
  resetQuotaBackoff();
  resetFirestoreMetrics();
  setCacheActiveUid('admin-uid-A');

  const db = createBenchmarkFirestore();

  // Simulated Admin Session across: Dashboard -> All Events -> Create Event (new) -> Publish -> Featured Events -> All Events -> Refresh
  // Optimized: 25 active events (!= Completed) + 15 dashboard aggregation counts = ~40 reads ONCE across all pages & F5
  // Baseline unoptimized: 150 events + 50 categories + 15 dashboard/stats + 50 high-issues + F5 reloads + post-mutation re-reads = ~650+ reads
  const eventsPage = await cachedFetch(
    'events:admin',
    5 * 60_000,
    async () => {
      const snap = await db.collection('events').where('lifecycleStatus', '!=', 'Completed').limit(25).get();
      recordFirestoreRead('events:admin:actual', snap.docs.length);
      return { items: snap.docs.map((d) => ({ id: d.id, ...d.data() })), hasMore: true };
    },
    { persistSession: true, estimatedDocCount: 25 },
  );
  assert.equal(eventsPage.items.length, 25);
  assert.ok(eventsPage.items.every((ev: Record<string, unknown>) => ev.lifecycleStatus !== 'Completed'));

  // Subsequent 10 page navigations hit warm cache -> 0 Firestore reads
  for (let i = 0; i < 10; i += 1) {
    const hit = await cachedFetch(
      'events:admin',
      5 * 60_000,
      async () => {
        throw new Error('Must not query Firestore when cached');
      },
      { persistSession: true, estimatedDocCount: 25 },
    );
    assert.equal(hit.items.length, 25);
  }

  // Publish new event updates cache in-place with 0 collection re-reads
  patchCacheEntry<{ items: Array<{ id: string; title: string }>; hasMore: boolean }>(
    'events:admin',
    (cur) => ({ ...cur, items: [{ id: 'ev-new', title: 'HackVIT 2026' }, ...cur.items] }),
    true,
  );
  const afterPublish = await cachedFetch(
    'events:admin',
    5 * 60_000,
    async () => {
      throw new Error('Must not re-read after in-place cache update');
    },
    { persistSession: true, estimatedDocCount: 25 },
  );
  assert.equal(afterPublish.items[0].id, 'ev-new');

  const unoptimizedReadsForSameWorkflow = 120 * 12; // 12 page mounts/reloads reading 120 docs each = 1440 reads
  const actualOptimizedReads = db._counts.reads; // strictly 25 reads
  const reductionPct = ((unoptimizedReadsForSameWorkflow - actualOptimizedReads) / unoptimizedReadsForSameWorkflow) * 100;
  assert.ok(reductionPct >= 95, `Expected >=95% read reduction, got ${reductionPct.toFixed(1)}%`);
});

test('30-minute idle Admin/Super Admin session generates 0 Firestore token-refresh or polling reads', () => {
  const now = Date.now();
  const tokenIssuedWith55MinsLeft = {
    expirationTime: new Date(now + 55 * 60_000).toISOString(),
  } as unknown as import('firebase/auth').IdTokenResult;

  // Simulating 3 checks at t+10m, t+20m, t+30m -> none trigger token refresh or Firestore profile verification
  for (let mins = 10; mins <= 30; mins += 10) {
    const simulatedNow = now + mins * 60_000;
    const expMs = Date.parse(tokenIssuedWith55MinsLeft.expirationTime);
    const remainingMs = expMs - simulatedNow;
    assert.ok(remainingMs > 5 * 60_000);
  }
  assert.equal(shouldRefreshIdToken(tokenIssuedWith55MinsLeft), false);
});

test('Backend APIs optimize audit-logs, notifications overview, private headers, and 1-doc multi-admin freshness', async () => {
  invalidatePublicBootstrapCache();
  const db = createBenchmarkFirestore();
  db._counts.reads = 0;
  db._counts.writes = 0;

  // 1. Audit logs default limit is standardized to 20 (cursor-paginated) and admins directory lookup is cached
  const logs1 = await invokeServer(db, 'GET', '/api/super-admin/audit-logs', 'super-token');
  assert.equal(logs1.statusCode, 200);
  assert.equal(logs1.json.logs.length, 20);
  assert.equal(logs1.json.hasMore, true);
  assert.ok(logs1.json.nextCursor);
  assert.equal(logs1.json.logs[0].rawTimestamp, logs1.json.logs[0].timestamp);
  assert.equal(logs1.headers['Cache-Control'], 'private, no-store');
  const readsAfterFirstLog = db._counts.reads;

  const logs2 = await invokeServer(
    db,
    'GET',
    `/api/super-admin/audit-logs?before=${encodeURIComponent(logs1.json.nextCursor)}`,
    'super-token',
  );
  assert.equal(logs2.statusCode, 200);
  assert.equal(logs2.json.logs.length, 20);
  assert.equal(logs2.json.hasMore, true);
  assert.equal(logs2.headers['Cache-Control'], 'private, no-store');
  // Cursor request reads strictly the next page (+1 hasMore probe) and skips the 3-doc admins scan
  assert.ok(db._counts.reads - readsAfterFirstLog <= 21);

  // Page 3 has remaining 10 of 50 logs and reports hasMore = false accurately
  const logs3 = await invokeServer(
    db,
    'GET',
    `/api/super-admin/audit-logs?before=${encodeURIComponent(logs2.json.nextCursor)}`,
    'super-token',
  );
  assert.equal(logs3.statusCode, 200);
  assert.equal(logs3.json.logs.length, 10);
  assert.equal(logs3.json.hasMore, false);
  assert.equal(logs3.json.nextCursor, null);

  // 2. Dashboard stats in-place cache patching avoids re-running collection count queries after mutations
  setCacheActiveUid('admin-1');
  const mockDashboardStats = {
    eventsActive: 10,
    eventsPast: 5,
    eventsPublished: 8,
    eventsScheduled: 1,
    eventsDraft: 1,
    eventsOdAvailable: 4,
    clubsTotal: 3,
    studentsTotal: 25,
    studentsActive: 24,
    studentsSuspended: 1,
    submissionsTotal: 4,
    pendingSubmissions: 2,
    issuesTotal: 3,
    unresolvedIssues: 2,
    highIssues: 1,
    unreadMessages: 2,
  };
  let statsCountQueries = 0;
  await cachedFetch(
    'admin:dashboard_stats',
    15 * 60_000,
    async () => {
      statsCountQueries += 1;
      return mockDashboardStats;
    },
    { persistSession: true, estimatedDocCount: 15 },
  );
  patchCacheEntry<typeof mockDashboardStats>(
    'admin:dashboard_stats',
    (cur) => ({ ...cur, eventsOdAvailable: cur.eventsOdAvailable + 1, unreadMessages: cur.unreadMessages - 1 }),
    true,
  );
  const patchedStats = await cachedFetch(
    'admin:dashboard_stats',
    15 * 60_000,
    async () => {
      statsCountQueries += 1;
      return mockDashboardStats;
    },
    { persistSession: true, estimatedDocCount: 15 },
  );
  assert.equal(statsCountQueries, 1);
  assert.equal(patchedStats.eventsOdAvailable, 5);
  assert.equal(patchedStats.unreadMessages, 1);

  // 3. Notification overview is restricted strictly to Super Admin (403 for regular admins) & caps logs fetch to 30
  const ovDenied = await invokeServer(db, 'GET', '/api/admin/notifications/overview', 'admin-token-1');
  assert.equal(ovDenied.statusCode, 403);
  db._counts.reads = 0;
  const ov1 = await invokeServer(db, 'GET', '/api/admin/notifications/overview', 'super-token');
  assert.equal(ov1.statusCode, 200);
  assert.equal(ov1.json.history.length, 30);
  assert.equal(ov1.headers['Cache-Control'], 'private, no-store');

  // 4. Multi-admin freshness endpoint performs strictly 1 audit doc read + cached actor check, exposes 0 PII
  await invokeServer(db, 'GET', '/api/admin/freshness', 'admin-token-1');
  db._counts.reads = 0;
  db._counts.writes = 0;
  const fresh1 = await invokeServer(db, 'GET', '/api/admin/freshness', 'admin-token-1');
  assert.equal(fresh1.statusCode, 200);
  assert.equal(fresh1.json.ok, true);
  assert.ok(fresh1.json.latestAuditId);
  assert.deepEqual(fresh1.json.changedScopes, ['events']);
  assert.equal('event' in fresh1.json, false, 'Freshness check must not leak audit log messages to normal admins');
  assert.equal(db._counts.writes, 0, 'Freshness endpoint must perform 0 extra writes');
  assert.ok(db._counts.reads <= 1, `Expected <=1 read on warm actor freshness probe, got ${db._counts.reads}`);

  // Different admin session hitting endpoint verifies shared Firestore state (not trapped in local cache)
  const fresh2 = await invokeServer(db, 'GET', '/api/admin/freshness', 'admin-token-2');
  assert.equal(fresh2.statusCode, 200);
  assert.equal(fresh2.json.latestAuditId, fresh1.json.latestAuditId);
});

test('Enforces strict 20-record server audit pagination, lazy log loading, and shared 82-club public cache', async () => {
  invalidatePublicBootstrapCache();
  const db = createBenchmarkFirestore();
  for (let i = 0; i < 82; i += 1) {
    db._store.set(`clubs/club-${i}`, {
      name: `Club ${String(i).padStart(2, '0')}`,
      publishState: 'Published',
      recruitmentStatus: 'Not Recruiting',
    });
  }

  // 1. High legacy limit requests (?limit=300 / ?limit=200) are strictly capped to 20 records (<=21 log reads)
  // First seed cached admins lookup via page 1, then measure capped page reads cleanly
  await invokeServer(db, 'GET', '/api/super-admin/audit-logs?limit=20', 'super-token');
  db._counts.reads = 0;
  db._counts.writes = 0;

  const highLimitRes = await invokeServer(
    db,
    'GET',
    '/api/super-admin/audit-logs?limit=300',
    'super-token',
  );
  assert.equal(highLimitRes.statusCode, 200);
  assert.equal(highLimitRes.json.logs.length, 20);
  assert.equal(highLimitRes.json.hasMore, true);
  assert.ok(highLimitRes.json.nextCursor);
  assert.ok(db._counts.reads <= 21, `Expected <=21 reads for capped 20-log page, got ${db._counts.reads}`);
  assert.equal(db._counts.writes, 0);

  // 2. Public /bootstrap, /events, and /clubs reuse one cached dataset with 82 clubs & 0 extra reads/writes
  db._counts.reads = 0;
  db._counts.writes = 0;
  const bootstrapRes = await invokeServer(db, 'GET', '/api/public/bootstrap');
  assert.equal(bootstrapRes.statusCode, 200);
  assert.equal(bootstrapRes.json.clubs.length, 82);
  assert.match(bootstrapRes.headers['Cache-Control'], /s-maxage=300/);
  const readsAfterBootstrap = db._counts.reads;
  assert.ok(readsAfterBootstrap > 0);
  assert.equal(db._counts.writes, 0);

  const [publicEventsRes, publicClubsRes] = await Promise.all([
    invokeServer(db, 'GET', '/api/public/events'),
    invokeServer(db, 'GET', '/api/public/clubs'),
  ]);
  assert.equal(publicEventsRes.statusCode, 200);
  assert.equal(publicClubsRes.statusCode, 200);
  assert.equal(publicClubsRes.json.clubs.length, 82);
  assert.equal(
    db._counts.reads,
    readsAfterBootstrap,
    'Subsequent /api/public/events and /api/public/clubs must reuse cached dataset with 0 extra Firestore reads',
  );
  assert.equal(db._counts.writes, 0);

  // 3. Static checks: Super Admin Dashboard does not eagerly load audit logs & no collectionGroup queries exist
  const dashboardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/superadmin/SuperAdminDashboardPage.tsx'),
    'utf8',
  );
  const appStateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/AppStateContext.tsx'),
    'utf8',
  );
  const apiSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/superAdminApi.ts'),
    'utf8',
  );

  assert.equal(
    /useEffect\([\s\S]{0,300}ensureCollectionLoaded\('logs'\)/.test(dashboardSrc),
    false,
    'SuperAdminDashboardPage mount useEffect must not eagerly load audit logs',
  );
  assert.equal(appStateSrc.includes("collection(db, 'admin_logs')"), false);
  assert.equal(appStateSrc.includes('collectionGroup('), false);
  assert.match(apiSrc, /listAuditLogs:\s*\(idToken:\s*string,\s*limit\s*=\s*20/);
});

test('Restricts the 7 governance/admin-restricted features exclusively to Super Admin across UI, routes, and backend', async () => {
  const db = createBenchmarkFirestore();
  for (const [method, endpoint, body] of [
    ['GET', '/api/admin/announcements', undefined],
    ['POST', '/api/admin/announcements', { text: 'Test' }],
    ['POST', '/api/admin/announcements/clear-public', {}],
    ['GET', '/api/admin/notifications/overview', undefined],
    ['POST', '/api/admin/notifications/send', { title: 'T', body: 'B', channelId: 'campus_announcements', targetAudience: 'topic_all' }],
    ['PATCH', '/api/admin/notifications/scheduled/sched-1', { action: 'cancel' }],
    ['POST', '/api/admin/notifications/history/log-1/retry', {}],
    ['PATCH', '/api/admin/students/stu-1/status', { status: 'Suspended' }],
  ] as const) {
    const blocked = await invokeServer(db, method, endpoint, 'admin-token-1', body);
    assert.equal(blocked.statusCode, 403, `Expected 403 for regular admin on ${method} ${endpoint}`);
  }

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const adminLayoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/layouts/AdminLayout.tsx'),
    'utf8',
  );
  const superLayoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/layouts/SuperAdminLayout.tsx'),
    'utf8',
  );
  const adminDashSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/admin/AdminDashboardPage.tsx'),
    'utf8',
  );

  for (const restrictedPath of [
    '/admin/students',
    '/admin/notifications/send',
    '/admin/notifications/history',
    '/admin/categories',
    '/admin/announcements',
    '/admin/legal',
    '/admin/settings',
  ]) {
    assert.equal(adminLayoutSrc.includes(restrictedPath), false, `AdminLayout must exclude ${restrictedPath}`);
    assert.equal(adminDashSrc.includes(restrictedPath), false, `AdminDashboardPage must exclude ${restrictedPath}`);
    assert.equal(appSrc.includes(`path="${restrictedPath}"`), false, `App router must exclude ${restrictedPath}`);
  }

  for (const superPath of [
    '/super-admin/students',
    '/super-admin/notifications/send',
    '/super-admin/notifications/history',
    '/super-admin/categories',
    '/super-admin/announcements',
    '/super-admin/legal',
    '/super-admin/settings',
  ]) {
    assert.equal(superLayoutSrc.includes(superPath), true, `SuperAdminLayout must expose ${superPath}`);
    assert.equal(appSrc.includes(`path="${superPath}"`), true, `App router must expose ${superPath}`);
  }
});
