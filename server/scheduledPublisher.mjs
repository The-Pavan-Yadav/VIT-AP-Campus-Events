import { FieldValue } from 'firebase-admin/firestore';

function getIstParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hh = map.hour === '24' ? '00' : map.hour;
  return {
    nowMs: now.getTime(),
    todayIso: `${map.year}-${map.month}-${map.day}`,
  };
}

export function parseIstDateTimeServer(value) {
  if (!value || typeof value !== 'string') return NaN;
  const trimmed = value.trim();
  if (!trimmed) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}T00:00:00+05:30`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    return Date.parse(`${withSeconds}+05:30`);
  }
  return Date.parse(trimmed);
}

export function parseIstDeadlineMsServer(value) {
  if (!value || typeof value !== 'string') return NaN;
  const trimmed = value.trim();
  if (!trimmed) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}T23:59:59.999+05:30`);
  }
  return parseIstDateTimeServer(trimmed);
}

export function computeIstLifecycleServer(data, now = new Date()) {
  if (data.lifecycleStatus === 'Cancelled') return 'Cancelled';
  const { nowMs, todayIso } = getIstParts(now);

  const startStr = data.startDateTime || (data.isoDate ? `${data.isoDate}T00:00` : '');
  const endStr = data.endDateTime || (data.isoDate ? `${data.isoDate}T23:59:59` : '');
  const startMs = parseIstDateTimeServer(startStr);
  const endMs = parseIstDateTimeServer(endStr);
  const deadlineMs = parseIstDeadlineMsServer(data.registrationDeadlineIso);

  if (!Number.isNaN(endMs) && endMs < nowMs) return 'Completed';
  const startDay = startStr ? String(startStr).split('T')[0] : data.isoDate;
  if (
    startDay === todayIso ||
    (!Number.isNaN(startMs) && startMs <= nowMs && (Number.isNaN(endMs) || endMs >= nowMs))
  ) {
    return 'Happening Today';
  }
  if (data.lifecycleStatus === 'Registration Closed') return 'Registration Closed';
  if (!Number.isNaN(deadlineMs)) {
    if (deadlineMs < nowMs) return 'Registration Closed';
    if (deadlineMs - nowMs <= 48 * 3600 * 1000) return 'Closing Soon';
  }
  return 'Upcoming';
}

export function isScheduledPublishDueServer(data, now = new Date()) {
  if (data.publishState !== 'Scheduled' || !data.scheduledPublishTime) return false;
  const scheduledMs = parseIstDateTimeServer(data.scheduledPublishTime);
  if (Number.isNaN(scheduledMs)) return false;
  return scheduledMs <= now.getTime();
}

/**
 * Promotes any Firestore events whose scheduledPublishTime (IST) has elapsed,
 * ensuring scheduled publishing runs reliably even when no admin has the CMS open.
 */
export async function promoteDueScheduledEvents(adminDb, now = new Date()) {
  const snap = await adminDb
    .collection('events')
    .where('publishState', '==', 'Scheduled')
    .limit(50)
    .get();

  if (snap.empty) {
    return { promotedCount: 0, promotedIds: [], promotedEvents: [] };
  }

  const dueDocs = snap.docs.filter((d) => isScheduledPublishDueServer(d.data(), now));
  if (dueDocs.length === 0) {
    return { promotedCount: 0, promotedIds: [], promotedEvents: [] };
  }

  const batch = adminDb.batch();
  const promotedIds = [];
  const promotedEvents = [];

  for (const docSnap of dueDocs) {
    const data = docSnap.data();
    const lifecycleStatus = computeIstLifecycleServer(data, now);
    batch.update(docSnap.ref, {
      publishState: 'Published',
      lifecycleStatus,
      updatedAt: FieldValue.serverTimestamp(),
    });
    promotedIds.push(docSnap.id);
    promotedEvents.push({
      id: docSnap.id,
      data: {
        ...(data || {}),
        publishState: 'Published',
        lifecycleStatus,
      },
    });

    const logRef = adminDb.collection('admin_logs').doc();
    batch.set(logRef, {
      timestamp: now.toISOString(),
      adminId: 'SYSTEM-SCHEDULER',
      adminName: 'IST Scheduler',
      event: `Auto-published scheduled event "${data.title || docSnap.id}" (IST)`,
      targetRecord: `${data.title || docSnap.id} (${docSnap.id})`,
      targetIp: 'scheduler',
    });
  }

  await batch.commit();
  return { promotedCount: promotedIds.length, promotedIds, promotedEvents };
}
