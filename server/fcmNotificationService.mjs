import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { computeIstLifecycleServer, parseIstDateTimeServer } from './scheduledPublisher.mjs';

export const FCM_CHANNELS = {
  new_events: {
    channelId: 'new_events',
    type: 'new_event',
    topic: 'new_events',
    priority: 'normal',
    label: 'New Events',
  },
  registration_reminders: {
    channelId: 'registration_reminders',
    type: 'registration_reminders',
    topic: 'registration_reminders',
    priority: 'high',
    label: 'Registration Reminders',
  },
  od_updates: {
    channelId: 'od_updates',
    type: 'od_update',
    topic: 'od_updates',
    priority: 'high',
    label: 'OD Updates',
  },
  club_recruitment: {
    channelId: 'club_recruitment',
    type: 'club_recruitment',
    topic: 'club_recruitment',
    priority: 'normal',
    label: 'Club Recruitment',
  },
  campus_announcements: {
    channelId: 'campus_announcements',
    type: 'campus_announcements',
    topic: 'campus_announcements',
    priority: 'normal',
    label: 'Campus Announcements',
  },
};

export const CATEGORY_TOPIC_MAP = {
  hackathons: 'category_hackathons',
  workshops: 'category_workshops',
  'technical events': 'category_technical',
  technical: 'category_technical',
  cultural: 'category_cultural',
  'cultural events': 'category_cultural',
  sports: 'category_sports',
  design: 'category_design',
  seminars: 'category_seminars',
};

export const ALLOWED_CATEGORY_TOPICS = new Set([
  'category_hackathons',
  'category_workshops',
  'category_technical',
  'category_cultural',
  'category_sports',
  'category_design',
  'category_seminars',
]);

export const DEFAULT_NOTIFICATION_SETTINGS = {
  notificationsEnabled: true,
  allowAdminSending: true,
  adminSendPermissionOverrides: {},
  autoNotifyNewEvent: true,
  autoNotifyClosingSoon: true,
  autoNotifyOdChange: true,
  autoNotifyClubRecruitment: true,
  autoNotifyAnnouncement: true,
};

const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/mismatched-credential',
]);

const TRANSIENT_FCM_CODES = new Set([
  'messaging/internal-error',
  'messaging/server-unavailable',
  'messaging/quota-exceeded',
  'messaging/message-rate-exceeded',
  'messaging/device-message-rate-exceeded',
]);

export function isTransientFcmError(err) {
  const code = typeof err?.code === 'string' ? err.code : '';
  if (TRANSIENT_FCM_CODES.has(code)) return true;
  const msg = String(err?.message ?? '').toUpperCase();
  return (
    msg.includes('UNAVAILABLE') ||
    msg.includes('INTERNAL') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('EAI_AGAIN') ||
    msg.includes('QUOTA') ||
    msg.includes('503') ||
    msg.includes('500')
  );
}

async function withTransientFcmRetry(operation, retryDelaysMs = [250, 750]) {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      const value = await operation();
      return { value, attempts: attempt };
    } catch (err) {
      const retryIndex = attempt - 1;
      if (retryIndex >= retryDelaysMs.length || !isTransientFcmError(err)) {
        err.fcmAttempts = attempt;
        err.isTransientFcm = isTransientFcmError(err);
        throw err;
      }
      const delay = retryDelaysMs[retryIndex];
      if (delay > 0) {
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
}

export async function releaseDispatchLock(adminDb, rawKey) {
  if (!rawKey) return;
  const lockId = buildLockDocId(rawKey);
  await adminDb.collection('fcm_dispatch_locks').doc(lockId).delete().catch(() => undefined);
}

export function resolveCategoryTopic(categoryOrSlug) {
  if (!categoryOrSlug || typeof categoryOrSlug !== 'string') return '';
  const trimmed = categoryOrSlug.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.startsWith('category_')) {
    const clean = trimmed.replace(/[^a-z0-9_]/g, '');
    return clean.length >= 10 && clean.length <= 64 ? clean : '';
  }
  if (CATEGORY_TOPIC_MAP[trimmed]) return CATEGORY_TOPIC_MAP[trimmed];
  const slug = trimmed.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return slug ? `category_${slug.slice(0, 48)}` : '';
}

export function normalizeSubscribedTopics(topics) {
  if (!Array.isArray(topics)) return [];
  const out = [];
  for (const item of topics) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toLowerCase();
    if (/^[a-z0-9_]{2,64}$/.test(clean) && !clean.startsWith('uid_') && !clean.startsWith('user_')) {
      out.push(clean);
    }
  }
  return Array.from(new Set(out)).slice(0, 40);
}

export function buildDeviceDocId(uid, deviceId, fcmToken) {
  const raw = String(deviceId || fcmToken || 'default');
  const hash = crypto.createHash('sha256').update(`${uid}:${raw}`).digest('hex').slice(0, 24);
  return `${uid}_${hash}`;
}

export function buildLockDocId(rawKey) {
  const clean = String(rawKey ?? '').trim();
  if (/^[a-zA-Z0-9_-]{3,120}$/.test(clean)) return clean;
  return `lock_${crypto.createHash('sha256').update(clean).digest('hex').slice(0, 32)}`;
}

function serializePlainTs(val) {
  if (val === null || val === undefined) return '';
  if (typeof val?.toDate === 'function') return val.toDate().toISOString();
  return String(val);
}

export async function getNotificationSettings(adminDb) {
  const snap = await adminDb.collection('notification_settings').doc('global').get();
  const data = snap.exists ? snap.data() || {} : {};
  const overridesRaw =
    data.adminSendPermissionOverrides && typeof data.adminSendPermissionOverrides === 'object'
      ? data.adminSendPermissionOverrides
      : {};
  const adminSendPermissionOverrides = {};
  for (const [k, v] of Object.entries(overridesRaw)) {
    if (typeof k === 'string' && typeof v === 'boolean') {
      adminSendPermissionOverrides[k] = v;
    }
  }
  return {
    notificationsEnabled:
      typeof data.notificationsEnabled === 'boolean'
        ? data.notificationsEnabled
        : DEFAULT_NOTIFICATION_SETTINGS.notificationsEnabled,
    allowAdminSending:
      typeof data.allowAdminSending === 'boolean'
        ? data.allowAdminSending
        : DEFAULT_NOTIFICATION_SETTINGS.allowAdminSending,
    adminSendPermissionOverrides,
    autoNotifyNewEvent:
      typeof data.autoNotifyNewEvent === 'boolean'
        ? data.autoNotifyNewEvent
        : DEFAULT_NOTIFICATION_SETTINGS.autoNotifyNewEvent,
    autoNotifyClosingSoon:
      typeof data.autoNotifyClosingSoon === 'boolean'
        ? data.autoNotifyClosingSoon
        : DEFAULT_NOTIFICATION_SETTINGS.autoNotifyClosingSoon,
    autoNotifyOdChange:
      typeof data.autoNotifyOdChange === 'boolean'
        ? data.autoNotifyOdChange
        : DEFAULT_NOTIFICATION_SETTINGS.autoNotifyOdChange,
    autoNotifyClubRecruitment:
      typeof data.autoNotifyClubRecruitment === 'boolean'
        ? data.autoNotifyClubRecruitment
        : DEFAULT_NOTIFICATION_SETTINGS.autoNotifyClubRecruitment,
    autoNotifyAnnouncement:
      typeof data.autoNotifyAnnouncement === 'boolean'
        ? data.autoNotifyAnnouncement
        : DEFAULT_NOTIFICATION_SETTINGS.autoNotifyAnnouncement,
    updatedAt: serializePlainTs(data.updatedAt),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
  };
}

export function canActorSendNotifications(settings, actorUid, isSuper) {
  if (!settings.notificationsEnabled && !isSuper) return false;
  if (isSuper) return true;
  const overrides = settings.adminSendPermissionOverrides || {};
  if (typeof overrides[actorUid] === 'boolean') {
    return overrides[actorUid];
  }
  return Boolean(settings.allowAdminSending);
}

export function buildFcmContractMessage(input, options = {}) {
  const channelCfg = FCM_CHANNELS[input.channelId] ?? FCM_CHANNELS.campus_announcements;
  const targetType =
    input.targetType === 'event' || input.targetType === 'club' || input.targetType === 'announcement'
      ? input.targetType
      : input.eventId
        ? 'event'
        : input.clubId
          ? 'club'
          : 'general';

  const notificationId =
    String(input.notificationId ?? '').trim().slice(0, 120) ||
    `notif_${crypto.randomUUID().slice(0, 12)}`;

  const title = String(input.title ?? '').trim().slice(0, 120);
  const body = String(input.body ?? '').trim().slice(0, 600);
  const imageUrl =
    typeof input.imageUrl === 'string' && /^https:\/\/.+/i.test(input.imageUrl.trim())
      ? input.imageUrl.trim().slice(0, 2048)
      : '';
  const criticalBool = Boolean(input.critical);
  const priority =
    criticalBool || channelCfg.priority === 'high' ? 'high' : 'normal';

  // Additive deep-link target preserves complete backward compatibility with released
  // native Kotlin Android v1.0.3 (which reads targetType/eventId/clubId/type/channelId).
  const deepLinkTarget =
    input.type === 'app_update' || input.targetType === 'app_update' || channelCfg.type === 'app_update'
      ? 'app_update'
      : targetType === 'event'
        ? 'event_details'
        : targetType === 'club'
          ? 'club_details'
          : targetType === 'announcement'
            ? 'announcement'
            : 'notifications';

  const data = {
    notificationId,
    type: channelCfg.type,
    channelId: channelCfg.channelId,
    targetType,
    target: deepLinkTarget,
    eventId: String(input.eventId ?? '').trim().slice(0, 128),
    clubId: String(input.clubId ?? '').trim().slice(0, 128),
    title,
    body,
    badgeText: String(input.badgeText ?? '').trim().slice(0, 48),
    imageUrl,
    critical: criticalBool ? 'true' : 'false',
    personalized: options.personalized ? 'true' : 'false',
  };

  const message = {
    notification: {
      title,
      body,
      ...(imageUrl ? { imageUrl } : {}),
    },
    android: {
      priority,
      notification: {
        channelId: channelCfg.channelId,
        // Retain FLUTTER_NOTIFICATION_CLICK until Android v1.0.4+ intent-filter migration is verified
        // so released v1.0.3 clients do not break notification taps.
        clickAction: 'FLUTTER_NOTIFICATION_CLICK',
        ...(imageUrl ? { imageUrl } : {}),
      },
    },
    data,
  };

  if (options.topic) {
    message.topic = options.topic;
  } else if (options.condition) {
    message.condition = options.condition;
  }

  return { notificationId, channelCfg, data, message };
}

export async function claimDispatchLock(adminDb, rawKey, metadata = {}) {
  if (!rawKey) return true;
  const lockId = buildLockDocId(rawKey);
  const lockRef = adminDb.collection('fcm_dispatch_locks').doc(lockId);
  try {
    await lockRef.create({
      key: String(rawKey).slice(0, 200),
      createdAt: new Date().toISOString(),
      ...metadata,
    });
    return true;
  } catch (err) {
    const code = err?.code;
    if (
      code === 6 ||
      code === 'already-exists' ||
      String(err?.message ?? '').includes('ALREADY_EXISTS')
    ) {
      return false;
    }
    throw err;
  }
}

export function validateNotificationInput(raw) {
  if (!raw || typeof raw !== 'object') {
    const err = new Error('Invalid notification payload.');
    err.statusCode = 400;
    throw err;
  }

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const body = typeof raw.body === 'string' ? raw.body.trim() : '';
  if (title.length < 2 || title.length > 120) {
    const err = new Error('Notification title must be between 2 and 120 characters.');
    err.statusCode = 400;
    throw err;
  }
  if (body.length < 3 || body.length > 600) {
    const err = new Error('Notification message must be between 3 and 600 characters.');
    err.statusCode = 400;
    throw err;
  }

  const channelId =
    typeof raw.channelId === 'string' && FCM_CHANNELS[raw.channelId]
      ? raw.channelId
      : 'campus_announcements';

  const allowedAudiences = new Set([
    'topic_all',
    'topic_new_events',
    'topic_category',
    'topic_od',
    'topic_club_recruitment',
    'topic_reminders',
    'targeted_branch_year',
    'targeted_event_savers',
    'targeted_uids',
  ]);
  const targetAudience =
    typeof raw.targetAudience === 'string' && allowedAudiences.has(raw.targetAudience)
      ? raw.targetAudience
      : channelId === 'od_updates'
        ? 'topic_od'
        : channelId === 'club_recruitment'
          ? 'topic_club_recruitment'
          : channelId === 'registration_reminders'
            ? 'topic_reminders'
            : channelId === 'new_events'
              ? 'topic_new_events'
              : 'topic_all';

  const eventId = typeof raw.eventId === 'string' ? raw.eventId.trim().slice(0, 128) : '';
  const clubId = typeof raw.clubId === 'string' ? raw.clubId.trim().slice(0, 128) : '';
  const categorySlug =
    typeof raw.categorySlug === 'string' ? resolveCategoryTopic(raw.categorySlug) : '';
  const badgeText = typeof raw.badgeText === 'string' ? raw.badgeText.trim().slice(0, 48) : '';
  const imageUrl = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim().slice(0, 2048) : '';
  if (imageUrl && !/^https:\/\/.+/i.test(imageUrl)) {
    const err = new Error('Notification image URL must start with https://.');
    err.statusCode = 400;
    throw err;
  }

  const targetType =
    raw.targetType === 'event' ||
    raw.targetType === 'club' ||
    raw.targetType === 'announcement' ||
    raw.targetType === 'general'
      ? raw.targetType
      : eventId
        ? 'event'
        : clubId
          ? 'club'
          : channelId === 'campus_announcements'
            ? 'announcement'
            : 'general';

  const targetBranches = Array.isArray(raw.targetBranches)
    ? raw.targetBranches.map((v) => String(v ?? '').trim()).filter(Boolean).slice(0, 20)
    : [];
  const targetYears = Array.isArray(raw.targetYears)
    ? raw.targetYears.map((v) => String(v ?? '').trim()).filter(Boolean).slice(0, 10)
    : [];
  const targetUids = Array.isArray(raw.targetUids)
    ? Array.from(new Set(raw.targetUids.map((v) => String(v ?? '').trim()).filter(Boolean))).slice(
        0,
        200,
      )
    : [];

  const scheduledAtIst =
    typeof raw.scheduledAtIst === 'string' ? raw.scheduledAtIst.trim().slice(0, 60) : '';
  let scheduledAtIso = '';
  if (scheduledAtIst) {
    const ms = parseIstDateTimeServer(scheduledAtIst);
    if (Number.isNaN(ms)) {
      const err = new Error('Invalid scheduled IST date/time format.');
      err.statusCode = 400;
      throw err;
    }
    scheduledAtIso = new Date(ms).toISOString();
  }

  return {
    title,
    body,
    channelId,
    targetAudience,
    categorySlug,
    targetType,
    eventId,
    clubId,
    badgeText,
    imageUrl,
    critical: Boolean(raw.critical),
    targetBranches,
    targetYears,
    targetUids,
    scheduledAtIst,
    scheduledAtIso,
    idempotencyKey:
      typeof raw.idempotencyKey === 'string' ? raw.idempotencyKey.trim().slice(0, 140) : '',
  };
}

function resolveTopicForAudience(input) {
  switch (input.targetAudience) {
    case 'topic_category':
      return input.categorySlug || FCM_CHANNELS[input.channelId]?.topic || 'new_events';
    case 'topic_od':
      return 'od_updates';
    case 'topic_club_recruitment':
      return 'club_recruitment';
    case 'topic_reminders':
      return 'registration_reminders';
    case 'topic_new_events':
      return 'new_events';
    case 'topic_all':
    default:
      return input.channelId === 'campus_announcements'
        ? 'campus_announcements'
        : FCM_CHANNELS[input.channelId]?.topic || 'campus_announcements';
  }
}

async function resolvePrivateTargetTokens(adminDb, input) {
  const studentUids = new Set();

  if (input.targetAudience === 'targeted_uids') {
    if (input.targetUids.length > 0) {
      const refs = input.targetUids.map((uid) => adminDb.collection('students').doc(uid));
      const snaps =
        typeof adminDb.getAll === 'function'
          ? await adminDb.getAll(...refs)
          : await Promise.all(refs.map((r) => r.get()));
      for (const s of snaps) {
        if (!s.exists) continue;
        const d = s.data() || {};
        if (d.status !== 'Active') continue;
        if (input.channelId === 'od_updates' && d.odAlerts === false) continue;
        studentUids.add(s.id);
      }
    }
  } else if (input.targetAudience === 'targeted_event_savers' && input.eventId) {
    const snap = await adminDb
      .collection('students')
      .where('savedEventIds', 'array-contains', input.eventId)
      .limit(500)
      .get();
    for (const s of snap.docs) {
      const d = s.data() || {};
      if (d.status !== 'Active') continue;
      if (input.channelId === 'od_updates' && d.odAlerts === false) continue;
      studentUids.add(s.id);
    }
  } else if (input.targetAudience === 'targeted_branch_year') {
    const snap = await adminDb
      .collection('students')
      .where('status', '==', 'Active')
      .limit(500)
      .get();
    const branchSet = new Set(input.targetBranches.map((b) => b.toLowerCase()));
    const yearSet = new Set(input.targetYears.map((y) => y.toLowerCase()));
    for (const s of snap.docs) {
      const d = s.data() || {};
      if (input.channelId === 'od_updates' && d.odAlerts === false) continue;
      if (branchSet.size > 0 && !branchSet.has(String(d.branch ?? '').trim().toLowerCase())) {
        continue;
      }
      if (yearSet.size > 0 && !yearSet.has(String(d.year ?? '').trim().toLowerCase())) {
        continue;
      }
      studentUids.add(s.id);
    }
  }

  if (studentUids.size === 0) {
    return { tokenDocs: [], matchedStudentsCount: 0 };
  }

  const uidList = Array.from(studentUids);
  const tokenDocs = [];
  const requiredTopic = FCM_CHANNELS[input.channelId]?.topic;

  for (let i = 0; i < uidList.length; i += 30) {
    const slice = uidList.slice(i, i + 30);
    const tokSnap = await adminDb
      .collection('student_device_tokens')
      .where('uid', 'in', slice)
      .limit(500)
      .get();
    for (const d of tokSnap.docs) {
      const data = d.data() || {};
      if (typeof data.fcmToken !== 'string' || !data.fcmToken.trim()) continue;
      if (Array.isArray(data.subscribedTopics) && data.subscribedTopics.length === 0) {
        // Explicit opt-out when device has zero active topic subscriptions
        continue;
      }
      if (
        requiredTopic &&
        Array.isArray(data.subscribedTopics) &&
        data.subscribedTopics.length > 0 &&
        !data.subscribedTopics.includes(requiredTopic)
      ) {
        continue;
      }
      tokenDocs.push({ ref: d.ref, fcmToken: data.fcmToken.trim(), uid: data.uid });
    }
  }

  return { tokenDocs, matchedStudentsCount: uidList.length };
}

async function cleanupDeadDeviceTokens(adminDb, refs) {
  if (!refs.length) return 0;
  let cleaned = 0;
  for (let i = 0; i < refs.length; i += 400) {
    const batch = adminDb.batch();
    const slice = refs.slice(i, i + 400);
    for (const ref of slice) {
      batch.delete(ref);
      cleaned += 1;
    }
    await batch.commit();
  }
  return cleaned;
}

export async function dispatchNotification({
  adminDb,
  messaging,
  input,
  actor,
  scheduledDocId = null,
  retryDelaysMs = [250, 750],
}) {
  const isPrivateTarget =
    input.targetAudience === 'targeted_branch_year' ||
    input.targetAudience === 'targeted_event_savers' ||
    input.targetAudience === 'targeted_uids';

  const nowIso = new Date().toISOString();
  let deliveryMode = isPrivateTarget ? 'multicast' : 'topic';
  let status = 'Sent';
  let targetedCount = 0;
  let successCount = 0;
  let failureCount = 0;
  let cleanedTokensCount = 0;
  let attempts = 1;
  let transientFailure = false;
  let messageId = '';
  let targetLabel = '';
  let errorSummary = '';
  let contract = null;

  if (!isPrivateTarget) {
    const useCondition = Boolean(input.fcmCondition);
    const topic = useCondition ? '' : resolveTopicForAudience(input);
    targetLabel = useCondition ? input.targetLabel || topic : topic;
    contract = buildFcmContractMessage(
      input,
      useCondition
        ? { condition: input.fcmCondition, personalized: false }
        : { topic, personalized: false },
    );
    targetedCount = 1;

    try {
      const res = await withTransientFcmRetry(
        () => messaging.send(contract.message),
        retryDelaysMs,
      );
      messageId = res.value;
      attempts = res.attempts;
      successCount = 1;
    } catch (err) {
      status = 'Failed';
      failureCount = 1;
      attempts = Number(err?.fcmAttempts ?? 1);
      transientFailure = Boolean(err?.isTransientFcm ?? isTransientFcmError(err));
      errorSummary = err instanceof Error ? err.message : String(err ?? 'FCM topic dispatch failed');
    }
  } else {
    targetLabel =
      input.targetAudience === 'targeted_event_savers'
        ? `Event Savers (${input.eventId})`
        : input.targetAudience === 'targeted_branch_year'
          ? `Cohort (${input.targetBranches.join(', ') || 'All Branches'} · ${input.targetYears.join(', ') || 'All Years'})`
          : `Selected Students (${input.targetUids.length})`;

    contract = buildFcmContractMessage(input, { personalized: true });
    const { tokenDocs, matchedStudentsCount } = await resolvePrivateTargetTokens(adminDb, input);
    targetedCount = matchedStudentsCount;

    if (tokenDocs.length === 0) {
      status = 'Sent';
      successCount = 0;
      failureCount = 0;
      errorSummary = 'No eligible registered active device tokens matched target criteria.';
    } else {
      const deadRefs = [];
      for (let i = 0; i < tokenDocs.length; i += 500) {
        const chunk = tokenDocs.slice(i, i + 500);
        const multicastPayload = {
          tokens: chunk.map((c) => c.fcmToken),
          notification: contract.message.notification,
          android: contract.message.android,
          data: contract.message.data,
        };
        try {
          const retried = await withTransientFcmRetry(
            () => messaging.sendEachForMulticast(multicastPayload),
            retryDelaysMs,
          );
          attempts = Math.max(attempts, retried.attempts);
          const resp = retried.value;
          successCount += resp.successCount ?? 0;
          failureCount += resp.failureCount ?? 0;

          if (Array.isArray(resp.responses)) {
            resp.responses.forEach((r, idx) => {
              if (!r.success && r.error?.code && DEAD_TOKEN_CODES.has(r.error.code)) {
                deadRefs.push(chunk[idx].ref);
              }
            });
          }
        } catch (err) {
          failureCount += chunk.length;
          attempts = Math.max(attempts, Number(err?.fcmAttempts ?? 1));
          transientFailure = Boolean(err?.isTransientFcm ?? isTransientFcmError(err));
          errorSummary =
            err instanceof Error ? err.message : String(err ?? 'FCM multicast dispatch failed');
        }
      }
      cleanedTokensCount = await cleanupDeadDeviceTokens(adminDb, deadRefs);
      if (failureCount > 0 && successCount === 0) {
        status = 'Failed';
        if (!errorSummary) errorSummary = 'All targeted FCM device token sends failed.';
      } else if (failureCount > 0) {
        status = 'Partial';
      }
    }
  }

  // Persist sanitized delivery log (NEVER store FCM tokens)
  const logRef = adminDb.collection('notification_logs').doc();
  const logDoc = {
    id: logRef.id,
    notificationId: contract.notificationId,
    title: input.title,
    body: input.body,
    channelId: contract.channelCfg.channelId,
    type: contract.channelCfg.type,
    targetType: contract.data.targetType,
    targetAudience: input.targetAudience,
    targetLabel,
    categorySlug: input.categorySlug || '',
    targetBranches: input.targetBranches || [],
    targetYears: input.targetYears || [],
    targetUids: input.targetUids || [],
    eventId: input.eventId || '',
    clubId: input.clubId || '',
    badgeText: input.badgeText || '',
    imageUrl: input.imageUrl || '',
    critical: Boolean(input.critical),
    deliveryMode,
    status,
    attempts,
    transientFailure,
    targetedCount,
    successCount,
    failureCount,
    cleanedTokensCount,
    messageId,
    errorSummary,
    scheduledDocId: scheduledDocId || '',
    sentByUid: actor.uid,
    sentByName: actor.name || 'Admin',
    sentByRole: actor.isSuper ? 'Super Admin' : actor.role || 'Admin',
    createdAt: nowIso,
    sentAt: nowIso,
  };
  await logRef.set(logDoc);

  return logDoc;
}

export async function processDueScheduledNotifications({
  adminDb,
  messaging,
  now = new Date(),
}) {
  const snap = await adminDb
    .collection('scheduled_notifications')
    .where('status', '==', 'Scheduled')
    .limit(30)
    .get();

  if (snap.empty) {
    return { dispatchedCount: 0, dispatchedIds: [] };
  }

  const nowMs = now.getTime();
  const dueDocs = snap.docs.filter((d) => {
    const data = d.data() || {};
    const ms = Date.parse(String(data.scheduledAtIso || ''));
    return !Number.isNaN(ms) && ms <= nowMs;
  });

  const dispatchedIds = [];
  for (const docSnap of dueDocs) {
    const data = docSnap.data() || {};
    const claimed = await claimDispatchLock(adminDb, `sched_notif_${docSnap.id}`, {
      source: 'scheduled_notification',
      scheduledId: docSnap.id,
    });
    if (!claimed) {
      await docSnap.ref.update({ status: 'Sent', updatedAt: new Date().toISOString() }).catch(() => undefined);
      continue;
    }

    const validated = validateNotificationInput({
      ...data,
      scheduledAtIst: '',
    });
    const log = await dispatchNotification({
      adminDb,
      messaging,
      input: validated,
      actor: {
        uid: data.createdByUid || 'SYSTEM-SCHEDULER',
        name: data.createdByName || 'IST Scheduler',
        role: data.createdByRole || 'Scheduler',
        isSuper: Boolean(data.createdByIsSuper),
      },
      scheduledDocId: docSnap.id,
    });

    const retryCount = Number(data.retryCount ?? 0);
    if (log.status === 'Failed' && log.transientFailure && retryCount < 3) {
      await releaseDispatchLock(adminDb, `sched_notif_${docSnap.id}`);
      await docSnap.ref.update({
        status: 'Scheduled',
        retryCount: retryCount + 1,
        dispatchedLogId: log.id,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await docSnap.ref.update({
        status: log.status === 'Failed' ? 'Failed' : 'Sent',
        dispatchedLogId: log.id,
        dispatchedAt: log.sentAt,
        updatedAt: new Date().toISOString(),
      });
      dispatchedIds.push(docSnap.id);
    }
  }

  return { dispatchedCount: dispatchedIds.length, dispatchedIds };
}

export async function processAutomaticClosingSoonNotifications({
  adminDb,
  messaging,
  now = new Date(),
  prefetchedSettings = null,
  prefetchedPublishedDocs = null,
}) {
  const settings = prefetchedSettings ?? (await getNotificationSettings(adminDb));
  if (!settings.notificationsEnabled || !settings.autoNotifyClosingSoon) {
    return { sentCount: 0, sentEventIds: [] };
  }

  const docs = Array.isArray(prefetchedPublishedDocs)
    ? prefetchedPublishedDocs
    : (
        await adminDb
          .collection('events')
          .where('publishState', '==', 'Published')
          .limit(100)
          .get()
      ).docs;

  if (!docs || docs.length === 0) {
    return { sentCount: 0, sentEventIds: [] };
  }

  const nowMs = now.getTime();
  const sentEventIds = [];

  for (const d of docs) {
    const ev = d.data() || {};
    const lifecycle = computeIstLifecycleServer(ev, now);
    if (lifecycle !== 'Closing Soon') continue;
    const deadlineIso = String(ev.registrationDeadlineIso || '');
    const deadlineMs = parseIstDateTimeServer(deadlineIso);
    if (Number.isNaN(deadlineMs)) continue;
    const hoursLeft = (deadlineMs - nowMs) / 3600_000;
    if (hoursLeft <= 0 || hoursLeft > 24) continue;

    const dateKey = deadlineIso.slice(0, 10) || now.toISOString().slice(0, 10);
    const lockKey = `auto_closing_soon_${d.id}_${dateKey}`;
    const claimed = await claimDispatchLock(adminDb, lockKey, {
      source: 'auto_closing_soon',
      eventId: d.id,
    });
    if (!claimed) continue;

    const input = validateNotificationInput({
      title: `Registration Closing Soon: ${String(ev.title || 'Campus Event').slice(0, 80)}`,
      body: `Registrations close ${ev.registrationDeadline || 'within 24 hours'}. Tap to open event details and register.`,
      channelId: 'registration_reminders',
      targetAudience: 'topic_reminders',
      targetType: 'event',
      eventId: d.id,
      badgeText: 'Closing Soon',
      imageUrl: typeof ev.posterUrl === 'string' && ev.posterUrl.startsWith('https://') ? ev.posterUrl : '',
      critical: true,
    });

    const closingLog = await dispatchNotification({
      adminDb,
      messaging,
      input: {
        ...input,
        notificationId: lockKey,
      },
      actor: { uid: 'SYSTEM-SCHEDULER', name: 'IST Auto-Reminder', role: 'Automation', isSuper: true },
    });
    if (closingLog.status === 'Failed' && closingLog.transientFailure) {
      await releaseDispatchLock(adminDb, lockKey);
      continue;
    }
    sentEventIds.push(d.id);
  }

  return { sentCount: sentEventIds.length, sentEventIds };
}

export async function triggerAutoEventNotification({
  adminDb,
  messaging,
  triggerType,
  entity,
  actor,
  retryDelaysMs = [250, 750],
}) {
  const settings = await getNotificationSettings(adminDb);
  if (!settings.notificationsEnabled) {
    return { skipped: true, reason: 'notifications_disabled' };
  }

  let lockKey = '';
  let payload = null;

  if (triggerType === 'new_event' && settings.autoNotifyNewEvent) {
    if (!entity?.id || entity.publishState !== 'Published') {
      return { skipped: true, reason: 'not_published' };
    }
    lockKey = `auto_new_event_${entity.id}`;
    const catTopic = resolveCategoryTopic(entity.category || '');
    const categoryDisplay = entity.category || 'Campus Event';
    const dateDisplay = entity.dateLabel || (entity.isoDate ? entity.isoDate : 'Date TBA');
    payload = validateNotificationInput({
      title: `New Event: ${String(entity.title || 'Campus Event').slice(0, 95)}`,
      body: [
        categoryDisplay,
        dateDisplay,
        entity.venue || '',
        entity.odStatus === 'available' ? 'OD Available' : '',
      ]
        .filter(Boolean)
        .join(' · '),
      channelId: 'new_events',
      targetAudience: catTopic ? 'topic_category' : 'topic_new_events',
      categorySlug: catTopic,
      targetType: 'event',
      eventId: entity.id,
      badgeText: entity.odStatus === 'available' ? 'OD Available' : categoryDisplay,
      imageUrl: typeof entity.posterUrl === 'string' && entity.posterUrl.startsWith('https://') ? entity.posterUrl : '',
      critical: false,
    });
  } else if (triggerType === 'od_update' && settings.autoNotifyOdChange) {
    if (!entity?.id || entity.publishState !== 'Published') {
      return { skipped: true, reason: 'not_published' };
    }
    const normalizedOdStatus =
      entity.odStatus === 'available'
        ? 'available'
        : entity.odStatus === 'none'
          ? 'none'
          : 'not-confirmed';
    if (normalizedOdStatus !== 'available' && normalizedOdStatus !== 'none') {
      return { skipped: true, reason: 'od_status_not_confirmed' };
    }
    lockKey = `auto_od_${entity.id}_${normalizedOdStatus}`;
    const statusLabel = normalizedOdStatus === 'available' ? 'OD Available' : 'No OD';
    payload = validateNotificationInput({
      title: `${statusLabel}: ${String(entity.title || 'Campus Event').slice(0, 90)}`,
      body:
        normalizedOdStatus === 'available'
          ? 'On-Duty approval is now confirmed as available for this event.'
          : 'On-Duty is not available for this event.',
      channelId: 'od_updates',
      targetAudience: 'topic_od',
      targetType: 'event',
      eventId: entity.id,
      badgeText: statusLabel,
      imageUrl: typeof entity.posterUrl === 'string' && entity.posterUrl.startsWith('https://') ? entity.posterUrl : '',
      critical: normalizedOdStatus === 'available',
    });
  } else if (triggerType === 'club_recruitment' && settings.autoNotifyClubRecruitment) {
    if (!entity?.id || entity.publishState !== 'Published' || entity.recruitmentStatus !== 'Recruiting Now') {
      return { skipped: true, reason: 'club_not_recruiting' };
    }
    const cycleKey = entity.recruitmentOpenDate || entity.recruitmentDeadline || 'active';
    lockKey = `auto_club_recruit_${entity.id}_${cycleKey}`;
    payload = validateNotificationInput({
      title: `${String(entity.name || 'Campus Club').slice(0, 80)} Recruitment Now Open`,
      body: entity.recruitmentDeadline
        ? `Applications close ${entity.recruitmentDeadline}. Open Club Details to apply.`
        : 'Club applications are now open. Tap to view eligibility and apply.',
      channelId: 'club_recruitment',
      targetAudience: 'topic_club_recruitment',
      targetType: 'club',
      clubId: entity.id,
      badgeText: 'Recruiting Now',
      critical: false,
    });
  } else if (triggerType === 'campus_announcement' && settings.autoNotifyAnnouncement) {
    if (!entity?.id || entity.status !== 'Published') {
      return { skipped: true, reason: 'announcement_not_published' };
    }
    lockKey = `auto_announcement_${entity.id}`;
    payload = validateNotificationInput({
      title: 'Campus Announcement · VIT-AP',
      body: String(entity.text || '').slice(0, 260),
      channelId: 'campus_announcements',
      targetAudience: 'topic_all',
      targetType: 'announcement',
      badgeText: 'Announcement',
      critical: false,
    });
  } else {
    return { skipped: true, reason: 'trigger_disabled' };
  }

  const claimed = await claimDispatchLock(adminDb, lockKey, {
    source: `auto_${triggerType}`,
    entityId: entity.id,
  });
  if (!claimed) {
    return { skipped: true, reason: 'duplicate_prevented' };
  }

  const log = await dispatchNotification({
    adminDb,
    messaging,
    input: {
      ...payload,
      notificationId: lockKey,
      ...(triggerType === 'new_event' && payload.categorySlug
        ? {
            fcmCondition: `'new_events' in topics || '${payload.categorySlug}' in topics`,
            targetLabel: `new_events + ${payload.categorySlug}`,
          }
        : {}),
    },
    actor,
    retryDelaysMs,
  });

  if (log.status === 'Failed' && log.transientFailure) {
    // Allow future scheduler/manual recovery when a transient FCM outage occurred
    await releaseDispatchLock(adminDb, lockKey);
  }

  return { skipped: false, log };
}
