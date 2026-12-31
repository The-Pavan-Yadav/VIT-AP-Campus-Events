import {
  AdminAccount,
  AdminAuditLog,
  AppRelease,
  AppReleasePublishState,
  AppReleaseUpdateType,
  CampusAnnouncement,
  EventCategory,
  FcmChannelId,
  FcmTargetAudience,
  NotificationLogItem,
  NotificationOverviewStats,
  NotificationSettings,
  PlatformSettings,
  PublicAppUpdateResponse,
  ScheduledNotificationItem,
  StudentProfileData,
} from '../types';
import { QueuedPageView } from './analyticsTracker';
import { AiExtractEventResponse } from './aiEventImport';
import { claimScheduledSyncWindow } from './firestoreCache';
import { MaintenanceConfig } from './maintenanceConfig';

export interface PrivilegedCreateAdminPayload {
  name: string;
  email: string;
  role: AdminAccount['role'];
  department: string;
  initialPassword: string;
}

export interface PrivilegedUpdateAdminPayload {
  id: string;
  patch: Partial<Pick<AdminAccount, 'name' | 'email' | 'role' | 'department' | 'status'>>;
}

export interface PrivilegedResetPasswordPayload {
  id: string;
  newPassword: string;
}

export interface CreatedAdminResponse {
  uid: string;
  id: string;
  email: string;
  name: string;
  role: AdminAccount['role'];
  department: string;
  status: AdminAccount['status'];
  lastLogin: string;
}

const API_BASE = import.meta.env.VITE_SUPER_ADMIN_API_URL?.trim().replace(/\/$/, '') ?? '';

async function callBackendEndpoint<TResponse>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  idToken: string,
  body?: unknown,
  options?: { keepalive?: boolean; timeoutMs?: number; timeoutMessage?: string },
): Promise<TResponse> {
  if (!idToken) {
    throw new Error('Missing verified Firebase ID token.');
  }

  const controller = options?.timeoutMs ? new AbortController() : null;
  const timeoutHandle =
    controller && options?.timeoutMs
      ? window.setTimeout(() => controller.abort(), options.timeoutMs)
      : null;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive: options?.keepalive,
      signal: controller?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        options?.timeoutMessage ??
          'Request timed out. Please retry.',
      );
    }
    throw err;
  } finally {
    if (timeoutHandle !== null) {
      window.clearTimeout(timeoutHandle);
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      typeof errBody?.error === 'string'
        ? errBody.error
        : `Operation failed (HTTP ${res.status})`;
    throw new Error(msg);
  }

  return (await res.json().catch(() => undefined)) as TResponse;
}

export const superAdminApi = {
  createAdmin: (idToken: string, payload: PrivilegedCreateAdminPayload) =>
    callBackendEndpoint<CreatedAdminResponse>(
      '/api/super-admin/admins',
      'POST',
      idToken,
      payload,
    ),

  updateAdmin: (idToken: string, payload: PrivilegedUpdateAdminPayload) =>
    callBackendEndpoint<{ ok: true }>(
      `/api/super-admin/admins/${encodeURIComponent(payload.id)}`,
      'PATCH',
      idToken,
      payload.patch,
    ),

  resetAdminPassword: (idToken: string, payload: PrivilegedResetPasswordPayload) =>
    callBackendEndpoint<{ ok: true }>(
      `/api/super-admin/admins/${encodeURIComponent(payload.id)}/reset-password`,
      'POST',
      idToken,
      { newPassword: payload.newPassword },
    ),

  deleteAdmin: (idToken: string, adminId: string) =>
    callBackendEndpoint<{ ok: true }>(
      `/api/super-admin/admins/${encodeURIComponent(adminId)}`,
      'DELETE',
      idToken,
    ),

  updatePlatformSettings: (idToken: string, patch: Partial<PlatformSettings>) =>
    callBackendEndpoint<{
      ok: true;
      unchanged?: boolean;
      changedKeys?: string[];
      settings?: Partial<PlatformSettings>;
    }>('/api/super-admin/settings', 'PATCH', idToken, patch),

  listAuditLogs: (idToken: string, limit = 20, before?: string) => {
    const safeLimit = Math.min(20, Math.max(1, Math.round(Number(limit) || 20)));
    const qs = new URLSearchParams({ limit: String(safeLimit) });
    if (before) qs.set('before', before);
    return callBackendEndpoint<{
      logs: AdminAuditLog[];
      hasMore?: boolean;
      nextCursor?: string | null;
    }>(`/api/super-admin/audit-logs?${qs.toString()}`, 'GET', idToken);
  },

  resetAnalytics: (idToken: string, payload: { resetEventCounters: boolean }) =>
    callBackendEndpoint<{
      ok: true;
      resetEventCounters: boolean;
      resetEventsCount: number;
      resetAt: string;
    }>('/api/super-admin/analytics/reset', 'POST', idToken, payload),
};

export const adminSessionApi = {
  recordLogin: (idToken: string) =>
    callBackendEndpoint<{ ok: true; adminId: string; lastLogin: string }>(
      '/api/admin/session/login',
      'POST',
      idToken,
    ),

  recordLogout: (idToken: string) =>
    callBackendEndpoint<{ ok: true }>(
      '/api/admin/session/logout',
      'POST',
      idToken,
      undefined,
      { keepalive: true },
    ),

  recordAction: (idToken: string, event: string, targetRecord?: string) =>
    callBackendEndpoint<{ ok: true }>(
      '/api/admin/audit-logs',
      'POST',
      idToken,
      { event, targetRecord },
      { keepalive: true },
    ),

  checkFreshness: (idToken: string) =>
    callBackendEndpoint<{
      ok: true;
      latestAuditId: string | null;
      latestAuditTimestamp: string | null;
      changedScopes: string[];
    }>('/api/admin/freshness', 'GET', idToken),
};

export interface StudentOnboardingPayload {
  name: string;
  regNo: string;
  branch: string;
  year: string;
  interests: EventCategory[];
}

export interface StudentProfilePatchPayload {
  name?: string;
  regNo?: string;
  branch?: string;
  year?: string;
  interests?: EventCategory[];
  emailNotifications?: boolean;
  odAlerts?: boolean;
  savedCount?: number;
}

export const studentApi = {
  completeOnboarding: (idToken: string, payload: StudentOnboardingPayload) =>
    callBackendEndpoint<{ ok: true; profile: StudentProfileData }>(
      '/api/student/onboarding',
      'POST',
      idToken,
      payload,
    ),

  updateProfile: (idToken: string, patch: StudentProfilePatchPayload) =>
    callBackendEndpoint<{ ok: true; profile: StudentProfileData }>(
      '/api/student/profile',
      'PATCH',
      idToken,
      patch,
    ),

  deleteAccount: (idToken: string) =>
    callBackendEndpoint<{ ok: true }>('/api/student/account', 'DELETE', idToken),
};

export interface AnnouncementPayload {
  text: string;
  linkText?: string;
  linkHref?: string;
  publishNow?: boolean;
}

export interface AnnouncementPatchPayload {
  action?: 'edit' | 'publish' | 'unpublish' | 'remove';
  text?: string;
  linkText?: string;
  linkHref?: string;
  publishNow?: boolean;
}

export const adminAnnouncementsApi = {
  list: (idToken: string, fresh = false) =>
    callBackendEndpoint<{ announcements: CampusAnnouncement[] }>(
      `/api/admin/announcements${fresh ? '?fresh=1' : ''}`,
      'GET',
      idToken,
    ),

  create: (idToken: string, payload: AnnouncementPayload) =>
    callBackendEndpoint<{ announcement: CampusAnnouncement }>(
      '/api/admin/announcements',
      'POST',
      idToken,
      payload,
    ),

  update: (idToken: string, id: string, patch: AnnouncementPatchPayload) =>
    callBackendEndpoint<{ announcement: CampusAnnouncement }>(
      `/api/admin/announcements/${encodeURIComponent(id)}`,
      'PATCH',
      idToken,
      patch,
    ),

  clearPublic: (idToken: string) =>
    callBackendEndpoint<{ ok: true }>(
      '/api/admin/announcements/clear-public',
      'POST',
      idToken,
    ),

  deletePermanent: (idToken: string, id: string) =>
    callBackendEndpoint<{ ok: true; id: string }>(
      `/api/admin/announcements/${encodeURIComponent(id)}`,
      'DELETE',
      idToken,
    ),
};

export const adminStudentsApi = {
  setStudentStatus: (
    idToken: string,
    studentUid: string,
    status: StudentProfileData['status'],
  ) =>
    callBackendEndpoint<{ ok: true; status: StudentProfileData['status'] }>(
      `/api/admin/students/${encodeURIComponent(studentUid)}/status`,
      'PATCH',
      idToken,
      { status },
    ),
};

export interface PublicBootstrapResponse {
  events: Array<Record<string, unknown>>;
  clubs: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  globalConfig: Record<string, unknown> | null;
  featuredConfig: {
    featuredEventOrder: string[];
    featuredAutoplayIntervalSec: number;
  } | null;
  fetchedAt: string;
}

let cachedBootstrapEtag: string | null = null;
let cachedBootstrapPayload: PublicBootstrapResponse | null = null;
let cachedMaintenanceEtag: string | null = null;
let cachedMaintenancePayload: (MaintenanceConfig & { fetchedAt: string }) | null = null;
let maintApiSeq = 0;
let cachedAppUpdateEtag: string | null = null;
let cachedAppUpdatePayload: PublicAppUpdateResponse | null = null;
let inFlightCacheInvalidation: Promise<void> | null = null;
let lastCacheInvalidationMs = 0;

export const publicMetricsApi = {
  fetchPublicMaintenance: async (
    options?: { bypassCache?: boolean },
  ): Promise<MaintenanceConfig & { fetchedAt: string }> => {
    const seq = ++maintApiSeq;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (!options?.bypassCache && cachedMaintenanceEtag && cachedMaintenancePayload) {
      headers['If-None-Match'] = cachedMaintenanceEtag;
    }
    const res = await fetch(`${API_BASE}/api/public/maintenance`, {
      method: 'GET',
      headers,
      cache: options?.bypassCache ? 'no-store' : 'default',
    });
    if (res.status === 304 && cachedMaintenancePayload) {
      return cachedMaintenancePayload;
    }
    if (!res.ok) {
      throw new Error(`Maintenance status check failed (HTTP ${res.status})`);
    }
    const nextPayload = (await res.json()) as MaintenanceConfig & { fetchedAt: string };
    const nextEtag = res.headers.get('ETag');
    if (nextEtag && seq >= maintApiSeq) {
      cachedMaintenanceEtag = nextEtag;
      cachedMaintenancePayload = nextPayload;
    }
    return nextPayload;
  },

  submitContactMessage: async (
    payload: {
      senderName: string;
      senderEmail: string;
      category: string;
      subject: string;
      message: string;
      website?: string;
    },
    idToken?: string | null,
  ): Promise<{ ok: true; id?: string }> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const res = await fetch(`${API_BASE}/api/public/contact`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Unable to send message right now (HTTP ${res.status}).`);
    }
    return { ok: true, id: data.id };
  },

  fetchPublicBootstrap: async (forceRefresh = false): Promise<PublicBootstrapResponse> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (cachedBootstrapEtag && cachedBootstrapPayload) {
      headers['If-None-Match'] = cachedBootstrapEtag;
    }
    const res = await fetch(`${API_BASE}/api/public/bootstrap`, {
      method: 'GET',
      headers,
      cache: forceRefresh ? 'no-cache' : 'default',
    });
    if (res.status === 304 && cachedBootstrapPayload) {
      return cachedBootstrapPayload;
    }
    if (!res.ok) {
      throw new Error(`Public bootstrap request failed (HTTP ${res.status})`);
    }
    const nextPayload = (await res.json()) as PublicBootstrapResponse;
    const nextEtag = res.headers.get('ETag');
    if (nextEtag) {
      cachedBootstrapEtag = nextEtag;
      cachedBootstrapPayload = nextPayload;
    }
    return nextPayload;
  },

  fetchPublicEventsByMonth: async (
    monthPrefix: string,
  ): Promise<{ events: Array<Record<string, unknown>> }> => {
    const res = await fetch(
      `${API_BASE}/api/public/events?month=${encodeURIComponent(monthPrefix)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
    );
    if (!res.ok) {
      throw new Error(`Monthly events fetch failed (HTTP ${res.status})`);
    }
    return (await res.json()) as { events: Array<Record<string, unknown>> };
  },

  fetchPublicAppUpdate: async (forceRefresh = false): Promise<PublicAppUpdateResponse> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (cachedAppUpdateEtag && cachedAppUpdatePayload) {
      headers['If-None-Match'] = cachedAppUpdateEtag;
    }
    const res = await fetch(`${API_BASE}/api/public/app-update`, {
      method: 'GET',
      headers,
      cache: forceRefresh ? 'no-cache' : 'default',
    });
    if (res.status === 304 && cachedAppUpdatePayload) {
      return cachedAppUpdatePayload;
    }
    if (!res.ok) {
      throw new Error(`App release check failed (HTTP ${res.status})`);
    }
    const nextPayload = (await res.json()) as PublicAppUpdateResponse;
    const nextEtag = res.headers.get('ETag');
    if (nextEtag) {
      cachedAppUpdateEtag = nextEtag;
      cachedAppUpdatePayload = nextPayload;
    }
    return nextPayload;
  },

  invalidatePublicCache: async (idToken: string): Promise<void> => {
    if (!idToken) return;
    const now = Date.now();
    if (inFlightCacheInvalidation) {
      return inFlightCacheInvalidation;
    }
    if (now - lastCacheInvalidationMs < 1500) {
      return;
    }
    inFlightCacheInvalidation = fetch(`${API_BASE}/api/admin/cache/invalidate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      keepalive: true,
    })
      .then(() => {
        lastCacheInvalidationMs = Date.now();
      })
      .catch(() => undefined)
      .finally(() => {
        inFlightCacheInvalidation = null;
      });
    return inFlightCacheInvalidation;
  },

  trackEventEngagement: async (
    eventId: string,
    type: 'view' | 'click',
    idempotencyKey?: string,
  ): Promise<void> => {
    if (!eventId) return;
    await fetch(`${API_BASE}/api/public/events/${encodeURIComponent(eventId)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, idempotencyKey }),
      keepalive: true,
    }).catch(() => undefined);
  },

  collectPageViews: async (visitorId: string, pageViews: QueuedPageView[]): Promise<void> => {
    if (!visitorId || pageViews.length === 0) return;
    await fetch(`${API_BASE}/api/public/analytics/collect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId, pageViews }),
      keepalive: true,
    }).catch(() => undefined);
  },

  syncDueScheduledEvents: async (): Promise<void> => {
    if (!claimScheduledSyncWindow(30 * 60_000)) {
      return;
    }
    await fetch(`${API_BASE}/api/public/sync-scheduled`, {
      method: 'POST',
    }).catch(() => undefined);
  },
};

export const mediaApi = {
  deleteIfUnreferenced: (
    idToken: string,
    payload: { publicId: string; ignoreCollection?: string; ignoreDocId?: string },
  ) =>
    callBackendEndpoint<{ ok: true; deleted: boolean; reason?: string }>(
      '/api/media/delete',
      'POST',
      idToken,
      payload,
    ),

  fetchPrivateScreenshotBlobUrl: async (idToken: string, issueId: string): Promise<string> => {
    if (!idToken) throw new Error('Missing verified Admin Firebase ID token.');
    const res = await fetch(
      `${API_BASE}/api/admin/media/screenshot?issueId=${encodeURIComponent(issueId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg =
        typeof errBody?.error === 'string'
          ? errBody.error
          : `Failed to load private screenshot (HTTP ${res.status}).`;
      throw new Error(msg);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  dryRunPosterCleanup: (idToken: string) =>
    callBackendEndpoint<PosterCleanupReport>(
      '/api/admin/events/poster-cleanup/dry-run',
      'GET',
      idToken,
    ),

  executePosterCleanup: (idToken: string) =>
    callBackendEndpoint<PosterCleanupReport>(
      '/api/admin/events/poster-cleanup',
      'POST',
      idToken,
      { dryRun: false },
    ),
};

export interface PosterCleanupCandidate {
  id: string;
  title: string;
  isoDate: string;
  endDateTime: string;
  currentLifecycleStatus: string;
  computedLifecycleStatus: string;
  hasPosterUrl: boolean;
  hasPosterPublicId: boolean;
  posterPublicId: string | null;
  posterAction: string;
  needsArchiveUpdate: boolean;
}

export interface PosterCleanupReport {
  ok?: boolean;
  dryRun: boolean;
  evaluatedEventsCount: number;
  completedCandidatesCount: number;
  archiveUpdatesCount?: number;
  archivedCount?: number;
  postersToDeleteCount?: number;
  postersDeletedCount?: number;
  externalUrlsToClearCount?: number;
  externalUrlsClearedCount?: number;
  sharedAssetsPreservedCount: number;
  candidates: PosterCleanupCandidate[];
  failedDeletions: Array<{ id: string; title: string; publicId: string; error: string }>;
}

export interface SendNotificationPayload {
  title: string;
  body: string;
  channelId: FcmChannelId;
  targetAudience: FcmTargetAudience;
  categorySlug?: string;
  targetType?: 'event' | 'club' | 'announcement' | 'general';
  eventId?: string;
  clubId?: string;
  badgeText?: string;
  imageUrl?: string;
  critical?: boolean;
  targetBranches?: string[];
  targetYears?: string[];
  targetUids?: string[];
  scheduledAtIst?: string;
  idempotencyKey?: string;
}

export interface NotificationOverviewResponse {
  settings: NotificationSettings;
  canSend: boolean;
  scheduled: ScheduledNotificationItem[];
  history: NotificationLogItem[];
  stats: NotificationOverviewStats;
}

export const adminNotificationsApi = {
  getOverview: (idToken: string, fresh = false) =>
    callBackendEndpoint<NotificationOverviewResponse>(
      `/api/admin/notifications/overview${fresh ? '?fresh=1' : ''}`,
      'GET',
      idToken,
    ),

  send: (idToken: string, payload: SendNotificationPayload) =>
    callBackendEndpoint<{
      ok: true;
      deduplicated?: boolean;
      log?: NotificationLogItem;
      scheduled?: ScheduledNotificationItem;
    }>('/api/admin/notifications/send', 'POST', idToken, payload),

  autoTrigger: (
    idToken: string,
    payload: {
      triggerType: 'new_event' | 'od_update' | 'club_recruitment';
      eventId?: string;
      clubId?: string;
    },
  ) =>
    callBackendEndpoint<{ ok: true; skipped?: boolean; reason?: string }>(
      '/api/admin/notifications/auto-trigger',
      'POST',
      idToken,
      payload,
    ),

  updateScheduled: (idToken: string, id: string, patch: Partial<SendNotificationPayload>) =>
    callBackendEndpoint<{ ok: true; scheduled: ScheduledNotificationItem }>(
      `/api/admin/notifications/scheduled/${encodeURIComponent(id)}`,
      'PATCH',
      idToken,
      patch,
    ),

  sendScheduledNow: (idToken: string, id: string) =>
    callBackendEndpoint<{ ok: true; deduplicated?: boolean; log?: NotificationLogItem }>(
      `/api/admin/notifications/scheduled/${encodeURIComponent(id)}`,
      'PATCH',
      idToken,
      { action: 'send_now' },
    ),

  cancelScheduled: (idToken: string, id: string) =>
    callBackendEndpoint<{ ok: true; id: string }>(
      `/api/admin/notifications/scheduled/${encodeURIComponent(id)}`,
      'PATCH',
      idToken,
      { action: 'cancel' },
    ),

  deleteScheduled: (idToken: string, id: string) =>
    callBackendEndpoint<{ ok: true; id: string }>(
      `/api/admin/notifications/scheduled/${encodeURIComponent(id)}`,
      'DELETE',
      idToken,
    ),

  updateSettings: (idToken: string, patch: Partial<NotificationSettings>) =>
    callBackendEndpoint<{ ok: true; settings: NotificationSettings }>(
      '/api/super-admin/notifications/settings',
      'PATCH',
      idToken,
      patch,
    ),

  deleteHistory: (idToken: string, id: string) =>
    callBackendEndpoint<{ ok: true; id: string }>(
      `/api/super-admin/notifications/history/${encodeURIComponent(id)}`,
      'DELETE',
      idToken,
    ),

  retryHistory: (idToken: string, id: string) =>
    callBackendEndpoint<{ ok: true; log: NotificationLogItem }>(
      `/api/admin/notifications/history/${encodeURIComponent(id)}/retry`,
      'POST',
      idToken,
      {},
    ),
};

export interface AppReleasePublishPayload {
  versionName: string;
  releaseNotes: string;
  downloadUrl: string;
  mandatory: boolean;
  notifyAllUsers: boolean;
  confirmedMandatory?: boolean;
}

export interface AppReleaseUpsertPayload {
  versionName: string;
  versionCode: number;
  updateTitle: string;
  releaseNotes: string;
  downloadUrl: string;
  fileSize: string;
  sha256Checksum: string;
  updateType: AppReleaseUpdateType;
  reminderIntervalHours: number;
  notifyAllUsers: boolean;
  publishState: AppReleasePublishState;
  confirmedMandatory?: boolean;
}

export interface AppReleaseMutationResponse {
  ok: true;
  release?: AppRelease;
  releases: AppRelease[];
  latestPublished: AppRelease | null;
  notificationResult?: {
    attempted?: boolean;
    status?: string;
    skippedReason?: string;
    error?: string;
  };
}

export const appUpdatesApi = {
  list: (idToken: string, fresh = false) =>
    callBackendEndpoint<{ releases: AppRelease[]; latestPublished: AppRelease | null }>(
      `/api/super-admin/app-updates${fresh ? '?fresh=1' : ''}`,
      'GET',
      idToken,
    ),

  create: (idToken: string, payload: AppReleasePublishPayload) =>
    callBackendEndpoint<AppReleaseMutationResponse>(
      '/api/super-admin/app-updates',
      'POST',
      idToken,
      payload,
    ),

  update: (
    idToken: string,
    id: string,
    patch: Partial<AppReleaseUpsertPayload>,
  ) =>
    callBackendEndpoint<AppReleaseMutationResponse>(
      `/api/super-admin/app-updates/${encodeURIComponent(id)}`,
      'PATCH',
      idToken,
      patch,
    ),

  remove: (idToken: string, id: string) =>
    callBackendEndpoint<{
      ok: true;
      id: string;
      releases: AppRelease[];
      latestPublished: AppRelease | null;
    }>(`/api/super-admin/app-updates/${encodeURIComponent(id)}`, 'DELETE', idToken),
};

export const adminAiApi = {
  extractEvent: (
    idToken: string,
    payload: {
      text?: string;
      attachmentBase64?: string;
      attachmentMimeType?: string;
      detectedQrUrls?: string[];
    },
  ) =>
    callBackendEndpoint<AiExtractEventResponse>(
      '/api/admin/ai/extract-event',
      'POST',
      idToken,
      payload,
      {
        timeoutMs: 26_000,
        timeoutMessage: payload.attachmentBase64
          ? 'Extraction request timed out after 26s while processing your poster/PDF. Please retry or upload a smaller image.'
          : 'Extraction request timed out after 26s while reading your announcement text. Please retry.',
      },
    ),
};
