import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  buildFcmContractMessage,
  normalizeSubscribedTopics,
  processAutomaticClosingSoonNotifications,
  processDueScheduledNotifications,
  resolveCategoryTopic,
  triggerAutoEventNotification,
} from '../server/fcmNotificationService.mjs';
import { handleApiRequest } from '../server/superAdminServer.mjs';

const SUPER_ADMIN_UID = 'UIrYD9I1iVdDxjgzsP04vUi8i1M2';

function createFcmMockFirestore() {
  const store = new Map([
    [
      'admins/admin-1',
      { id: 'ADM-1001', name: 'Events Coordinator', email: 'coord@vitap.ac.in', role: 'Events Moderator', status: 'Active' },
    ],
    [
      'students/stu-1',
      {
        id: 'stu-1',
        uid: 'stu-1',
        name: 'Aarav',
        email: 'aarav.24bce0001@vitapstudent.ac.in',
        regNo: '24BCE0001',
        branch: 'CSE',
        year: '2nd Year',
        status: 'Active',
        odAlerts: true,
        savedEventIds: ['ev-1'],
      },
    ],
    [
      'students/stu-optout',
      {
        id: 'stu-optout',
        uid: 'stu-optout',
        name: 'Meera',
        email: 'meera.24bce0002@vitapstudent.ac.in',
        regNo: '24BCE0002',
        branch: 'ECE',
        year: '2nd Year',
        status: 'Active',
        odAlerts: false,
        savedEventIds: ['ev-1'],
      },
    ],
    [
      'events/ev-1',
      {
        id: 'ev-1',
        title: 'VITopia AI Hackathon',
        category: 'Hackathons',
        dateLabel: '15 Dec 2026',
        venue: 'AB-1 Auditorium',
        publishState: 'Published',
        odStatus: 'available',
        posterUrl: 'https://res.cloudinary.com/demo/image/upload/v1/hackathon.webp',
      },
    ],
    [
      'clubs/club-1',
      {
        id: 'club-1',
        name: 'IEEE VIT-AP',
        publishState: 'Published',
        recruitmentStatus: 'Recruiting Now',
        recruitmentDeadline: '20 Dec 2026',
      },
    ],
  ]);

  const makeDocRef = (col, id) => {
    const key = `${col}/${id}`;
    return {
      id,
      _key: key,
      async get() {
        const data = store.get(key);
        return {
          id,
          exists: Boolean(data),
          ref: makeDocRef(col, id),
          data: () => (data ? { ...data } : undefined),
        };
      },
      async set(data, opts) {
        const prev = opts?.merge ? store.get(key) ?? {} : {};
        store.set(key, { ...prev, ...data });
      },
      async update(data) {
        const prev = store.get(key) ?? {};
        store.set(key, { ...prev, ...data });
      },
      async create(data) {
        if (store.has(key)) {
          const err = new Error('6 ALREADY_EXISTS');
          err.code = 6;
          throw err;
        }
        store.set(key, { ...data });
      },
      async delete() {
        store.delete(key);
      },
    };
  };

  let autoCounter = 0;
  return {
    _store: store,
    collection(col) {
      const makeQuery = (filters = [], maxDocs = 100) => ({
        where(field, op, val) {
          return makeQuery([...filters, { field, op, val }], maxDocs);
        },
        orderBy() {
          return makeQuery(filters, maxDocs);
        },
        limit(n) {
          return makeQuery(filters, n);
        },
        doc(id) {
          return makeDocRef(col, id ?? `doc-${++autoCounter}`);
        },
        async add(data) {
          const ref = makeDocRef(col, `doc-${++autoCounter}`);
          await ref.set(data);
          return ref;
        },
        count() {
          return {
            async get() {
              let c = 0;
              for (const k of store.keys()) {
                if (k.startsWith(`${col}/`)) c += 1;
              }
              return { data: () => ({ count: c }) };
            },
          };
        },
        async get() {
          const matched = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(`${col}/`)) continue;
            let ok = true;
            for (const f of filters) {
              if (f.op === '==' && v[f.field] !== f.val) ok = false;
              if (f.op === 'array-contains' && (!Array.isArray(v[f.field]) || !v[f.field].includes(f.val))) ok = false;
              if (f.op === 'in' && (!Array.isArray(f.val) || !f.val.includes(v[f.field]))) ok = false;
            }
            if (!ok) continue;
            const id = k.slice(col.length + 1);
            matched.push({ id, ref: makeDocRef(col, id), data: () => ({ ...v }) });
            if (matched.length >= maxDocs) break;
          }
          return { docs: matched, empty: matched.length === 0, size: matched.length };
        },
      });
      return makeQuery();
    },
    batch() {
      const ops = [];
      return {
        set(ref, data, opts) {
          ops.push(() => ref.set(data, opts));
        },
        update(ref, data) {
          ops.push(() => ref.update(data));
        },
        delete(ref) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const fn of ops) await fn();
        },
      };
    },
  };
}

function createMockMessaging({ failDeadToken = '' } = {}) {
  const sentMessages = [];
  const multicastMessages = [];
  return {
    sentMessages,
    multicastMessages,
    async send(msg) {
      sentMessages.push(msg);
      return `msg-topic-${sentMessages.length}`;
    },
    async sendEachForMulticast(payload) {
      multicastMessages.push(payload);
      const responses = payload.tokens.map((tok) =>
        failDeadToken && tok === failDeadToken
          ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
          : { success: true, messageId: `mc-${Math.random().toString(36).slice(2, 8)}` },
      );
      const successCount = responses.filter((r) => r.success).length;
      return {
        successCount,
        failureCount: payload.tokens.length - successCount,
        responses,
      };
    },
  };
}

async function callApi({ db, messaging, method, path, token = '', body }) {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const req = new Readable({
    read() {
      if (raw) this.push(raw);
      this.push(null);
    },
  });
  req.method = method;
  req.url = path;
  req.headers = {
    'user-agent': 'VITAP-Test/1.0',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  req.socket = { remoteAddress: '203.0.113.42' };

  let statusCode = 200;
  let out = '';
  const res = {
    writeHead(status) {
      statusCode = status;
    },
    end(chunk) {
      if (chunk) out += chunk;
    },
  };

  const authStub = {
    async verifyIdToken(tok) {
      if (tok === 'super-token') {
        return { uid: SUPER_ADMIN_UID, role: 'super_admin', super_admin: true, email: 'owner@vitap.ac.in' };
      }
      if (tok === 'admin-token') {
        return { uid: 'admin-1', role: 'admin', admin: true, email: 'coord@vitap.ac.in' };
      }
      if (tok === 'stu-1-token') {
        return { uid: 'stu-1', role: 'student', student: true, email_verified: true, email: 'aarav.24bce0001@vitapstudent.ac.in' };
      }
      if (tok === 'stu-optout-token') {
        return { uid: 'stu-optout', role: 'student', student: true, email_verified: true, email: 'meera.24bce0002@vitapstudent.ac.in' };
      }
      throw new Error('Unauthorized');
    },
    async updateUser() {},
    async revokeRefreshTokens() {},
  };

  await handleApiRequest(req, res, { adminDb: db, adminAuth: authStub, messaging, retryDelaysMs: [0, 0] });
  return { statusCode, json: out ? JSON.parse(out) : null };
}

test('FCM contract helpers sanitize topics and build exact Android hybrid payloads', () => {
  assert.equal(resolveCategoryTopic('Hackathons'), 'category_hackathons');
  assert.equal(resolveCategoryTopic('Technical Events'), 'category_technical');
  assert.deepEqual(
    normalizeSubscribedTopics(['new_events', 'uid_stu123', 'user_abc', 'OD_UPDATES']),
    ['new_events', 'od_updates'],
  );

  const built = buildFcmContractMessage(
    {
      notificationId: 'od_ev_1',
      title: 'OD Approved: Hackathon',
      body: 'Morning slots approved',
      channelId: 'od_updates',
      eventId: 'ev-1',
      badgeText: 'OD Approved',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/poster.webp',
      critical: true,
    },
    { topic: 'od_updates', personalized: false },
  );

  assert.equal(built.message.topic, 'od_updates');
  assert.equal(built.message.android.priority, 'high');
  assert.equal(built.message.android.notification.channelId, 'od_updates');
  assert.equal(built.message.data.type, 'od_update');
  assert.equal(built.message.data.targetType, 'event');
  assert.equal(built.message.data.critical, 'true');
  assert.equal(built.message.data.personalized, 'false');
});

test('Student device registration, unregister, suspension cleanup, and zero token exposure', async () => {
  const db = createFcmMockFirestore();
  const messaging = createMockMessaging();

  // Admins cannot call student device endpoint
  const adminDenied = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'admin-token',
    body: { fcmToken: 'tok_abcdef123456789012345', deviceId: 'pixel-9' },
  });
  assert.equal(adminDenied.statusCode, 403);

  // Student registers Android token
  const regRes = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'stu-1-token',
    body: {
      fcmToken: 'valid_fcm_token_stu1_0123456789',
      platform: 'android',
      deviceId: 'pixel-9',
      osVersion: 'Android 15',
      subscribedTopics: ['new_events', 'od_updates', 'uid_stu-1'],
    },
  });
  assert.equal(regRes.statusCode, 200);
  assert.equal(regRes.json.fcmToken, undefined);

  // Verify token doc saved cleanly without UID-based topic
  const savedTokens = Array.from(db._store.entries()).filter(([k]) => k.startsWith('student_device_tokens/'));
  assert.equal(savedTokens.length, 1);
  assert.equal(savedTokens[0][1].uid, 'stu-1');
  assert.deepEqual(savedTokens[0][1].subscribedTopics, ['new_events', 'od_updates']);

  // Admin overview never exposes FCM tokens
  // Regular admin is strictly forbidden (403) from Notification History / Overview and Student Management
  const deniedOvRes = await callApi({
    db,
    messaging,
    method: 'GET',
    path: '/api/admin/notifications/overview',
    token: 'admin-token',
  });
  assert.equal(deniedOvRes.statusCode, 403);

  // Authorized Super Admin accesses overview cleanly; response NEVER leaks raw FCM tokens
  const ovRes = await callApi({
    db,
    messaging,
    method: 'GET',
    path: '/api/admin/notifications/overview',
    token: 'super-token',
  });
  assert.equal(ovRes.statusCode, 200);
  assert.equal(ovRes.json.stats.registeredDevicesCount, 1);
  assert.equal(JSON.stringify(ovRes.json).includes('valid_fcm_token_stu1'), false);

  // Unregister deletes matching token cleanly
  const unregRes = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/unregister',
    token: 'stu-1-token',
    body: { fcmToken: 'valid_fcm_token_stu1_0123456789', deviceId: 'pixel-9' },
  });
  assert.equal(unregRes.statusCode, 200);
  const remaining = Array.from(db._store.keys()).filter((k) => k.startsWith('student_device_tokens/'));
  assert.equal(remaining.length, 0);

  // Suspending a student also deletes any registered device tokens
  await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'stu-1-token',
    body: { fcmToken: 'valid_fcm_token_stu1_second_device', deviceId: 'oneplus-12', subscribedTopics: ['new_events'] },
  });
  const deniedSuspRes = await callApi({
    db,
    messaging,
    method: 'PATCH',
    path: '/api/admin/students/stu-1/status',
    token: 'admin-token',
    body: { status: 'Suspended' },
  });
  assert.equal(deniedSuspRes.statusCode, 403);

  const suspRes = await callApi({
    db,
    messaging,
    method: 'PATCH',
    path: '/api/admin/students/stu-1/status',
    token: 'super-token',
    body: { status: 'Suspended' },
  });
  assert.equal(suspRes.statusCode, 200);
  const postSuspendTokens = Array.from(db._store.keys()).filter((k) => k.startsWith('student_device_tokens/'));
  assert.equal(postSuspendTokens.length, 0);
});

test('Topic broadcasts, automatic duplicate prevention on edit/republish, and targeted dead-token cleanup', async () => {
  const db = createFcmMockFirestore();
  const messaging = createMockMessaging({ failDeadToken: 'dead_fcm_token_for_stu1_cleanup' });

  // Register valid token + dead token for stu-1, and valid token for stu-optout (odAlerts: false)
  await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'stu-1-token',
    body: {
      fcmToken: 'live_fcm_token_for_stu1_active',
      deviceId: 'dev-live',
      subscribedTopics: ['new_events', 'od_updates'],
    },
  });
  await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'stu-1-token',
    body: {
      fcmToken: 'dead_fcm_token_for_stu1_cleanup',
      deviceId: 'dev-dead',
      subscribedTopics: ['new_events', 'od_updates'],
    },
  });
  await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'stu-optout-token',
    body: {
      fcmToken: 'optout_fcm_token_for_stu_optout',
      deviceId: 'dev-optout',
      subscribedTopics: ['new_events'],
    },
  });

  // 1. Trigger new_event auto-notification twice (simulating publish + edit/republish) -> strictly 1 topic send
  const auto1 = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/auto-trigger',
    token: 'admin-token',
    body: { triggerType: 'new_event', eventId: 'ev-1' },
  });
  const auto2 = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/auto-trigger',
    token: 'admin-token',
    body: { triggerType: 'new_event', eventId: 'ev-1' },
  });
  assert.equal(auto1.statusCode, 200);
  assert.equal(auto1.json.skipped, false);
  assert.equal(auto2.statusCode, 200);
  assert.equal(auto2.json.skipped, true);
  assert.equal(auto2.json.reason, 'duplicate_prevented');
  assert.equal(messaging.sentMessages.length, 1);
  assert.equal(messaging.sentMessages[0].condition, "'new_events' in topics || 'category_hackathons' in topics");
  assert.match(messaging.sentMessages[0].notification.title, /VITopia AI Hackathon/);
  assert.match(messaging.sentMessages[0].notification.body, /Hackathons/);
  assert.match(messaging.sentMessages[0].notification.body, /15 Dec 2026/);

  // 2. Targeted notification to students who saved ev-1 (OD update): blocked for normal admin, Super Admin respects opt-out & prunes dead token
  const deniedTargetedRes = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/send',
    token: 'admin-token',
    body: {
      title: 'OD Slots Updated',
      body: 'Morning OD circular uploaded for event savers.',
      channelId: 'od_updates',
      targetAudience: 'targeted_event_savers',
      eventId: 'ev-1',
      critical: true,
    },
  });
  assert.equal(deniedTargetedRes.statusCode, 403);

  const targetedRes = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/send',
    token: 'super-token',
    body: {
      title: 'OD Slots Updated',
      body: 'Morning OD circular uploaded for event savers.',
      channelId: 'od_updates',
      targetAudience: 'targeted_event_savers',
      eventId: 'ev-1',
      critical: true,
    },
  });
  assert.equal(targetedRes.statusCode, 200);
  assert.equal(targetedRes.json.log.deliveryMode, 'multicast');
  assert.equal(targetedRes.json.log.successCount, 1);
  assert.equal(targetedRes.json.log.failureCount, 1);
  assert.equal(targetedRes.json.log.cleanedTokensCount, 1);
  assert.equal(messaging.multicastMessages[0].tokens.includes('optout_fcm_token_for_stu_optout'), false);

  // Dead token was deleted from student_device_tokens
  const tokenDocs = Array.from(db._store.values()).filter((v) => typeof v?.fcmToken === 'string');
  assert.equal(tokenDocs.some((t) => t.fcmToken === 'dead_fcm_token_for_stu1_cleanup'), false);
});

test('Super Admin permission governance blocks unauthorized admin sends and schedules execute reliably in IST', async () => {
  const db = createFcmMockFirestore();
  const messaging = createMockMessaging();

  // Normal admin cannot modify global notification settings
  const deniedSettings = await callApi({
    db,
    messaging,
    method: 'PATCH',
    path: '/api/super-admin/notifications/settings',
    token: 'admin-token',
    body: { allowAdminSending: false },
  });
  assert.equal(deniedSettings.statusCode, 403);

  // Super Admin revokes permission for admin-1
  const okSettings = await callApi({
    db,
    messaging,
    method: 'PATCH',
    path: '/api/super-admin/notifications/settings',
    token: 'super-token',
    body: { adminSendPermissionOverrides: { 'admin-1': false } },
  });
  assert.equal(okSettings.statusCode, 200);

  // Revoked admin cannot send notifications
  const blockedSend = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/send',
    token: 'admin-token',
    body: {
      title: 'Blocked Alert',
      body: 'Should fail when permission is revoked',
      channelId: 'campus_announcements',
      targetAudience: 'topic_all',
    },
  });
  assert.equal(blockedSend.statusCode, 403);

  // Super Admin schedules a notification in future IST, then time advances past due
  const schedRes = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/send',
    token: 'super-token',
    body: {
      title: 'Upcoming Workshop Reminder',
      body: 'Starts tomorrow in AB-1.',
      channelId: 'registration_reminders',
      targetAudience: 'topic_reminders',
      scheduledAtIst: '2099-01-01T10:00',
    },
  });
  assert.equal(schedRes.statusCode, 201);

  // Scheduled notifications can also be cancelled cleanly while preventing dispatch
  const cancelRes = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/send',
    token: 'super-token',
    body: {
      title: 'To Be Cancelled Notification',
      body: 'Should not deliver after cancel',
      channelId: 'campus_announcements',
      targetAudience: 'topic_all',
      scheduledAtIst: '2099-01-01T10:00',
    },
  });
  assert.equal(cancelRes.statusCode, 201);
  const cancelledPatch = await callApi({
    db,
    messaging,
    method: 'PATCH',
    path: `/api/admin/notifications/scheduled/${cancelRes.json.scheduled.id}`,
    token: 'super-token',
    body: { action: 'cancel' },
  });
  assert.equal(cancelledPatch.statusCode, 200);
  assert.equal(
    db._store.get(`scheduled_notifications/${cancelRes.json.scheduled.id}`).status,
    'Cancelled',
  );

  const futureResult = await processDueScheduledNotifications({
    adminDb: db,
    messaging,
    now: new Date('2099-01-01T11:00:00+05:30'),
  });
  assert.equal(futureResult.dispatchedCount, 1);

  // Running processor again never double-dispatches
  const replayResult = await processDueScheduledNotifications({
    adminDb: db,
    messaging,
    now: new Date('2099-01-01T11:05:00+05:30'),
  });
  assert.equal(replayResult.dispatchedCount, 0);
  assert.equal(messaging.sentMessages.length, 1);

  // Closing soon automatic processor fires once per event within 24h
  db._store.set('events/ev-closing', {
    id: 'ev-closing',
    title: 'Robotics Sprint',
    publishState: 'Published',
    registrationDeadlineIso: '2026-12-12T10:00',
    registrationDeadline: '12 Dec 2026 · 10:00 AM',
  });
  const nowCheck = new Date('2026-12-11T15:00:00+05:30');
  const closing1 = await processAutomaticClosingSoonNotifications({
    adminDb: db,
    messaging,
    now: nowCheck,
  });
  const closing2 = await processAutomaticClosingSoonNotifications({
    adminDb: db,
    messaging,
    now: nowCheck,
  });
  assert.equal(closing1.sentCount, 1);
  assert.equal(closing2.sentCount, 0);
});

test('Auto notifications skip Drafts, retry transient FCM errors, and allow manual retry only on failed deliveries', async () => {
  const db = createFcmMockFirestore();
  db._store.set('events/ev-draft', {
    id: 'ev-draft',
    title: 'Draft Only Workshop',
    category: 'Workshops',
    dateLabel: '22 Dec 2026',
    publishState: 'Draft',
    odStatus: 'none',
  });

  // 1. Fail 2 transient attempts, succeed on 3rd attempt cleanly
  let callNum = 0;
  const flakyMessaging = {
    async send(msg) {
      callNum += 1;
      if (callNum <= 2) {
        const err = new Error('503 FCM Server Unavailable');
        err.code = 'messaging/server-unavailable';
        throw err;
      }
      return `msg-recovered-${msg.data.eventId}`;
    },
    async sendEachForMulticast() {
      return { successCount: 0, failureCount: 0, responses: [] };
    },
  };

  // Draft event never sends notification
  const draftRes = await triggerAutoEventNotification({
    adminDb: db,
    messaging: flakyMessaging,
    triggerType: 'new_event',
    entity: db._store.get('events/ev-draft'),
    actor: { uid: 'admin-1', name: 'Moderator', role: 'Events Moderator', isSuper: false },
    retryDelaysMs: [0, 0],
  });
  assert.equal(draftRes.skipped, true);
  assert.equal(draftRes.reason, 'not_published');
  assert.equal(callNum, 0);

  // Published event retries transient error and succeeds on 3rd attempt
  const pubRes = await triggerAutoEventNotification({
    adminDb: db,
    messaging: flakyMessaging,
    triggerType: 'new_event',
    entity: db._store.get('events/ev-1'),
    actor: { uid: 'admin-1', name: 'Moderator', role: 'Events Moderator', isSuper: false },
    retryDelaysMs: [0, 0],
  });
  assert.equal(pubRes.skipped, false);
  assert.equal(pubRes.log.status, 'Sent');
  assert.equal(pubRes.log.attempts, 3);

  // Sent log cannot be manually re-sent (prevents duplicates), and normal admin is blocked (403)
  const blockRetrySent = await callApi({
    db,
    messaging: flakyMessaging,
    method: 'POST',
    path: `/api/admin/notifications/history/${pubRes.log.id}/retry`,
    token: 'super-token',
    body: {},
  });
  assert.equal(blockRetrySent.statusCode, 400);

  // Failed delivery log CAN be retried manually via /api/admin/notifications/history/:id/retry by Super Admin only
  db._store.set('notification_logs/log-failed-1', {
    id: 'log-failed-1',
    title: 'Urgent Auditorium Move',
    body: 'Moved to AB-2 Seminar Hall',
    channelId: 'campus_announcements',
    targetAudience: 'topic_all',
    status: 'Failed',
  });
  const deniedRetry = await callApi({
    db,
    messaging: createMockMessaging(),
    method: 'POST',
    path: '/api/admin/notifications/history/log-failed-1/retry',
    token: 'admin-token',
    body: {},
  });
  assert.equal(deniedRetry.statusCode, 403);

  const okRetry = await callApi({
    db,
    messaging: createMockMessaging(),
    method: 'POST',
    path: '/api/admin/notifications/history/log-failed-1/retry',
    token: 'super-token',
    body: {},
  });
  assert.equal(okRetry.statusCode, 200);
  assert.equal(okRetry.json.log.status, 'Sent');
});

test('Targeted dispatch strictly enforces channel preferences even when critical flag is true', async () => {
  const db = createFcmMockFirestore();
  const messaging = createMockMessaging();

  await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/student/devices/register',
    token: 'stu-1-token',
    body: {
      fcmToken: 'pref_optout_device_token_123456',
      deviceId: 'dev-pref-1',
      subscribedTopics: ['new_events', 'campus_announcements'], // od_updates intentionally omitted
    },
  });

  const odTargeted = await callApi({
    db,
    messaging,
    method: 'POST',
    path: '/api/admin/notifications/send',
    token: 'super-token',
    body: {
      title: 'OD Approved: Hackathon',
      body: 'Check OD circular',
      channelId: 'od_updates',
      targetAudience: 'targeted_uids',
      targetUids: ['stu-1'],
      critical: true,
    },
  });
  assert.equal(odTargeted.statusCode, 200);
  assert.equal(messaging.multicastMessages.length, 0);
});

test('Simplified OD notifications support available/none cleanly and treat legacy pending as not-confirmed', async () => {
  const db = createFcmMockFirestore();
  const messaging = createMockMessaging();

  // Historical event with odStatus: 'pending' should NOT emit an OD Pending push
  db._store.set('events/ev-legacy-pending', {
    id: 'ev-legacy-pending',
    title: 'Legacy Event',
    publishState: 'Published',
    odStatus: 'pending',
  });
  const legacyRes = await triggerAutoEventNotification({
    adminDb: db,
    messaging,
    triggerType: 'od_update',
    entity: db._store.get('events/ev-legacy-pending'),
    actor: { uid: 'admin-1', name: 'Moderator', role: 'Events Moderator', isSuper: false },
    retryDelaysMs: [0, 0],
  });
  assert.equal(legacyRes.skipped, true);
  assert.equal(legacyRes.reason, 'od_status_not_confirmed');

  // Event updated to 'available' triggers OD Available push without referencing removed authority field
  const availRes = await triggerAutoEventNotification({
    adminDb: db,
    messaging,
    triggerType: 'od_update',
    entity: db._store.get('events/ev-1'),
    actor: { uid: 'admin-1', name: 'Moderator', role: 'Events Moderator', isSuper: false },
    retryDelaysMs: [0, 0],
  });
  assert.equal(availRes.skipped, false);
  assert.equal(availRes.log.badgeText, 'OD Available');
  assert.match(availRes.log.title, /^OD Available:/);
});
