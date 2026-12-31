/**
 * Trusted server-side Firebase Admin SDK HTTP API for Super Admin & Admin operations.
 *
 * Requires:
 *   - GOOGLE_APPLICATION_CREDENTIALS pointing to Firebase service account JSON
 *   - `firebase-admin` installed in server environment
 *   - All privileged requests verified via Firebase ID token (with revocation check) + custom claims
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import {
  createAnalyticsCollectorState,
  getIstDateKey,
  isAutomatedTrafficUserAgent,
  sanitizePageViewBatch,
} from './analyticsService.mjs';
import { promoteDueScheduledEvents } from './scheduledPublisher.mjs';
import {
  buildDeviceDocId,
  canActorSendNotifications,
  claimDispatchLock,
  dispatchNotification,
  getNotificationSettings,
  normalizeSubscribedTopics,
  processAutomaticClosingSoonNotifications,
  processDueScheduledNotifications,
  triggerAutoEventNotification,
  validateNotificationInput,
} from './fcmNotificationService.mjs';
import {
  buildPublicBannerPatch,
  serializeAnnouncementDoc,
  validateAnnouncementInput,
} from './announcementsHelper.mjs';
import {
  ALLOWED_MEDIA_PURPOSES,
  buildPrivateDownloadUrl,
  countFirestoreAssetReferences,
  createRateLimiter,
  decodeAndValidateBase64Image,
  destroyCloudinaryAssetWithRetry,
  loadServerEnvFile,
  uploadImageToCloudinary,
} from './cloudinaryService.mjs';
import {
  cleanupCompletedEventPosters,
  isEventCompletedForArchiving,
  stripPosterMetadataFieldsForPublic,
} from './posterCleanupService.mjs';
import {
  ALLOWED_ADMIN_JOB_TITLES,
  assertAdminClaims,
  assertStudentClaims,
  assertSuperAdminClaims,
  AUTHORIZED_SUPER_ADMIN_UID,
  extractBearerToken,
  isStrongAdminPassword,
  isValidRegNo,
  normalizeRegNo,
} from './superAdminAuthGuard.mjs';
import {
  assertMonotonicUniqueVersionCode,
  sanitizePublicAppUpdateMetadata,
  selectLatestPublishedRelease,
  validateAppReleasePayload,
  validateSimplifiedPublishInput,
} from './appUpdatesService.mjs';
import { verifyAndExtractApkMetadata } from './apkVerifier.mjs';
import { extractEventWithGemini } from './aiEventImportService.mjs';
import {
  describeSettingsAuditEvent,
  extractMaintenanceConfig,
  sanitizePublicGlobalConfig,
  validatePlatformSettingsPatch,
} from './maintenanceHelper.mjs';

loadServerEnvFile();

const EXPECTED_PROJECT_ID = 'vit-ap-campus-events';
const PORT = Number(process.env.PORT ?? 8787);
const ALLOWED_EVENT_CATEGORIES = new Set([
  'Hackathons',
  'Workshops',
  'Technical Events',
  'Cultural',
  'Cultural Events',
  'Club Activities',
  'Competitions',
  'Clubs',
  'Seminars',
  'Career Opportunities',
  'Sports',
]);

function computeInitials(name, fallback = 'ST') {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function sanitizeInterests(rawInterests) {
  if (!Array.isArray(rawInterests)) return [];
  const unique = [];
  for (const cat of rawInterests) {
    if (typeof cat === 'string' && ALLOWED_EVENT_CATEGORIES.has(cat) && !unique.includes(cat)) {
      unique.push(cat);
    }
    if (unique.length >= 11) break;
  }
  return unique;
}

function parseServiceAccountJson(rawValue) {
  let trimmed = String(rawValue ?? '').trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed.startsWith('{')) {
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) trimmed = decoded;
    } catch {
      // ignore invalid base64
    }
  }
  const parsed = JSON.parse(trimmed);
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

function hasAdminSdkCredentialsConfigured() {
  return Boolean(
    (process.env.FIREBASE_SERVICE_ACCOUNT_JSON &&
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim()) ||
      (process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON &&
        process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON.trim()) ||
      (process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY) ||
      (process.env.GOOGLE_APPLICATION_CREDENTIALS &&
        fs.existsSync(path.resolve(process.env.GOOGLE_APPLICATION_CREDENTIALS))),
  );
}

function hasCloudinaryCredentialsConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim(),
  );
}

function initAdminSdk() {
  if (getApps().length > 0) return;

  const rawJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  if (rawJson && rawJson.trim()) {
    try {
      const serviceAccount = parseServiceAccountJson(rawJson);
      initializeApp({
        credential: cert(serviceAccount),
        projectId: EXPECTED_PROJECT_ID,
      });
      return;
    } catch (err) {
      console.error(
        '[initAdminSdk] Invalid service account JSON:',
        err instanceof Error ? err.message : 'parse error',
      );
      const wrapped = new Error('Server authentication service is temporarily unavailable.');
      wrapped.statusCode = 503;
      throw wrapped;
    }
  }

  if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID.trim(),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL.trim(),
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
      projectId: EXPECTED_PROJECT_ID,
    });
    return;
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath) {
    console.error('[initAdminSdk] Firebase Admin SDK credentials are not configured.');
    const err = new Error('Server authentication service is temporarily unavailable.');
    err.statusCode = 503;
    throw err;
  }
  const resolved = path.resolve(credPath);
  if (!fs.existsSync(resolved)) {
    console.error('[initAdminSdk] Configured service account file was not found.');
    const err = new Error('Server authentication service is temporarily unavailable.');
    err.statusCode = 503;
    throw err;
  }
  const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  initializeApp({
    credential: cert(serviceAccount),
    projectId: EXPECTED_PROJECT_ID,
  });
}

async function verifyBearerToken(req, adminAuth = getAuth()) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    const err = new Error('Unauthorized: Missing Bearer Firebase ID token.');
    err.statusCode = 401;
    throw err;
  }
  try {
    return await adminAuth.verifyIdToken(token, true);
  } catch {
    const err = new Error('Unauthorized: Invalid, expired, or revoked Firebase ID token.');
    err.statusCode = 401;
    throw err;
  }
}

async function verifySuperAdminRequest(req, adminAuth = getAuth()) {
  const decoded = await verifyBearerToken(req, adminAuth);
  return assertSuperAdminClaims(decoded);
}

async function verifyAdminRequest(req, adminAuth = getAuth()) {
  const decoded = await verifyBearerToken(req, adminAuth);
  return assertAdminClaims(decoded);
}

async function verifyStudentRequest(req, adminAuth = getAuth()) {
  const decoded = await verifyBearerToken(req, adminAuth);
  return assertStudentClaims(decoded);
}

const mediaUploadLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 15 });
const mediaDeleteLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 40 });
const deviceRegistrationLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 30 });
const notificationDispatchLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 25 });
const aiExtractLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 20 });
const contactIpLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 5 });
const contactEmailLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 3 });
const analyticsState = createAnalyticsCollectorState();
const PUBLIC_SYNC_COOLDOWN_MS = 15 * 60_000;
const PUBLIC_MAINTENANCE_COOLDOWN_MS = 2 * 60 * 60_000;
const ADMIN_ACTOR_TTL_MS = 60_000;
const ADMIN_COLLECTION_CACHE_TTL_MS = 45_000;
let lastPublicScheduleSyncMs = 0;

// Scoped per-Firestore-instance caches so isolated test mocks never collide while
// production isolates share warm actor/settings/announcements/releases caches cleanly.
const serverDbCaches = new WeakMap();

function getServerDbCache(adminDb) {
  if (!adminDb || typeof adminDb !== 'object') {
    return null;
  }
  let entry = serverDbCaches.get(adminDb);
  if (!entry) {
    entry = {
      adminActors: new Map(),
      adminDirectoryLookup: null,
      notificationSettings: null,
      announcements: null,
      notificationOverview: null,
      appReleases: null,
    };
    serverDbCaches.set(adminDb, entry);
  }
  return entry;
}

function invalidateAdminActorCache(adminDb, uid) {
  const cache = getServerDbCache(adminDb);
  if (!cache) return;
  if (uid) cache.adminActors.delete(uid);
  else cache.adminActors.clear();
  cache.adminDirectoryLookup = null;
}

function inferMutationScopesFromAuditEvent(eventText = '') {
  const text = String(eventText || '').toLowerCase();
  const scopes = new Set();
  if (/event|od status|featured|auto-published|cleanup|poster/.test(text)) scopes.add('events');
  if (/club|recruitment/.test(text)) scopes.add('clubs');
  if (/categor/.test(text)) scopes.add('categories');
  if (/submission/.test(text)) {
    scopes.add('submissions');
    scopes.add('events');
    scopes.add('dashboard_stats');
  }
  if (/issue/.test(text)) {
    scopes.add('issues');
    scopes.add('dashboard_stats');
  }
  if (/message|contact/.test(text)) {
    scopes.add('messages');
    scopes.add('dashboard_stats');
  }
  if (/student/.test(text)) {
    scopes.add('students');
    scopes.add('dashboard_stats');
  }
  if (/admin\s|created admin|suspended admin|reactivated admin|deleted admin|password reset/.test(text)) {
    scopes.add('admins');
  }
  if (/announcement|banner/.test(text)) {
    scopes.add('announcements');
    scopes.add('settings');
  }
  if (/setting|legal|maintenance/.test(text)) scopes.add('settings');
  if (/notification/.test(text)) scopes.add('notifications');
  if (/android app|app update|release/.test(text)) scopes.add('app_updates');
  if (/analytics/.test(text)) scopes.add('analytics');
  return Array.from(scopes);
}

function invalidateNotificationServerCaches(adminDb, { includeSettings = false } = {}) {
  const cache = getServerDbCache(adminDb);
  if (!cache) return;
  cache.notificationOverview = null;
  if (includeSettings) {
    cache.notificationSettings = null;
  }
}

function invalidateAnnouncementsServerCache(adminDb) {
  const cache = getServerDbCache(adminDb);
  if (cache) cache.announcements = null;
}

function invalidateAppReleasesServerCache(adminDb) {
  const cache = getServerDbCache(adminDb);
  if (cache) cache.appReleases = null;
}

async function getCachedNotificationSettingsServer(adminDb, forceRefresh = false) {
  const cache = getServerDbCache(adminDb);
  const nowMs = Date.now();
  if (!forceRefresh && cache?.notificationSettings && nowMs < cache.notificationSettings.expiresAt) {
    return cache.notificationSettings.value;
  }
  const value = await getNotificationSettings(adminDb);
  if (cache) {
    cache.notificationSettings = {
      value,
      expiresAt: Date.now() + ADMIN_COLLECTION_CACHE_TTL_MS,
    };
  }
  return value;
}

export function resetPublicSyncTimerForTest() {
  lastPublicScheduleSyncMs = 0;
}

async function claimPublicScheduledSyncLease(adminDb, nowMs, cooldownMs = PUBLIC_SYNC_COOLDOWN_MS) {
  const leaseRef = adminDb.collection('fcm_dispatch_locks').doc('public_scheduled_sync_lease');
  const nextAllowedMs = nowMs + cooldownMs;

  const evaluateLease = (data) => {
    const existingNext = typeof data.nextAllowedMs === 'number' ? data.nextAllowedMs : 0;
    const existingLast = typeof data.lastRunAtMs === 'number' ? data.lastRunAtMs : 0;
    const existingMaintenance = typeof data.lastMaintenanceAtMs === 'number' ? data.lastMaintenanceAtMs : 0;
    if (nowMs < existingNext) {
      return { granted: false, lastRunAtMs: existingLast, runMaintenance: false };
    }
    const runMaintenance =
      existingMaintenance === 0 || nowMs - existingMaintenance >= PUBLIC_MAINTENANCE_COOLDOWN_MS;
    return {
      granted: true,
      lastRunAtMs: nowMs,
      runMaintenance,
      nextMaintenanceAtMs: runMaintenance ? nowMs : existingMaintenance,
    };
  };

  if (typeof adminDb.runTransaction === 'function') {
    return adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(leaseRef);
      const data = snap.exists ? snap.data() || {} : {};
      const verdict = evaluateLease(data);
      if (!verdict.granted) {
        return verdict;
      }
      tx.set(
        leaseRef,
        {
          lastRunAtMs: nowMs,
          nextAllowedMs,
          lastMaintenanceAtMs: verdict.nextMaintenanceAtMs,
          updatedAt: new Date(nowMs).toISOString(),
        },
        { merge: true },
      );
      return verdict;
    });
  }

  const snap = await leaseRef.get();
  const data = snap.exists ? snap.data() || {} : {};
  const verdict = evaluateLease(data);
  if (!verdict.granted) {
    return verdict;
  }
  await leaseRef.set(
    {
      lastRunAtMs: nowMs,
      nextAllowedMs,
      lastMaintenanceAtMs: verdict.nextMaintenanceAtMs,
      updatedAt: new Date(nowMs).toISOString(),
    },
    { merge: true },
  );
  return verdict;
}

async function deleteStudentDeviceTokensForUid(adminDb, uid) {
  if (!uid) return 0;
  const snap = await adminDb
    .collection('student_device_tokens')
    .where('uid', '==', uid)
    .limit(100)
    .get();
  if (snap.empty) return 0;
  const batch = adminDb.batch();
  for (const d of snap.docs) {
    batch.delete(d.ref);
  }
  await batch.commit();
  return snap.size;
}

async function runScheduledAutomationCycle(
  adminDb,
  adminMessaging,
  { includeMaintenance = true } = {},
) {
  const result = await promoteDueScheduledEvents(adminDb);
  let notificationSettings = null;
  if (result.promotedCount > 0 || includeMaintenance) {
    notificationSettings = await getCachedNotificationSettingsServer(adminDb).catch(() => null);
  }

  if (result.promotedCount > 0) {
    invalidatePublicBootstrapCache();
    invalidateNotificationServerCaches(adminDb);
    const promotedMap = new Map(
      Array.isArray(result.promotedEvents)
        ? result.promotedEvents.map((item) => [item.id, item.data])
        : [],
    );
    for (const evId of result.promotedIds) {
      try {
        let entityData = promotedMap.get(evId) ?? null;
        if (!entityData) {
          const snap = await adminDb.collection('events').doc(evId).get();
          entityData = snap.exists ? snap.data() : null;
        }
        if (entityData) {
          await triggerAutoEventNotification({
            adminDb,
            messaging: adminMessaging,
            triggerType: 'new_event',
            entity: { id: evId, ...entityData },
            actor: { uid: 'SYSTEM-SCHEDULER', name: 'IST Scheduler', role: 'Scheduler', isSuper: true },
          });
        }
      } catch {
        // Non-blocking auto notification
      }
    }
  }

  let notificationsDispatched = 0;
  let closingSoonSent = 0;
  try {
    const schedRes = await processDueScheduledNotifications({
      adminDb,
      messaging: adminMessaging,
    });
    notificationsDispatched = schedRes.dispatchedCount;
    if (notificationsDispatched > 0) {
      invalidateNotificationServerCaches(adminDb);
    }
  } catch {
    // Never abort scheduled event publishing on FCM transient failure
  }

  let posterCleanup = {
    completedCandidatesCount: 0,
    archivedCount: 0,
    postersDeletedCount: 0,
    failedCount: 0,
  };

  if (includeMaintenance) {
    // Share a single Published events query across closing-soon reminders and completed poster cleanup.
    let sharedPublishedDocs = null;
    try {
      const publishedSnap = await adminDb
        .collection('events')
        .where('publishState', '==', 'Published')
        .limit(200)
        .get();
      sharedPublishedDocs = publishedSnap.docs ?? [];
    } catch {
      sharedPublishedDocs = null;
    }

    try {
      const closingRes = await processAutomaticClosingSoonNotifications({
        adminDb,
        messaging: adminMessaging,
        prefetchedSettings: notificationSettings,
        prefetchedPublishedDocs: sharedPublishedDocs,
      });
      closingSoonSent = closingRes.sentCount;
      if (closingSoonSent > 0) {
        invalidateNotificationServerCaches(adminDb);
      }
    } catch {
      // Non-blocking closing-soon trigger
    }

    try {
      const cleanupRes = await cleanupCompletedEventPosters(adminDb, {
        dryRun: false,
        prefetchedPublishedDocs: sharedPublishedDocs,
      });
      if (cleanupRes.shouldInvalidateCache) {
        invalidatePublicBootstrapCache();
      }
      posterCleanup = {
        completedCandidatesCount: cleanupRes.completedCandidatesCount,
        archivedCount: cleanupRes.archivedCount ?? 0,
        postersDeletedCount: cleanupRes.postersDeletedCount ?? 0,
        failedCount: cleanupRes.failedDeletions?.length ?? 0,
      };
    } catch {
      // Non-blocking poster archive cleanup
    }
  }

  return {
    promotedCount: result.promotedCount,
    promotedIds: result.promotedIds,
    notificationsDispatched,
    closingSoonSent,
    posterCleanup,
  };
}

const PUBLIC_BOOTSTRAP_TTL_MS = 300_000;
const PUBLIC_CLUBS_TTL_MS = 900_000;
const PUBLIC_MAINTENANCE_TTL_MS = 10_000;
const PUBLIC_MONTH_EVENTS_MAX = 12;
const PUBLISHED_EVENT_EXISTENCE_TTL_MS = 300_000;
let publicCacheGeneration = 0;
const publicSubCacheState = {
  events: { value: null, inFlight: null, inFlightGen: 0 },
  clubs: { value: null, inFlight: null, inFlightGen: 0 },
  meta: { value: null, inFlight: null, inFlightGen: 0 },
  maintenance: { value: null, inFlight: null, inFlightGen: 0 },
  bootstrap: { value: null, inFlight: null, inFlightGen: 0 },
  months: new Map(),
  monthsInFlight: new Map(),
};
const publishedEventExistsCache = new Map();

export function invalidatePublicBootstrapCache() {
  publicCacheGeneration += 1;
  publicSubCacheState.events.value = null;
  publicSubCacheState.events.inFlight = null;
  publicSubCacheState.clubs.value = null;
  publicSubCacheState.clubs.inFlight = null;
  publicSubCacheState.meta.value = null;
  publicSubCacheState.meta.inFlight = null;
  publicSubCacheState.maintenance.value = null;
  publicSubCacheState.maintenance.inFlight = null;
  publicSubCacheState.bootstrap.value = null;
  publicSubCacheState.bootstrap.inFlight = null;
  publicSubCacheState.months.clear();
  publicSubCacheState.monthsInFlight.clear();
  publishedEventExistsCache.clear();
}

function logFirestoreDiag({
  endpoint,
  querySource,
  collection,
  docsReturned,
  cacheStatus,
  estReads,
  estWrites = 0,
}) {
  try {
    console.info(
      '[firestore-diag]',
      JSON.stringify({
        endpoint: String(endpoint || ''),
        querySource: String(querySource || ''),
        collection: String(collection || ''),
        docsReturned: Number(docsReturned || 0),
        cacheStatus: String(cacheStatus || 'UNKNOWN'),
        estReads: Number(estReads || 0),
        estWrites: Number(estWrites || 0),
      }),
    );
  } catch {
    // Non-blocking diagnostic log
  }
}

const APP_UPDATE_CACHE_TTL_MS = 120_000;
let publicAppUpdateCache = null;
let publicAppUpdateInFlight = null;

export function invalidatePublicAppUpdateCache() {
  publicAppUpdateCache = null;
}

async function getCachedPublicAppUpdate(adminDb, forceRefresh = false) {
  const nowMs = Date.now();
  if (!forceRefresh && publicAppUpdateCache && nowMs < publicAppUpdateCache.expiresAt) {
    return publicAppUpdateCache;
  }
  if (!forceRefresh && publicAppUpdateInFlight) {
    return publicAppUpdateInFlight;
  }

  publicAppUpdateInFlight = (async () => {
    const snap = await adminDb.collection('public_config').doc('app_update').get();
    const raw = snap.exists ? serializePlainFirestoreValue(snap.data()) : null;
    const latestRelease =
      raw && raw.latestRelease && typeof raw.latestRelease === 'object'
        ? {
            versionName: String(raw.latestRelease.versionName ?? ''),
            versionCode: Number(raw.latestRelease.versionCode ?? 0),
            title: String(raw.latestRelease.title ?? ''),
            releaseNotes: String(raw.latestRelease.releaseNotes ?? ''),
            downloadUrl: String(raw.latestRelease.downloadUrl ?? ''),
            fileSize: String(raw.latestRelease.fileSize ?? ''),
            sha256Checksum: String(raw.latestRelease.sha256Checksum ?? ''),
            updateType:
              raw.latestRelease.updateType === 'Mandatory' ? 'Mandatory' : 'Optional',
            mandatory: Boolean(raw.latestRelease.mandatory),
            reminderIntervalHours: Number(raw.latestRelease.reminderIntervalHours) || 24,
            publishedAt: raw.latestRelease.publishedAt ?? null,
          }
        : null;

    const payload = {
      updateAvailable: Boolean(latestRelease && latestRelease.versionCode > 0),
      latestRelease: latestRelease && latestRelease.versionCode > 0 ? latestRelease : null,
      fetchedAt: new Date().toISOString(),
    };
    const etag = `"${crypto
      .createHash('sha1')
      .update(JSON.stringify(payload.latestRelease ?? null))
      .digest('hex')
      .slice(0, 16)}"`;
    const entry = {
      payload,
      etag,
      expiresAt: Date.now() + APP_UPDATE_CACHE_TTL_MS,
    };
    publicAppUpdateCache = entry;
    return entry;
  })();

  try {
    return await publicAppUpdateInFlight;
  } finally {
    publicAppUpdateInFlight = null;
  }
}

async function listAppReleasesDesc(adminDb, { forceRefresh = false } = {}) {
  const cache = getServerDbCache(adminDb);
  const nowMs = Date.now();
  if (!forceRefresh && cache?.appReleases && nowMs < cache.appReleases.expiresAt) {
    return cache.appReleases.releases;
  }
  const snap = await adminDb.collection('app_releases').limit(200).get();
  const releases = snap.docs
    .map((docSnap) => ({
      id: docSnap.id,
      ...(serializePlainFirestoreValue(docSnap.data()) || {}),
    }))
    .sort((a, b) => (Number(b.versionCode) || 0) - (Number(a.versionCode) || 0));
  if (cache) {
    cache.appReleases = {
      releases,
      expiresAt: Date.now() + ADMIN_COLLECTION_CACHE_TTL_MS,
    };
  }
  return releases;
}

async function syncPublicAppUpdateDoc(adminDb, { releases: preloadedReleases } = {}) {
  const releases = Array.isArray(preloadedReleases)
    ? [...preloadedReleases].sort((a, b) => (Number(b.versionCode) || 0) - (Number(a.versionCode) || 0))
    : await listAppReleasesDesc(adminDb);
  const latestPublished = selectLatestPublishedRelease(releases);
  const latestMeta = sanitizePublicAppUpdateMetadata(latestPublished);
  const targetUpdateAvailable = Boolean(latestMeta);
  const targetFingerprint = JSON.stringify({
    updateAvailable: targetUpdateAvailable,
    latestRelease: latestMeta,
  });

  const cachedPayload = publicAppUpdateCache?.payload;
  const matchesCached =
    cachedPayload &&
    JSON.stringify({
      updateAvailable: Boolean(cachedPayload.updateAvailable),
      latestRelease: cachedPayload.latestRelease ?? null,
    }) === targetFingerprint;

  if (!matchesCached) {
    const publicRef = adminDb.collection('public_config').doc('app_update');
    const existingSnap = await publicRef.get();
    const existingData = existingSnap.exists
      ? serializePlainFirestoreValue(existingSnap.data())
      : null;
    const matchesDb =
      existingData &&
      JSON.stringify({
        updateAvailable: Boolean(existingData.updateAvailable),
        latestRelease: existingData.latestRelease ?? null,
      }) === targetFingerprint;

    if (!matchesDb) {
      await publicRef.set({
        updateAvailable: targetUpdateAvailable,
        latestRelease: latestMeta,
        updatedAt: new Date().toISOString(),
      });
      invalidatePublicAppUpdateCache();
    }
  }
  return { releases, latestPublished };
}

async function maybeNotifyAppRelease({ adminDb, messaging, release, superAdmin }) {
  if (
    !release ||
    release.publishState !== 'Published' ||
    release.notifyAllUsers !== true ||
    release.notificationSent === true
  ) {
    return { attempted: false };
  }

  try {
    const settings = await getNotificationSettings(adminDb);
    if (settings.notificationsEnabled === false) {
      return { attempted: false, skippedReason: 'notifications_disabled' };
    }

    const lockKey = `app_update_${release.id}_v${release.versionCode}`;
    const claimed = await claimDispatchLock(adminDb, lockKey, {
      actorUid: superAdmin.uid,
      releaseId: release.id,
      versionCode: release.versionCode,
    });
    if (!claimed) {
      return { attempted: false, skippedReason: 'already_notified' };
    }

    const isMandatory = release.updateType === 'Mandatory';
    const notifTitle = isMandatory
      ? `Mandatory Update v${release.versionName}: ${release.updateTitle}`
      : `App Update v${release.versionName}: ${release.updateTitle}`;
    const bodyPreview = String(release.releaseNotes || '').replace(/\s+/g, ' ').trim().slice(0, 320);

    const log = await dispatchNotification({
      adminDb,
      messaging,
      input: {
        title: notifTitle.slice(0, 120),
        body:
          bodyPreview ||
          `VIT-AP Campus Events Android v${release.versionName} is now available for download.`,
        channelId: 'campus_announcements',
        targetAudience: 'topic_all',
        targetType: 'announcement',
        badgeText: isMandatory ? 'Mandatory Update' : 'App Update',
        critical: isMandatory,
        idempotencyKey: lockKey,
      },
      actor: {
        uid: superAdmin.uid,
        name: superAdmin.name || 'Super Admin',
        role: 'Super Admin',
        isSuper: true,
      },
    });

    const notified = log.status !== 'Failed';
    await adminDb
      .collection('app_releases')
      .doc(release.id)
      .set(
        {
          notificationSent: notified,
          notificationLogId: log.id ?? null,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );

    return { attempted: true, status: log.status, logId: log.id };
  } catch (err) {
    return {
      attempted: true,
      status: 'Failed',
      error: err instanceof Error ? err.message : 'Notification dispatch failed',
    };
  }
}

function serializePlainFirestoreValue(val) {
  if (val === null || val === undefined) return val;
  if (typeof val?.toDate === 'function') {
    return val.toDate().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(serializePlainFirestoreValue);
  }
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = serializePlainFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function sanitizePublicEventDoc(id, raw, now = new Date()) {
  const data = serializePlainFirestoreValue(raw) || {};
  delete data.createdBy;
  delete data.posterPublicId;
  if (isEventCompletedForArchiving(data, now)) {
    return stripPosterMetadataFieldsForPublic({ id, ...data });
  }
  return { id, ...data };
}

function sanitizePublicClubDoc(id, raw) {
  const data = serializePlainFirestoreValue(raw) || {};
  delete data.createdBy;
  delete data.updatedBy;
  return { id, ...data };
}

async function loadWithMemoryCache(slot, ttlMs, forceRefresh, loader) {
  const nowMs = Date.now();
  if (!forceRefresh && slot.value && nowMs < slot.value.expiresAt) {
    return { entry: slot.value, cacheStatus: 'HIT', estReads: 0 };
  }
  if (!forceRefresh && slot.inFlight && slot.inFlightGen === publicCacheGeneration) {
    const entry = await slot.inFlight;
    return { entry, cacheStatus: 'COALESCED', estReads: 0 };
  }

  const genAtStart = publicCacheGeneration;
  const promise = (async () => {
    const loaded = await loader();
    const entry = {
      ...loaded,
      expiresAt: Date.now() + ttlMs,
    };
    if (genAtStart === publicCacheGeneration) {
      slot.value = entry;
    }
    return entry;
  })();
  slot.inFlight = promise;
  slot.inFlightGen = genAtStart;

  try {
    const entry = await promise;
    return {
      entry,
      cacheStatus: 'MISS',
      estReads: Number(entry.lastEstReads || 0),
    };
  } finally {
    if (slot.inFlight === promise) {
      slot.inFlight = null;
    }
  }
}

function combineCacheStatuses(statuses) {
  if (statuses.includes('MISS')) return 'MISS';
  if (statuses.includes('COALESCED')) return 'COALESCED';
  return 'HIT';
}

function buildJsonEtag(payload) {
  const jsonString = JSON.stringify(payload);
  return `"${crypto.createHash('sha1').update(jsonString).digest('hex').slice(0, 16)}"`;
}

async function getCachedPublicEventsData(adminDb, forceRefresh = false) {
  return loadWithMemoryCache(
    publicSubCacheState.events,
    PUBLIC_BOOTSTRAP_TTL_MS,
    forceRefresh,
    async () => {
      const [eventsSnap, featuredSnap] = await Promise.all([
        adminDb.collection('events').where('publishState', '==', 'Published').limit(100).get(),
        adminDb.collection('public_config').doc('featured').get(),
      ]);

      const events = eventsSnap.docs.map((d) => sanitizePublicEventDoc(d.id, d.data()));
      const featuredRaw = featuredSnap.exists
        ? serializePlainFirestoreValue(featuredSnap.data())
        : null;
      const featuredConfig = featuredRaw
        ? {
            featuredEventOrder: Array.isArray(featuredRaw.featuredEventOrder)
              ? featuredRaw.featuredEventOrder.filter((item) => typeof item === 'string')
              : [],
            featuredAutoplayIntervalSec:
              typeof featuredRaw.featuredAutoplayIntervalSec === 'number'
                ? Math.max(2, Math.min(30, Math.round(featuredRaw.featuredAutoplayIntervalSec)))
                : 5,
          }
        : null;

      const exp = Date.now() + PUBLISHED_EVENT_EXISTENCE_TTL_MS;
      for (const ev of events) {
        publishedEventExistsCache.set(ev.id, { exists: true, expiresAt: exp });
      }

      const payload = {
        events,
        featuredConfig,
        fetchedAt: new Date().toISOString(),
      };
      return {
        payload,
        etag: buildJsonEtag(payload),
        lastEstReads: eventsSnap.docs.length + 1,
      };
    },
  );
}

async function getCachedPublicClubsData(adminDb, forceRefresh = false) {
  return loadWithMemoryCache(
    publicSubCacheState.clubs,
    PUBLIC_CLUBS_TTL_MS,
    forceRefresh,
    async () => {
      const clubsSnap = await adminDb
        .collection('clubs')
        .where('publishState', '==', 'Published')
        .limit(200)
        .get();
      const clubs = clubsSnap.docs.map((d) => sanitizePublicClubDoc(d.id, d.data()));
      const payload = {
        clubs,
        fetchedAt: new Date().toISOString(),
      };
      return {
        payload,
        etag: buildJsonEtag(payload),
        lastEstReads: clubsSnap.docs.length,
      };
    },
  );
}

async function getCachedPublicMetaData(adminDb, forceRefresh = false) {
  return loadWithMemoryCache(
    publicSubCacheState.meta,
    PUBLIC_BOOTSTRAP_TTL_MS,
    forceRefresh,
    async () => {
      const [categoriesSnap, globalSnap] = await Promise.all([
        adminDb.collection('categories').limit(50).get(),
        adminDb.collection('public_config').doc('global').get(),
      ]);
      const categories = categoriesSnap.docs.map((d) => ({
        id: d.id,
        ...(serializePlainFirestoreValue(d.data()) || {}),
      }));
      const globalConfig = sanitizePublicGlobalConfig(
        globalSnap.exists ? serializePlainFirestoreValue(globalSnap.data()) : null,
      );
      const payload = {
        categories,
        globalConfig,
        fetchedAt: new Date().toISOString(),
      };
      return {
        payload,
        etag: buildJsonEtag(payload),
        lastEstReads: categoriesSnap.docs.length + 1,
      };
    },
  );
}

async function getCachedPublicMaintenance(adminDb, forceRefresh = false) {
  return loadWithMemoryCache(
    publicSubCacheState.maintenance,
    PUBLIC_MAINTENANCE_TTL_MS,
    forceRefresh,
    async () => {
      // Never reuse publicSubCacheState.meta (300s TTL) here — that could extend
      // maintenance propagation up to ~5 minutes across cold/other instances.
      // Read the single public_config/global doc directly (<= 1 read per 15s per instance).
      const globalSnap = await adminDb.collection('public_config').doc('global').get();
      const raw = globalSnap.exists ? serializePlainFirestoreValue(globalSnap.data()) : null;
      const maint = extractMaintenanceConfig(raw);
      const payload = { ...maint, fetchedAt: new Date().toISOString() };
      return {
        payload,
        etag: buildJsonEtag(maint),
        lastEstReads: 1,
      };
    },
  );
}

async function getCachedPublicEventsResponse(adminDb, forceRefresh = false) {
  const [evRes, metaRes] = await Promise.all([
    getCachedPublicEventsData(adminDb, forceRefresh),
    getCachedPublicMetaData(adminDb, forceRefresh),
  ]);
  const payload = {
    events: evRes.entry.payload.events,
    categories: metaRes.entry.payload.categories,
    featuredConfig: evRes.entry.payload.featuredConfig,
    fetchedAt: evRes.entry.payload.fetchedAt,
  };
  return {
    entry: {
      payload,
      etag: buildJsonEtag(payload),
    },
    cacheStatus: combineCacheStatuses([evRes.cacheStatus, metaRes.cacheStatus]),
    estReads: evRes.estReads + metaRes.estReads,
  };
}

export function doesEventOverlapMonth(ev, monthParam) {
  if (!ev || !/^\d{4}-\d{2}$/.test(String(monthParam || ''))) return false;
  const startIso = String(ev.isoDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return false;

  const [yr, mo] = monthParam.split('-').map(Number);
  const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const monthStart = `${monthParam}-01`;
  const monthEnd = `${monthParam}-${String(lastDay).padStart(2, '0')}`;

  let endIso = startIso;
  if (ev.endDateTime) {
    const rawEnd = String(ev.endDateTime).trim();
    const parsedEnd = Date.parse(rawEnd);
    if (!Number.isNaN(parsedEnd)) {
      // Subtract 1ms so an exact midnight boundary (e.g. Jan 1 00:00 IST) does not spill into the next day.
      const istEndDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(parsedEnd - 1));
      if (/^\d{4}-\d{2}-\d{2}$/.test(istEndDate) && istEndDate >= startIso) {
        endIso = istEndDate;
      }
    } else {
      const datePrefix = rawEnd.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(datePrefix) && datePrefix >= startIso) {
        endIso = datePrefix;
      }
    }
  }

  return startIso <= monthEnd && endIso >= monthStart;
}

async function getCachedPublicMonthEvents(adminDb, monthParam, forceRefresh = false) {
  const evRes = await getCachedPublicEventsData(adminDb, forceRefresh);
  let monthEvents = evRes.entry.payload.events.filter((ev) =>
    doesEventOverlapMonth(ev, monthParam),
  );
  let extraReads = 0;
  let monthCacheStatus = evRes.cacheStatus;

  // Only query month window in Firestore if the 100-doc published cache reached capacity
  if (evRes.entry.payload.events.length >= 100) {
    const existing = publicSubCacheState.months.get(monthParam);
    const nowMs = Date.now();
    if (!forceRefresh && existing && nowMs < existing.expiresAt) {
      monthEvents = existing.events;
      monthCacheStatus = evRes.cacheStatus === 'HIT' ? 'HIT' : evRes.cacheStatus;
    } else if (!forceRefresh && publicSubCacheState.monthsInFlight.has(monthParam)) {
      monthEvents = await publicSubCacheState.monthsInFlight.get(monthParam);
      monthCacheStatus = evRes.cacheStatus === 'MISS' ? 'MISS' : 'COALESCED';
    } else {
      const [yr, mo] = monthParam.split('-').map(Number);
      const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
      const monthEnd = `${monthParam}-${String(lastDay).padStart(2, '0')}`;
      // 62-day lookback captures cross-month, cross-year, and leap-year multi-day events
      // without needing a full collection scan or a new composite index.
      const lookbackDate = new Date(Date.UTC(yr, mo - 1, 1 - 62));
      const lookbackStart = `${lookbackDate.getUTCFullYear()}-${String(
        lookbackDate.getUTCMonth() + 1,
      ).padStart(2, '0')}-${String(lookbackDate.getUTCDate()).padStart(2, '0')}`;
      const genAtStart = publicCacheGeneration;
      const baseEvents = monthEvents;

      const p = (async () => {
        const monthSnap = await adminDb
          .collection('events')
          .where('isoDate', '>=', lookbackStart)
          .where('isoDate', '<=', monthEnd)
          .limit(100)
          .get();
        extraReads = monthSnap.docs.length;
        const extra = monthSnap.docs
          .map((d) => sanitizePublicEventDoc(d.id, d.data()))
          .filter(
            (ev) =>
              ev.publishState === 'Published' &&
              ev.lifecycleStatus !== 'Cancelled' &&
              doesEventOverlapMonth(ev, monthParam),
          );
        const byId = new Map(baseEvents.map((e) => [e.id, e]));
        for (const ev of extra) byId.set(ev.id, ev);
        const merged = Array.from(byId.values());
        if (genAtStart === publicCacheGeneration) {
          if (publicSubCacheState.months.size >= PUBLIC_MONTH_EVENTS_MAX) {
            const oldestKey = publicSubCacheState.months.keys().next().value;
            if (oldestKey) publicSubCacheState.months.delete(oldestKey);
          }
          publicSubCacheState.months.set(monthParam, {
            events: merged,
            expiresAt: Date.now() + PUBLIC_BOOTSTRAP_TTL_MS,
          });
        }
        return merged;
      })();

      publicSubCacheState.monthsInFlight.set(monthParam, p);
      try {
        monthEvents = await p;
        monthCacheStatus = 'MISS';
      } finally {
        publicSubCacheState.monthsInFlight.delete(monthParam);
      }
    }
  }

  const payload = {
    events: monthEvents,
    month: monthParam,
    fetchedAt: evRes.entry.payload.fetchedAt,
  };
  return {
    entry: {
      payload,
      etag: buildJsonEtag(payload),
    },
    cacheStatus: monthCacheStatus,
    estReads: evRes.estReads + extraReads,
  };
}

async function getCachedPublicBootstrap(adminDb, forceRefresh = false) {
  return loadWithMemoryCache(
    publicSubCacheState.bootstrap,
    PUBLIC_BOOTSTRAP_TTL_MS,
    forceRefresh,
    async () => {
      const [evRes, clRes, metaRes] = await Promise.all([
        getCachedPublicEventsData(adminDb, forceRefresh),
        getCachedPublicClubsData(adminDb, forceRefresh),
        getCachedPublicMetaData(adminDb, forceRefresh),
      ]);
      const payload = {
        events: evRes.entry.payload.events,
        clubs: clRes.entry.payload.clubs,
        categories: metaRes.entry.payload.categories,
        globalConfig: metaRes.entry.payload.globalConfig,
        featuredConfig: evRes.entry.payload.featuredConfig,
        fetchedAt: new Date().toISOString(),
      };
      return {
        payload,
        etag: buildJsonEtag(payload),
        lastEstReads: evRes.estReads + clRes.estReads + metaRes.estReads,
      };
    },
  );
}

function mediaAssetDocId(publicId) {
  return crypto.createHash('sha256').update(String(publicId)).digest('hex').slice(0, 40);
}

async function resolveMediaUploader(req, adminDb, purpose, adminAuth = getAuth()) {
  const decoded = await verifyBearerToken(req, adminAuth);
  const spec = ALLOWED_MEDIA_PURPOSES[purpose];
  if (!spec) {
    const err = new Error('Unsupported upload purpose.');
    err.statusCode = 400;
    throw err;
  }

  const looksLikePrivileged =
    decoded.uid === AUTHORIZED_SUPER_ADMIN_UID ||
    decoded.role === 'super_admin' ||
    decoded.super_admin === true ||
    decoded.role === 'admin' ||
    decoded.admin === true;

  if (looksLikePrivileged) {
    const { decodedToken, isSuper } = assertAdminClaims(decoded);
    await resolveAdminActor(adminDb, decodedToken, isSuper);
    return {
      uid: decoded.uid,
      role: isSuper ? 'super_admin' : 'admin',
      isAdmin: true,
    };
  }

  if (!spec.roles.includes('student')) {
    const err = new Error('Forbidden: Only administrators may upload event posters.');
    err.statusCode = 403;
    throw err;
  }

  assertStudentClaims(decoded);
  const studentSnap = await adminDb.collection('students').doc(decoded.uid).get();
  if (studentSnap.exists && studentSnap.data().status === 'Suspended') {
    const err = new Error('Forbidden: Suspended student accounts cannot upload media.');
    err.statusCode = 403;
    throw err;
  }

  return {
    uid: decoded.uid,
    role: 'student',
    isAdmin: false,
  };
}

function parseJsonPayloadSafe(rawText) {
  if (!rawText) return {};
  try {
    const parsed = JSON.parse(rawText);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const err = new Error('Request body must be a JSON object.');
      err.statusCode = 400;
      throw err;
    }
    return parsed;
  } catch (err) {
    if (err?.statusCode === 400) throw err;
    const wrapped = new Error('Invalid JSON payload.');
    wrapped.statusCode = 400;
    throw wrapped;
  }
}

async function readJsonBody(req, maxBytes = 128 * 1024) {
  // Vercel @vercel/node pre-parses JSON/text bodies before invoking handler
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        const err = new Error('Request payload exceeds maximum allowed size.');
        err.statusCode = 413;
        throw err;
      }
      return parseJsonPayloadSafe(req.body);
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > maxBytes) {
        const err = new Error('Request payload exceeds maximum allowed size.');
        err.statusCode = 413;
        throw err;
      }
      return parseJsonPayloadSafe(req.body.toString('utf8'));
    }
    if (typeof req.body === 'object' && req.body !== null) {
      if (Array.isArray(req.body)) {
        const err = new Error('Request body must be a JSON object.');
        err.statusCode = 400;
        throw err;
      }
      if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > maxBytes) {
        const err = new Error('Request payload exceeds maximum allowed size.');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }
    const err = new Error('Invalid JSON payload.');
    err.statusCode = 400;
    throw err;
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Request payload exceeds maximum allowed size.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return parseJsonPayloadSafe(raw);
}

function getAllowedCorsOrigin(req) {
  const reqOrigin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  const allowSet = new Set();

  const rawAllowed = process.env.ALLOWED_ORIGIN ?? '';
  for (const entry of rawAllowed.split(',')) {
    const trimmed = entry.trim().replace(/\/$/, '');
    if (trimmed) allowSet.add(trimmed);
  }

  if (process.env.VERCEL_URL) {
    allowSet.add(`https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '')}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowSet.add(
      `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '')}`,
    );
  }

  if (!process.env.VERCEL && process.env.NODE_ENV !== 'production') {
    allowSet.add('http://localhost:5173');
    allowSet.add('http://127.0.0.1:5173');
  }

  if (reqOrigin && allowSet.has(reqOrigin)) {
    return reqOrigin;
  }
  return '';
}

function buildCorsHeaders(req, { publicUncredentialed = false } = {}) {
  if (publicUncredentialed) {
    // Public read-only endpoints do not read cookies or Authorization headers; omitting Vary: Origin
    // prevents CDN cache fragmentation across web, Android, and SSR requests.
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Expose-Headers': 'ETag',
    };
  }
  const origin = getAllowedCorsOrigin(req);
  const headers = {
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, If-None-Match',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Expose-Headers': 'ETag',
    Vary: 'Origin',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function matchesIfNoneMatch(headerValue, etag) {
  if (!etag || typeof headerValue !== 'string' || !headerValue.trim()) {
    return false;
  }
  const normalizeTag = (t) => t.trim().replace(/^W\//i, '');
  const target = normalizeTag(etag);
  return headerValue
    .split(',')
    .map((part) => part.trim())
    .some((candidate) => candidate === '*' || normalizeTag(candidate) === target);
}

function isPublicReadCacheablePath(method, pathname) {
  const upper = String(method ?? '').toUpperCase();
  if (upper !== 'GET' && upper !== 'OPTIONS') return false;
  return (
    pathname === '/api/public/bootstrap' ||
    pathname === '/api/public/maintenance' ||
    pathname === '/api/public/events' ||
    pathname === '/api/public/clubs' ||
    pathname === '/api/public/app-update'
  );
}

function isPrivateApiPath(pathname) {
  return (
    pathname.startsWith('/api/admin/') ||
    pathname.startsWith('/api/super-admin/') ||
    pathname.startsWith('/api/student/') ||
    pathname.startsWith('/api/media/') ||
    pathname === '/api/cron/publish-scheduled'
  );
}

function sendJson(res, req, statusCode, payload, extraHeaders = {}, resolvedPathname = null) {
  const pathname = resolvedPathname ?? resolveRequestUrl(req).pathname;
  const isPrivateRoute = isPrivateApiPath(pathname);
  const defaultCacheHeaders = isPrivateRoute ? { 'Cache-Control': 'private, no-store' } : {};
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    ...defaultCacheHeaders,
    ...buildCorsHeaders(req, {
      publicUncredentialed: isPublicReadCacheablePath(req?.method, pathname),
    }),
    ...extraHeaders,
  });
  res.end(payload === null ? '' : JSON.stringify(payload));
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 100);
  }
  const addr = req.socket?.remoteAddress ?? 'unknown';
  return (addr === '::1' || addr === '::ffff:127.0.0.1' ? '127.0.0.1' : addr).slice(0, 100);
}

function formatDisplayTimestamp(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
  return formatted.replace(',', ' ·');
}

async function generateUniqueAdminId(adminDb) {
  for (let attempt = 0; attempt < 15; attempt++) {
    const num = crypto.randomInt(1000, 9999);
    const candidate = `ADM-${num}`;
    const existing = await adminDb
      .collection('admins')
      .where('id', '==', candidate)
      .limit(1)
      .get();
    if (existing.empty) {
      return candidate;
    }
  }
  return `ADM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function recordAuditLog(
  adminDb,
  { adminId, adminName, actorUid, event, targetRecord, targetIp },
) {
  const payload = {
    timestamp: new Date().toISOString(),
    adminId: String(adminId).slice(0, 128),
    actorUid: String(actorUid).slice(0, 128),
    event: String(event).slice(0, 500),
    targetIp: String(targetIp || 'unknown').slice(0, 100),
  };
  if (typeof adminName === 'string' && adminName.trim()) {
    payload.adminName = adminName.trim().slice(0, 120);
  }
  if (typeof targetRecord === 'string' && targetRecord.trim()) {
    payload.targetRecord = targetRecord.trim().slice(0, 200);
  }
  await adminDb.collection('admin_logs').add(payload);
}

async function resolveAdminActor(adminDb, decodedToken, isSuper) {
  if (isSuper) {
    return {
      adminId: 'SUPER-ADMIN',
      adminName: decodedToken.name || 'Super Admin',
      role: 'Super Admin',
      isSuper: true,
    };
  }
  const cache = getServerDbCache(adminDb);
  const cached = cache?.adminActors.get(decodedToken.uid);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.actor;
  }

  const adminRef = adminDb.collection('admins').doc(decodedToken.uid);
  const snap = await adminRef.get();
  if (!snap.exists) {
    const err = new Error('Forbidden: Administrator profile not found in directory.');
    err.statusCode = 403;
    throw err;
  }
  const data = snap.data();
  if (data.status !== 'Active') {
    const err = new Error('Forbidden: Administrator account is suspended.');
    err.statusCode = 403;
    throw err;
  }
  const actor = {
    adminId: data.id || decodedToken.uid,
    adminName: data.name || decodedToken.name || decodedToken.email || decodedToken.uid,
    role: data.role || 'Events Moderator',
    snapRef: snap.ref ?? adminRef,
    isSuper: false,
  };
  cache?.adminActors.set(decodedToken.uid, {
    actor,
    expiresAt: Date.now() + ADMIN_ACTOR_TTL_MS,
  });
  return actor;
}

function mapServerError(err) {
  if (typeof err?.statusCode === 'number') {
    if (err.statusCode >= 500) {
      console.error('[api] Server error:', err instanceof Error ? err.message : String(err));
      const safeMessage =
        err.statusCode === 503
          ? 'Service temporarily unavailable.'
          : 'Internal server error.';
      return { status: err.statusCode, message: safeMessage };
    }
    return { status: err.statusCode, message: err.message };
  }
  const code = typeof err?.code === 'string' ? err.code : '';
  switch (code) {
    case 'auth/email-already-exists':
      return { status: 409, message: 'An account with this email already exists in Firebase Authentication.' };
    case 'auth/invalid-email':
      return { status: 400, message: 'Provide a valid email address.' };
    case 'auth/invalid-password':
      return { status: 400, message: 'Password does not meet Firebase security requirements.' };
    case 'auth/user-not-found':
      return { status: 404, message: 'Administrator Firebase Auth user was not found.' };
    default:
      console.error('[api] Unhandled error:', err instanceof Error ? err.message : String(err));
      return {
        status: 500,
        message: 'Internal server error.',
      };
  }
}

export function resolveRequestUrl(req) {
  const reqHost = req?.headers?.host ?? 'vit-ap-campus-events.local';
  const parsed = new URL(req?.url ?? '/', `https://${reqHost}`);

  // Recover full /api/<path> when Vercel rewrites /api/:path* -> /api/index.mjs?__route=:path*
  const routeParam =
    parsed.searchParams.get('__route') ??
    (typeof req?.query?.__route === 'string' ? req.query.__route : null);

  if (routeParam) {
    const cleanRoute = String(routeParam).replace(/^\/+/, '');
    parsed.pathname = cleanRoute.startsWith('api/') ? `/${cleanRoute}` : `/api/${cleanRoute}`;
    parsed.searchParams.delete('__route');
  } else if (parsed.pathname === '/api/index.mjs' || parsed.pathname === '/api/index') {
    const headerOrig = req?.headers?.['x-vercel-original-url'] || req?.headers?.['x-matched-path'];
    if (typeof headerOrig === 'string' && headerOrig.startsWith('/api/') && !headerOrig.startsWith('/api/index')) {
      parsed.pathname = headerOrig.split('?')[0];
    }
  }

  return parsed;
}

export async function handleApiRequest(req, res, deps = {}) {
  const url = resolveRequestUrl(req);
  const send = (statusCode, payload, extraHeaders) =>
    sendJson(res, req, statusCode, payload, extraHeaders, url.pathname);

  if (req.method === 'OPTIONS') {
    send(204, null);
    return;
  }
  if (
    req.method === 'GET' &&
    (url.pathname === '/health' ||
      url.pathname === '/api/health' ||
      url.pathname === '/api/index' ||
      url.pathname === '/api/index.mjs')
  ) {
    send(200, {
      ok: true,
      service: 'vitap-campus-events-api',
      projectId: EXPECTED_PROJECT_ID,
      adminSdkConfigured: hasAdminSdkCredentialsConfigured(),
      cloudinaryConfigured: hasCloudinaryCredentialsConfigured(),
    });
    return;
  }

  try {
    if (!deps?.adminAuth || !deps?.adminDb) {
      initAdminSdk();
    }
    const adminAuth = deps?.adminAuth ?? getAuth();
    const adminDb = deps?.adminDb ?? getFirestore();
    const getMessagingClient = () => deps?.messaging ?? getMessaging();
    const activeAnalyticsState = deps?.analyticsState ?? analyticsState;
    const clientIp = getClientIp(req);

    // Server / Cron IST Scheduled Event Publisher & Scheduled FCM Dispatch (runs even with zero admin sessions open)
    if (
      (req.method === 'GET' || req.method === 'POST') &&
      url.pathname === '/api/cron/publish-scheduled'
    ) {
      const cronSecret = process.env.CRON_SECRET?.trim() ?? '';
      const bearer = extractBearerToken(req.headers.authorization);
      const validCron = Boolean(cronSecret && bearer && bearer === cronSecret);

      if (!validCron) {
        await verifyAdminRequest(req, adminAuth);
      }

      const result = await runScheduledAutomationCycle(adminDb, getMessagingClient());
      logFirestoreDiag({
        endpoint: '/api/cron/publish-scheduled',
        querySource: 'cronScheduler',
        collection: 'events,scheduled_notifications',
        docsReturned: (result.promotedCount || 0) + (result.notificationsDispatched || 0),
        cacheStatus: 'BYPASS',
        estReads: result.promotedCount || 0,
        estWrites: (result.promotedCount || 0) + (result.notificationsDispatched || 0) + (result.posterCleanup?.archivedCount || 0),
      });
      send(200, { ok: true, ...result });
      return;
    }

    // Shared Server & CDN Cached Public Endpoints (serves both Web & Android without direct per-visitor Firestore reads)
    if (
      req.method === 'GET' &&
      (url.pathname === '/api/public/bootstrap' ||
        url.pathname === '/api/public/events' ||
        url.pathname === '/api/public/clubs')
    ) {
      const monthParam =
        url.pathname === '/api/public/events' ? url.searchParams.get('month')?.trim() || '' : '';
      if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
        const result = await getCachedPublicMonthEvents(adminDb, monthParam, false);
        const cacheHeaders = {
          'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
          ETag: result.entry.etag,
        };
        logFirestoreDiag({
          endpoint: `/api/public/events?month=${monthParam}`,
          querySource: 'getCachedPublicMonthEvents',
          collection: 'events',
          docsReturned: result.entry.payload.events.length,
          cacheStatus: result.cacheStatus,
          estReads: result.estReads,
        });
        if (matchesIfNoneMatch(req.headers['if-none-match'], result.entry.etag)) {
          res.writeHead(304, {
            'X-Content-Type-Options': 'nosniff',
            ...buildCorsHeaders(req, { publicUncredentialed: true }),
            ...cacheHeaders,
          });
          res.end();
          return;
        }
        send(200, result.entry.payload, cacheHeaders);
        return;
      }

      if (url.pathname === '/api/public/clubs') {
        const result = await getCachedPublicClubsData(adminDb, false);
        const cacheHeaders = {
          'Cache-Control': 'public, max-age=60, s-maxage=900, stale-while-revalidate=1800',
          ETag: result.entry.etag,
        };
        logFirestoreDiag({
          endpoint: '/api/public/clubs',
          querySource: 'getCachedPublicClubsData',
          collection: 'clubs',
          docsReturned: result.entry.payload.clubs.length,
          cacheStatus: result.cacheStatus,
          estReads: result.estReads,
        });
        if (matchesIfNoneMatch(req.headers['if-none-match'], result.entry.etag)) {
          res.writeHead(304, {
            'X-Content-Type-Options': 'nosniff',
            ...buildCorsHeaders(req, { publicUncredentialed: true }),
            ...cacheHeaders,
          });
          res.end();
          return;
        }
        send(200, result.entry.payload, cacheHeaders);
        return;
      }

      if (url.pathname === '/api/public/events') {
        const result = await getCachedPublicEventsResponse(adminDb, false);
        const cacheHeaders = {
          'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
          ETag: result.entry.etag,
        };
        logFirestoreDiag({
          endpoint: '/api/public/events',
          querySource: 'getCachedPublicEventsResponse',
          collection: 'events,categories,public_config',
          docsReturned: result.entry.payload.events.length,
          cacheStatus: result.cacheStatus,
          estReads: result.estReads,
        });
        if (matchesIfNoneMatch(req.headers['if-none-match'], result.entry.etag)) {
          res.writeHead(304, {
            'X-Content-Type-Options': 'nosniff',
            ...buildCorsHeaders(req, { publicUncredentialed: true }),
            ...cacheHeaders,
          });
          res.end();
          return;
        }
        send(200, result.entry.payload, cacheHeaders);
        return;
      }

      const result = await getCachedPublicBootstrap(adminDb, false);
      const cacheHeaders = {
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
        ETag: result.entry.etag,
      };
      logFirestoreDiag({
        endpoint: '/api/public/bootstrap',
        querySource: 'getCachedPublicBootstrap',
        collection: 'events,clubs,categories,public_config',
        docsReturned: result.entry.payload.events.length + result.entry.payload.clubs.length,
        cacheStatus: result.cacheStatus,
        estReads: result.estReads,
      });
      if (matchesIfNoneMatch(req.headers['if-none-match'], result.entry.etag)) {
        res.writeHead(304, {
          'X-Content-Type-Options': 'nosniff',
          ...buildCorsHeaders(req, { publicUncredentialed: true }),
          ...cacheHeaders,
        });
        res.end();
        return;
      }
      send(200, result.entry.payload, cacheHeaders);
      return;
    }

    // Lightweight CDN-cached public maintenance status endpoint (<= 25s cross-isolate worst-case, 0 browser cache)
    if (req.method === 'GET' && url.pathname === '/api/public/maintenance') {
      const result = await getCachedPublicMaintenance(adminDb, false);
      const cacheHeaders = {
        'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=5',
        ETag: result.entry.etag,
      };
      logFirestoreDiag({
        endpoint: '/api/public/maintenance',
        querySource: 'getCachedPublicMaintenance',
        collection: 'public_config',
        docsReturned: 1,
        cacheStatus: result.cacheStatus,
        estReads: result.estReads,
      });
      if (matchesIfNoneMatch(req.headers['if-none-match'], result.entry.etag)) {
        res.writeHead(304, {
          'X-Content-Type-Options': 'nosniff',
          ...buildCorsHeaders(req, { publicUncredentialed: true }),
          ...cacheHeaders,
        });
        res.end();
        return;
      }
      send(200, result.entry.payload, cacheHeaders);
      return;
    }

    // Lightweight CDN-cached public Android version-check endpoint (returns latest Published metadata only)
    if (req.method === 'GET' && url.pathname === '/api/public/app-update') {
      const entry = await getCachedPublicAppUpdate(adminDb, false);
      const cacheHeaders = {
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
        ETag: entry.etag,
      };
      if (matchesIfNoneMatch(req.headers['if-none-match'], entry.etag)) {
        res.writeHead(304, {
          'X-Content-Type-Options': 'nosniff',
          ...buildCorsHeaders(req, { publicUncredentialed: true }),
          ...cacheHeaders,
        });
        res.end();
        return;
      }
      send(200, entry.payload, cacheHeaders);
      return;
    }

    // Rate-limited, validated public Contact Us submission endpoint (preserves guest & student submissions)
    if (req.method === 'POST' && url.pathname === '/api/public/contact') {
      const ipGate = contactIpLimiter.consume(`contact-ip:${clientIp}`, 5);
      if (!ipGate.allowed) {
        send(429, { error: 'Too many contact requests. Please wait a few minutes and try again.' });
        return;
      }

      const body = await readJsonBody(req, 16 * 1024);

      // Silent honeypot drop for automated bots
      if (typeof body.website === 'string' && body.website.trim().length > 0) {
        send(200, { ok: true });
        return;
      }

      const cleanText = (val, maxLen) =>
        typeof val === 'string'
          ? val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
          : '';

      const senderName = cleanText(body.senderName, 120);
      const senderEmail = cleanText(body.senderEmail, 254).toLowerCase();
      const category = cleanText(body.category, 80) || 'General Support';
      const subject = cleanText(body.subject, 200);
      const message = cleanText(body.message, 4000);

      if (senderName.length < 2 || senderName.length > 120) {
        send(400, { error: 'Please enter your name or club (2–120 characters).' });
        return;
      }
      if (
        !senderEmail ||
        senderEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)
      ) {
        send(400, { error: 'Please provide a valid email address.' });
        return;
      }
      if (category.length < 2 || category.length > 80) {
        send(400, { error: 'Please select a valid topic.' });
        return;
      }
      if (subject.length < 2 || subject.length > 200) {
        send(400, { error: 'Subject must be between 2 and 200 characters.' });
        return;
      }
      if (message.length < 10 || message.length > 4000) {
        send(400, { error: 'Message must be between 10 and 4,000 characters.' });
        return;
      }

      const emailGate = contactEmailLimiter.consume(`contact-email:${senderEmail}`, 3);
      if (!emailGate.allowed) {
        send(429, { error: 'Too many messages sent from this email address. Please try again later.' });
        return;
      }

      let senderUid = null;
      const bearer = extractBearerToken(req.headers.authorization);
      if (bearer) {
        try {
          const decoded = await adminAuth.verifyIdToken(bearer, true);
          if (decoded?.uid) senderUid = String(decoded.uid).slice(0, 128);
        } catch {
          // Guest contact submission remains allowed if an expired token is attached.
        }
      }

      const ref = adminDb.collection('contact_messages').doc();
      const docData = {
        id: ref.id,
        senderName,
        senderEmail,
        category,
        subject,
        message,
        status: 'Unread',
        receivedAt: new Date().toISOString(),
      };
      if (senderUid) {
        docData.senderUid = senderUid;
      }
      await ref.set(docData);
      send(201, { ok: true, id: ref.id }, { 'Cache-Control': 'private, no-store' });
      return;
    }

    // Explicit Admin/Super Admin Public Cache Purge
    if (req.method === 'POST' && url.pathname === '/api/admin/cache/invalidate') {
      await verifyAdminRequest(req, adminAuth);
      invalidatePublicBootstrapCache();
      invalidatePublicAppUpdateCache();
      send(200, { ok: true, invalidated: true });
      return;
    }

    // Debounced Public Scheduled-Event Sync (runs safely when visitors load the site even with no admin open)
    if (req.method === 'POST' && url.pathname === '/api/public/sync-scheduled') {
      const nowMs = Date.now();
      if (nowMs - lastPublicScheduleSyncMs < PUBLIC_SYNC_COOLDOWN_MS) {
        send(200, { ok: true, skipped: true, promotedCount: 0, promotedIds: [] });
        return;
      }
      try {
        const lease = await claimPublicScheduledSyncLease(adminDb, nowMs, PUBLIC_SYNC_COOLDOWN_MS);
        if (!lease.granted) {
          lastPublicScheduleSyncMs = lease.lastRunAtMs || nowMs;
          send(200, { ok: true, skipped: true, leaseActive: true, promotedCount: 0, promotedIds: [] });
          return;
        }
        lastPublicScheduleSyncMs = nowMs;
        const result = await runScheduledAutomationCycle(adminDb, getMessagingClient(), {
          includeMaintenance: lease.runMaintenance !== false,
        });
        logFirestoreDiag({
          endpoint: '/api/public/sync-scheduled',
          querySource: 'syncScheduledLease',
          collection: 'events,scheduled_notifications',
          docsReturned: (result.promotedCount || 0) + (result.notificationsDispatched || 0),
          cacheStatus: 'MISS',
          estReads: result.promotedCount || 0,
          estWrites: (result.promotedCount || 0) + (result.notificationsDispatched || 0) + (result.posterCleanup?.archivedCount || 0),
        });
        send(200, { ok: true, ...result });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('DEADLINE_EXCEEDED')
        ) {
          send(200, { ok: true, deferred: true, promotedCount: 0, promotedIds: [] });
          return;
        }
        throw err;
      }
      return;
    }

    // Batched, Idempotent Public Page-View & Unique-Visitor Analytics Collector
    if (req.method === 'POST' && url.pathname === '/api/public/analytics/collect') {
      const ua = String(req.headers['user-agent'] || '');
      if (isAutomatedTrafficUserAgent(ua)) {
        send(200, { ok: true, ignored: true, recorded: 0 });
        return;
      }

      const gate = activeAnalyticsState.collectLimiter.consume(`collect:${clientIp}`, 30);
      if (!gate.allowed) {
        send(429, { error: 'Analytics rate limit exceeded.' });
        return;
      }

      const body = await readJsonBody(req);
      const visitorIdRaw = typeof body?.visitorId === 'string' ? body.visitorId.trim() : '';
      const safeVisitorId = visitorIdRaw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
      const sanitized = sanitizePageViewBatch(body?.pageViews);

      const accepted = [];
      for (const item of sanitized) {
        if (activeAnalyticsState.claimKey(`pv:${item.viewId}`)) {
          accepted.push(item);
        }
      }

      if (accepted.length === 0) {
        send(200, { ok: true, recorded: 0, duplicate: true });
        return;
      }

      const todayKey = getIstDateKey(new Date());
      let isNewUniqueVisitor = false;
      if (
        safeVisitorId.length >= 8 &&
        activeAnalyticsState.claimKey(`uv:${todayKey}:${safeVisitorId}`)
      ) {
        try {
          await adminDb
            .collection('analytics_sessions')
            .doc(`${todayKey}_${safeVisitorId}`)
            .create({
              day: todayKey,
              createdAt: FieldValue.serverTimestamp(),
            });
          isNewUniqueVisitor = true;
        } catch (err) {
          // Code 6 (ALREADY_EXISTS) means visitor already counted today across another instance.
          if (err?.code !== 6 && !String(err?.message || '').includes('ALREADY_EXISTS')) {
            throw err;
          }
        }
      }

      const batch = adminDb.batch();
      const summaryRef = adminDb.collection('platform_analytics').doc('summary');

      batch.set(
        summaryRef,
        {
          totalPageViews: FieldValue.increment(accepted.length),
          uniqueVisitors: FieldValue.increment(isNewUniqueVisitor ? 1 : 0),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      await batch.commit();
      send(200, {
        ok: true,
        recorded: accepted.length,
        uniqueVisitorRecorded: isNewUniqueVisitor,
      });
      return;
    }

    // Public engagement tracking for Published events only (rate-limited & idempotent event views/clicks)
    const trackMatch = url.pathname.match(/^\/api\/public\/events\/([^/]+)\/track$/);
    if (req.method === 'POST' && trackMatch) {
      const ua = String(req.headers['user-agent'] || '');
      if (isAutomatedTrafficUserAgent(ua)) {
        send(200, { ok: true, ignored: true });
        return;
      }

      const gate = activeAnalyticsState.trackLimiter.consume(`track:${clientIp}`, 20);
      if (!gate.allowed) {
        send(429, { error: 'Engagement tracking rate limit exceeded.' });
        return;
      }

      const eventId = decodeURIComponent(trackMatch[1]);
      const body = await readJsonBody(req);
      const metric = body.type === 'click' ? 'clicks' : body.type === 'view' ? 'views' : null;
      if (!metric) {
        send(400, { error: 'Engagement type must be "view" or "click".' });
        return;
      }

      const idempotencyKey =
        typeof body?.idempotencyKey === 'string' && body.idempotencyKey.trim()
          ? `ev:${metric}:${body.idempotencyKey.trim().slice(0, 128)}`
          : null;
      if (idempotencyKey && !activeAnalyticsState.claimKey(idempotencyKey)) {
        send(200, { ok: true, metric, duplicate: true });
        return;
      }

      const eventRef = adminDb.collection('events').doc(eventId);
      const cachedExists = publishedEventExistsCache.get(eventId);
      const nowMs = Date.now();
      if (!cachedExists || nowMs >= cachedExists.expiresAt) {
        const eventSnap = await eventRef.get();
        const isPublished = Boolean(eventSnap.exists && eventSnap.data().publishState === 'Published');
        publishedEventExistsCache.set(eventId, {
          exists: isPublished,
          expiresAt: nowMs + PUBLISHED_EVENT_EXISTENCE_TTL_MS,
        });
        if (!isPublished) {
          send(404, { error: 'Published event not found.' });
          return;
        }
      } else if (!cachedExists.exists) {
        send(404, { error: 'Published event not found.' });
        return;
      }

      const batch = adminDb.batch();
      batch.update(eventRef, {
        [metric]: FieldValue.increment(1),
      });
      await batch.commit();
      send(200, { ok: true, metric });
      return;
    }

    // Return proper 404 JSON for unknown /api/public/* routes instead of falling through to auth checks.
    if (url.pathname.startsWith('/api/public/')) {
      send(404, { error: 'Public API endpoint not found.' });
      return;
    }

    // Authenticated Server-Controlled Cloudinary Upload (Events, Submissions, Private Issue Screenshots)
    if (req.method === 'POST' && url.pathname === '/api/media/upload') {
      const body = await readJsonBody(req, 1_650_000);
      const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
      const caller = await resolveMediaUploader(req, adminDb, purpose, adminAuth);

      const userLimit = caller.isAdmin ? 30 : 10;
      const uidGate = mediaUploadLimiter.consume(`uid:${caller.uid}`, userLimit);
      const ipGate = mediaUploadLimiter.consume(`ip:${clientIp}`, 40);
      if (!uidGate.allowed || !ipGate.allowed) {
        const retry = Math.max(uidGate.retryAfterSeconds, ipGate.retryAfterSeconds);
        res.writeHead(429, {
          'Content-Type': 'application/json',
          'Retry-After': String(retry),
          ...buildCorsHeaders(req),
        });
        res.end(
          JSON.stringify({
            error: `Upload rate limit exceeded. Please wait ${retry}s before uploading again.`,
          }),
        );
        return;
      }

      const decodedImg = decodeAndValidateBase64Image(body.dataBase64, body.mimeType);
      const uploaded = await uploadImageToCloudinary({
        buffer: decodedImg.buffer,
        format: decodedImg.format,
        mimeType: decodedImg.mimeType,
        purpose,
        fileName: body.fileName,
      });

      await adminDb
        .collection('media_assets')
        .doc(mediaAssetDocId(uploaded.publicId))
        .set({
          publicId: uploaded.publicId,
          url: uploaded.url,
          purpose,
          accessMode: uploaded.accessMode,
          format: uploaded.format,
          bytes: uploaded.bytes,
          width: uploaded.width ?? decodedImg.width,
          height: uploaded.height ?? decodedImg.height,
          uploadedByUid: caller.uid,
          uploaderRole: caller.role,
          createdAt: FieldValue.serverTimestamp(),
        });

      send(200, { ok: true, ...uploaded });
      return;
    }

    // Reference-Checked Cloudinary Asset Deletion (Replaces / Removed Posters / Abandoned Uploads)
    if (req.method === 'POST' && url.pathname === '/api/media/delete') {
      const decoded = await verifyBearerToken(req, adminAuth);
      const body = await readJsonBody(req);
      const publicId = typeof body.publicId === 'string' ? body.publicId.trim() : '';
      if (!publicId || publicId.length > 300 || !publicId.startsWith('vitap-campus-events/')) {
        send(400, { error: 'Invalid or unsupported Cloudinary asset identifier.' });
        return;
      }

      let callerIsAdmin = false;
      const looksPrivileged =
        decoded.uid === AUTHORIZED_SUPER_ADMIN_UID ||
        decoded.role === 'super_admin' ||
        decoded.super_admin === true ||
        decoded.role === 'admin' ||
        decoded.admin === true;

      if (looksPrivileged) {
        const { decodedToken, isSuper } = assertAdminClaims(decoded);
        await resolveAdminActor(adminDb, decodedToken, isSuper);
        callerIsAdmin = true;
      }

      const gate = mediaDeleteLimiter.consume(`del:${decoded.uid}`, 40);
      if (!gate.allowed) {
        send(429, {
          error: `Media cleanup rate limit reached. Retry in ${gate.retryAfterSeconds}s.`,
        });
        return;
      }

      const assetRef = adminDb.collection('media_assets').doc(mediaAssetDocId(publicId));
      const assetSnap = await assetRef.get();
      if (!callerIsAdmin) {
        if (!assetSnap.exists || assetSnap.data().uploadedByUid !== decoded.uid) {
          send(403, {
            error: 'Forbidden: Only administrators or the original uploader may discard an unused upload.',
          });
          return;
        }
      }

      const ignore =
        callerIsAdmin && typeof body.ignoreCollection === 'string' && typeof body.ignoreDocId === 'string'
          ? { collection: body.ignoreCollection, docId: body.ignoreDocId }
          : {};
      const refCount = await countFirestoreAssetReferences(adminDb, publicId, ignore);
      if (refCount > 0) {
        send(200, { ok: true, deleted: false, reason: 'still-referenced' });
        return;
      }

      const accessMode = assetSnap.exists
        ? assetSnap.data().accessMode || 'upload'
        : publicId.includes('/issue-screenshots/')
        ? 'authenticated'
        : 'upload';

      await destroyCloudinaryAssetWithRetry({ publicId, accessMode });
      if (assetSnap.exists) {
        await assetRef.delete();
      }
      if (callerIsAdmin) {
        await recordAuditLog(adminDb, {
          adminId: decoded.uid === AUTHORIZED_SUPER_ADMIN_UID ? 'SUPER-ADMIN' : decoded.uid,
          actorUid: decoded.uid,
          event: `Deleted unreferenced Cloudinary asset (${publicId})`,
          targetIp: clientIp,
        });
      }

      send(200, { ok: true, deleted: true });
      return;
    }

    // Completed Event Poster Cleanup: Dry-Run Report & Authorized Execution (Admin / Super Admin ONLY)
    if (
      (req.method === 'GET' && url.pathname === '/api/admin/events/poster-cleanup/dry-run') ||
      (req.method === 'POST' && url.pathname === '/api/admin/events/poster-cleanup')
    ) {
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      const actor = await resolveAdminActor(adminDb, decodedToken, isSuper);
      const body = req.method === 'POST' ? await readJsonBody(req) : {};
      const dryRun =
        req.method === 'GET' || body?.dryRun === true || url.searchParams.get('dryRun') === 'true';

      const result = await cleanupCompletedEventPosters(adminDb, { dryRun });
      if (!dryRun && result.shouldInvalidateCache) {
        invalidatePublicBootstrapCache();
      }
      if (!dryRun) {
        await recordAuditLog(adminDb, {
          adminId: actor.adminId,
          adminName: actor.adminName,
          actorUid: decodedToken.uid,
          event: `Triggered manual completed-event poster cleanup (${result.postersDeletedCount ?? 0} deleted, ${result.archivedCount ?? 0} archived, ${result.failedDeletions?.length ?? 0} failed)`,
          targetIp: clientIp,
        });
      }
      send(200, { ok: true, ...result });
      return;
    }

    // Authenticated Private Issue Screenshot Stream (Admin / Super Admin ONLY)
    if (req.method === 'GET' && url.pathname === '/api/admin/media/screenshot') {
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      await resolveAdminActor(adminDb, decodedToken, isSuper);

      const issueId = url.searchParams.get('issueId')?.trim() ?? '';
      if (!issueId) {
        send(400, { error: 'issueId query parameter is required.' });
        return;
      }

      const issueSnap = await adminDb.collection('reported_issues').doc(issueId).get();
      if (!issueSnap.exists) {
        send(404, { error: 'Reported issue not found.' });
        return;
      }

      const issueData = issueSnap.data();
      const publicId = typeof issueData.screenshotPublicId === 'string' ? issueData.screenshotPublicId : '';
      if (!publicId) {
        send(404, { error: 'No private screenshot asset is attached to this issue.' });
        return;
      }

      const assetSnap = await adminDb.collection('media_assets').doc(mediaAssetDocId(publicId)).get();
      const format = assetSnap.exists && assetSnap.data().format ? assetSnap.data().format : 'png';
      const accessMode =
        assetSnap.exists && assetSnap.data().accessMode ? assetSnap.data().accessMode : 'authenticated';

      const signedDownloadUrl = buildPrivateDownloadUrl({ publicId, format, accessMode, ttlSeconds: 60 });
      const upstream = await fetch(signedDownloadUrl);
      if (!upstream.ok) {
        send(502, { error: `Unable to fetch private screenshot (HTTP ${upstream.status}).` });
        return;
      }
      const bytes = Buffer.from(await upstream.arrayBuffer());
      const contentType = upstream.headers.get('content-type') || `image/${format === 'jpg' ? 'jpeg' : format}`;
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': String(bytes.length),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        ...buildCorsHeaders(req),
      });
      res.end(bytes);
      return;
    }

    // Admin CMS Session Audit Routes (Admin or Super Admin)
    if (req.method === 'POST' && url.pathname === '/api/admin/session/login') {
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      const lastLogin = formatDisplayTimestamp(new Date());

      if (isSuper) {
        await recordAuditLog(adminDb, {
          adminId: 'SUPER-ADMIN',
          adminName: decodedToken.name || 'Super Admin',
          actorUid: decodedToken.uid,
          event: 'Super Admin accessed Admin CMS',
          targetRecord: 'Admin CMS',
          targetIp: clientIp,
        });
        send(200, { ok: true, adminId: 'SUPER-ADMIN', lastLogin });
        return;
      }

      const actor = await resolveAdminActor(adminDb, decodedToken, false);
      await actor.snapRef.update({
        lastLogin,
        updatedAt: FieldValue.serverTimestamp(),
      });
      await recordAuditLog(adminDb, {
        adminId: actor.adminId,
        adminName: actor.adminName,
        actorUid: decodedToken.uid,
        event: `Admin Sign In (${actor.role})`,
        targetRecord: `${actor.adminName} (${actor.adminId})`,
        targetIp: clientIp,
      });
      send(200, { ok: true, adminId: actor.adminId, lastLogin });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/session/logout') {
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      let adminCode = 'SUPER-ADMIN';
      let adminName = decodedToken.name || 'Super Admin';
      if (!isSuper) {
        try {
          const actor = await resolveAdminActor(adminDb, decodedToken, false);
          adminCode = actor.adminId;
          adminName = actor.adminName;
        } catch {
          adminCode = decodedToken.uid;
          adminName = decodedToken.email || adminCode;
        }
      }
      await recordAuditLog(adminDb, {
        adminId: adminCode,
        adminName,
        actorUid: decodedToken.uid,
        event: isSuper ? 'Super Admin signed out of Admin CMS' : 'Admin Sign Out',
        targetRecord: `${adminName} (${adminCode})`,
        targetIp: clientIp,
      });
      send(200, { ok: true });
      return;
    }

    // Shared 1-doc multi-admin / multi-isolate cache freshness check (0 extra writes, zero PII)
    if (req.method === 'GET' && url.pathname === '/api/admin/freshness') {
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      await resolveAdminActor(adminDb, decodedToken, isSuper);
      const latestSnap = await adminDb
        .collection('admin_logs')
        .orderBy('timestamp', 'desc')
        .limit(1)
        .get();
      const latestDoc = latestSnap.docs[0];
      const latestData = latestDoc ? latestDoc.data() || {} : null;
      logFirestoreDiag({
        endpoint: '/api/admin/freshness',
        querySource: 'adminFreshnessCheck',
        collection: 'admin_logs',
        docsReturned: latestSnap.docs.length,
        cacheStatus: 'BYPASS',
        estReads: latestSnap.docs.length,
      });
      send(200, {
        ok: true,
        latestAuditId: latestDoc ? latestDoc.id : null,
        latestAuditTimestamp:
          latestData && typeof latestData.timestamp === 'string'
            ? latestData.timestamp
            : null,
        changedScopes: latestData ? inferMutationScopesFromAuditEvent(latestData.event) : [],
      });
      return;
    }

    // Backend Audit Log Recording (Admin & Super Admin write-only via POST; read/modify/delete forbidden here)
    if (url.pathname === '/api/admin/audit-logs') {
      if (req.method !== 'POST') {
        await verifyAdminRequest(req, adminAuth);
        send(403, { error: 'Forbidden: Activity logs and audit history are restricted to Super Admin.' });
        return;
      }
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      const actor = await resolveAdminActor(adminDb, decodedToken, isSuper);
      const body = await readJsonBody(req);
      const eventText = typeof body?.event === 'string' ? body.event.trim() : '';
      const targetRecord = typeof body?.targetRecord === 'string' ? body.targetRecord.trim() : '';
      if (!eventText) {
        send(400, { error: 'Audit event description is required.' });
        return;
      }
      await recordAuditLog(adminDb, {
        adminId: actor.adminId,
        adminName: actor.adminName,
        actorUid: decodedToken.uid,
        event: eventText,
        targetRecord: targetRecord || undefined,
        targetIp: clientIp,
      });
      if (/Event|Club|Category|Featured|Setting|Announcement|Submission|Auto-published/i.test(eventText)) {
        invalidatePublicBootstrapCache();
      }
      send(201, { ok: true });
      return;
    }

    // Strict Super Admin Operations Context (Announcements, Student Actions, Manual FCM Controls)
    const requireSuperAdminContext = async () => {
      const decodedToken = await verifySuperAdminRequest(req, adminAuth);
      const actor = await resolveAdminActor(adminDb, decodedToken, true);
      return {
        decodedToken,
        isSuper: true,
        adminCode: actor.adminId,
        adminName: actor.adminName,
        role: actor.role || 'Super Admin',
      };
    };

    // Active Admin + Super Admin Operations Context (Automatic triggers & AI Event Import)
    const requireActiveAdminContext = async () => {
      const { decodedToken, isSuper } = await verifyAdminRequest(req, adminAuth);
      const actor = await resolveAdminActor(adminDb, decodedToken, isSuper);
      return {
        decodedToken,
        isSuper,
        adminCode: actor.adminId,
        adminName: actor.adminName,
        role: actor.role || 'Admin',
      };
    };

    const syncPublicBanner = async (bannerPatch, actorUid) => {
      await Promise.all([
        adminDb.collection('public_config').doc('global').set(
          {
            ...bannerPatch,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        ),
        adminDb.collection('platform_settings').doc('global').set(
          {
            ...bannerPatch,
            updatedAt: FieldValue.serverTimestamp(),
            updatedBy: actorUid,
          },
          { merge: true },
        ),
      ]);
      invalidatePublicBootstrapCache();
    };

    const unpublishOtherAnnouncements = async (keepId, actorUid) => {
      const PAGE_SIZE = 50;
      const MAX_PAGES = 10; // Safety cap: max 500 published docs unpublished per cycle
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const existingPubSnap = await adminDb
          .collection('announcements')
          .where('status', '==', 'Published')
          .limit(PAGE_SIZE)
          .get();
        if (existingPubSnap.docs.length === 0) break;

        const batch = adminDb.batch();
        let count = 0;
        let sawKeepId = false;
        for (const d of existingPubSnap.docs) {
          if (d.id === keepId) {
            sawKeepId = true;
            continue;
          }
          batch.update(d.ref, {
            status: 'Unpublished',
            updatedAt: FieldValue.serverTimestamp(),
            updatedBy: actorUid,
          });
          count += 1;
        }
        if (count > 0) {
          await batch.commit();
        }
        // Stop once a partial page is returned or nothing else can be unpublished.
        // Note: if keepId itself appeared in a full page of 50, break only if no other doc was updated
        // (avoids an infinite loop when keepId is already Published and is the only doc left, or if mock DB repeats).
        if (existingPubSnap.docs.length < PAGE_SIZE || count === 0) break;
        // If keepId appeared in a full page and we already unpublished 49 docs, loop once more to catch any 51st+.
        if (sawKeepId && count === PAGE_SIZE - 1) continue;
      }
    };

    const sortAnnouncements = (list) =>
      [...list].sort((a, b) => {
        if (a.status === 'Published' && b.status !== 'Published') return -1;
        if (b.status === 'Published' && a.status !== 'Published') return 1;
        return String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt));
      });

    if (req.method === 'GET' && url.pathname === '/api/admin/announcements') {
      const { decodedToken } = await requireSuperAdminContext();
      const dbCache = getServerDbCache(adminDb);
      const forceFresh = url.searchParams.get('fresh') === '1';
      const nowMs = Date.now();
      if (!forceFresh && dbCache?.announcements && nowMs < dbCache.announcements.expiresAt) {
        send(200, { announcements: dbCache.announcements.items });
        return;
      }

      const snap = await adminDb.collection('announcements').limit(100).get();
      let items = snap.docs.map((docSnap) => serializeAnnouncementDoc(docSnap.id, docSnap.data()));

      // Adopt existing legacy public_config/global banner on first load if no announcement doc exists yet.
      if (items.length === 0) {
        const publicSnap = await adminDb.collection('public_config').doc('global').get();
        const pub = publicSnap.exists ? publicSnap.data() : null;
        const legacyText = typeof pub?.bannerText === 'string' ? pub.bannerText.trim() : '';
        if (legacyText) {
          const isLive = pub?.bannerEnabled === true;
          const ref = adminDb.collection('announcements').doc();
          const nowIso = new Date().toISOString();
          const legacyDoc = {
            text: legacyText.slice(0, 500),
            linkText: typeof pub?.bannerLinkText === 'string' ? pub.bannerLinkText.trim().slice(0, 100) : '',
            linkHref: typeof pub?.bannerLinkHref === 'string' ? pub.bannerLinkHref.trim().slice(0, 300) : '',
            status: isLive ? 'Published' : 'Unpublished',
            createdAt: nowIso,
            updatedAt: nowIso,
            ...(isLive ? { publishedAt: nowIso } : {}),
            createdBy: decodedToken.uid,
            updatedBy: decodedToken.uid,
          };
          await ref.set(legacyDoc);
          items = [serializeAnnouncementDoc(ref.id, legacyDoc)];
        }
      }

      const sortedItems = sortAnnouncements(items);
      if (dbCache) {
        dbCache.announcements = {
          items: sortedItems,
          expiresAt: Date.now() + ADMIN_COLLECTION_CACHE_TTL_MS,
        };
      }
      send(200, { announcements: sortedItems });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/announcements') {
      const { decodedToken, adminCode } = await requireSuperAdminContext();
      const body = await readJsonBody(req);
      const validated = validateAnnouncementInput(body, { partial: false });
      const publishNow = body?.publishNow !== false;

      const ref = adminDb.collection('announcements').doc();
      const nowIso = new Date().toISOString();
      const docPayload = {
        ...validated,
        status: publishNow ? 'Published' : 'Unpublished',
        createdAt: nowIso,
        updatedAt: nowIso,
        ...(publishNow ? { publishedAt: nowIso } : {}),
        createdBy: decodedToken.uid,
        updatedBy: decodedToken.uid,
      };

      if (publishNow) {
        await unpublishOtherAnnouncements(ref.id, decodedToken.uid);
      }
      await ref.set(docPayload);
      invalidateAnnouncementsServerCache(adminDb);

      const created = serializeAnnouncementDoc(ref.id, docPayload);
      if (publishNow) {
        await syncPublicBanner(buildPublicBannerPatch(created), decodedToken.uid);
      }

      await recordAuditLog(adminDb, {
        adminId: adminCode,
        actorUid: decodedToken.uid,
        event: publishNow
          ? `Published announcement: ${validated.text.slice(0, 80)}`
          : `Saved draft announcement: ${validated.text.slice(0, 80)}`,
        targetIp: clientIp,
      });

      if (publishNow && body?.sendNotification !== false) {
        await triggerAutoEventNotification({
          adminDb,
          messaging: getMessagingClient(),
          triggerType: 'campus_announcement',
          entity: created,
          actor: { uid: decodedToken.uid, name: adminCode, role: 'Super Admin', isSuper: true },
        }).catch(() => undefined);
      }

      send(201, { announcement: created });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/announcements/clear-public') {
      const { decodedToken, adminCode } = await requireSuperAdminContext();
      await unpublishOtherAnnouncements('__none__', decodedToken.uid);
      await syncPublicBanner(buildPublicBannerPatch(null, { clearFields: true }), decodedToken.uid);
      invalidateAnnouncementsServerCache(adminDb);

      await recordAuditLog(adminDb, {
        adminId: adminCode,
        actorUid: decodedToken.uid,
        event: 'Removed active announcement from public banner',
        targetIp: clientIp,
      });

      send(200, { ok: true });
      return;
    }

    const announcementItemMatch = url.pathname.match(/^\/api\/admin\/announcements\/([^/]+)$/);
    if (announcementItemMatch) {
      const announcementId = decodeURIComponent(announcementItemMatch[1]);
      const { decodedToken, adminCode } = await requireSuperAdminContext();
      const ref = adminDb.collection('announcements').doc(announcementId);
      const existingSnap = await ref.get();

      if (!existingSnap.exists) {
        send(404, { error: 'Announcement not found.' });
        return;
      }

      const existing = serializeAnnouncementDoc(existingSnap.id, existingSnap.data());

      if (req.method === 'PATCH') {
        const body = await readJsonBody(req);
        const action = typeof body?.action === 'string' ? body.action : '';
        const hasFieldUpdates =
          body &&
          typeof body === 'object' &&
          ('text' in body || 'linkText' in body || 'linkHref' in body);
        const validatedPatch =
          action === 'unpublish' || action === 'remove' || (!hasFieldUpdates && action === 'publish')
            ? {}
            : validateAnnouncementInput(body, { partial: true });

        const nowIso = new Date().toISOString();
        let nextStatus = existing.status;
        if (action === 'publish' || body?.publishNow === true) {
          nextStatus = 'Published';
        } else if (action === 'unpublish' || action === 'remove' || body?.publishNow === false) {
          nextStatus = 'Unpublished';
        }

        const updatePayload = {
          ...validatedPatch,
          status: nextStatus,
          updatedAt: nowIso,
          updatedBy: decodedToken.uid,
          ...(nextStatus === 'Published' ? { publishedAt: nowIso } : {}),
        };

        if (nextStatus === 'Published') {
          await unpublishOtherAnnouncements(announcementId, decodedToken.uid);
        }
        await ref.update(updatePayload);
        invalidateAnnouncementsServerCache(adminDb);

        const updated = serializeAnnouncementDoc(announcementId, {
          ...existingSnap.data(),
          ...updatePayload,
        });

        if (nextStatus === 'Published') {
          await syncPublicBanner(buildPublicBannerPatch(updated), decodedToken.uid);
        } else if (existing.status === 'Published' || action === 'remove' || action === 'unpublish') {
          await syncPublicBanner(
            buildPublicBannerPatch(null, { clearFields: action === 'remove' }),
            decodedToken.uid,
          );
        }

        const verb =
          action === 'publish'
            ? 'Published'
            : action === 'unpublish'
              ? 'Unpublished'
              : action === 'remove'
                ? 'Removed from public website'
                : 'Updated';
        await recordAuditLog(adminDb, {
          adminId: adminCode,
          actorUid: decodedToken.uid,
          event: `${verb} announcement: ${updated.text.slice(0, 80)}`,
          targetIp: clientIp,
        });

        if (nextStatus === 'Published' && body?.sendNotification !== false) {
          await triggerAutoEventNotification({
            adminDb,
            messaging: getMessagingClient(),
            triggerType: 'campus_announcement',
            entity: updated,
            actor: { uid: decodedToken.uid, name: adminCode, role: 'Super Admin', isSuper: true },
          }).catch(() => undefined);
        }

        send(200, { announcement: updated });
        return;
      }

      if (req.method === 'DELETE') {
        const publicSnap = await adminDb.collection('public_config').doc('global').get();
        const currentPublicText =
          publicSnap.exists && typeof publicSnap.data()?.bannerText === 'string'
            ? publicSnap.data().bannerText.trim()
            : '';

        await ref.delete();
        invalidateAnnouncementsServerCache(adminDb);

        if (existing.status === 'Published' || currentPublicText === existing.text.trim()) {
          await syncPublicBanner(buildPublicBannerPatch(null, { clearFields: true }), decodedToken.uid);
        }

        await recordAuditLog(adminDb, {
          adminId: adminCode,
          actorUid: decodedToken.uid,
          event: `Permanently deleted announcement: ${existing.text.slice(0, 80)}`,
          targetIp: clientIp,
        });

        send(200, { ok: true, id: announcementId });
        return;
      }
    }

    // Android / Client FCM Device Registration (Verified student accounts)
    if (req.method === 'POST' && url.pathname === '/api/student/devices/register') {
      const studentToken = await verifyStudentRequest(req, adminAuth);
      const uid = studentToken.uid;
      const gate = deviceRegistrationLimiter.consume(`dev_reg:${uid}`);
      if (!gate.allowed) {
        send(429, { error: 'Too many device registration updates. Try again shortly.' });
        return;
      }

      const studentSnap = await adminDb.collection('students').doc(uid).get();
      if (studentSnap.exists && studentSnap.data()?.status !== 'Active') {
        send(403, { error: 'Forbidden: Active student account required.' });
        return;
      }

      const body = await readJsonBody(req);
      const fcmToken = typeof body?.fcmToken === 'string' ? body.fcmToken.trim() : '';
      if (!fcmToken || fcmToken.length < 20 || fcmToken.length > 4096 || /\s/.test(fcmToken)) {
        send(400, { error: 'Valid FCM registration token is required.' });
        return;
      }

      const platformRaw = typeof body?.platform === 'string' ? body.platform.trim().toLowerCase() : 'android';
      const platform = platformRaw === 'web' || platformRaw === 'ios' ? platformRaw : 'android';
      const deviceId =
        typeof body?.deviceId === 'string' && body.deviceId.trim()
          ? body.deviceId.trim().slice(0, 160)
          : 'primary';
      const osVersion =
        typeof body?.osVersion === 'string' ? body.osVersion.trim().slice(0, 80) : '';
      const subscribedTopics = normalizeSubscribedTopics(body?.subscribedTopics);

      const docId = buildDeviceDocId(uid, deviceId, fcmToken);
      const deviceRef = adminDb.collection('student_device_tokens').doc(docId);
      const existingDeviceSnap = await deviceRef.get();
      if (existingDeviceSnap.exists) {
        const existing = existingDeviceSnap.data() || {};
        const existingTopics = Array.isArray(existing.subscribedTopics)
          ? existing.subscribedTopics.map(String).sort().join('|')
          : '';
        const incomingTopics = [...subscribedTopics].sort().join('|');
        const unchanged =
          existing.uid === uid &&
          existing.fcmToken === fcmToken &&
          existing.platform === platform &&
          existing.deviceId === deviceId &&
          String(existing.osVersion ?? '') === osVersion &&
          existingTopics === incomingTopics;
        if (unchanged) {
          send(200, { ok: true, unchanged: true });
          return;
        }
      }

      await deviceRef.set(
        {
          uid,
          fcmToken,
          platform,
          deviceId,
          osVersion,
          subscribedTopics,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      invalidateNotificationServerCaches(adminDb);

      send(200, { ok: true });
      return;
    }

    // Android / Client FCM Device Disassociation on Logout or Revocation
    if (req.method === 'POST' && url.pathname === '/api/student/devices/unregister') {
      const studentToken = await verifyStudentRequest(req, adminAuth);
      const uid = studentToken.uid;
      const body = await readJsonBody(req).catch(() => ({}));
      const fcmToken = typeof body?.fcmToken === 'string' ? body.fcmToken.trim() : '';
      const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';

      const existingSnap = await adminDb
        .collection('student_device_tokens')
        .where('uid', '==', uid)
        .limit(50)
        .get();

      if (!existingSnap.empty) {
        const batch = adminDb.batch();
        let deleted = 0;
        for (const docSnap of existingSnap.docs) {
          const data = docSnap.data() || {};
          const matchesToken = Boolean(fcmToken && data.fcmToken === fcmToken);
          const matchesDevice = Boolean(deviceId && data.deviceId === deviceId);
          const clearAllForUser = !fcmToken && !deviceId;
          if (matchesToken || matchesDevice || clearAllForUser) {
            batch.delete(docSnap.ref);
            deleted += 1;
          }
        }
        if (deleted > 0) {
          await batch.commit();
          invalidateNotificationServerCaches(adminDb);
        }
      }

      send(200, { ok: true });
      return;
    }

    // Manual FCM Notification Management (Super Admin exclusive)
    if (req.method === 'GET' && url.pathname === '/api/admin/notifications/overview') {
      const ctx = await requireSuperAdminContext();
      const dbCache = getServerDbCache(adminDb);
      const forceFresh = url.searchParams.get('fresh') === '1';
      const nowMs = Date.now();
      const overviewCacheHit = !forceFresh && Boolean(dbCache?.notificationOverview && nowMs < dbCache.notificationOverview.expiresAt);
      let sharedOverview = overviewCacheHit ? dbCache.notificationOverview.value : null;

      if (!sharedOverview) {
        const [settings, scheduledSnap, historySnap, devicesSnap] = await Promise.all([
          getCachedNotificationSettingsServer(adminDb, forceFresh),
          adminDb
            .collection('scheduled_notifications')
            .orderBy('scheduledAtIso', 'asc')
            .limit(40)
            .get(),
          adminDb
            .collection('notification_logs')
            .orderBy('sentAt', 'desc')
            .limit(30)
            .get(),
          typeof adminDb.collection('student_device_tokens').count === 'function'
            ? adminDb.collection('student_device_tokens').count().get()
            : adminDb.collection('student_device_tokens').limit(200).get(),
        ]);

        const scheduled = scheduledSnap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
        const history = historySnap.docs.map((d) => {
          const raw = { ...(d.data() || {}) };
          delete raw.fcmToken;
          delete raw.tokens;
          return { id: d.id, ...raw };
        });

        let totalSent = history.length;
        if (
          historySnap.docs.length === 30 &&
          typeof adminDb.collection('notification_logs').count === 'function'
        ) {
          const cntSnap = await adminDb.collection('notification_logs').count().get().catch(() => null);
          const counted = Number(cntSnap?.data?.()?.count ?? NaN);
          if (Number.isFinite(counted) && counted >= history.length) {
            totalSent = counted;
          }
        }

        const registeredDevicesCount =
          typeof devicesSnap?.data === 'function'
            ? Number(devicesSnap.data()?.count ?? 0)
            : Number(devicesSnap?.size ?? 0);

        const cutoff24h = Date.now() - 24 * 3600 * 1000;
        let sent24h = 0;
        let topicBroadcasts = 0;
        let targetedDispatches = 0;
        let failedOrPartialCount = 0;
        let cleanedTokensCount = 0;
        for (const h of history) {
          const ts = Date.parse(String(h.sentAt || ''));
          if (!Number.isNaN(ts) && ts >= cutoff24h) sent24h += 1;
          if (h.deliveryMode === 'multicast') targetedDispatches += 1;
          else topicBroadcasts += 1;
          if (h.status === 'Failed' || h.status === 'Partial') failedOrPartialCount += 1;
          cleanedTokensCount += Number(h.cleanedTokensCount || 0);
        }

        sharedOverview = {
          settings,
          scheduled,
          history,
          stats: {
            totalSent,
            sent24h,
            scheduledCount: scheduled.filter((s) => s.status === 'Scheduled').length,
            topicBroadcasts,
            targetedDispatches,
            failedOrPartialCount,
            cleanedTokensCount,
            registeredDevicesCount,
          },
        };
        if (dbCache) {
          dbCache.notificationOverview = {
            value: sharedOverview,
            expiresAt: Date.now() + 30_000,
          };
        }
      }

      const { settings, scheduled, history, stats } = sharedOverview;
      const publicSettings = {
        notificationsEnabled: settings.notificationsEnabled,
        allowAdminSending: settings.allowAdminSending,
        autoNotifyNewEvent: settings.autoNotifyNewEvent,
        autoNotifyClosingSoon: settings.autoNotifyClosingSoon,
        autoNotifyOdChange: settings.autoNotifyOdChange,
        autoNotifyClubRecruitment: settings.autoNotifyClubRecruitment,
        autoNotifyAnnouncement: settings.autoNotifyAnnouncement,
        ...(ctx.isSuper
          ? { adminSendPermissionOverrides: settings.adminSendPermissionOverrides }
          : {}),
      };

      logFirestoreDiag({
        endpoint: '/api/admin/notifications/overview',
        querySource: 'superAdminNotificationsOverview',
        collection: 'scheduled_notifications,notification_logs,student_device_tokens',
        docsReturned: scheduled.length + history.length,
        cacheStatus: overviewCacheHit ? 'HIT' : 'MISS',
        estReads: overviewCacheHit ? 0 : scheduled.length + history.length + 2,
      });

      send(200, {
        settings: publicSettings,
        canSend: canActorSendNotifications(settings, ctx.decodedToken.uid, ctx.isSuper),
        scheduled,
        history,
        stats,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/notifications/send') {
      const ctx = await requireSuperAdminContext();
      const settings = await getCachedNotificationSettingsServer(adminDb);
      if (!canActorSendNotifications(settings, ctx.decodedToken.uid, ctx.isSuper)) {
        send(403, { error: 'Forbidden: Push notification sending is disabled for your account.' });
        return;
      }

      const gate = notificationDispatchLimiter.consume(`notif_send:${ctx.decodedToken.uid}`);
      if (!gate.allowed) {
        send(429, { error: 'Notification rate limit exceeded. Wait before sending again.' });
        return;
      }

      const body = await readJsonBody(req);
      const input = validateNotificationInput(body);
      const actor = {
        uid: ctx.decodedToken.uid,
        name: ctx.adminName,
        role: ctx.role,
        isSuper: ctx.isSuper,
      };

      const isFutureSchedule =
        Boolean(input.scheduledAtIso) &&
        Date.parse(input.scheduledAtIso) > Date.now() + 30_000;

      if (isFutureSchedule) {
        const ref = adminDb.collection('scheduled_notifications').doc();
        const nowIso = new Date().toISOString();
        const schedDoc = {
          id: ref.id,
          ...input,
          status: 'Scheduled',
          createdByUid: actor.uid,
          createdByName: actor.name,
          createdByRole: actor.role,
          createdByIsSuper: actor.isSuper,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await ref.set(schedDoc);
        invalidateNotificationServerCaches(adminDb);
        await recordAuditLog(adminDb, {
          adminId: ctx.adminCode,
          adminName: ctx.adminName,
          actorUid: ctx.decodedToken.uid,
          event: `Scheduled push notification (${input.scheduledAtIst} IST): ${input.title}`,
          targetRecord: ref.id,
          targetIp: clientIp,
        });
        send(201, { ok: true, scheduled: schedDoc });
        return;
      }

      if (input.idempotencyKey) {
        const claimed = await claimDispatchLock(adminDb, `manual_${input.idempotencyKey}`, {
          actorUid: ctx.decodedToken.uid,
          title: input.title,
        });
        if (!claimed) {
          send(200, { ok: true, deduplicated: true });
          return;
        }
      }

      const log = await dispatchNotification({
        adminDb,
        messaging: getMessagingClient(),
        input,
        actor,
      });
      invalidateNotificationServerCaches(adminDb);

      await recordAuditLog(adminDb, {
        adminId: ctx.adminCode,
        adminName: ctx.adminName,
        actorUid: ctx.decodedToken.uid,
        event: `Sent push notification [${log.deliveryMode}:${log.targetLabel}]: ${input.title}`,
        targetRecord: log.id,
        targetIp: clientIp,
      });

      send(200, { ok: true, log });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/notifications/auto-trigger') {
      const ctx = await requireActiveAdminContext();
      const body = await readJsonBody(req);
      const triggerType = typeof body?.triggerType === 'string' ? body.triggerType : '';
      let entity = null;

      if (triggerType === 'new_event' || triggerType === 'od_update') {
        const eventId = typeof body?.eventId === 'string' ? body.eventId.trim() : '';
        if (!eventId) {
          send(400, { error: 'eventId is required.' });
          return;
        }
        const snap = await adminDb.collection('events').doc(eventId).get();
        if (!snap.exists) {
          send(404, { error: 'Event not found.' });
          return;
        }
        entity = { id: snap.id, ...(snap.data() || {}) };
      } else if (triggerType === 'club_recruitment') {
        const clubId = typeof body?.clubId === 'string' ? body.clubId.trim() : '';
        if (!clubId) {
          send(400, { error: 'clubId is required.' });
          return;
        }
        const snap = await adminDb.collection('clubs').doc(clubId).get();
        if (!snap.exists) {
          send(404, { error: 'Club not found.' });
          return;
        }
        entity = { id: snap.id, ...(snap.data() || {}) };
      } else {
        send(400, { error: 'Unsupported auto-notification trigger type.' });
        return;
      }

      const result = await triggerAutoEventNotification({
        adminDb,
        messaging: getMessagingClient(),
        triggerType,
        entity,
        actor: {
          uid: ctx.decodedToken.uid,
          name: ctx.adminName,
          role: ctx.role,
          isSuper: ctx.isSuper,
        },
      });

      if (!result.skipped && result.log) {
        await recordAuditLog(adminDb, {
          adminId: ctx.adminCode,
          adminName: ctx.adminName,
          actorUid: ctx.decodedToken.uid,
          event: `Triggered automatic [${triggerType}] notification: ${result.log.title}`,
          targetRecord: result.log.id,
          targetIp: clientIp,
        });
      }

      send(200, { ok: true, ...result });
      return;
    }

    const schedNotifMatch = url.pathname.match(/^\/api\/admin\/notifications\/scheduled\/([^/]+)$/);
    if (schedNotifMatch) {
      const schedId = decodeURIComponent(schedNotifMatch[1]);
      const ctx = await requireSuperAdminContext();
      const settings = await getCachedNotificationSettingsServer(adminDb);
      if (!canActorSendNotifications(settings, ctx.decodedToken.uid, ctx.isSuper)) {
        send(403, { error: 'Forbidden: Notification permission is disabled for your account.' });
        return;
      }

      const ref = adminDb.collection('scheduled_notifications').doc(schedId);
      const snap = await ref.get();
      if (!snap.exists) {
        send(404, { error: 'Scheduled notification not found.' });
        return;
      }
      const existing = snap.data() || {};

      if (req.method === 'PATCH') {
        const body = await readJsonBody(req);
        if (existing.status !== 'Scheduled') {
          send(400, { error: 'Only pending Scheduled notifications can be modified or dispatched.' });
          return;
        }

        if (body?.action === 'send_now') {
          const claimed = await claimDispatchLock(adminDb, `sched_notif_${schedId}`, {
            source: 'manual_send_scheduled',
            scheduledId: schedId,
          });
          if (!claimed) {
            send(200, { ok: true, deduplicated: true });
            return;
          }
          const input = validateNotificationInput({ ...existing, scheduledAtIst: '' });
          const log = await dispatchNotification({
            adminDb,
            messaging: getMessagingClient(),
            input,
            actor: {
              uid: ctx.decodedToken.uid,
              name: ctx.adminName,
              role: ctx.role,
              isSuper: ctx.isSuper,
            },
            scheduledDocId: schedId,
          });
          await ref.update({
            status: log.status === 'Failed' ? 'Failed' : 'Sent',
            dispatchedLogId: log.id,
            dispatchedAt: log.sentAt,
            updatedAt: new Date().toISOString(),
          });
          invalidateNotificationServerCaches(adminDb);
          await recordAuditLog(adminDb, {
            adminId: ctx.adminCode,
            adminName: ctx.adminName,
            actorUid: ctx.decodedToken.uid,
            event: `Sent scheduled notification early: ${existing.title}`,
            targetRecord: log.id,
            targetIp: clientIp,
          });
          send(200, { ok: true, log });
          return;
        }

        if (body?.action === 'cancel') {
          const cancelledAt = new Date().toISOString();
          await ref.update({
            status: 'Cancelled',
            cancelledAt,
            cancelledByUid: ctx.decodedToken.uid,
            updatedAt: cancelledAt,
          });
          invalidateNotificationServerCaches(adminDb);
          await recordAuditLog(adminDb, {
            adminId: ctx.adminCode,
            adminName: ctx.adminName,
            actorUid: ctx.decodedToken.uid,
            event: `Cancelled scheduled notification: ${existing.title || schedId}`,
            targetRecord: schedId,
            targetIp: clientIp,
          });
          send(200, { ok: true, id: schedId });
          return;
        }

        const mergedInput = validateNotificationInput({ ...existing, ...body });
        if (!mergedInput.scheduledAtIso) {
          send(400, { error: 'A future IST date & time is required for scheduled notifications.' });
          return;
        }
        await ref.update({
          ...mergedInput,
          updatedAt: new Date().toISOString(),
        });
        invalidateNotificationServerCaches(adminDb);
        await recordAuditLog(adminDb, {
          adminId: ctx.adminCode,
          adminName: ctx.adminName,
          actorUid: ctx.decodedToken.uid,
          event: `Updated scheduled notification: ${mergedInput.title}`,
          targetRecord: schedId,
          targetIp: clientIp,
        });
        send(200, { ok: true, scheduled: { id: schedId, ...existing, ...mergedInput } });
        return;
      }

      if (req.method === 'DELETE') {
        await ref.delete();
        invalidateNotificationServerCaches(adminDb);
        invalidateAnnouncementsServerCache(adminDb);
        await recordAuditLog(adminDb, {
          adminId: ctx.adminCode,
          adminName: ctx.adminName,
          actorUid: ctx.decodedToken.uid,
          event: `Cancelled scheduled notification: ${existing.title || schedId}`,
          targetRecord: schedId,
          targetIp: clientIp,
        });
        send(200, { ok: true, id: schedId });
        return;
      }
    }

    const historyRetryMatch = url.pathname.match(/^\/api\/admin\/notifications\/history\/([^/]+)\/retry$/);
    if (req.method === 'POST' && historyRetryMatch) {
      const logId = decodeURIComponent(historyRetryMatch[1]);
      const ctx = await requireSuperAdminContext();
      const settings = await getCachedNotificationSettingsServer(adminDb);
      if (!canActorSendNotifications(settings, ctx.decodedToken.uid, ctx.isSuper)) {
        send(403, { error: 'Forbidden: Notification permission is disabled for your account.' });
        return;
      }

      const logRef = adminDb.collection('notification_logs').doc(logId);
      const logSnap = await logRef.get();
      if (!logSnap.exists) {
        send(404, { error: 'Notification delivery log not found.' });
        return;
      }
      const prevLog = logSnap.data() || {};
      if (prevLog.status === 'Sent') {
        send(400, { error: 'Already delivered successfully; retry skipped to prevent duplicate delivery.' });
        return;
      }

      const gate = notificationDispatchLimiter.consume(`notif_send:${ctx.decodedToken.uid}`);
      if (!gate.allowed) {
        send(429, { error: 'Notification rate limit exceeded. Wait before retrying.' });
        return;
      }

      const input = validateNotificationInput({
        title: prevLog.title,
        body: prevLog.body,
        channelId: prevLog.channelId,
        targetAudience: prevLog.targetAudience,
        categorySlug: prevLog.categorySlug,
        targetType: prevLog.targetType,
        eventId: prevLog.eventId,
        clubId: prevLog.clubId,
        badgeText: prevLog.badgeText,
        imageUrl: prevLog.imageUrl,
        critical: prevLog.critical,
        targetBranches: prevLog.targetBranches,
        targetYears: prevLog.targetYears,
        targetUids: prevLog.targetUids,
      });

      const retryLog = await dispatchNotification({
        adminDb,
        messaging: getMessagingClient(),
        input,
        actor: {
          uid: ctx.decodedToken.uid,
          name: ctx.adminName,
          role: ctx.role,
          isSuper: ctx.isSuper,
        },
        retryDelaysMs: deps?.retryDelaysMs,
      });

      await logRef.update({
        retriedAt: retryLog.sentAt,
        retriedLogId: retryLog.id,
        status: retryLog.status === 'Sent' ? 'Sent' : prevLog.status,
      });
      invalidateNotificationServerCaches(adminDb);

      await recordAuditLog(adminDb, {
        adminId: ctx.adminCode,
        adminName: ctx.adminName,
        actorUid: ctx.decodedToken.uid,
        event: `Retried failed notification (${prevLog.title || logId}) -> ${retryLog.status}`,
        targetRecord: retryLog.id,
        targetIp: clientIp,
      });

      send(200, { ok: true, log: retryLog });
      return;
    }

    // AI Event Import Extraction (Authorized Active Admin / Super Admin only; GEMINI_API_KEY stays strictly server-side)
    if (req.method === 'POST' && url.pathname === '/api/admin/ai/extract-event') {
      const authStart = performance.now();
      const ctx = await requireActiveAdminContext();
      const firebaseAuthMs = Math.round(performance.now() - authStart);

      const uidGate = aiExtractLimiter.consume(`ai:${ctx.decodedToken.uid}`, 20);
      const ipGate = aiExtractLimiter.consume(`ai_ip:${clientIp}`, 40);
      if (!uidGate.allowed || !ipGate.allowed) {
        const retry = Math.max(uidGate.retryAfterSeconds, ipGate.retryAfterSeconds);
        res.writeHead(429, {
          'Content-Type': 'application/json',
          'Retry-After': String(retry),
          ...buildCorsHeaders(req),
        });
        res.end(
          JSON.stringify({
            error: `AI extraction rate limit exceeded. Please wait ${retry}s before trying again.`,
          }),
        );
        return;
      }

      const bodyStart = performance.now();
      const body = await readJsonBody(req, 4_250_000);
      const bodyReadMs = Math.round(performance.now() - bodyStart);
      const result = await extractEventWithGemini(
        {
          text: typeof body?.text === 'string' ? body.text : '',
          attachmentBase64: typeof body?.attachmentBase64 === 'string' ? body.attachmentBase64 : '',
          attachmentMimeType:
            typeof body?.attachmentMimeType === 'string' ? body.attachmentMimeType : '',
          detectedQrUrls: Array.isArray(body?.detectedQrUrls) ? body.detectedQrUrls : [],
        },
        {
          geminiClient: deps?.geminiClient,
          env: deps?.env ?? process.env,
          requestTimings: { firebaseAuthMs, bodyReadMs },
        },
      );

      send(200, result);
      return;
    }

    // Student Profile Onboarding (Verified student accounts)
    if (req.method === 'POST' && url.pathname === '/api/student/onboarding') {
      const studentToken = await verifyStudentRequest(req, adminAuth);
      const body = await readJsonBody(req);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const regNo = normalizeRegNo(body.regNo);
      const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
      const year = typeof body.year === 'string' ? body.year.trim() : '';
      const interests = sanitizeInterests(body.interests);

      if (name.length < 2 || name.length > 120) {
        send(400, { error: 'Full name must be between 2 and 120 characters.' });
        return;
      }
      if (!isValidRegNo(regNo)) {
        send(400, {
          error: 'Enter a valid VIT-AP registration number (6-20 letters/digits, e.g. 24BCE0042).',
        });
        return;
      }
      if (branch.length < 2 || branch.length > 120) {
        send(400, { error: 'Branch / specialization must be between 2 and 120 characters.' });
        return;
      }
      if (year.length < 2 || year.length > 60) {
        send(400, { error: 'Year of study is required.' });
        return;
      }

      const uid = studentToken.uid;
      const email = String(studentToken.email).trim().toLowerCase();
      const initials = computeInitials(name, 'ST');

      const profilePayload = await adminDb.runTransaction(async (tx) => {
        const studentRef = adminDb.collection('students').doc(uid);
        const regRef = adminDb.collection('student_reg_nos').doc(regNo);
        const dupQuery = adminDb
          .collection('students')
          .where('regNo', '==', regNo)
          .limit(2);

        const [studentSnap, regSnap, dupSnap] = await Promise.all([
          tx.get(studentRef),
          tx.get(regRef),
          tx.get(dupQuery),
        ]);

        const existing = studentSnap.exists ? studentSnap.data() : null;
        if (existing && existing.status === 'Suspended') {
          const err = new Error('Your student account is suspended.');
          err.statusCode = 403;
          throw err;
        }

        if (regSnap.exists && regSnap.data().uid !== uid) {
          const err = new Error(
            'This registration number is already linked to another student account.',
          );
          err.statusCode = 409;
          throw err;
        }
        const conflictDoc = dupSnap.docs.find((d) => d.id !== uid);
        if (conflictDoc) {
          const err = new Error(
            'This registration number is already linked to another student account.',
          );
          err.statusCode = 409;
          throw err;
        }

        if (existing && existing.regNo && existing.regNo !== regNo) {
          const oldRegRef = adminDb
            .collection('student_reg_nos')
            .doc(normalizeRegNo(existing.regNo));
          tx.delete(oldRegRef);
        }

        tx.set(regRef, {
          uid,
          regNo,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const nextProfile = {
          id: uid,
          uid,
          name,
          initials,
          email,
          regNo,
          branch,
          year,
          interests: interests.length ? interests : existing?.interests ?? [],
          emailNotifications:
            typeof existing?.emailNotifications === 'boolean' ? existing.emailNotifications : true,
          odAlerts: typeof existing?.odAlerts === 'boolean' ? existing.odAlerts : true,
          status: 'Active',
          savedCount: typeof existing?.savedCount === 'number' ? existing.savedCount : 0,
        };

        tx.set(
          studentRef,
          {
            ...nextProfile,
            createdAt: existing?.createdAt ?? FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        return nextProfile;
      });

      await adminAuth.updateUser(uid, { displayName: name });
      await adminAuth.setCustomUserClaims(uid, {
        role: 'student',
        student: true,
        admin: false,
        super_admin: false,
      });

      send(200, { ok: true, profile: profilePayload });
      return;
    }

    // Student Profile Edit (strictly permitted fields; immutable role/status/uid/email)
    if (req.method === 'PATCH' && url.pathname === '/api/student/profile') {
      const studentToken = await verifyStudentRequest(req, adminAuth);
      const body = await readJsonBody(req);
      if ('role' in body || 'status' in body || 'uid' in body || 'id' in body || 'email' in body) {
        send(403, { error: 'Forbidden: Protected account fields cannot be modified by client.' });
        return;
      }

      const uid = studentToken.uid;
      const updatedProfile = await adminDb.runTransaction(async (tx) => {
        const studentRef = adminDb.collection('students').doc(uid);
        const snap = await tx.get(studentRef);
        if (!snap.exists) {
          const err = new Error('Student profile not found. Complete onboarding first.');
          err.statusCode = 404;
          throw err;
        }
        const existing = snap.data();
        if (existing.status !== 'Active') {
          const err = new Error('Your student account is suspended.');
          err.statusCode = 403;
          throw err;
        }

        const patch = {};
        if (typeof body.name === 'string') {
          const name = body.name.trim();
          if (name.length < 2 || name.length > 120) {
            const err = new Error('Full name must be between 2 and 120 characters.');
            err.statusCode = 400;
            throw err;
          }
          patch.name = name;
          patch.initials = computeInitials(name, 'ST');
        }
        if (typeof body.branch === 'string') {
          const branch = body.branch.trim();
          if (branch.length < 2 || branch.length > 120) {
            const err = new Error('Branch / specialization must be between 2 and 120 characters.');
            err.statusCode = 400;
            throw err;
          }
          patch.branch = branch;
        }
        if (typeof body.year === 'string') {
          const year = body.year.trim();
          if (year.length < 2 || year.length > 60) {
            const err = new Error('Year of study must be between 2 and 60 characters.');
            err.statusCode = 400;
            throw err;
          }
          patch.year = year;
        }
        if ('interests' in body) {
          patch.interests = sanitizeInterests(body.interests);
        }
        if (typeof body.emailNotifications === 'boolean') {
          patch.emailNotifications = body.emailNotifications;
        }
        if (typeof body.odAlerts === 'boolean') {
          patch.odAlerts = body.odAlerts;
        }
        if (typeof body.savedCount === 'number' && Number.isInteger(body.savedCount) && body.savedCount >= 0 && body.savedCount <= 1000) {
          patch.savedCount = body.savedCount;
        }

        if (typeof body.regNo === 'string') {
          const nextReg = normalizeRegNo(body.regNo);
          if (!isValidRegNo(nextReg)) {
            const err = new Error('Enter a valid registration number (6-20 letters/digits).');
            err.statusCode = 400;
            throw err;
          }
          if (nextReg !== normalizeRegNo(existing.regNo)) {
            const regRef = adminDb.collection('student_reg_nos').doc(nextReg);
            const dupQuery = adminDb.collection('students').where('regNo', '==', nextReg).limit(2);
            const [regSnap, dupSnap] = await Promise.all([tx.get(regRef), tx.get(dupQuery)]);
            if ((regSnap.exists && regSnap.data().uid !== uid) || dupSnap.docs.some((d) => d.id !== uid)) {
              const err = new Error('This registration number is already linked to another student account.');
              err.statusCode = 409;
              throw err;
            }
            if (existing.regNo) {
              tx.delete(adminDb.collection('student_reg_nos').doc(normalizeRegNo(existing.regNo)));
            }
            tx.set(regRef, { uid, regNo: nextReg, updatedAt: FieldValue.serverTimestamp() });
            patch.regNo = nextReg;
          }
        }

        if (Object.keys(patch).length === 0) {
          const err = new Error('No permitted profile fields provided.');
          err.statusCode = 400;
          throw err;
        }

        tx.update(studentRef, {
          ...patch,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          id: existing.id || uid,
          uid,
          name: patch.name ?? existing.name,
          initials: patch.initials ?? existing.initials,
          email: existing.email,
          regNo: patch.regNo ?? existing.regNo,
          branch: patch.branch ?? existing.branch,
          year: patch.year ?? existing.year,
          interests: patch.interests ?? existing.interests ?? [],
          emailNotifications: patch.emailNotifications ?? existing.emailNotifications,
          odAlerts: patch.odAlerts ?? existing.odAlerts,
          status: existing.status,
          savedCount: patch.savedCount ?? existing.savedCount ?? 0,
        };
      });

      if (typeof body.name === 'string') {
        await adminAuth.updateUser(uid, { displayName: updatedProfile.name });
      }

      send(200, { ok: true, profile: updatedProfile });
      return;
    }

    // Student Account Deletion (cleans regNo reservation + device tokens + Firestore profile + Auth account)
    if (req.method === 'DELETE' && url.pathname === '/api/student/account') {
      const studentToken = await verifyStudentRequest(req, adminAuth);
      const uid = studentToken.uid;
      await deleteStudentDeviceTokensForUid(adminDb, uid).catch(() => 0);

      await adminDb.runTransaction(async (tx) => {
        const studentRef = adminDb.collection('students').doc(uid);
        const snap = await tx.get(studentRef);
        if (snap.exists) {
          const regNo = normalizeRegNo(snap.data().regNo);
          if (regNo) {
            const regRef = adminDb.collection('student_reg_nos').doc(regNo);
            const regSnap = await tx.get(regRef);
            if (regSnap.exists && regSnap.data().uid === uid) {
              tx.delete(regRef);
            }
          }
          tx.delete(studentRef);
        }
      });

      await adminAuth.revokeRefreshTokens(uid).catch(() => undefined);
      await adminAuth.deleteUser(uid).catch((err) => {
        if (err?.code !== 'auth/user-not-found') throw err;
      });

      send(200, { ok: true });
      return;
    }

    // Super Admin Management of Students (Suspend / Reactivate with session revocation)
    const studentStatusMatch = url.pathname.match(/^\/api\/admin\/students\/([^/]+)\/status$/);
    if (req.method === 'PATCH' && studentStatusMatch) {
      const decodedToken = await verifySuperAdminRequest(req, adminAuth);
      const actor = await resolveAdminActor(adminDb, decodedToken, true);
      const actorId = actor.adminId;

      const targetUid = decodeURIComponent(studentStatusMatch[1]);
      const body = await readJsonBody(req);
      if (body.status !== 'Active' && body.status !== 'Suspended') {
        send(400, { error: 'Status must be Active or Suspended.' });
        return;
      }

      const studentRef = adminDb.collection('students').doc(targetUid);
      const studentSnap = await studentRef.get();
      if (!studentSnap.exists) {
        send(404, { error: 'Student profile not found.' });
        return;
      }
      const studentData = studentSnap.data();
      if (studentData.status === body.status) {
        send(200, { ok: true, status: body.status, unchanged: true });
        return;
      }

      await adminAuth.updateUser(targetUid, { disabled: body.status === 'Suspended' });
      if (body.status === 'Suspended') {
        await adminAuth.revokeRefreshTokens(targetUid);
        await deleteStudentDeviceTokensForUid(adminDb, targetUid).catch(() => 0);
      }
      await studentRef.update({
        status: body.status,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const label = studentData.regNo || targetUid;
      await recordAuditLog(adminDb, {
        adminId: actorId,
        actorUid: decodedToken.uid,
        event:
          body.status === 'Suspended'
            ? `Suspended Student ${label} · Sessions revoked`
            : `Reactivated Student ${label}`,
        targetIp: clientIp,
      });

      send(200, { ok: true, status: body.status });
      return;
    }

    // Strict Super Admin Routes
    const superAdmin = await verifySuperAdminRequest(req, adminAuth);

    if (req.method === 'GET' && url.pathname === '/api/super-admin/audit-logs') {
      const MAX_AUDIT_LOG_PAGE_SIZE = 20;
      const requestedLimit = Number(url.searchParams.get('limit') || MAX_AUDIT_LOG_PAGE_SIZE);
      const safeLimit = Number.isFinite(requestedLimit)
        ? Math.min(MAX_AUDIT_LOG_PAGE_SIZE, Math.max(1, Math.round(requestedLimit)))
        : MAX_AUDIT_LOG_PAGE_SIZE;
      const beforeCursor = url.searchParams.get('before')?.trim() || '';

      let logsQuery = adminDb.collection('admin_logs').orderBy('timestamp', 'desc');
      if (beforeCursor) {
        logsQuery = logsQuery.where('timestamp', '<', beforeCursor);
      }
      const logsSnap = await logsQuery.limit(safeLimit + 1).get();
      const pageDocs = logsSnap.docs.slice(0, safeLimit);
      const hasMore = logsSnap.docs.length > safeLimit;

      const needsAdminDirectoryLookup = pageDocs.some((docSnap) => {
        const d = docSnap.data();
        return (
          !d.adminName &&
          d.adminId !== 'SUPER-ADMIN' &&
          d.adminId !== 'SYSTEM-SCHEDULER'
        );
      });

      const dbCache = getServerDbCache(adminDb);
      const nowMs = Date.now();
      let adminNameByUid = new Map();
      let adminNameById = new Map();
      if (needsAdminDirectoryLookup) {
        if (
          dbCache?.adminDirectoryLookup &&
          nowMs < dbCache.adminDirectoryLookup.expiresAt
        ) {
          adminNameByUid = dbCache.adminDirectoryLookup.byUid;
          adminNameById = dbCache.adminDirectoryLookup.byId;
        } else {
          const adminsSnap = await adminDb.collection('admins').limit(100).get();
          for (const docSnap of adminsSnap.docs) {
            const d = docSnap.data();
            const name = typeof d.name === 'string' && d.name ? d.name : '';
            if (name) {
              adminNameByUid.set(docSnap.id, name);
              if (typeof d.id === 'string' && d.id) {
                adminNameById.set(d.id, name);
              }
            }
          }
          if (dbCache) {
            dbCache.adminDirectoryLookup = {
              byUid: adminNameByUid,
              byId: adminNameById,
              expiresAt: Date.now() + ADMIN_ACTOR_TTL_MS,
            };
          }
        }
      }

      const logs = pageDocs.map((docSnap) => {
        const data = docSnap.data();
        const adminId = String(data.adminId ?? 'SYSTEM');
        const actorUid = typeof data.actorUid === 'string' ? data.actorUid : undefined;
        let resolvedName = typeof data.adminName === 'string' ? data.adminName : '';
        if (!resolvedName) {
          if (adminId === 'SUPER-ADMIN') resolvedName = 'Super Admin';
          else if (adminId === 'SYSTEM-SCHEDULER') resolvedName = 'IST Scheduler';
          else if (actorUid && adminNameByUid.has(actorUid)) resolvedName = adminNameByUid.get(actorUid);
          else if (adminNameById.has(adminId)) resolvedName = adminNameById.get(adminId);
        }
        const isoTs = typeof data.timestamp === 'string' ? data.timestamp : new Date().toISOString();
        return {
          id: docSnap.id,
          timestamp: isoTs,
          rawTimestamp: isoTs,
          adminId,
          adminName: resolvedName || adminId,
          actorUid,
          event: String(data.event ?? ''),
          targetRecord: typeof data.targetRecord === 'string' ? data.targetRecord : undefined,
          targetIp: String(data.targetIp ?? 'unknown'),
        };
      });

      const lastDoc = pageDocs[pageDocs.length - 1];
      const nextCursor =
        hasMore && lastDoc && typeof lastDoc.data()?.timestamp === 'string'
          ? lastDoc.data().timestamp
          : null;
      logFirestoreDiag({
        endpoint: '/api/super-admin/audit-logs',
        querySource: 'superAdminAuditLogsPage',
        collection: 'admin_logs',
        docsReturned: logs.length,
        cacheStatus: 'PAGED',
        estReads: logsSnap.docs.length,
      });
      send(200, {
        logs,
        hasMore,
        nextCursor,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/super-admin/admins') {
      const body = await readJsonBody(req);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const role = typeof body.role === 'string' ? body.role.trim() : '';
      const department = typeof body.department === 'string' ? body.department.trim() : '';
      const initialPassword = typeof body.initialPassword === 'string' ? body.initialPassword : '';

      if (name.length < 2 || name.length > 120) {
        send(400, { error: 'Full name must be between 2 and 120 characters.' });
        return;
      }
      if (!email) {
        send(400, { error: 'Valid email address is required.' });
        return;
      }
      if (!isStrongAdminPassword(initialPassword)) {
        send(400, {
          error: 'Password must be at least 12 characters with uppercase, lowercase, number, and symbol.',
        });
        return;
      }
      if (role === 'super_admin') {
        send(403, { error: 'Only one Super Admin account is permitted.' });
        return;
      }
      if (!ALLOWED_ADMIN_JOB_TITLES.includes(role)) {
        send(400, { error: 'Invalid administrator job title.' });
        return;
      }
      if (department.length < 2 || department.length > 120) {
        send(400, { error: 'Department / Cell must be between 2 and 120 characters.' });
        return;
      }

      const adminCode = await generateUniqueAdminId(adminDb);
      const created = await adminAuth.createUser({
        email,
        password: initialPassword,
        displayName: name,
      });

      try {
        // Strictly 3 authorization roles: job titles live in Firestore metadata only.
        await adminAuth.setCustomUserClaims(created.uid, {
          role: 'admin',
          admin: true,
          super_admin: false,
        });

        await adminDb.collection('admins').doc(created.uid).set({
          id: adminCode,
          name,
          email: created.email ?? email,
          role,
          department,
          status: 'Active',
          lastLogin: 'Never',
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        await recordAuditLog(adminDb, {
          adminId: 'SUPER-ADMIN',
          actorUid: superAdmin.uid,
          event: `Created Admin ${adminCode} (${role}) · Initial password assigned`,
          targetIp: clientIp,
        });
      } catch (err) {
        await adminAuth.deleteUser(created.uid).catch(() => undefined);
        throw err;
      }

      send(201, {
        uid: created.uid,
        id: adminCode,
        email: created.email ?? email,
        name,
        role,
        department,
        status: 'Active',
        lastLogin: 'Never',
      });
      return;
    }

    const resetMatch = url.pathname.match(/^\/api\/super-admin\/admins\/([^/]+)\/reset-password$/);
    if (req.method === 'POST' && resetMatch) {
      const targetUid = decodeURIComponent(resetMatch[1]);
      if (targetUid === AUTHORIZED_SUPER_ADMIN_UID) {
        send(403, { error: 'Cannot reset Super Admin via admin endpoint.' });
        return;
      }
      const body = await readJsonBody(req);
      if (!isStrongAdminPassword(body.newPassword)) {
        send(400, {
          error: 'Strong newPassword (12+ chars, upper, lower, number, symbol) is required.',
        });
        return;
      }

      const adminRef = adminDb.collection('admins').doc(targetUid);
      const snap = await adminRef.get();
      if (!snap.exists) {
        send(404, { error: 'Administrator record not found.' });
        return;
      }
      const adminCode = snap.data().id || targetUid;

      await adminAuth.updateUser(targetUid, { password: body.newPassword });
      await adminAuth.revokeRefreshTokens(targetUid);
      await adminRef.update({ updatedAt: FieldValue.serverTimestamp() });
      invalidateAdminActorCache(adminDb, targetUid);

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        actorUid: superAdmin.uid,
        event: `Password reset applied for ${adminCode} · Sessions revoked`,
        targetIp: clientIp,
      });

      send(200, { ok: true });
      return;
    }

    const adminMatch = url.pathname.match(/^\/api\/super-admin\/admins\/([^/]+)$/);
    if (adminMatch && req.method === 'PATCH') {
      const targetUid = decodeURIComponent(adminMatch[1]);
      if (targetUid === AUTHORIZED_SUPER_ADMIN_UID) {
        send(403, { error: 'Cannot modify authorized Super Admin via admin endpoint.' });
        return;
      }

      const adminRef = adminDb.collection('admins').doc(targetUid);
      const snap = await adminRef.get();
      if (!snap.exists) {
        send(404, { error: 'Administrator record not found.' });
        return;
      }
      const existing = snap.data();
      const adminCode = existing.id || targetUid;

      const body = await readJsonBody(req);
      const firestorePatch = {};
      const authPatch = {};

      if (typeof body.name === 'string') {
        const name = body.name.trim();
        if (name.length < 2 || name.length > 120) {
          send(400, { error: 'Full name must be between 2 and 120 characters.' });
          return;
        }
        firestorePatch.name = name;
        authPatch.displayName = name;
      }
      if (typeof body.email === 'string') {
        const email = body.email.trim().toLowerCase();
        if (!email) {
          send(400, { error: 'Valid email address is required.' });
          return;
        }
        firestorePatch.email = email;
        if (email !== String(existing.email ?? '').toLowerCase()) {
          authPatch.email = email;
        }
      }
      if (typeof body.role === 'string') {
        if (!ALLOWED_ADMIN_JOB_TITLES.includes(body.role)) {
          send(400, { error: 'Invalid administrator job title.' });
          return;
        }
        firestorePatch.role = body.role;
      }
      if (typeof body.department === 'string') {
        const department = body.department.trim();
        if (department.length < 2 || department.length > 120) {
          send(400, { error: 'Department / Cell must be between 2 and 120 characters.' });
          return;
        }
        firestorePatch.department = department;
      }
      if (body.status === 'Suspended' || body.status === 'Active') {
        firestorePatch.status = body.status;
        authPatch.disabled = body.status === 'Suspended';
      }

      if (Object.keys(firestorePatch).length === 0) {
        send(400, { error: 'No valid update fields provided.' });
        return;
      }

      firestorePatch.updatedAt = FieldValue.serverTimestamp();

      if (Object.keys(authPatch).length > 0) {
        await adminAuth.updateUser(targetUid, authPatch);
      }
      if (firestorePatch.status === 'Suspended') {
        await adminAuth.revokeRefreshTokens(targetUid);
      }

      await adminRef.update(firestorePatch);
      invalidateAdminActorCache(adminDb, targetUid);

      let auditEvent = `Updated Admin ${adminCode} (${firestorePatch.role ?? existing.role})`;
      if (firestorePatch.status === 'Suspended') {
        auditEvent = `Suspended Admin ${adminCode} · Sessions revoked`;
      } else if (firestorePatch.status === 'Active' && existing.status === 'Suspended') {
        auditEvent = `Reactivated Admin ${adminCode}`;
      }

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        actorUid: superAdmin.uid,
        event: auditEvent,
        targetIp: clientIp,
      });

      send(200, { ok: true });
      return;
    }

    if (adminMatch && req.method === 'DELETE') {
      const targetUid = decodeURIComponent(adminMatch[1]);
      if (targetUid === AUTHORIZED_SUPER_ADMIN_UID) {
        send(403, { error: 'Cannot delete authorized Super Admin account.' });
        return;
      }

      const adminRef = adminDb.collection('admins').doc(targetUid);
      const snap = await adminRef.get();
      const adminCode = snap.exists ? snap.data().id || targetUid : targetUid;

      try {
        await adminAuth.revokeRefreshTokens(targetUid);
        await adminAuth.deleteUser(targetUid);
      } catch (err) {
        if (err?.code !== 'auth/user-not-found') {
          throw err;
        }
      }

      if (snap.exists) {
        await adminRef.delete();
        invalidateAdminActorCache(adminDb, targetUid);
      }

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        actorUid: superAdmin.uid,
        event: `Deleted Admin ${adminCode}`,
        targetIp: clientIp,
      });

      send(200, { ok: true });
      return;
    }

    if (req.method === 'PATCH' && url.pathname === '/api/super-admin/settings') {
      const body = await readJsonBody(req);
      const settingsRef = adminDb.collection('platform_settings').doc('global');
      const publicRef = adminDb.collection('public_config').doc('global');
      const currentSnap = await settingsRef.get();
      const currentDoc = currentSnap.exists
        ? serializePlainFirestoreValue(currentSnap.data()) || {}
        : {};

      const validation = validatePlatformSettingsPatch(body, currentDoc);
      if (!validation.ok) {
        send(400, { error: validation.error });
        return;
      }

      if (validation.changedKeys.length === 0) {
        send(200, {
          ok: true,
          unchanged: true,
          settings: sanitizePublicGlobalConfig(currentDoc),
        });
        return;
      }

      const nextMerged = sanitizePublicGlobalConfig({
        ...currentDoc,
        ...validation.changedPatch,
      });

      const settingsPayload = {
        ...validation.changedPatch,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: superAdmin.uid,
      };

      const hasPublicChanges = Object.keys(validation.publicPatch).length > 0;
      const publicPayload = hasPublicChanges
        ? {
            ...validation.publicPatch,
            updatedAt: FieldValue.serverTimestamp(),
          }
        : null;

      if (hasPublicChanges && typeof adminDb.batch === 'function') {
        const batch = adminDb.batch();
        batch.set(settingsRef, settingsPayload, { merge: true });
        batch.set(publicRef, publicPayload, { merge: true });
        await batch.commit();
      } else {
        await settingsRef.set(settingsPayload, { merge: true });
        if (hasPublicChanges) {
          await publicRef.set(publicPayload, { merge: true });
        }
      }

      if (hasPublicChanges) {
        invalidatePublicBootstrapCache();
        const maintPayload = {
          ...extractMaintenanceConfig(nextMerged),
          fetchedAt: new Date().toISOString(),
        };
        publicSubCacheState.maintenance.value = {
          payload: maintPayload,
          etag: buildJsonEtag(extractMaintenanceConfig(nextMerged)),
          expiresAt: Date.now() + PUBLIC_MAINTENANCE_TTL_MS,
          lastEstReads: 0,
        };
      }

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        actorUid: superAdmin.uid,
        event: describeSettingsAuditEvent(validation.changedPatch, validation.changedKeys),
        targetIp: clientIp,
      });

      send(200, {
        ok: true,
        changedKeys: validation.changedKeys,
        settings: nextMerged,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/super-admin/analytics/reset') {
      const body = await readJsonBody(req).catch(() => ({}));
      const resetEventCounters = body?.resetEventCounters !== false;

      const summaryRef = adminDb.collection('platform_analytics').doc('summary');
      const nowIso = new Date().toISOString();

      const collectAllRefs = async (collectionName) => {
        const docs = [];
        let lastDoc = null;
        while (true) {
          let q = adminDb.collection(collectionName).limit(400);
          if (lastDoc && typeof q.startAfter === 'function') {
            q = q.startAfter(lastDoc);
          }
          const snap = await q.get();
          docs.push(...snap.docs);
          if (snap.docs.length < 400 || typeof q.startAfter !== 'function') break;
          lastDoc = snap.docs[snap.docs.length - 1];
        }
        return docs;
      };

      const [dailyDocs, sessionDocs, eventDocs] = await Promise.all([
        collectAllRefs('platform_analytics_daily'),
        collectAllRefs('analytics_sessions'),
        resetEventCounters ? collectAllRefs('events') : Promise.resolve([]),
      ]);

      // Write summary reset + delete ephemeral analytics docs + zero corrupted event counters.
      // NEVER deletes events, students, admins, or admin_logs documents.
      const pendingOps = [
        (batch) =>
          batch.set(summaryRef, {
            totalPageViews: 0,
            uniqueVisitors: 0,
            resetAt: nowIso,
            resetBy: superAdmin.uid,
            updatedAt: FieldValue.serverTimestamp(),
          }),
        ...dailyDocs.map((d) => (batch) => batch.delete(d.ref)),
        ...sessionDocs.map((s) => (batch) => batch.delete(s.ref)),
        ...eventDocs.map((evDoc) => (batch) => batch.update(evDoc.ref, { views: 0, clicks: 0 })),
      ];

      for (let i = 0; i < pendingOps.length; i += 400) {
        const chunk = pendingOps.slice(i, i + 400);
        const batch = adminDb.batch();
        for (const apply of chunk) apply(batch);
        await batch.commit();
      }

      if (typeof activeAnalyticsState.clearKeys === 'function') {
        activeAnalyticsState.clearKeys();
      }
      invalidatePublicBootstrapCache();

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        adminName: superAdmin.name || 'Super Admin',
        actorUid: superAdmin.uid,
        event: resetEventCounters
          ? 'Reset platform traffic and corrupted event analytics counters'
          : 'Reset platform page-view and visitor analytics counters',
        targetRecord: resetEventCounters
          ? `platform_analytics + ${eventDocs.length} events`
          : 'platform_analytics/summary',
        targetIp: clientIp,
      });

      send(200, {
        ok: true,
        resetEventCounters,
        resetEventsCount: eventDocs.length,
        resetAt: nowIso,
      });
      return;
    }

    if (req.method === 'PATCH' && url.pathname === '/api/super-admin/notifications/settings') {
      const body = await readJsonBody(req);
      const current = await getCachedNotificationSettingsServer(adminDb, true);
      const boolKeys = [
        'notificationsEnabled',
        'allowAdminSending',
        'autoNotifyNewEvent',
        'autoNotifyClosingSoon',
        'autoNotifyOdChange',
        'autoNotifyClubRecruitment',
        'autoNotifyAnnouncement',
      ];
      const nextPatch = {
        ...current,
        updatedAt: new Date().toISOString(),
        updatedBy: superAdmin.uid,
      };
      for (const key of boolKeys) {
        if (typeof body?.[key] === 'boolean') {
          nextPatch[key] = body[key];
        }
      }
      if (body?.adminSendPermissionOverrides && typeof body.adminSendPermissionOverrides === 'object') {
        const cleanMap = {};
        for (const [k, v] of Object.entries(body.adminSendPermissionOverrides)) {
          if (typeof k === 'string' && k.trim() && typeof v === 'boolean') {
            cleanMap[k.trim()] = v;
          }
        }
        nextPatch.adminSendPermissionOverrides = cleanMap;
      }
      await adminDb.collection('notification_settings').doc('global').set(nextPatch, { merge: true });
      invalidateNotificationServerCaches(adminDb, { includeSettings: true });
      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        adminName: superAdmin.name || 'Super Admin',
        actorUid: superAdmin.uid,
        event: 'Updated global push notification settings & admin sending permissions',
        targetRecord: 'notification_settings/global',
        targetIp: clientIp,
      });
      send(200, { ok: true, settings: nextPatch });
      return;
    }

    const notifHistoryDeleteMatch = url.pathname.match(/^\/api\/super-admin\/notifications\/history\/([^/]+)$/);
    if (req.method === 'DELETE' && notifHistoryDeleteMatch) {
      const logId = decodeURIComponent(notifHistoryDeleteMatch[1]);
      await adminDb.collection('notification_logs').doc(logId).delete();
      invalidateNotificationServerCaches(adminDb);
      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        adminName: superAdmin.name || 'Super Admin',
        actorUid: superAdmin.uid,
        event: `Deleted notification delivery log record (${logId})`,
        targetRecord: logId,
        targetIp: clientIp,
      });
      send(200, { ok: true, id: logId });
      return;
    }

    // App Updates Management (Exclusive to authenticated Super Admin)
    if (req.method === 'GET' && url.pathname === '/api/super-admin/app-updates') {
      const forceFresh = url.searchParams.get('fresh') === '1';
      const releases = await listAppReleasesDesc(adminDb, { forceRefresh: forceFresh });
      const latestPublished = selectLatestPublishedRelease(releases);
      send(200, { releases, latestPublished });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/super-admin/app-updates') {
      const body = await readJsonBody(req);
      const baseInput = validateSimplifiedPublishInput(body);

      if (baseInput.updateType === 'Mandatory' && baseInput.confirmedMandatory !== true) {
        send(400, {
          error: 'Confirmation is required before publishing a Mandatory Android update.',
        });
        return;
      }

      // Extract verified versionCode, fileSize, and SHA-256 directly from the actual APK binary
      const apkMeta = await verifyAndExtractApkMetadata(baseInput.downloadUrl, {
        ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      });

      if (apkMeta.versionName !== baseInput.versionName) {
        send(400, {
          error: `Version mismatch: entered "${baseInput.versionName}" does not match APK manifest version "${apkMeta.versionName}".`,
        });
        return;
      }

      const existingReleases = await listAppReleasesDesc(adminDb);
      assertMonotonicUniqueVersionCode({
        nextVersionCode: apkMeta.versionCode,
        existingReleases,
        editingReleaseId: null,
      });

      const nowIso = new Date().toISOString();
      const docRef = adminDb.collection('app_releases').doc();
      let releaseDoc = {
        id: docRef.id,
        versionName: apkMeta.versionName,
        versionCode: apkMeta.versionCode,
        updateTitle: baseInput.updateTitle,
        releaseNotes: baseInput.releaseNotes,
        downloadUrl: baseInput.downloadUrl,
        fileSize: apkMeta.fileSize,
        sha256Checksum: apkMeta.sha256Checksum,
        updateType: baseInput.updateType,
        reminderIntervalHours: baseInput.reminderIntervalHours,
        notifyAllUsers: baseInput.notifyAllUsers,
        publishState: 'Published',
        publishedAt: nowIso,
        notificationSent: false,
        notificationLogId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdByUid: superAdmin.uid,
        createdByName: superAdmin.name || 'Super Admin',
        updatedByUid: superAdmin.uid,
      };

      await docRef.set(releaseDoc);
      invalidateAppReleasesServerCache(adminDb);
      const notificationResult = await maybeNotifyAppRelease({
        adminDb,
        messaging: getMessagingClient(),
        release: releaseDoc,
        superAdmin,
      });
      if (notificationResult.attempted && notificationResult.logId) {
        releaseDoc = {
          ...releaseDoc,
          notificationSent: notificationResult.status !== 'Failed',
          notificationLogId: notificationResult.logId,
        };
      }

      const { releases, latestPublished } = await syncPublicAppUpdateDoc(adminDb, {
        releases: [releaseDoc, ...existingReleases],
      });
      const savedRelease = releases.find((r) => r.id === releaseDoc.id) ?? releaseDoc;

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        adminName: superAdmin.name || 'Super Admin',
        actorUid: superAdmin.uid,
        event: `Published Android App v${apkMeta.versionName} (code ${apkMeta.versionCode}, ${apkMeta.fileSize}, ${baseInput.updateType})`,
        targetRecord: releaseDoc.id,
        targetIp: clientIp,
      });

      send(201, {
        ok: true,
        release: savedRelease,
        releases,
        latestPublished,
        notificationResult,
      });
      return;
    }

    const appUpdateMatch = url.pathname.match(/^\/api\/super-admin\/app-updates\/([^/]+)$/);
    if (appUpdateMatch && req.method === 'PATCH') {
      const releaseId = decodeURIComponent(appUpdateMatch[1]);
      const docRef = adminDb.collection('app_releases').doc(releaseId);
      const existingSnap = await docRef.get();
      if (!existingSnap.exists) {
        send(404, { error: 'App release record not found.' });
        return;
      }

      const existing = {
        id: existingSnap.id,
        ...(serializePlainFirestoreValue(existingSnap.data()) || {}),
      };
      const body = await readJsonBody(req);
      const patch = validateAppReleasePayload(body, { requireFull: false });

      const draftEditableFields = [
        'versionName',
        'versionCode',
        'updateTitle',
        'releaseNotes',
        'downloadUrl',
        'fileSize',
        'sha256Checksum',
        'reminderIntervalHours',
      ];
      const touchesDraftFields = draftEditableFields.some((key) => key in patch);
      if (existing.publishState === 'Published' && touchesDraftFields) {
        send(400, {
          error:
            'Published releases are locked for integrity. Unpublish this release first before editing metadata, or only toggle Mandatory/Published state.',
        });
        return;
      }

      const nextPublishState = patch.publishState ?? existing.publishState;
      const nextUpdateType = patch.updateType ?? existing.updateType;
      const nextVersionCode = patch.versionCode ?? Number(existing.versionCode);

      const transitioningToPublishedMandatory =
        nextPublishState === 'Published' &&
        nextUpdateType === 'Mandatory' &&
        !(existing.publishState === 'Published' && existing.updateType === 'Mandatory');

      if (transitioningToPublishedMandatory && body?.confirmedMandatory !== true) {
        send(400, {
          error: 'Confirmation is required before activating a Mandatory Android update.',
        });
        return;
      }

      const existingReleases = await listAppReleasesDesc(adminDb);
      if (nextVersionCode !== Number(existing.versionCode)) {
        assertMonotonicUniqueVersionCode({
          nextVersionCode,
          existingReleases,
          editingReleaseId: releaseId,
        });
      }

      const nowIso = new Date().toISOString();
      const mergedUpdate = {
        ...patch,
        updatedAt: nowIso,
        updatedByUid: superAdmin.uid,
        ...(patch.publishState === 'Published' && !existing.publishedAt
          ? { publishedAt: nowIso }
          : {}),
      };

      await docRef.set(mergedUpdate, { merge: true });
      invalidateAppReleasesServerCache(adminDb);
      const updatedRelease = { ...existing, ...mergedUpdate };

      const notificationResult = await maybeNotifyAppRelease({
        adminDb,
        messaging: getMessagingClient(),
        release: updatedRelease,
        superAdmin,
      });

      const updatedReleases = existingReleases.map((r) =>
        r.id === releaseId
          ? {
              ...updatedRelease,
              ...(notificationResult.attempted && notificationResult.logId
                ? {
                    notificationSent: notificationResult.status !== 'Failed',
                    notificationLogId: notificationResult.logId,
                  }
                : {}),
            }
          : r,
      );
      const { releases, latestPublished } = await syncPublicAppUpdateDoc(adminDb, {
        releases: updatedReleases,
      });
      const refreshed = releases.find((r) => r.id === releaseId) ?? updatedRelease;

      let auditSummary = `Updated Android App release v${refreshed.versionName} (code ${refreshed.versionCode})`;
      if (patch.publishState && patch.publishState !== existing.publishState) {
        auditSummary =
          patch.publishState === 'Published'
            ? `Published Android App v${refreshed.versionName} (code ${refreshed.versionCode}, ${refreshed.updateType})`
            : `Unpublished Android App v${refreshed.versionName} (code ${refreshed.versionCode})`;
      } else if (patch.updateType && patch.updateType !== existing.updateType) {
        auditSummary = `Changed Android App v${refreshed.versionName} update type to ${patch.updateType}`;
      }

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        adminName: superAdmin.name || 'Super Admin',
        actorUid: superAdmin.uid,
        event: auditSummary,
        targetRecord: releaseId,
        targetIp: clientIp,
      });

      send(200, {
        ok: true,
        release: refreshed,
        releases,
        latestPublished,
        notificationResult,
      });
      return;
    }

    if (appUpdateMatch && req.method === 'DELETE') {
      const releaseId = decodeURIComponent(appUpdateMatch[1]);
      const docRef = adminDb.collection('app_releases').doc(releaseId);
      const existingSnap = await docRef.get();
      if (!existingSnap.exists) {
        send(404, { error: 'App release record not found.' });
        return;
      }
      const existing = existingSnap.data();
      if (existing?.publishState === 'Published') {
        send(400, {
          error: 'Unpublish a live release before deleting it from history.',
        });
        return;
      }

      await docRef.delete();
      invalidateAppReleasesServerCache(adminDb);
      const { releases, latestPublished } = await syncPublicAppUpdateDoc(adminDb);

      await recordAuditLog(adminDb, {
        adminId: 'SUPER-ADMIN',
        adminName: superAdmin.name || 'Super Admin',
        actorUid: superAdmin.uid,
        event: `Deleted draft Android App release v${existing?.versionName ?? ''} (code ${existing?.versionCode ?? ''})`,
        targetRecord: releaseId,
        targetIp: clientIp,
      });

      send(200, { ok: true, id: releaseId, releases, latestPublished });
      return;
    }

    send(404, { error: 'Not found' });
  } catch (err) {
    const mapped = mapServerError(err);
    send(mapped.status, { error: mapped.message });
  }
}

const isMainEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainEntry) {
  initAdminSdk();
  const server = http.createServer((req, res) => {
    void handleApiRequest(req, res);
  });

  // Background IST scheduled-publish & scheduled-notification sweeper when running as a persistent Node service (15m interval)
  const schedulerInterval = setInterval(() => {
    runScheduledAutomationCycle(getFirestore(), getMessaging()).catch(() => undefined);
  }, 15 * 60_000);
  schedulerInterval.unref?.();

  server.listen(PORT, () => {
    console.log(`VIT-AP Campus Events backend listening on port ${PORT}`);
  });
}
