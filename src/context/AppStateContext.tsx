import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  Query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  isScheduledPublishDue,
  isValidIsoCalendarDate,
  validateEventDateRange,
} from '../lib/eventLifecycle';
import {
  clearGuestSavedEventIds,
  mergeSavedEventIds,
  readGuestSavedEventIds,
  writeGuestSavedEventIds,
} from '../lib/guestBookmarks';
import { getOrCreateVisitorSessionId, isLocalOrDevEnvironment } from '../lib/analyticsTracker';
import { extractCloudinaryPublicId } from '../lib/cloudinaryUrl';
import {
  clampAutoplaySeconds,
  DEFAULT_FEATURED_AUTOPLAY_SECONDS,
  isEligibleForFeaturedCarousel,
  normalizeFeaturedOrderIds,
  orderFeaturedEvents,
} from '../lib/featuredEvents';
import { auth, db } from '../lib/firebase';
import {
  cachedFetch,
  claimSessionEventView,
  getCacheEntry,
  invalidateCache,
  isQuotaOrUnavailableError,
  patchCacheEntry,
  recordFirestoreRead,
  recordFirestoreWrite,
  setCacheEntry,
} from '../lib/firestoreCache';
import { sanitizeClubInput } from '../lib/clubHelpers';
import {
  DEFAULT_PLATFORM_SETTINGS,
  formatFirestoreTimestamp,
  mapDocToCampusEvent,
  mapDocToCategory,
  mapDocToClub,
  mapDocToIssue,
  mapDocToMessage,
  mapDocToSubmission,
  mergePlatformSettings,
  stripUndefined,
} from '../lib/firestoreData';
import {
  isMaintenanceExemptPath,
  MaintenanceConfig,
} from '../lib/maintenanceConfig';
import {
  adminNotificationsApi,
  adminSessionApi,
  mediaApi,
  PublicBootstrapResponse,
  publicMetricsApi,
  superAdminApi,
} from '../lib/superAdminApi';
import {
  AdminAccount,
  AdminAuditLog,
  AdminCategoryConfig,
  CampusClub,
  CampusEvent,
  ContactMessage,
  EventCategory,
  EventSubmission,
  FeaturedCarouselConfig,
  PlatformAnalyticsSummary,
  OdStatus,
  PlatformSettings,
  ReportedIssue,
  StudentProfileData,
} from '../types';
import { useAdminAuth } from './AdminAuthContext';
import { withPrivilegedTokenRetry } from '../lib/authSession';
import { useStudentAuth } from './StudentAuthContext';
import { useSuperAdminAuth } from './SuperAdminAuthContext';

interface ToastState {
  id: number;
  message: string;
  tone?: 'default' | 'success' | 'error';
}

export type LazyCollectionScope =
  | 'events'
  | 'past_events'
  | 'categories'
  | 'clubs'
  | 'students'
  | 'dashboard_stats'
  | 'submissions'
  | 'issues'
  | 'messages'
  | 'admins'
  | 'logs'
  | 'analytics'
  | 'settings';

export interface DashboardStatsSummary {
  eventsActive: number;
  eventsPast: number;
  eventsPublished: number;
  eventsScheduled: number;
  eventsDraft: number;
  eventsOdAvailable: number;
  clubsTotal: number;
  studentsTotal: number;
  studentsActive: number;
  studentsSuspended: number;
  submissionsTotal: number;
  pendingSubmissions: number;
  issuesTotal: number;
  unresolvedIssues: number;
  highIssues: number;
  unreadMessages: number;
}

interface AppStateContextValue {
  events: CampusEvent[];
  pastEvents: CampusEvent[];
  eventsLoading: boolean;
  pastEventsLoading: boolean;
  eventsError: string | null;
  hasMoreEvents: boolean;
  loadingMoreEvents: boolean;
  loadMoreEvents: () => Promise<void>;
  hasMorePastEvents: boolean;
  loadingMorePastEvents: boolean;
  loadMorePastEvents: () => Promise<void>;
  loadEventById: (id: string) => Promise<CampusEvent | null>;
  loadEventsForMonth: (year: number, monthIndex: number) => Promise<void>;
  loadClubById: (id: string) => Promise<CampusClub | null>;
  applyStudentStatusLocal: (uid: string, status: StudentProfileData['status']) => void;
  applyAdminCreatedLocal: (created: AdminAccount) => void;
  applyAdminPatchedLocal: (uid: string, patch: Partial<AdminAccount>) => void;
  applyAdminDeletedLocal: (uid: string) => void;
  applyPublicBannerLocal: (patch: Partial<PlatformSettings>) => void;
  applyAnalyticsResetLocal: (resetEventCounters: boolean, resetAt?: string) => void;
  applyAuditLogsLocal: (
    items: AdminAuditLog[],
    hasMore: boolean,
    append?: boolean,
    nextCursor?: string | null,
  ) => void;
  clubs: CampusClub[];
  clubsLoading: boolean;
  clubsError: string | null;
  hasMoreClubs: boolean;
  loadingMoreClubs: boolean;
  loadMoreClubs: () => Promise<void>;
  publicClubs: CampusClub[];
  publicClubsLoading: boolean;
  publicClubsError: string | null;
  ensurePublicClubsLoaded: (forceRefresh?: boolean) => Promise<void>;
  categories: AdminCategoryConfig[];
  savedEventIds: string[];
  studentsDirectory: StudentProfileData[];
  studentsLoading: boolean;
  hasMoreStudents: boolean;
  loadingMoreStudents: boolean;
  loadMoreStudents: () => Promise<void>;
  submissions: EventSubmission[];
  submissionsLoading: boolean;
  hasMoreSubmissions: boolean;
  loadingMoreSubmissions: boolean;
  loadMoreSubmissions: () => Promise<void>;
  issues: ReportedIssue[];
  issuesLoading: boolean;
  hasMoreIssues: boolean;
  loadingMoreIssues: boolean;
  loadMoreIssues: () => Promise<void>;
  messages: ContactMessage[];
  messagesLoading: boolean;
  hasMoreMessages: boolean;
  loadingMoreMessages: boolean;
  loadMoreMessages: () => Promise<void>;
  admins: AdminAccount[];
  adminsLoading: boolean;
  hasMoreAdmins: boolean;
  loadingMoreAdmins: boolean;
  loadMoreAdmins: () => Promise<void>;
  auditLogs: AdminAuditLog[];
  auditLogsLoading: boolean;
  hasMoreAuditLogs: boolean;
  loadingMoreAuditLogs: boolean;
  loadMoreAuditLogs: () => Promise<void>;
  platformSettings: PlatformSettings;
  maintenanceResolved: boolean;
  maintenanceChecking: boolean;
  refreshMaintenanceConfig: (options?: {
    bypassCache?: boolean;
  }) => Promise<MaintenanceConfig | null>;
  platformAnalytics: PlatformAnalyticsSummary;
  dashboardStats: DashboardStatsSummary;
  isScopeLoaded: (scope: LazyCollectionScope) => boolean;
  featuredConfig: FeaturedCarouselConfig;
  orderedFeaturedEvents: CampusEvent[];
  toast: ToastState | null;
  showToast: (message: string, tone?: 'default' | 'success' | 'error') => void;
  toggleBookmark: (eventId: string) => Promise<void>;
  trackEventView: (eventId: string) => void;
  trackRegistrationClick: (eventId: string) => void;
  addEvent: (event: Omit<CampusEvent, 'id' | 'views' | 'clicks'>) => Promise<CampusEvent>;
  updateEvent: (id: string, patch: Partial<CampusEvent>) => Promise<void>;
  cancelEvent: (id: string) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  toggleEventFeatured: (id: string, featured: boolean) => Promise<void>;
  reorderFeaturedEvents: (orderedIds: string[]) => Promise<void>;
  updateFeaturedAutoplayInterval: (seconds: number) => Promise<void>;
  updateEventOdStatus: (id: string, odStatus: OdStatus) => Promise<void>;
  submitPublicEvent: (
    sub: Omit<EventSubmission, 'id' | 'status' | 'submittedAt'>,
  ) => Promise<void>;
  reviewSubmission: (id: string, decision: 'Approved' | 'Rejected') => Promise<void>;
  reportIssue: (
    issue: Omit<ReportedIssue, 'id' | 'status' | 'reportedAt' | 'priority'>,
  ) => Promise<void>;
  updateIssueStatus: (id: string, status: ReportedIssue['status']) => Promise<void>;
  sendContactMessage: (
    msg: Omit<ContactMessage, 'id' | 'status' | 'receivedAt'>,
  ) => Promise<void>;
  updateMessageStatus: (id: string, status: ContactMessage['status']) => Promise<void>;
  toggleCategory: (id: string) => Promise<void>;
  addCategory: (name: string, description: string) => Promise<void>;
  addClub: (club: Omit<CampusClub, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CampusClub>;
  updateClub: (id: string, patch: Partial<CampusClub>) => Promise<void>;
  deleteClub: (id: string) => Promise<void>;
  updatePlatformSettings: (
    patch: Partial<PlatformSettings>,
    options?: { syncRemote?: boolean },
  ) => Promise<void>;
  ensureCollectionLoaded: (scope: LazyCollectionScope) => Promise<void>;
  refreshData: (
    scope?: 'all' | 'events' | 'clubs' | 'admins' | 'students' | 'logs' | 'public' | 'analytics',
  ) => Promise<void>;
}

const PUBLIC_BOOTSTRAP_CACHE_KEY = 'public:bootstrap:v2';
const PUBLIC_CLUBS_CACHE_KEY = 'clubs:public:v2';

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

const PUBLIC_CONFIG_KEYS = new Set<keyof PlatformSettings>([
  'bannerEnabled',
  'bannerText',
  'bannerLinkText',
  'bannerLinkHref',
  'maintenanceMode',
  'maintenanceBannerMessage',
  'maintenanceHeading',
  'maintenanceDescription',
  'studentSubmissionsOpen',
  'privacySummary',
  'termsSummary',
  'cookieSummary',
  'aboutSummary',
]);

const PUBLIC_EVENTS_TTL_MS = 5 * 60_000;
const PUBLIC_CONFIG_TTL_MS = 5 * 60_000;
const CATEGORIES_TTL_MS = 15 * 60_000;
const PRIVILEGED_COLLECTION_TTL_MS = 5 * 60_000;
const DASHBOARD_STATS_TTL_MS = 15 * 60_000;
const FRESHNESS_CHECK_COOLDOWN_MS = 90_000;

const EVENTS_ADMIN_PAGE_SIZE = 25;
const PAST_EVENTS_ADMIN_PAGE_SIZE = 25;
const EVENTS_PUBLIC_PAGE_SIZE = 100;
const CLUBS_ADMIN_PAGE_SIZE = 25;
const CLUBS_PUBLIC_PAGE_SIZE = 200;
const STUDENTS_PAGE_SIZE = 25;
const SUBMISSIONS_PAGE_SIZE = 25;
const ISSUES_PAGE_SIZE = 25;
const MESSAGES_PAGE_SIZE = 25;
const ADMINS_PAGE_SIZE = 25;
const AUDIT_LOGS_PAGE_SIZE = 20;

interface PaginatedCachePayload<T> {
  items: T[];
  hasMore: boolean;
  nextCursor?: string | null;
}

function mergePaginatedUnique<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  sortFn?: (items: T[]) => T[],
): T[] {
  const byId = new Map<string, T>();
  for (const item of existing) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);
  const merged = Array.from(byId.values());
  return sortFn ? sortFn(merged) : merged;
}

async function loadNextCollectionPage<T extends { id: string }>({
  hasMore,
  isLoadingMore,
  cursorRef,
  setLoadingMore,
  setHasMore,
  setItems,
  pageSize,
  buildQuery,
  mapDoc,
  reloadFirstPage,
  cacheKey,
  persistSession = false,
  sortItems,
}: {
  hasMore: boolean;
  isLoadingMore: boolean;
  cursorRef: React.MutableRefObject<QueryDocumentSnapshot | null>;
  setLoadingMore: (v: boolean) => void;
  setHasMore: (v: boolean) => void;
  setItems: React.Dispatch<React.SetStateAction<T[]>>;
  pageSize: number;
  buildQuery: (cursor: QueryDocumentSnapshot) => Query;
  mapDoc: (snap: QueryDocumentSnapshot) => T;
  reloadFirstPage: () => Promise<QueryDocumentSnapshot | null>;
  cacheKey: string;
  persistSession?: boolean;
  sortItems?: (items: T[]) => T[];
}): Promise<void> {
  if (!hasMore || isLoadingMore) return;
  setLoadingMore(true);
  try {
    let cursor = cursorRef.current;
    if (!cursor) {
      cursor = await reloadFirstPage();
    }
    if (!cursor) {
      setHasMore(false);
      return;
    }
    recordFirestoreRead(cacheKey, Math.max(1, pageSize));
    const snap = await getDocs(buildQuery(cursor));
    const fetched = snap.docs.map(mapDoc);
    const nextCursor = snap.docs[snap.docs.length - 1] ?? null;
    if (nextCursor) {
      cursorRef.current = nextCursor;
    }
    const nextHasMore = snap.docs.length === pageSize;
    setHasMore(nextHasMore);
    setItems((prev) => {
      const merged = mergePaginatedUnique(prev, fetched, sortItems);
      setCacheEntry<PaginatedCachePayload<T>>(
        cacheKey,
        { items: merged, hasMore: nextHasMore },
        persistSession,
      );
      return merged;
    });
  } finally {
    setLoadingMore(false);
  }
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin, loading: superAuthLoading } = useSuperAdminAuth();
  const { isAdmin, loading: adminAuthLoading } = useAdminAuth();
  const {
    user: studentUser,
    isStudent,
    emailVerified,
    studentProfile,
    updateLocalSavedEventIds,
  } = useStudentAuth();
  const hasPrivilegedSession = isSuperAdmin || isAdmin;
  const authSettled = !superAuthLoading && !adminAuthLoading;
  const promotedScheduledIdsRef = useRef<Set<string>>(new Set());
  const loadedScopesRef = useRef<Set<LazyCollectionScope>>(new Set());
  const trackedClickTimersRef = useRef<Map<string, number>>(new Map());
  const lastFreshnessCheckMsRef = useRef<number>(0);

  const [rawEvents, setRawEvents] = useState<CampusEvent[]>([]);
  const rawEventsCountRef = useRef<number>(0);
  rawEventsCountRef.current = rawEvents.length;
  const [eventsLoading, setEventsLoading] = useState<boolean>(false);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [hasMoreEvents, setHasMoreEvents] = useState<boolean>(false);
  const [loadingMoreEvents, setLoadingMoreEvents] = useState<boolean>(false);
  const eventsCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [rawPastEvents, setRawPastEvents] = useState<CampusEvent[]>([]);
  const rawPastEventsCountRef = useRef<number>(0);
  rawPastEventsCountRef.current = rawPastEvents.length;
  const [pastEventsLoading, setPastEventsLoading] = useState<boolean>(false);
  const [hasMorePastEvents, setHasMorePastEvents] = useState<boolean>(false);
  const [loadingMorePastEvents, setLoadingMorePastEvents] = useState<boolean>(false);
  const pastEventsCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [clubs, setClubs] = useState<CampusClub[]>([]);
  const clubsCountRef = useRef<number>(0);
  clubsCountRef.current = clubs.length;
  const [clubsLoading, setClubsLoading] = useState<boolean>(true);
  const [clubsError, setClubsError] = useState<string | null>(null);
  const [hasMoreClubs, setHasMoreClubs] = useState<boolean>(false);
  const [loadingMoreClubs, setLoadingMoreClubs] = useState<boolean>(false);
  const clubsCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [publicClubs, setPublicClubs] = useState<CampusClub[]>([]);
  const publicClubsCountRef = useRef<number>(0);
  publicClubsCountRef.current = publicClubs.length;
  const [publicClubsLoading, setPublicClubsLoading] = useState<boolean>(false);
  const [publicClubsError, setPublicClubsError] = useState<string | null>(null);
  const publicClubsLoadedRef = useRef<boolean>(false);
  const publicClubsInFlightRef = useRef<Promise<void> | null>(null);
  const publicBootstrapInFlightRef = useRef<Promise<void> | null>(null);

  const [categories, setCategories] = useState<AdminCategoryConfig[]>([]);
  const [visitorSavedIds, setVisitorSavedIds] = useState<string[]>(() =>
    readGuestSavedEventIds(),
  );
  const migratedGuestUidRef = useRef<string | null>(null);

  const [studentsDirectory, setStudentsDirectory] = useState<StudentProfileData[]>([]);
  const [studentsLoading, setStudentsLoading] = useState<boolean>(false);
  const [hasMoreStudents, setHasMoreStudents] = useState<boolean>(false);
  const [loadingMoreStudents, setLoadingMoreStudents] = useState<boolean>(false);
  const studentsCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [submissions, setSubmissions] = useState<EventSubmission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState<boolean>(false);
  const [hasMoreSubmissions, setHasMoreSubmissions] = useState<boolean>(false);
  const [loadingMoreSubmissions, setLoadingMoreSubmissions] = useState<boolean>(false);
  const submissionsCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [issues, setIssues] = useState<ReportedIssue[]>([]);
  const [issuesLoading, setIssuesLoading] = useState<boolean>(false);
  const [hasMoreIssues, setHasMoreIssues] = useState<boolean>(false);
  const [loadingMoreIssues, setLoadingMoreIssues] = useState<boolean>(false);
  const issuesCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [hasMoreMessages, setHasMoreMessages] = useState<boolean>(false);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState<boolean>(false);
  const messagesCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [adminsLoading, setAdminsLoading] = useState<boolean>(false);
  const [hasMoreAdmins, setHasMoreAdmins] = useState<boolean>(false);
  const [loadingMoreAdmins, setLoadingMoreAdmins] = useState<boolean>(false);
  const adminsCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState<boolean>(false);
  const [hasMoreAuditLogs, setHasMoreAuditLogs] = useState<boolean>(false);
  const [loadingMoreAuditLogs, setLoadingMoreAuditLogs] = useState<boolean>(false);
  const auditLogsNextCursorRef = useRef<string | null>(null);

  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(() => {
    try {
      const cachedBootstrap = getCacheEntry<PublicBootstrapResponse>(PUBLIC_BOOTSTRAP_CACHE_KEY)?.data;
      if (cachedBootstrap?.globalConfig && typeof cachedBootstrap.globalConfig === 'object') {
        return mergePlatformSettings(
          DEFAULT_PLATFORM_SETTINGS,
          cachedBootstrap.globalConfig as Record<string, unknown>,
        );
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PLATFORM_SETTINGS;
  });
  const [maintenanceResolved, setMaintenanceResolved] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (isMaintenanceExemptPath(window.location.pathname)) return true;
    // Always verify live maintenance status briefly when no fresh cache entry exists
    try {
      const cached = getCacheEntry<MaintenanceConfig>('public:maintenance:v1');
      if (cached) return true;
    } catch {
      // ignore
    }
    return false;
  });
  const [maintenanceChecking, setMaintenanceChecking] = useState<boolean>(false);
  const [platformAnalytics, setPlatformAnalytics] = useState<PlatformAnalyticsSummary>({
    totalPageViews: 0,
    uniqueVisitors: 0,
  });
  const [dashboardStats, setDashboardStats] = useState<DashboardStatsSummary>({
    eventsActive: 0,
    eventsPast: 0,
    eventsPublished: 0,
    eventsScheduled: 0,
    eventsDraft: 0,
    eventsOdAvailable: 0,
    clubsTotal: 0,
    studentsTotal: 0,
    studentsActive: 0,
    studentsSuspended: 0,
    submissionsTotal: 0,
    pendingSubmissions: 0,
    issuesTotal: 0,
    unresolvedIssues: 0,
    highIssues: 0,
    unreadMessages: 0,
  });
  const [featuredConfig, setFeaturedConfig] = useState<FeaturedCarouselConfig>({
    featuredEventOrder: [],
    featuredAutoplayIntervalSec: DEFAULT_FEATURED_AUTOPLAY_SECONDS,
  });
  const [toast, setToast] = useState<ToastState | null>(null);

  // Clean up deprecated mock localStorage keys once.
  useEffect(() => {
    try {
      localStorage.removeItem('vitap_admin_demo_session');
      localStorage.removeItem('vitap_student_logged_in');
      localStorage.removeItem('vitap_student_profile');
      localStorage.removeItem('vitap_saved_events');
      localStorage.removeItem('vitap_registered_events');
    } catch {
      // ignore storage errors
    }
  }, []);

  const showToast = useCallback(
    (message: string, tone: 'default' | 'success' | 'error' = 'default') => {
      const id = Date.now();
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 3200);
    },
    [],
  );

  const triggerAutoPush = useCallback(
    (payload: {
      triggerType: 'new_event' | 'od_update' | 'club_recruitment';
      eventId?: string;
      clubId?: string;
    }) => {
      const current = auth.currentUser;
      if (!current || !hasPrivilegedSession) return;
      void withPrivilegedTokenRetry(current, async () => {
        const idToken = await current.getIdToken(false);
        return adminNotificationsApi.autoTrigger(idToken, payload);
      }).catch(() => undefined);
    },
    [hasPrivilegedSession],
  );

  const logAdminAction = useCallback(
    async (eventText: string, targetRecord?: string) => {
      const current = auth.currentUser;
      if (!current || !hasPrivilegedSession) return;
      try {
        const idToken = await current.getIdToken(false);
        await adminSessionApi.recordAction(idToken, eventText.slice(0, 500), targetRecord);
        invalidateCache('super_admin:logs');
        if (
          /Event|Club|Category|Featured|Setting|Announcement|Submission|Auto-published|Legal|Maintenance/i.test(
            eventText,
          )
        ) {
          invalidateCache('public:bootstrap');
          void publicMetricsApi.invalidatePublicCache(idToken);
        }
      } catch {
        // ignore non-critical audit write error
      }
    },
    [hasPrivilegedSession],
  );

  const loadEvents = useCallback(
    async (forceRefresh = false): Promise<QueryDocumentSnapshot | null> => {
      const cacheKey = hasPrivilegedSession ? 'events:admin' : 'events:public';
      const ttl = hasPrivilegedSession ? PRIVILEGED_COLLECTION_TTL_MS : PUBLIC_EVENTS_TTL_MS;
      const pageSize = hasPrivilegedSession ? EVENTS_ADMIN_PAGE_SIZE : EVENTS_PUBLIC_PAGE_SIZE;

      if (rawEventsCountRef.current === 0) {
        setEventsLoading(true);
      }
      setEventsError(null);

      try {
        const page = await cachedFetch<PaginatedCachePayload<CampusEvent>>(
          cacheKey,
          ttl,
          async () => {
            const eventsRef = collection(db, 'events');
            const runQuery = () => {
              const q = hasPrivilegedSession
                ? query(eventsRef, where('lifecycleStatus', '!=', 'Completed'), limit(pageSize))
                : query(eventsRef, where('publishState', '==', 'Published'), limit(pageSize));
              return getDocs(q);
            };

            let snapshot;
            if (hasPrivilegedSession) {
              await auth.currentUser?.getIdToken(false).catch(() => undefined);
              try {
                snapshot = await runQuery();
              } catch (err) {
                const code =
                  typeof err === 'object' && err !== null && 'code' in err
                    ? String((err as { code?: unknown }).code)
                    : '';
                if (code === 'permission-denied' && auth.currentUser) {
                  await auth.currentUser.getIdToken(true).catch(() => undefined);
                  await new Promise((r) => window.setTimeout(r, 250));
                  snapshot = await runQuery();
                } else {
                  throw err;
                }
              }
            } else {
              snapshot = await runQuery();
            }

            eventsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
            const list = snapshot.docs.map((docSnap) =>
              mapDocToCampusEvent(docSnap.id, docSnap.data() as Record<string, unknown>),
            );
            list.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
            return { items: list, hasMore: snapshot.docs.length === pageSize };
          },
          {
            forceRefresh,
            persistSession: true,
            estimatedDocCount: pageSize,
          },
        );

        const mapped = Array.isArray(page) ? page : page.items;
        const pageHasMore = Array.isArray(page) ? false : page.hasMore;
        setRawEvents(mapped);
        setHasMoreEvents(pageHasMore);
        setEventsLoading(false);
        setEventsError(null);
        loadedScopesRef.current.add('events');

        if (hasPrivilegedSession) {
          for (const ev of mapped) {
            if (
              !promotedScheduledIdsRef.current.has(ev.id) &&
              isScheduledPublishDue(ev.publishState, ev.scheduledPublishTime)
            ) {
              promotedScheduledIdsRef.current.add(ev.id);
              recordFirestoreWrite(1);
              void updateDoc(doc(db, 'events', ev.id), {
                publishState: 'Published',
                updatedAt: serverTimestamp(),
              }).then(() => {
                invalidateCache('events:');
                return logAdminAction(
                  `Auto-published scheduled event: ${ev.title}`,
                  `${ev.title} (${ev.id})`,
                );
              });
            }
          }
        }
        return eventsCursorRef.current;
      } catch (err) {
        if (isQuotaOrUnavailableError(err) && rawEventsCountRef.current > 0) {
          setEventsLoading(false);
          return eventsCursorRef.current;
        }
        setEventsError(
          err instanceof Error ? err.message : 'Unable to load events right now. Please try again.',
        );
        setEventsLoading(false);
        return null;
      }
    },
    [hasPrivilegedSession, logAdminAction],
  );

  const loadPastEventsCollection = useCallback(
    async (forceRefresh = false): Promise<QueryDocumentSnapshot | null> => {
      if (!hasPrivilegedSession) return null;
      if (rawPastEventsCountRef.current === 0 || forceRefresh) {
        setPastEventsLoading(true);
      }
      try {
        const page = await cachedFetch<PaginatedCachePayload<CampusEvent>>(
          'events:past:admin',
          PRIVILEGED_COLLECTION_TTL_MS,
          async () => {
            const snapshot = await withPrivilegedTokenRetry(auth.currentUser, () =>
              getDocs(
                query(
                  collection(db, 'events'),
                  where('lifecycleStatus', '==', 'Completed'),
                  limit(PAST_EVENTS_ADMIN_PAGE_SIZE),
                ),
              ),
            );
            pastEventsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
            const items = snapshot.docs
              .map((docSnap) =>
                mapDocToCampusEvent(docSnap.id, docSnap.data() as Record<string, unknown>),
              )
              .sort((a, b) => b.isoDate.localeCompare(a.isoDate));
            return { items, hasMore: snapshot.docs.length === PAST_EVENTS_ADMIN_PAGE_SIZE };
          },
          {
            forceRefresh,
            persistSession: true,
            estimatedDocCount: PAST_EVENTS_ADMIN_PAGE_SIZE,
          },
        );
        const mapped = Array.isArray(page) ? page : page.items;
        const pageHasMore = Array.isArray(page) ? false : page.hasMore;
        setRawPastEvents(mapped);
        setHasMorePastEvents(pageHasMore);
        loadedScopesRef.current.add('past_events');
        return pastEventsCursorRef.current;
      } catch (err) {
        if (isQuotaOrUnavailableError(err) && rawPastEventsCountRef.current > 0) {
          return pastEventsCursorRef.current;
        }
        return null;
      } finally {
        setPastEventsLoading(false);
      }
    },
    [hasPrivilegedSession],
  );

  // Run rate-limited scheduled-event sync at most once per 30 minutes per browser session
  // on public event/club discovery routes, skipping automated browsers, utility pages, and local dev.
  useEffect(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver;
    const isDiscoveryRoute =
      pathname === '/' ||
      pathname === '/calendar' ||
      pathname === '/saved-events' ||
      pathname.startsWith('/events') ||
      pathname.startsWith('/clubs');
    if (!isDiscoveryRoute || isAutomated || isLocalOrDevEnvironment(hostname, import.meta.env.DEV)) {
      return;
    }
    void publicMetricsApi.syncDueScheduledEvents();
  }, []);

  const loadClubs = useCallback(
    async (forceRefresh = false): Promise<QueryDocumentSnapshot | null> => {
      const cacheKey = hasPrivilegedSession ? 'clubs:admin' : PUBLIC_CLUBS_CACHE_KEY;
      const ttl = hasPrivilegedSession ? PRIVILEGED_COLLECTION_TTL_MS : PUBLIC_EVENTS_TTL_MS;
      const pageSize = hasPrivilegedSession ? CLUBS_ADMIN_PAGE_SIZE : CLUBS_PUBLIC_PAGE_SIZE;

      if (clubsCountRef.current === 0) {
        setClubsLoading(true);
      }
      setClubsError(null);

      try {
        const page = await cachedFetch<PaginatedCachePayload<CampusClub>>(
          cacheKey,
          ttl,
          async () => {
            const clubsRef = collection(db, 'clubs');
            const runQuery = () => {
              const q = hasPrivilegedSession
                ? query(clubsRef, limit(pageSize))
                : query(clubsRef, where('publishState', '==', 'Published'), limit(pageSize));
              return getDocs(q);
            };

            let snapshot;
            if (hasPrivilegedSession) {
              await auth.currentUser?.getIdToken(false).catch(() => undefined);
              try {
                snapshot = await runQuery();
              } catch (err) {
                const code =
                  typeof err === 'object' && err !== null && 'code' in err
                    ? String((err as { code?: unknown }).code)
                    : '';
                if (code === 'permission-denied' && auth.currentUser) {
                  await auth.currentUser.getIdToken(true).catch(() => undefined);
                  await new Promise((r) => window.setTimeout(r, 250));
                  snapshot = await runQuery();
                } else {
                  throw err;
                }
              }
            } else {
              snapshot = await runQuery();
            }

            clubsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
            const list = snapshot.docs.map((docSnap) =>
              mapDocToClub(docSnap.id, docSnap.data() as Record<string, unknown>),
            );
            list.sort((a, b) => a.name.localeCompare(b.name));
            return { items: list, hasMore: snapshot.docs.length === pageSize };
          },
          {
            forceRefresh,
            persistSession: true,
            estimatedDocCount: pageSize,
          },
        );

        const mapped = Array.isArray(page) ? page : page.items;
        const pageHasMore = Array.isArray(page) ? false : page.hasMore;
        setClubs(mapped);
        setHasMoreClubs(pageHasMore);
        setClubsLoading(false);
        setClubsError(null);
        loadedScopesRef.current.add('clubs');
        if (!hasPrivilegedSession) {
          setPublicClubs(mapped.filter((c) => c.publishState === 'Published'));
          setPublicClubsLoading(false);
          setPublicClubsError(null);
          publicClubsLoadedRef.current = true;
        }
        return clubsCursorRef.current;
      } catch (err) {
        if (isQuotaOrUnavailableError(err) && clubsCountRef.current > 0) {
          setClubsLoading(false);
          return clubsCursorRef.current;
        }
        setClubsError(
          err instanceof Error ? err.message : 'Unable to load clubs right now. Please try again.',
        );
        setClubsLoading(false);
        return null;
      }
    },
    [hasPrivilegedSession],
  );

  // Periodic local-only IST lifecycle badge recomputation every 60s (0 Firestore reads, skips state update when unchanged).
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRawEvents((prev) => {
        let changed = false;
        const nextList = prev.map((ev) => {
          const updated = mapDocToCampusEvent(ev.id, ev as unknown as Record<string, unknown>);
          if (
            hasPrivilegedSession &&
            !promotedScheduledIdsRef.current.has(updated.id) &&
            isScheduledPublishDue(updated.publishState, updated.scheduledPublishTime)
          ) {
            promotedScheduledIdsRef.current.add(updated.id);
            recordFirestoreWrite(1);
            void updateDoc(doc(db, 'events', updated.id), {
              publishState: 'Published',
              updatedAt: serverTimestamp(),
            }).then(() => {
              invalidateCache('events:');
              invalidateCache('public:bootstrap');
            });
          }
          if (
            updated.lifecycleStatus !== ev.lifecycleStatus ||
            updated.dateLabel !== ev.dateLabel ||
            updated.publishState !== ev.publishState
          ) {
            changed = true;
            return updated;
          }
          return ev;
        });
        return changed ? nextList : prev;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [hasPrivilegedSession]);

  const loadCategoriesCollection = useCallback(async (forceRefresh = false) => {
    const list = await cachedFetch(
      'categories:list',
      CATEGORIES_TTL_MS,
      async () => {
        const snapshot = await getDocs(query(collection(db, 'categories'), limit(50)));
        return snapshot.docs
          .map((d) => mapDocToCategory(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => a.name.localeCompare(b.name));
      },
      { forceRefresh, persistSession: true, estimatedDocCount: 15 },
    );
    setCategories(list);
    loadedScopesRef.current.add('categories');
  }, []);

  const loadPublicConfigAndCategories = useCallback(
    async (forceRefresh = false, includeCategories = true, includeMaintenance = true) => {
      const tasks: Array<Promise<unknown>> = [
        cachedFetch(
          'public_config:global',
          PUBLIC_CONFIG_TTL_MS,
          async () => {
            const snap = await getDoc(doc(db, 'public_config', 'global'));
            return snap.exists() ? (snap.data() as Partial<PlatformSettings>) : null;
          },
          { forceRefresh, persistSession: true, estimatedDocCount: 1 },
        ).then((data) => {
          if (data) {
            if (includeMaintenance) {
              setPlatformSettings((prev) => mergePlatformSettings(prev, data));
            } else {
              const nonMaint = { ...(data as Record<string, unknown>) };
              delete nonMaint.maintenanceMode;
              delete nonMaint.maintenanceBannerMessage;
              delete nonMaint.maintenanceHeading;
              delete nonMaint.maintenanceDescription;
              delete nonMaint.maintenanceExpectedBackAt;
              setPlatformSettings((prev) => mergePlatformSettings(prev, nonMaint));
            }
          }
          setMaintenanceResolved(true);
        }),

        cachedFetch(
          'public_config:featured',
          PUBLIC_CONFIG_TTL_MS,
          async () => {
            const snap = await getDoc(doc(db, 'public_config', 'featured'));
            if (!snap.exists()) return null;
            const data = snap.data() as Record<string, unknown>;
            return {
              featuredEventOrder: Array.isArray(data.featuredEventOrder)
                ? data.featuredEventOrder.filter((item): item is string => typeof item === 'string')
                : [],
              featuredAutoplayIntervalSec: clampAutoplaySeconds(data.featuredAutoplayIntervalSec),
            };
          },
          { forceRefresh, persistSession: true, estimatedDocCount: 1 },
        ).then((cfg) => {
          if (cfg) setFeaturedConfig(cfg);
        }),
      ];

      if (includeCategories) {
        tasks.push(loadCategoriesCollection(forceRefresh));
      }

      await Promise.allSettled(tasks);
    },
    [loadCategoriesCollection],
  );

  const loadPublicBootstrap = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh && publicBootstrapInFlightRef.current) {
        return publicBootstrapInFlightRef.current;
      }

      const task = (async () => {
        if (rawEventsCountRef.current === 0) setEventsLoading(true);
        if (clubsCountRef.current === 0) setClubsLoading(true);
        if (publicClubsCountRef.current === 0) setPublicClubsLoading(true);
        setEventsError(null);
        setClubsError(null);
        setPublicClubsError(null);

        try {
          const payload = await cachedFetch<PublicBootstrapResponse>(
            PUBLIC_BOOTSTRAP_CACHE_KEY,
            PUBLIC_EVENTS_TTL_MS,
            () => publicMetricsApi.fetchPublicBootstrap(forceRefresh),
            { forceRefresh, persistSession: true },
          );

          const mappedEvents = (Array.isArray(payload.events) ? payload.events : [])
            .map((item) => mapDocToCampusEvent(String(item.id ?? ''), item))
            .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
          const mappedClubs = (Array.isArray(payload.clubs) ? payload.clubs : [])
            .map((item) => mapDocToClub(String(item.id ?? ''), item))
            .sort((a, b) => a.name.localeCompare(b.name));
          const mappedCategories = (Array.isArray(payload.categories) ? payload.categories : [])
            .map((item) => mapDocToCategory(String(item.id ?? ''), item))
            .sort((a, b) => a.name.localeCompare(b.name));

          rawEventsCountRef.current = mappedEvents.length;
          setRawEvents(mappedEvents);
          setHasMoreEvents(false);
          setEventsLoading(false);
          setEventsError(null);

          clubsCountRef.current = mappedClubs.length;
          setClubs(mappedClubs);
          setHasMoreClubs(false);
          setClubsLoading(false);
          setClubsError(null);

          const publishedClubs = mappedClubs.filter((c) => c.publishState === 'Published');
          publicClubsCountRef.current = publishedClubs.length;
          setPublicClubs(publishedClubs);
          setPublicClubsLoading(false);
          setPublicClubsError(null);
          publicClubsLoadedRef.current = true;

          setCategories(mappedCategories);

          if (payload.globalConfig && typeof payload.globalConfig === 'object') {
            // /api/public/maintenance is the sole authoritative source for public maintenance state.
            // Strip maintenance fields from 300s-cached bootstrap payloads so stale bootstrap responses
            // can never overwrite fresher maintenance transitions.
            const nonMaintenanceConfig = { ...(payload.globalConfig as Record<string, unknown>) };
            delete nonMaintenanceConfig.maintenanceMode;
            delete nonMaintenanceConfig.maintenanceBannerMessage;
            delete nonMaintenanceConfig.maintenanceHeading;
            delete nonMaintenanceConfig.maintenanceDescription;
            delete nonMaintenanceConfig.maintenanceExpectedBackAt;
            setPlatformSettings((prev) =>
              mergePlatformSettings(prev, nonMaintenanceConfig),
            );
          }
          setMaintenanceResolved(true);
          if (payload.featuredConfig && typeof payload.featuredConfig === 'object') {
            setFeaturedConfig({
              featuredEventOrder: Array.isArray(payload.featuredConfig.featuredEventOrder)
                ? payload.featuredConfig.featuredEventOrder.filter(
                    (item): item is string => typeof item === 'string',
                  )
                : [],
              featuredAutoplayIntervalSec: clampAutoplaySeconds(
                payload.featuredConfig.featuredAutoplayIntervalSec,
              ),
            });
          }
        } catch {
          // Fallback to direct Firestore reads only if CDN/server bootstrap endpoint is unavailable.
          await Promise.allSettled([
            loadEvents(forceRefresh),
            loadClubs(forceRefresh),
            loadPublicConfigAndCategories(forceRefresh, true, false),
          ]);
        } finally {
          publicBootstrapInFlightRef.current = null;
        }
      })();

      publicBootstrapInFlightRef.current = task;
      return task;
    },
    [loadClubs, loadEvents, loadPublicConfigAndCategories],
  );

  const ensurePublicClubsLoaded = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh && publicClubsLoadedRef.current && publicClubsCountRef.current > 0) {
      return;
    }
    if (!forceRefresh && publicClubsInFlightRef.current) {
      return publicClubsInFlightRef.current;
    }

    const task = (async () => {
      if (publicClubsCountRef.current === 0) {
        setPublicClubsLoading(true);
      }
      setPublicClubsError(null);

      try {
        const payload = await cachedFetch<PublicBootstrapResponse>(
          PUBLIC_BOOTSTRAP_CACHE_KEY,
          PUBLIC_EVENTS_TTL_MS,
          () => publicMetricsApi.fetchPublicBootstrap(forceRefresh),
          { forceRefresh, persistSession: true },
        );
        const mappedPublished = (Array.isArray(payload.clubs) ? payload.clubs : [])
          .map((item) => mapDocToClub(String(item.id ?? ''), item))
          .filter((clubItem) => clubItem.publishState === 'Published')
          .sort((a, b) => a.name.localeCompare(b.name));
        setPublicClubs(mappedPublished);
        setPublicClubsLoading(false);
        setPublicClubsError(null);
        publicClubsLoadedRef.current = true;
      } catch (bootstrapErr) {
        try {
          const fallbackPage = await cachedFetch<PaginatedCachePayload<CampusClub>>(
            PUBLIC_CLUBS_CACHE_KEY,
            PUBLIC_EVENTS_TTL_MS,
            async () => {
              const clubsRef = collection(db, 'clubs');
              const snapshot = await getDocs(
                query(
                  clubsRef,
                  where('publishState', '==', 'Published'),
                  limit(CLUBS_PUBLIC_PAGE_SIZE),
                ),
              );
              const list = snapshot.docs
                .map((docSnap) =>
                  mapDocToClub(docSnap.id, docSnap.data() as Record<string, unknown>),
                )
                .sort((a, b) => a.name.localeCompare(b.name));
              return { items: list, hasMore: false };
            },
            { forceRefresh, persistSession: true, estimatedDocCount: CLUBS_PUBLIC_PAGE_SIZE },
          );
          const mapped = Array.isArray(fallbackPage) ? fallbackPage : fallbackPage.items;
          setPublicClubs(mapped);
          setPublicClubsLoading(false);
          setPublicClubsError(null);
          publicClubsLoadedRef.current = true;
        } catch (fallbackErr) {
          setPublicClubsError(
            fallbackErr instanceof Error
              ? fallbackErr.message
              : bootstrapErr instanceof Error
                ? bootstrapErr.message
                : 'Unable to load clubs right now. Please try again.',
          );
          setPublicClubsLoading(false);
        }
      } finally {
        publicClubsInFlightRef.current = null;
      }
    })();

    publicClubsInFlightRef.current = task;
    return task;
  }, []);

  const checkMultiAdminFreshness = useCallback(async () => {
    if (!hasPrivilegedSession) return;
    const now = Date.now();
    if (now - lastFreshnessCheckMsRef.current < FRESHNESS_CHECK_COOLDOWN_MS) {
      return;
    }
    const current = auth.currentUser;
    if (!current) return;
    lastFreshnessCheckMsRef.current = now;

    try {
      const idToken = await current.getIdToken(false);
      if (!idToken) return;
      const res = await adminSessionApi.checkFreshness(idToken);
      if (!res?.latestAuditId) return;

      const prevId =
        typeof sessionStorage !== 'undefined'
          ? sessionStorage.getItem('vitap_last_audit_id')
          : null;
      if (typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.setItem('vitap_last_audit_id', res.latestAuditId);
        } catch {
          // ignore
        }
      }

      if (!prevId || prevId === res.latestAuditId) {
        return;
      }

      const scopes = Array.isArray(res.changedScopes) ? res.changedScopes : [];
      if (scopes.includes('events')) {
        invalidateCache('events:');
        invalidateCache('public_config:featured');
        invalidateCache('admin:dashboard_stats');
        invalidateCache('super_admin:dashboard_stats');
        if (loadedScopesRef.current.has('events')) void loadEvents(true);
        if (loadedScopesRef.current.has('past_events')) void loadPastEventsCollection(true);
      }
      if (scopes.includes('clubs')) {
        invalidateCache('clubs:');
        invalidateCache('admin:dashboard_stats');
        invalidateCache('super_admin:dashboard_stats');
        if (loadedScopesRef.current.has('clubs')) void loadClubs(true);
      }
      if (scopes.includes('categories')) {
        invalidateCache('categories:');
        if (loadedScopesRef.current.has('categories')) void loadCategoriesCollection(true);
      }
      if (scopes.includes('students') && isSuperAdmin) {
        invalidateCache('super_admin:students');
        invalidateCache('super_admin:dashboard_stats');
      }
      if (scopes.includes('submissions')) {
        invalidateCache('admin:submissions');
        invalidateCache('admin:dashboard_stats');
        invalidateCache('super_admin:dashboard_stats');
      }
      if (scopes.includes('issues')) {
        invalidateCache('admin:issues');
        invalidateCache('admin:dashboard_stats');
        invalidateCache('super_admin:dashboard_stats');
      }
      if (scopes.includes('messages')) {
        invalidateCache('admin:messages');
        invalidateCache('admin:dashboard_stats');
        invalidateCache('super_admin:dashboard_stats');
      }
      if (scopes.includes('admins')) {
        invalidateCache('super_admin:admins');
      }
      if (scopes.includes('settings')) {
        invalidateCache('public_config:global');
        invalidateCache('super_admin:platform_settings');
      }
      if (scopes.includes('announcements')) {
        invalidateCache('admin:announcements');
      }
      if (scopes.includes('notifications')) {
        invalidateCache('admin:notifications_overview');
      }
      if (scopes.includes('app_updates')) {
        invalidateCache('super_admin:app_updates');
      }
      if (scopes.includes('analytics')) {
        invalidateCache('admin:platform_analytics');
      }
      if (isSuperAdmin && loadedScopesRef.current.has('logs')) {
        invalidateCache('super_admin:logs');
      }
    } catch {
      // Non-blocking freshness probe must never disrupt portal session
    }
  }, [hasPrivilegedSession, isSuperAdmin, loadCategoriesCollection, loadClubs, loadEvents, loadPastEventsCollection]);

  const maintFetchSeqRef = useRef<number>(0);

  const refreshMaintenanceConfig = useCallback(
    async (options?: { bypassCache?: boolean }): Promise<MaintenanceConfig | null> => {
      const seq = ++maintFetchSeqRef.current;
      setMaintenanceChecking(true);
      try {
        const maint = await publicMetricsApi.fetchPublicMaintenance(options);
        // Ignore stale out-of-order responses if a newer request already started.
        if (seq !== maintFetchSeqRef.current) {
          return null;
        }
        const normalized: MaintenanceConfig = {
          maintenanceMode: maint.maintenanceMode,
          maintenanceBannerMessage: maint.maintenanceBannerMessage,
          maintenanceHeading: maint.maintenanceHeading,
          maintenanceDescription: maint.maintenanceDescription,
        };
        setPlatformSettings((prev) => mergePlatformSettings(prev, normalized));
        setCacheEntry('public:maintenance:v1', normalized, true);
        setMaintenanceResolved(true);
        // If maintenance just transitioned off fullscreen and public events aren't loaded yet, fetch them cleanly.
        if (
          normalized.maintenanceMode !== 'fullscreen' &&
          !hasPrivilegedSession &&
          rawEventsCountRef.current === 0
        ) {
          void loadPublicBootstrap(false);
        }
        return normalized;
      } catch {
        if (seq === maintFetchSeqRef.current) {
          setMaintenanceResolved(true);
        }
        return null;
      } finally {
        if (seq === maintFetchSeqRef.current) {
          setMaintenanceChecking(false);
        }
      }
    },
    [hasPrivilegedSession, loadPublicBootstrap],
  );

  // 1. Unified startup loader:
  //    - Public visitors & students check lightweight /api/public/maintenance first (<= 1 doc read per 10s per isolate).
  //      When fullscreen maintenance is active, events/clubs are NOT fetched (saves reads & bandwidth).
  //      Ordinary network errors NEVER falsely activate maintenance.
  //    - Admins & Super Admins load lightweight config only on boot; events & operational collections load lazily per route.
  useEffect(() => {
    if (!authSettled) return;
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    if (hasPrivilegedSession) {
      setMaintenanceResolved(true);
      setClubsLoading(false);
      const isPortalRoute = pathname.startsWith('/admin') || pathname.startsWith('/super-admin');
      void loadPublicConfigAndCategories(false, !isPortalRoute);
      if (!isPortalRoute) {
        void loadEvents(false);
      }
      void checkMultiAdminFreshness();
      return;
    }

    if (isMaintenanceExemptPath(pathname)) {
      setMaintenanceResolved(true);
      return;
    }

    let cancelled = false;
    const seq = ++maintFetchSeqRef.current;
    void (async () => {
      try {
        const maint = await cachedFetch(
          'public:maintenance:v1',
          10_000,
          () => publicMetricsApi.fetchPublicMaintenance({ bypassCache: false }),
          { forceRefresh: false, persistSession: true, estimatedDocCount: 1 },
        );
        if (cancelled || seq !== maintFetchSeqRef.current) return;
        lastMaintRevalidateMsRef.current = Date.now();
        const nextSettings = mergePlatformSettings(DEFAULT_PLATFORM_SETTINGS, maint);
        setPlatformSettings((prev) => mergePlatformSettings(prev, nextSettings));
        setMaintenanceResolved(true);
        if (nextSettings.maintenanceMode === 'fullscreen') {
          setEventsLoading(false);
          setClubsLoading(false);
          setPublicClubsLoading(false);
          return;
        }
      } catch {
        if (cancelled || seq !== maintFetchSeqRef.current) return;
        // Network error / offline: never interpret as intentional maintenance activation.
        lastMaintRevalidateMsRef.current = Date.now();
        setMaintenanceResolved(true);
      }
      void loadPublicBootstrap(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    authSettled,
    checkMultiAdminFreshness,
    hasPrivilegedSession,
    loadEvents,
    loadPublicBootstrap,
    loadPublicConfigAndCategories,
  ]);

  const lastMaintRevalidateMsRef = useRef<number>(0);

  // Efficient open-tab maintenance detection: revalidate only when a backgrounded
  // public tab regains visibility or focus (throttled to >= 30s, zero interval polling,
  // hits CDN + ETag 304 so unchanged sessions cause 0 extra Firestore reads).
  useEffect(() => {
    if (!authSettled || hasPrivilegedSession) return;
    const handleResume = () => {
      if (document.hidden) return;
      const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
      if (isMaintenanceExemptPath(pathname)) return;
      const now = Date.now();
      if (now - lastMaintRevalidateMsRef.current < 30_000) return;
      lastMaintRevalidateMsRef.current = now;
      void refreshMaintenanceConfig({ bypassCache: false });
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [authSettled, hasPrivilegedSession, refreshMaintenanceConfig]);

  const events = useMemo(
    () =>
      rawEvents.filter(
        (ev) => !(ev.publishState === 'Published' && ev.lifecycleStatus === 'Completed'),
      ),
    [rawEvents],
  );

  const pastEvents = useMemo(() => {
    const byId = new Map<string, CampusEvent>();
    for (const ev of rawPastEvents) {
      if (ev.publishState === 'Published' && ev.lifecycleStatus === 'Completed') {
        byId.set(ev.id, ev);
      }
    }
    for (const ev of rawEvents) {
      if (ev.publishState === 'Published' && ev.lifecycleStatus === 'Completed') {
        byId.set(ev.id, ev);
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  }, [rawEvents, rawPastEvents]);

  const orderedFeaturedEvents = useMemo(
    () => orderFeaturedEvents(events, featuredConfig.featuredEventOrder),
    [events, featuredConfig.featuredEventOrder],
  );

  const loadAdminsCollection = useCallback(async (forceRefresh = false) => {
    if (!loadedScopesRef.current.has('admins') || forceRefresh) {
      setAdminsLoading(true);
    }
    try {
      const page = await cachedFetch<PaginatedCachePayload<AdminAccount>>(
        'super_admin:admins',
        PRIVILEGED_COLLECTION_TTL_MS,
        async () => {
          const snapshot = await getDocs(
            query(collection(db, 'admins'), orderBy('createdAt', 'desc'), limit(ADMINS_PAGE_SIZE)),
          );
          adminsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
          const items = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            return {
              uid: docSnap.id,
              id: typeof data.id === 'string' && data.id ? data.id : docSnap.id,
              name: String(data.name ?? ''),
              email: String(data.email ?? ''),
              role: (data.role as AdminAccount['role']) ?? 'Events Moderator',
              department: String(data.department ?? ''),
              status: data.status === 'Suspended' ? 'Suspended' : 'Active',
              lastLogin: String(data.lastLogin ?? 'Never'),
            } as AdminAccount;
          });
          return { items, hasMore: snapshot.docs.length === ADMINS_PAGE_SIZE };
        },
        { forceRefresh, persistSession: true, estimatedDocCount: ADMINS_PAGE_SIZE },
      );
      const items = Array.isArray(page) ? page : page.items;
      setAdmins(items);
      setHasMoreAdmins(Array.isArray(page) ? false : page.hasMore);
      loadedScopesRef.current.add('admins');
    } finally {
      setAdminsLoading(false);
    }
  }, []);

  const loadAuditLogsCollection = useCallback(async (forceRefresh = false) => {
    if (!isSuperAdmin) return;
    if (!loadedScopesRef.current.has('logs') || forceRefresh) {
      setAuditLogsLoading(true);
    }
    try {
      const page = await cachedFetch<PaginatedCachePayload<AdminAuditLog>>(
        'super_admin:logs',
        PRIVILEGED_COLLECTION_TTL_MS,
        async () => {
          const currentUser = auth.currentUser;
          if (!currentUser) {
            return { items: [], hasMore: false, nextCursor: null };
          }
          const idToken = await currentUser.getIdToken(false);
          const res = await superAdminApi.listAuditLogs(idToken, AUDIT_LOGS_PAGE_SIZE);
          const items = (res.logs ?? []).map((entry) => ({
            ...entry,
            rawTimestamp: typeof entry.rawTimestamp === 'string'
              ? entry.rawTimestamp
              : typeof entry.timestamp === 'string'
                ? entry.timestamp
                : undefined,
            timestamp: formatFirestoreTimestamp(entry.timestamp),
          }));
          return {
            items,
            hasMore: Boolean(res.hasMore),
            nextCursor: res.nextCursor ?? items[items.length - 1]?.rawTimestamp ?? null,
          };
        },
        { forceRefresh, persistSession: true, estimatedDocCount: AUDIT_LOGS_PAGE_SIZE },
      );
      const logs = Array.isArray(page) ? page : page.items;
      const pageHasMore = Array.isArray(page) ? false : Boolean(page.hasMore);
      const savedCursor = Array.isArray(page)
        ? logs[logs.length - 1]?.rawTimestamp ?? null
        : page.nextCursor ?? logs[logs.length - 1]?.rawTimestamp ?? null;
      auditLogsNextCursorRef.current = pageHasMore ? savedCursor : null;
      setAuditLogs(logs);
      setHasMoreAuditLogs(pageHasMore);
      loadedScopesRef.current.add('logs');
    } finally {
      setAuditLogsLoading(false);
    }
  }, [isSuperAdmin]);

  // 2. Super Admin collections reset on logout; fetched lazily when a Super Admin route opens them.
  useEffect(() => {
    if (!authSettled) return;
    if (!isSuperAdmin) {
      setAdmins([]);
      setAdminsLoading(false);
      setAuditLogs([]);
      setAuditLogsLoading(false);
      setHasMoreAuditLogs(false);
      auditLogsNextCursorRef.current = null;
      loadedScopesRef.current.delete('admins');
      loadedScopesRef.current.delete('logs');
    }
  }, [authSettled, isSuperAdmin]);

  const loadPlatformSettingsCollection = useCallback(async (forceRefresh = false) => {
    if (!isSuperAdmin) return;
    const data = await cachedFetch(
      'super_admin:platform_settings',
      PRIVILEGED_COLLECTION_TTL_MS,
      async () => {
        const snap = await getDoc(doc(db, 'platform_settings', 'global'));
        return snap.exists() ? (snap.data() as Partial<PlatformSettings>) : null;
      },
      { forceRefresh, persistSession: true, estimatedDocCount: 1 },
    );
    if (data) setPlatformSettings((prev) => mergePlatformSettings(prev, data));
    loadedScopesRef.current.add('settings');
  }, [isSuperAdmin]);

  const loadPlatformAnalyticsCollection = useCallback(async (forceRefresh = false) => {
    const summary = await cachedFetch(
      'admin:platform_analytics',
      PRIVILEGED_COLLECTION_TTL_MS,
      async () => {
        const snap = await getDoc(doc(db, 'platform_analytics', 'summary'));
        if (!snap.exists()) {
          return { totalPageViews: 0, uniqueVisitors: 0 } as PlatformAnalyticsSummary;
        }
        const raw = snap.data() as Record<string, unknown>;
        return {
          totalPageViews: typeof raw.totalPageViews === 'number' ? raw.totalPageViews : 0,
          uniqueVisitors: typeof raw.uniqueVisitors === 'number' ? raw.uniqueVisitors : 0,
          resetAt: raw.resetAt ? formatFirestoreTimestamp(raw.resetAt) : undefined,
          updatedAt: raw.updatedAt ? formatFirestoreTimestamp(raw.updatedAt) : undefined,
        } satisfies PlatformAnalyticsSummary;
      },
      { forceRefresh, persistSession: true, estimatedDocCount: 1 },
    );
    setPlatformAnalytics(summary);
    loadedScopesRef.current.add('analytics');
  }, []);

  const loadStudentsCollection = useCallback(async (forceRefresh = false) => {
    if (!isSuperAdmin) return;
    if (!loadedScopesRef.current.has('students') || forceRefresh) {
      setStudentsLoading(true);
    }
    try {
      const page = await cachedFetch<PaginatedCachePayload<StudentProfileData>>(
        'super_admin:students',
        PRIVILEGED_COLLECTION_TTL_MS,
        async () => {
          const snapshot = await getDocs(
            query(collection(db, 'students'), limit(STUDENTS_PAGE_SIZE)),
          );
          studentsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
          const list: StudentProfileData[] = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              name: String(data.name ?? ''),
              initials: String(data.initials ?? 'ST'),
              email: String(data.email ?? ''),
              regNo: String(data.regNo ?? ''),
              branch: String(data.branch ?? ''),
              year: String(data.year ?? ''),
              interests: Array.isArray(data.interests)
                ? (data.interests as EventCategory[])
                : [],
              emailNotifications: Boolean(data.emailNotifications),
              odAlerts: Boolean(data.odAlerts),
              status: data.status === 'Suspended' ? 'Suspended' : 'Active',
              savedCount: typeof data.savedCount === 'number' ? data.savedCount : 0,
              savedEventIds: Array.isArray(data.savedEventIds)
                ? data.savedEventIds.map(String)
                : [],
            };
          });
          list.sort((a, b) => a.regNo.localeCompare(b.regNo));
          return { items: list, hasMore: snapshot.docs.length === STUDENTS_PAGE_SIZE };
        },
        { forceRefresh, persistSession: true, estimatedDocCount: STUDENTS_PAGE_SIZE },
      );
      const list = Array.isArray(page) ? page : page.items;
      setStudentsDirectory(list);
      setHasMoreStudents(Array.isArray(page) ? false : page.hasMore);
      loadedScopesRef.current.add('students');
    } finally {
      setStudentsLoading(false);
    }
  }, [isSuperAdmin]);

  const loadSubmissionsCollection = useCallback(async (forceRefresh = false) => {
    if (!loadedScopesRef.current.has('submissions') || forceRefresh) {
      setSubmissionsLoading(true);
    }
    try {
      const page = await cachedFetch<PaginatedCachePayload<EventSubmission>>(
        'admin:submissions',
        PRIVILEGED_COLLECTION_TTL_MS,
        async () => {
          const snapshot = await getDocs(
            query(
              collection(db, 'event_submissions'),
              orderBy('submittedAt', 'desc'),
              limit(SUBMISSIONS_PAGE_SIZE),
            ),
          );
          submissionsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
          const items = snapshot.docs.map((d) =>
            mapDocToSubmission(d.id, d.data() as Record<string, unknown>),
          );
          return { items, hasMore: snapshot.docs.length === SUBMISSIONS_PAGE_SIZE };
        },
        { forceRefresh, persistSession: true, estimatedDocCount: SUBMISSIONS_PAGE_SIZE },
      );
      const list = Array.isArray(page) ? page : page.items;
      setSubmissions(list);
      setHasMoreSubmissions(Array.isArray(page) ? false : page.hasMore);
      loadedScopesRef.current.add('submissions');
    } finally {
      setSubmissionsLoading(false);
    }
  }, []);

  const loadIssuesCollection = useCallback(async (forceRefresh = false) => {
    if (!loadedScopesRef.current.has('issues') || forceRefresh) {
      setIssuesLoading(true);
    }
    try {
      const page = await cachedFetch<PaginatedCachePayload<ReportedIssue>>(
        'admin:issues',
        PRIVILEGED_COLLECTION_TTL_MS,
        async () => {
          const snapshot = await getDocs(
            query(
              collection(db, 'reported_issues'),
              orderBy('reportedAt', 'desc'),
              limit(ISSUES_PAGE_SIZE),
            ),
          );
          issuesCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
          const items = snapshot.docs.map((d) =>
            mapDocToIssue(d.id, d.data() as Record<string, unknown>),
          );
          return { items, hasMore: snapshot.docs.length === ISSUES_PAGE_SIZE };
        },
        { forceRefresh, persistSession: true, estimatedDocCount: ISSUES_PAGE_SIZE },
      );
      const list = Array.isArray(page) ? page : page.items;
      setIssues(list);
      setHasMoreIssues(Array.isArray(page) ? false : page.hasMore);
      loadedScopesRef.current.add('issues');
    } finally {
      setIssuesLoading(false);
    }
  }, []);

  const loadMessagesCollection = useCallback(async (forceRefresh = false) => {
    if (!loadedScopesRef.current.has('messages') || forceRefresh) {
      setMessagesLoading(true);
    }
    try {
      const page = await cachedFetch<PaginatedCachePayload<ContactMessage>>(
        'admin:messages',
        PRIVILEGED_COLLECTION_TTL_MS,
        async () => {
          const snapshot = await getDocs(
            query(
              collection(db, 'contact_messages'),
              orderBy('receivedAt', 'desc'),
              limit(MESSAGES_PAGE_SIZE),
            ),
          );
          messagesCursorRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
          const items = snapshot.docs.map((d) =>
            mapDocToMessage(d.id, d.data() as Record<string, unknown>),
          );
          return { items, hasMore: snapshot.docs.length === MESSAGES_PAGE_SIZE };
        },
        { forceRefresh, persistSession: true, estimatedDocCount: MESSAGES_PAGE_SIZE },
      );
      const list = Array.isArray(page) ? page : page.items;
      setMessages(list);
      setHasMoreMessages(Array.isArray(page) ? false : page.hasMore);
      loadedScopesRef.current.add('messages');
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  const loadDashboardStatsCollection = useCallback(async (forceRefresh = false) => {
    const summary = await cachedFetch<DashboardStatsSummary>(
      isSuperAdmin ? 'super_admin:dashboard_stats' : 'admin:dashboard_stats',
      DASHBOARD_STATS_TTL_MS,
      async () => {
        const [
          eventsActiveSnap,
          eventsPastSnap,
          eventsPublishedSnap,
          eventsScheduledSnap,
          eventsDraftSnap,
          eventsOdAvailableSnap,
          clubsTotalSnap,
          studentsTotalSnap,
          studentsActiveSnap,
          submissionsTotalSnap,
          pendingSubsSnap,
          issuesTotalSnap,
          unresolvedIssuesSnap,
          unreadMessagesSnap,
        ] = await Promise.all([
          getCountFromServer(query(collection(db, 'events'), where('lifecycleStatus', '!=', 'Completed'))),
          getCountFromServer(query(collection(db, 'events'), where('lifecycleStatus', '==', 'Completed'))),
          getCountFromServer(query(collection(db, 'events'), where('publishState', '==', 'Published'))),
          getCountFromServer(query(collection(db, 'events'), where('publishState', '==', 'Scheduled'))),
          getCountFromServer(query(collection(db, 'events'), where('publishState', '==', 'Draft'))),
          getCountFromServer(query(collection(db, 'events'), where('odStatus', '==', 'available'))),
          getCountFromServer(collection(db, 'clubs')),
          isSuperAdmin ? getCountFromServer(collection(db, 'students')) : Promise.resolve(null),
          isSuperAdmin
            ? getCountFromServer(query(collection(db, 'students'), where('status', '==', 'Active')))
            : Promise.resolve(null),
          getCountFromServer(collection(db, 'event_submissions')),
          getCountFromServer(
            query(collection(db, 'event_submissions'), where('status', '==', 'Pending Review')),
          ),
          getCountFromServer(collection(db, 'reported_issues')),
          getCountFromServer(query(collection(db, 'reported_issues'), where('status', '!=', 'Resolved'))),
          getCountFromServer(query(collection(db, 'contact_messages'), where('status', '==', 'Unread'))),
        ]);

        const unresolvedCount = unresolvedIssuesSnap.data().count;
        let highIssues = 0;
        if (unresolvedCount > 0) {
          const cachedIssues = loadedScopesRef.current.has('issues')
            ? getCacheEntry<PaginatedCachePayload<ReportedIssue>>('admin:issues')
            : null;
          if (cachedIssues && !cachedIssues.data.hasMore) {
            highIssues = cachedIssues.data.items.filter(
              (i) => i.status !== 'Resolved' && i.priority === 'High',
            ).length;
          } else {
            const highIssuesSnap = await getDocs(
              query(collection(db, 'reported_issues'), where('priority', '==', 'High'), limit(25)),
            );
            highIssues = highIssuesSnap.docs.filter(
              (d) => String(d.data()?.status ?? '') !== 'Resolved',
            ).length;
          }
        }
        const studentsTotal = studentsTotalSnap ? studentsTotalSnap.data().count : 0;
        const studentsActive = studentsActiveSnap ? studentsActiveSnap.data().count : 0;

        return {
          eventsActive: eventsActiveSnap.data().count,
          eventsPast: eventsPastSnap.data().count,
          eventsPublished: eventsPublishedSnap.data().count,
          eventsScheduled: eventsScheduledSnap.data().count,
          eventsDraft: eventsDraftSnap.data().count,
          eventsOdAvailable: eventsOdAvailableSnap.data().count,
          clubsTotal: clubsTotalSnap.data().count,
          studentsTotal,
          studentsActive,
          studentsSuspended: Math.max(0, studentsTotal - studentsActive),
          submissionsTotal: submissionsTotalSnap.data().count,
          pendingSubmissions: pendingSubsSnap.data().count,
          issuesTotal: issuesTotalSnap.data().count,
          unresolvedIssues: unresolvedCount,
          highIssues,
          unreadMessages: unreadMessagesSnap.data().count,
        };
      },
      { forceRefresh, persistSession: true, estimatedDocCount: isSuperAdmin ? 15 : 13 },
    );
    setDashboardStats(summary);
    loadedScopesRef.current.add('dashboard_stats');
  }, [isSuperAdmin]);

  // 3. Admin operational collections reset on logout; fetched lazily only by pages that display them.
  useEffect(() => {
    if (!authSettled) return;
    if (!hasPrivilegedSession) {
      setRawPastEvents([]);
      setPastEventsLoading(false);
      setHasMorePastEvents(false);
      setStudentsDirectory([]);
      setStudentsLoading(false);
      setSubmissions([]);
      setSubmissionsLoading(false);
      setIssues([]);
      setIssuesLoading(false);
      setMessages([]);
      setMessagesLoading(false);
      setPlatformAnalytics({ totalPageViews: 0, uniqueVisitors: 0 });
      setDashboardStats({
        eventsActive: 0,
        eventsPast: 0,
        eventsPublished: 0,
        eventsScheduled: 0,
        eventsDraft: 0,
        eventsOdAvailable: 0,
        clubsTotal: 0,
        studentsTotal: 0,
        studentsActive: 0,
        studentsSuspended: 0,
        submissionsTotal: 0,
        pendingSubmissions: 0,
        issuesTotal: 0,
        unresolvedIssues: 0,
        highIssues: 0,
        unreadMessages: 0,
      });
      loadedScopesRef.current.clear();
    }
  }, [authSettled, hasPrivilegedSession]);

  const isScopeLoaded = useCallback(
    (scope: LazyCollectionScope) => loadedScopesRef.current.has(scope),
    [],
  );

  const ensureCollectionLoaded = useCallback(
    async (scope: LazyCollectionScope) => {
      if (!authSettled) return;
      if (!hasPrivilegedSession) return;
      switch (scope) {
        case 'events':
          await loadEvents(false);
          break;
        case 'past_events':
          await loadPastEventsCollection(false);
          break;
        case 'categories':
          await loadCategoriesCollection(false);
          break;
        case 'clubs':
          await loadClubs(false);
          break;
        case 'students':
          if (isSuperAdmin) await loadStudentsCollection(false);
          break;
        case 'dashboard_stats':
          await loadDashboardStatsCollection(false);
          break;
        case 'submissions':
          await loadSubmissionsCollection(false);
          break;
        case 'issues':
          await loadIssuesCollection(false);
          break;
        case 'messages':
          await loadMessagesCollection(false);
          break;
        case 'settings':
          if (isSuperAdmin) await loadPlatformSettingsCollection(false);
          break;
        case 'analytics':
          await loadPlatformAnalyticsCollection(false);
          break;
        case 'admins':
          if (isSuperAdmin) await loadAdminsCollection(false);
          break;
        case 'logs':
          if (isSuperAdmin) await loadAuditLogsCollection(false);
          break;
      }
    },
    [
      authSettled,
      hasPrivilegedSession,
      isSuperAdmin,
      loadAdminsCollection,
      loadAuditLogsCollection,
      loadCategoriesCollection,
      loadClubs,
      loadDashboardStatsCollection,
      loadEvents,
      loadIssuesCollection,
      loadMessagesCollection,
      loadPastEventsCollection,
      loadPlatformAnalyticsCollection,
      loadPlatformSettingsCollection,
      loadStudentsCollection,
      loadSubmissionsCollection,
    ],
  );

  const loadEventById = useCallback(
    async (id: string): Promise<CampusEvent | null> => {
      if (!id) return null;
      const existingActive = rawEvents.find((e) => e.id === id);
      if (existingActive) return existingActive;
      const existingPast = rawPastEvents.find((e) => e.id === id);
      if (existingPast) return existingPast;

      try {
        const fetched = await cachedFetch<CampusEvent | null>(
          hasPrivilegedSession ? `events:single:admin:${id}` : `events:single:public:${id}`,
          PRIVILEGED_COLLECTION_TTL_MS,
          async () => {
            const snap = await getDoc(doc(db, 'events', id));
            if (!snap.exists()) return null;
            return mapDocToCampusEvent(snap.id, snap.data() as Record<string, unknown>);
          },
          { persistSession: true, estimatedDocCount: 1 },
        );
        if (!fetched) return null;
        if (fetched.publishState === 'Published' && fetched.lifecycleStatus === 'Completed') {
          setRawPastEvents((prev) =>
            prev.some((e) => e.id === fetched.id) ? prev : [fetched, ...prev],
          );
        } else {
          setRawEvents((prev) =>
            prev.some((e) => e.id === fetched.id)
              ? prev
              : [...prev, fetched].sort((a, b) => a.isoDate.localeCompare(b.isoDate)),
          );
        }
        return fetched;
      } catch {
        return null;
      }
    },
    [hasPrivilegedSession, rawEvents, rawPastEvents],
  );

  const loadEventsForMonth = useCallback(
    async (year: number, monthIndex: number): Promise<void> => {
      if (!authSettled) return;
      const safeMonth = Math.max(0, Math.min(11, Math.trunc(monthIndex)));
      const monthPrefix = `${year}-${String(safeMonth + 1).padStart(2, '0')}`;

      if (
        !hasPrivilegedSession &&
        (publicBootstrapInFlightRef.current || rawEventsCountRef.current === 0)
      ) {
        await loadPublicBootstrap(false).catch(() => undefined);
      }

      // When public bootstrap (<100 items) is already loaded in memory, all historical published events are present (0 reads).
      if (
        !hasPrivilegedSession &&
        !hasMoreEvents &&
        rawEventsCountRef.current > 0 &&
        rawEventsCountRef.current < EVENTS_PUBLIC_PAGE_SIZE
      ) {
        return;
      }
      // For admins when all past events fit inside the cached page (<25), avoid extra month queries.
      if (
        hasPrivilegedSession &&
        loadedScopesRef.current.has('past_events') &&
        !hasMorePastEvents &&
        !hasMoreEvents
      ) {
        return;
      }

      const daysInTarget = new Date(Date.UTC(year, safeMonth + 1, 0)).getUTCDate();
      const monthStart = `${monthPrefix}-01`;
      const monthEnd = `${monthPrefix}-${String(daysInTarget).padStart(2, '0')}`;
      // 62-day lookback matches getEventIstCalendarDays multi-day cap so cross-month /
      // cross-year / leap-year events starting in a prior month are included without full scans.
      const lookbackDate = new Date(Date.UTC(year, safeMonth, 1 - 62));
      const queryStart = `${lookbackDate.getUTCFullYear()}-${String(
        lookbackDate.getUTCMonth() + 1,
      ).padStart(2, '0')}-${String(lookbackDate.getUTCDate()).padStart(2, '0')}`;

      const overlapsTargetMonth = (ev: CampusEvent): boolean => {
        const startIso = String(ev.isoDate || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return false;
        let endIso = startIso;
        if (ev.endDateTime) {
          const parsedEnd = Date.parse(ev.endDateTime);
          if (!Number.isNaN(parsedEnd)) {
            const adj = new Date(parsedEnd - 1);
            const fmt = new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Kolkata',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(adj);
            if (/^\d{4}-\d{2}-\d{2}$/.test(fmt) && fmt >= startIso) {
              endIso = fmt;
            }
          } else {
            const rawEndDate = String(ev.endDateTime).slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(rawEndDate) && rawEndDate >= startIso) {
              endIso = rawEndDate;
            }
          }
        }
        return startIso <= monthEnd && endIso >= monthStart;
      };

      try {
        const monthEvents = await cachedFetch<CampusEvent[]>(
          hasPrivilegedSession
            ? `events:month:admin:${monthPrefix}`
            : `events:month:public:${monthPrefix}`,
          PUBLIC_EVENTS_TTL_MS,
          async () => {
            if (hasPrivilegedSession) {
              const snap = await withPrivilegedTokenRetry(auth.currentUser, () =>
                getDocs(
                  query(
                    collection(db, 'events'),
                    where('isoDate', '>=', queryStart),
                    where('isoDate', '<=', monthEnd),
                    limit(100),
                  ),
                ),
              );
              return snap.docs
                .map((docSnap) =>
                  mapDocToCampusEvent(docSnap.id, docSnap.data() as Record<string, unknown>),
                )
                .filter(overlapsTargetMonth);
            }
            const res = await publicMetricsApi.fetchPublicEventsByMonth(monthPrefix);
            return (res.events ?? [])
              .map((item) => mapDocToCampusEvent(String(item.id ?? ''), item))
              .filter(overlapsTargetMonth);
          },
          { persistSession: true, estimatedDocCount: 25 },
        );

        if (monthEvents.length === 0) return;

        const completedItems = monthEvents.filter(
          (ev) => ev.publishState === 'Published' && ev.lifecycleStatus === 'Completed',
        );
        const activeItems = monthEvents.filter(
          (ev) => !(ev.publishState === 'Published' && ev.lifecycleStatus === 'Completed'),
        );

        if (completedItems.length > 0) {
          setRawPastEvents((prev) =>
            mergePaginatedUnique(prev, completedItems, (list) =>
              [...list].sort((a, b) => b.isoDate.localeCompare(a.isoDate)),
            ),
          );
        }
        if (activeItems.length > 0) {
          setRawEvents((prev) =>
            mergePaginatedUnique(prev, activeItems, (list) =>
              [...list].sort((a, b) => a.isoDate.localeCompare(b.isoDate)),
            ),
          );
        }
      } catch {
        // Non-blocking fallback when offline/rate-limited; existing cached events remain visible.
      }
    },
    [authSettled, hasMoreEvents, hasMorePastEvents, hasPrivilegedSession, loadPublicBootstrap],
  );

  const loadClubById = useCallback(
    async (id: string): Promise<CampusClub | null> => {
      if (!id) return null;
      const existing = clubs.find((c) => c.id === id) ?? publicClubs.find((c) => c.id === id);
      if (existing) return existing;

      try {
        const fetched = await cachedFetch<CampusClub | null>(
          hasPrivilegedSession ? `clubs:single:admin:${id}` : `clubs:single:public:${id}`,
          PRIVILEGED_COLLECTION_TTL_MS,
          async () => {
            const snap = await getDoc(doc(db, 'clubs', id));
            if (!snap.exists()) return null;
            return mapDocToClub(snap.id, snap.data() as Record<string, unknown>);
          },
          { persistSession: true, estimatedDocCount: 1 },
        );
        if (!fetched) return null;
        setClubs((prev) =>
          prev.some((c) => c.id === fetched.id)
            ? prev
            : [...prev, fetched].sort((a, b) => a.name.localeCompare(b.name)),
        );
        if (fetched.publishState === 'Published') {
          setPublicClubs((prev) =>
            prev.some((c) => c.id === fetched.id)
              ? prev
              : [...prev, fetched].sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
        return fetched;
      } catch {
        return null;
      }
    },
    [clubs, hasPrivilegedSession, publicClubs],
  );

  const refreshData = useCallback(
    async (
      scope:
        | 'all'
        | 'events'
        | 'clubs'
        | 'admins'
        | 'students'
        | 'logs'
        | 'public'
        | 'analytics' = 'all',
    ) => {
      if (scope === 'events' || scope === 'all') {
        invalidateCache('events:');
        invalidateCache('public:bootstrap');
        await loadEvents(true);
        if (loadedScopesRef.current.has('past_events')) {
          await loadPastEventsCollection(true);
        }
      }
      if (scope === 'clubs' || scope === 'all') {
        invalidateCache('clubs:');
        invalidateCache('public:bootstrap');
        publicClubsLoadedRef.current = false;
        await loadClubs(true);
        if (publicClubsCountRef.current > 0) {
          await ensurePublicClubsLoaded(true);
        }
      }
      if (scope === 'public' || scope === 'all') {
        invalidateCache('public:bootstrap');
        invalidateCache('public_config:');
        invalidateCache('categories:');
        publicClubsLoadedRef.current = false;
        if (hasPrivilegedSession) {
          invalidateCache('super_admin:platform_settings');
          await loadPublicConfigAndCategories(true, loadedScopesRef.current.has('categories'));
          if (publicClubsCountRef.current > 0) {
            await ensurePublicClubsLoaded(true);
          }
        } else {
          await loadPublicBootstrap(true);
        }
      }
      if (scope === 'admins' && isSuperAdmin) {
        invalidateCache('super_admin:admins');
        await loadAdminsCollection(true);
      }
      if (scope === 'logs' && isSuperAdmin) {
        invalidateCache('super_admin:logs');
        await loadAuditLogsCollection(true);
      }
      if (scope === 'students' && isSuperAdmin) {
        invalidateCache('super_admin:students');
        invalidateCache('super_admin:dashboard_stats');
        await loadStudentsCollection(true);
      }
      if (scope === 'analytics' && hasPrivilegedSession) {
        invalidateCache('admin:platform_analytics');
        await loadPlatformAnalyticsCollection(true);
      }
      if (scope === 'all' && hasPrivilegedSession) {
        invalidateCache('admin:');
        const tasks: Array<Promise<unknown>> = [
          loadPlatformAnalyticsCollection(true),
          loadSubmissionsCollection(true),
          loadIssuesCollection(true),
          loadMessagesCollection(true),
        ];
        if (isSuperAdmin) {
          invalidateCache('super_admin:');
          tasks.push(
            loadPlatformSettingsCollection(true),
            loadStudentsCollection(true),
            loadAdminsCollection(true),
            loadAuditLogsCollection(true),
          );
        }
        await Promise.allSettled(tasks);
      }
    },
    [
      ensurePublicClubsLoaded,
      hasPrivilegedSession,
      isSuperAdmin,
      loadAdminsCollection,
      loadAuditLogsCollection,
      loadClubs,
      loadEvents,
      loadIssuesCollection,
      loadMessagesCollection,
      loadPastEventsCollection,
      loadPlatformAnalyticsCollection,
      loadPlatformSettingsCollection,
      loadPublicBootstrap,
      loadPublicConfigAndCategories,
      loadStudentsCollection,
      loadSubmissionsCollection,
    ],
  );

  const loadMoreClubs = useCallback(async () => {
    const cacheKey = hasPrivilegedSession ? 'clubs:admin' : PUBLIC_CLUBS_CACHE_KEY;
    const pageSize = hasPrivilegedSession ? CLUBS_ADMIN_PAGE_SIZE : CLUBS_PUBLIC_PAGE_SIZE;
    await loadNextCollectionPage<CampusClub>({
      hasMore: hasMoreClubs,
      isLoadingMore: loadingMoreClubs,
      cursorRef: clubsCursorRef,
      setLoadingMore: setLoadingMoreClubs,
      setHasMore: setHasMoreClubs,
      setItems: setClubs,
      pageSize,
      cacheKey,
      persistSession: true,
      buildQuery: (cursor) =>
        hasPrivilegedSession
          ? query(collection(db, 'clubs'), startAfter(cursor), limit(pageSize))
          : query(
              collection(db, 'clubs'),
              where('publishState', '==', 'Published'),
              startAfter(cursor),
              limit(pageSize),
            ),
      mapDoc: (snap) => mapDocToClub(snap.id, snap.data() as Record<string, unknown>),
      reloadFirstPage: () => loadClubs(true),
      sortItems: (list) => [...list].sort((a, b) => a.name.localeCompare(b.name)),
    });
  }, [hasMoreClubs, hasPrivilegedSession, loadClubs, loadingMoreClubs]);

  const loadMoreEvents = useCallback(async () => {
    const cacheKey = hasPrivilegedSession ? 'events:admin' : 'events:public';
    const pageSize = hasPrivilegedSession ? EVENTS_ADMIN_PAGE_SIZE : EVENTS_PUBLIC_PAGE_SIZE;
    await loadNextCollectionPage<CampusEvent>({
      hasMore: hasMoreEvents,
      isLoadingMore: loadingMoreEvents,
      cursorRef: eventsCursorRef,
      setLoadingMore: setLoadingMoreEvents,
      setHasMore: setHasMoreEvents,
      setItems: setRawEvents,
      pageSize,
      cacheKey,
      persistSession: true,
      buildQuery: (cursor) =>
        hasPrivilegedSession
          ? query(
              collection(db, 'events'),
              where('lifecycleStatus', '!=', 'Completed'),
              startAfter(cursor),
              limit(pageSize),
            )
          : query(
              collection(db, 'events'),
              where('publishState', '==', 'Published'),
              startAfter(cursor),
              limit(pageSize),
            ),
      mapDoc: (snap) => mapDocToCampusEvent(snap.id, snap.data() as Record<string, unknown>),
      reloadFirstPage: () => loadEvents(true),
      sortItems: (list) => [...list].sort((a, b) => a.isoDate.localeCompare(b.isoDate)),
    });
  }, [hasMoreEvents, hasPrivilegedSession, loadEvents, loadingMoreEvents]);

  const loadMorePastEvents = useCallback(async () => {
    if (!hasPrivilegedSession) return;
    await loadNextCollectionPage<CampusEvent>({
      hasMore: hasMorePastEvents,
      isLoadingMore: loadingMorePastEvents,
      cursorRef: pastEventsCursorRef,
      setLoadingMore: setLoadingMorePastEvents,
      setHasMore: setHasMorePastEvents,
      setItems: setRawPastEvents,
      pageSize: PAST_EVENTS_ADMIN_PAGE_SIZE,
      cacheKey: 'events:past:admin',
      persistSession: true,
      buildQuery: (cursor) =>
        query(
          collection(db, 'events'),
          where('lifecycleStatus', '==', 'Completed'),
          startAfter(cursor),
          limit(PAST_EVENTS_ADMIN_PAGE_SIZE),
        ),
      mapDoc: (snap) => mapDocToCampusEvent(snap.id, snap.data() as Record<string, unknown>),
      reloadFirstPage: () => loadPastEventsCollection(true),
      sortItems: (list) => [...list].sort((a, b) => b.isoDate.localeCompare(a.isoDate)),
    });
  }, [hasMorePastEvents, hasPrivilegedSession, loadPastEventsCollection, loadingMorePastEvents]);

  const loadMoreStudents = useCallback(async () => {
    if (!isSuperAdmin) return;
    await loadNextCollectionPage<StudentProfileData>({
      hasMore: hasMoreStudents,
      isLoadingMore: loadingMoreStudents,
      cursorRef: studentsCursorRef,
      setLoadingMore: setLoadingMoreStudents,
      setHasMore: setHasMoreStudents,
      setItems: setStudentsDirectory,
      pageSize: STUDENTS_PAGE_SIZE,
      cacheKey: 'super_admin:students',
      persistSession: true,
      buildQuery: (cursor) =>
        query(collection(db, 'students'), startAfter(cursor), limit(STUDENTS_PAGE_SIZE)),
      mapDoc: (docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: String(data.name ?? ''),
          initials: String(data.initials ?? 'ST'),
          email: String(data.email ?? ''),
          regNo: String(data.regNo ?? ''),
          branch: String(data.branch ?? ''),
          year: String(data.year ?? ''),
          interests: Array.isArray(data.interests) ? (data.interests as EventCategory[]) : [],
          emailNotifications: Boolean(data.emailNotifications),
          odAlerts: Boolean(data.odAlerts),
          status: data.status === 'Suspended' ? 'Suspended' : 'Active',
          savedCount: typeof data.savedCount === 'number' ? data.savedCount : 0,
          savedEventIds: Array.isArray(data.savedEventIds)
            ? data.savedEventIds.map(String)
            : [],
        };
      },
      reloadFirstPage: async () => {
        await loadStudentsCollection(true);
        return studentsCursorRef.current;
      },
      sortItems: (list) => [...list].sort((a, b) => a.regNo.localeCompare(b.regNo)),
    });
  }, [hasMoreStudents, isSuperAdmin, loadStudentsCollection, loadingMoreStudents]);

  const loadMoreSubmissions = useCallback(async () => {
    if (!hasPrivilegedSession) return;
    await loadNextCollectionPage<EventSubmission>({
      hasMore: hasMoreSubmissions,
      isLoadingMore: loadingMoreSubmissions,
      cursorRef: submissionsCursorRef,
      setLoadingMore: setLoadingMoreSubmissions,
      setHasMore: setHasMoreSubmissions,
      setItems: setSubmissions,
      pageSize: SUBMISSIONS_PAGE_SIZE,
      cacheKey: 'admin:submissions',
      persistSession: true,
      buildQuery: (cursor) =>
        query(
          collection(db, 'event_submissions'),
          orderBy('submittedAt', 'desc'),
          startAfter(cursor),
          limit(SUBMISSIONS_PAGE_SIZE),
        ),
      mapDoc: (d) => mapDocToSubmission(d.id, d.data() as Record<string, unknown>),
      reloadFirstPage: async () => {
        await loadSubmissionsCollection(true);
        return submissionsCursorRef.current;
      },
    });
  }, [hasMoreSubmissions, hasPrivilegedSession, loadSubmissionsCollection, loadingMoreSubmissions]);

  const loadMoreIssues = useCallback(async () => {
    if (!hasPrivilegedSession) return;
    await loadNextCollectionPage<ReportedIssue>({
      hasMore: hasMoreIssues,
      isLoadingMore: loadingMoreIssues,
      cursorRef: issuesCursorRef,
      setLoadingMore: setLoadingMoreIssues,
      setHasMore: setHasMoreIssues,
      setItems: setIssues,
      pageSize: ISSUES_PAGE_SIZE,
      cacheKey: 'admin:issues',
      persistSession: true,
      buildQuery: (cursor) =>
        query(
          collection(db, 'reported_issues'),
          orderBy('reportedAt', 'desc'),
          startAfter(cursor),
          limit(ISSUES_PAGE_SIZE),
        ),
      mapDoc: (d) => mapDocToIssue(d.id, d.data() as Record<string, unknown>),
      reloadFirstPage: async () => {
        await loadIssuesCollection(true);
        return issuesCursorRef.current;
      },
    });
  }, [hasMoreIssues, hasPrivilegedSession, loadIssuesCollection, loadingMoreIssues]);

  const loadMoreMessages = useCallback(async () => {
    if (!hasPrivilegedSession) return;
    await loadNextCollectionPage<ContactMessage>({
      hasMore: hasMoreMessages,
      isLoadingMore: loadingMoreMessages,
      cursorRef: messagesCursorRef,
      setLoadingMore: setLoadingMoreMessages,
      setHasMore: setHasMoreMessages,
      setItems: setMessages,
      pageSize: MESSAGES_PAGE_SIZE,
      cacheKey: 'admin:messages',
      persistSession: true,
      buildQuery: (cursor) =>
        query(
          collection(db, 'contact_messages'),
          orderBy('receivedAt', 'desc'),
          startAfter(cursor),
          limit(MESSAGES_PAGE_SIZE),
        ),
      mapDoc: (d) => mapDocToMessage(d.id, d.data() as Record<string, unknown>),
      reloadFirstPage: async () => {
        await loadMessagesCollection(true);
        return messagesCursorRef.current;
      },
    });
  }, [hasMoreMessages, hasPrivilegedSession, loadMessagesCollection, loadingMoreMessages]);

  const loadMoreAdmins = useCallback(async () => {
    if (!isSuperAdmin) return;
    await loadNextCollectionPage<AdminAccount>({
      hasMore: hasMoreAdmins,
      isLoadingMore: loadingMoreAdmins,
      cursorRef: adminsCursorRef,
      setLoadingMore: setLoadingMoreAdmins,
      setHasMore: setHasMoreAdmins,
      setItems: setAdmins,
      pageSize: ADMINS_PAGE_SIZE,
      cacheKey: 'super_admin:admins',
      persistSession: true,
      buildQuery: (cursor) =>
        query(
          collection(db, 'admins'),
          orderBy('createdAt', 'desc'),
          startAfter(cursor),
          limit(ADMINS_PAGE_SIZE),
        ),
      mapDoc: (docSnap) => {
        const data = docSnap.data();
        return {
          uid: docSnap.id,
          id: typeof data.id === 'string' && data.id ? data.id : docSnap.id,
          name: String(data.name ?? ''),
          email: String(data.email ?? ''),
          role: (data.role as AdminAccount['role']) ?? 'Events Moderator',
          department: String(data.department ?? ''),
          status: data.status === 'Suspended' ? 'Suspended' : 'Active',
          lastLogin: String(data.lastLogin ?? 'Never'),
        } as AdminAccount;
      },
      reloadFirstPage: async () => {
        await loadAdminsCollection(true);
        return adminsCursorRef.current;
      },
    });
  }, [hasMoreAdmins, isSuperAdmin, loadAdminsCollection, loadingMoreAdmins]);

  const loadMoreAuditLogs = useCallback(async () => {
    if (!isSuperAdmin || !hasMoreAuditLogs || loadingMoreAuditLogs) return;
    const cursor =
      auditLogsNextCursorRef.current ?? auditLogs[auditLogs.length - 1]?.rawTimestamp ?? null;
    if (!cursor) {
      await loadAuditLogsCollection(true);
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) return;

    setLoadingMoreAuditLogs(true);
    try {
      recordFirestoreRead('super_admin:logs', AUDIT_LOGS_PAGE_SIZE);
      const idToken = await currentUser.getIdToken(false);
      const res = await superAdminApi.listAuditLogs(idToken, AUDIT_LOGS_PAGE_SIZE, cursor);
      const fetched = (res.logs ?? []).map((entry) => ({
        ...entry,
        rawTimestamp: typeof entry.rawTimestamp === 'string'
          ? entry.rawTimestamp
          : typeof entry.timestamp === 'string'
            ? entry.timestamp
            : undefined,
        timestamp: formatFirestoreTimestamp(entry.timestamp),
      }));
      const nextHasMore = Boolean(res.hasMore);
      const nextCursor = nextHasMore
        ? res.nextCursor ?? fetched[fetched.length - 1]?.rawTimestamp ?? null
        : null;
      auditLogsNextCursorRef.current = nextCursor;
      setHasMoreAuditLogs(nextHasMore);
      setAuditLogs((prev) => {
        const merged = mergePaginatedUnique(prev, fetched);
        setCacheEntry<PaginatedCachePayload<AdminAuditLog>>(
          'super_admin:logs',
          { items: merged, hasMore: nextHasMore, nextCursor },
          true,
        );
        return merged;
      });
    } finally {
      setLoadingMoreAuditLogs(false);
    }
  }, [auditLogs, hasMoreAuditLogs, isSuperAdmin, loadAuditLogsCollection, loadingMoreAuditLogs]);

  // One-time guest-to-student bookmark migration on verified student sign-in;
  // immediately clears sessionStorage copy so bookmarks never leak to subsequent sessions.
  useEffect(() => {
    if (!studentUser || !isStudent || !emailVerified || !studentProfile) {
      migratedGuestUidRef.current = null;
      return;
    }
    if (migratedGuestUidRef.current === studentUser.uid) return;
    migratedGuestUidRef.current = studentUser.uid;

    const guestIds = readGuestSavedEventIds();
    const pendingGuestIds = mergeSavedEventIds(guestIds, visitorSavedIds);
    if (pendingGuestIds.length === 0) return;

    const existing = studentProfile.savedEventIds ?? [];
    const merged = mergeSavedEventIds(existing, pendingGuestIds);
    const hasNew = merged.length > existing.length;

    clearGuestSavedEventIds();
    setVisitorSavedIds([]);

    if (!hasNew) return;
    void updateDoc(doc(db, 'students', studentUser.uid), {
      savedEventIds: merged,
      savedCount: merged.length,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        updateLocalSavedEventIds(merged);
        showToast('Saved your guest bookmarks to your account', 'success');
      })
      .catch(() => {
        // Non-blocking: avoid breaking sign-in on transient write failure.
      });
  }, [
    emailVerified,
    isStudent,
    showToast,
    studentProfile,
    studentUser,
    updateLocalSavedEventIds,
    visitorSavedIds,
  ]);

  const savedEventIds = useMemo(() => {
    if (studentUser && isStudent && emailVerified && studentProfile) {
      return studentProfile.savedEventIds ?? [];
    }
    return visitorSavedIds;
  }, [studentUser, isStudent, emailVerified, studentProfile, visitorSavedIds]);

  const toggleBookmark = async (eventId: string) => {
    if (studentUser && isStudent && emailVerified && studentProfile) {
      const current = studentProfile.savedEventIds ?? [];
      const exists = current.includes(eventId);
      const next = exists ? current.filter((id) => id !== eventId) : mergeSavedEventIds(current, [eventId]);
      try {
        await updateDoc(doc(db, 'students', studentUser.uid), {
          savedEventIds: next,
          savedCount: next.length,
          updatedAt: serverTimestamp(),
        });
        updateLocalSavedEventIds(next);
        showToast(exists ? 'Removed from Saved Events' : 'Saved across your devices', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to sync bookmark', 'error');
      }
      return;
    }

    setVisitorSavedIds((prev) => {
      const exists = prev.includes(eventId);
      const next = exists
        ? prev.filter((id) => id !== eventId)
        : mergeSavedEventIds(prev, [eventId]);
      const persisted = writeGuestSavedEventIds(next);
      showToast(
        exists
          ? 'Removed from session shortlist'
          : 'Saved for this session · Sign in to sync across devices',
        'success',
      );
      return persisted;
    });
  };

  const trackEventView = useCallback(
    (eventId: string) => {
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver;
      if (
        hasPrivilegedSession ||
        isAutomated ||
        isLocalOrDevEnvironment(hostname, import.meta.env.DEV)
      ) {
        return;
      }
      if (!claimSessionEventView(eventId)) return;
      recordFirestoreWrite(1);
      const idempotencyKey = `view_${eventId}_${getOrCreateVisitorSessionId()}`;
      void publicMetricsApi.trackEventEngagement(eventId, 'view', idempotencyKey);
    },
    [hasPrivilegedSession],
  );

  const trackRegistrationClick = useCallback(
    (eventId: string) => {
      if (!eventId) return;
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver;
      if (
        hasPrivilegedSession ||
        isAutomated ||
        isLocalOrDevEnvironment(hostname, import.meta.env.DEV)
      ) {
        return;
      }
      const now = Date.now();
      const last = trackedClickTimersRef.current.get(eventId) ?? 0;
      if (now - last < 2000) return;
      trackedClickTimersRef.current.set(eventId, now);
      recordFirestoreWrite(1);
      const idempotencyKey = `click_${eventId}_${now}_${getOrCreateVisitorSessionId().slice(0, 8)}`;
      void publicMetricsApi.trackEventEngagement(eventId, 'click', idempotencyKey);
      setRawEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? { ...ev, clicks: ev.clicks + 1 } : ev)),
      );
    },
    [hasPrivilegedSession],
  );

  const patchDashboardStatsLocal = useCallback(
    (updater: (prev: DashboardStatsSummary) => DashboardStatsSummary) => {
      if (!loadedScopesRef.current.has('dashboard_stats')) return;
      setDashboardStats((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setCacheEntry(
          isSuperAdmin ? 'super_admin:dashboard_stats' : 'admin:dashboard_stats',
          next,
          true,
        );
        return next;
      });
    },
    [isSuperAdmin],
  );

  const patchAdminEventCache = useCallback(
    (updater: (items: CampusEvent[]) => CampusEvent[], singleEvent?: CampusEvent | null, deletedId?: string) => {
      patchCacheEntry<PaginatedCachePayload<CampusEvent>>(
        'events:admin',
        (cur) => ({ ...cur, items: updater(cur.items) }),
        true,
      );
      patchCacheEntry<PaginatedCachePayload<CampusEvent>>(
        'events:past:admin',
        (cur) => ({ ...cur, items: updater(cur.items) }),
        true,
      );
      if (singleEvent) {
        setCacheEntry(`events:single:admin:${singleEvent.id}`, singleEvent, true);
      } else if (deletedId) {
        invalidateCache(`events:single:admin:${deletedId}`);
      }
      invalidateCache('events:month:');
      invalidateCache('events:public');
      invalidateCache('public:bootstrap');
    },
    [],
  );

  const applyStudentStatusLocal = useCallback((uid: string, status: StudentProfileData['status']) => {
    let deltaActive = 0;
    setStudentsDirectory((prev) => {
      const next = prev.map((s) => {
        if (s.id !== uid) return s;
        if (s.status !== status) {
          deltaActive = status === 'Active' ? 1 : -1;
        }
        return { ...s, status };
      });
      patchCacheEntry<PaginatedCachePayload<StudentProfileData>>(
        'super_admin:students',
        (cur) => ({
          ...cur,
          items: cur.items.map((s) => (s.id === uid ? { ...s, status } : s)),
        }),
        true,
      );
      return next;
    });
    if (deltaActive !== 0) {
      setDashboardStats((prev) => {
        const nextActive = Math.max(0, prev.studentsActive + deltaActive);
        const nextSuspended = Math.max(0, prev.studentsTotal - nextActive);
        const updated = { ...prev, studentsActive: nextActive, studentsSuspended: nextSuspended };
        setCacheEntry('super_admin:dashboard_stats', updated, true);
        return updated;
      });
    }
  }, []);

  const applyAdminCreatedLocal = useCallback((created: AdminAccount) => {
    setAdmins((prev) => {
      const next = [created, ...prev.filter((a) => (a.uid ?? a.id) !== (created.uid ?? created.id))];
      patchCacheEntry<PaginatedCachePayload<AdminAccount>>(
        'super_admin:admins',
        (cur) => ({ ...cur, items: [created, ...cur.items.filter((a) => (a.uid ?? a.id) !== (created.uid ?? created.id))] }),
        true,
      );
      return next;
    });
  }, []);

  const applyAdminPatchedLocal = useCallback((uid: string, patch: Partial<AdminAccount>) => {
    setAdmins((prev) => {
      const next = prev.map((a) => ((a.uid ?? a.id) === uid ? { ...a, ...patch } : a));
      patchCacheEntry<PaginatedCachePayload<AdminAccount>>(
        'super_admin:admins',
        (cur) => ({
          ...cur,
          items: cur.items.map((a) => ((a.uid ?? a.id) === uid ? { ...a, ...patch } : a)),
        }),
        true,
      );
      return next;
    });
  }, []);

  const applyAdminDeletedLocal = useCallback((uid: string) => {
    setAdmins((prev) => {
      const next = prev.filter((a) => (a.uid ?? a.id) !== uid);
      patchCacheEntry<PaginatedCachePayload<AdminAccount>>(
        'super_admin:admins',
        (cur) => ({
          ...cur,
          items: cur.items.filter((a) => (a.uid ?? a.id) !== uid),
        }),
        true,
      );
      return next;
    });
  }, []);

  const applyPublicBannerLocal = useCallback((patch: Partial<PlatformSettings>) => {
    setPlatformSettings((prev) => {
      const next = { ...prev, ...patch };
      setCacheEntry('super_admin:platform_settings', next, true);
      setCacheEntry('public_config:global', next, true);
      return next;
    });
    invalidateCache('public:bootstrap');
  }, []);

  const applyAnalyticsResetLocal = useCallback((resetEventCounters: boolean, resetAt?: string) => {
    const nextAnalytics: PlatformAnalyticsSummary = {
      totalPageViews: 0,
      uniqueVisitors: 0,
      resetAt: resetAt || new Date().toISOString(),
    };
    setPlatformAnalytics(nextAnalytics);
    setCacheEntry('admin:platform_analytics', nextAnalytics, true);
    if (resetEventCounters) {
      setRawEvents((prev) => prev.map((ev) => ({ ...ev, views: 0, clicks: 0 })));
      setRawPastEvents((prev) => prev.map((ev) => ({ ...ev, views: 0, clicks: 0 })));
      patchCacheEntry<PaginatedCachePayload<CampusEvent>>(
        'events:admin',
        (cur) => ({ ...cur, items: cur.items.map((ev) => ({ ...ev, views: 0, clicks: 0 })) }),
        true,
      );
      patchCacheEntry<PaginatedCachePayload<CampusEvent>>(
        'events:past:admin',
        (cur) => ({ ...cur, items: cur.items.map((ev) => ({ ...ev, views: 0, clicks: 0 })) }),
        true,
      );
      invalidateCache('events:single:');
    }
    invalidateCache('public:bootstrap');
  }, []);

  const applyAuditLogsLocal = useCallback(
    (
      items: AdminAuditLog[],
      hasMore: boolean,
      append = false,
      nextCursor?: string | null,
    ) => {
      const normalized = items.map((entry) => ({
        ...entry,
        rawTimestamp:
          typeof entry.rawTimestamp === 'string'
            ? entry.rawTimestamp
            : typeof entry.timestamp === 'string'
              ? entry.timestamp
              : undefined,
      }));
      const effectiveCursor = hasMore
        ? nextCursor ?? normalized[normalized.length - 1]?.rawTimestamp ?? null
        : null;
      auditLogsNextCursorRef.current = effectiveCursor;
      setAuditLogs((prev) => {
        const next = append ? mergePaginatedUnique(prev, normalized) : normalized;
        setCacheEntry<PaginatedCachePayload<AdminAuditLog>>(
          'super_admin:logs',
          { items: next, hasMore, nextCursor: effectiveCursor },
          true,
        );
        return next;
      });
      setHasMoreAuditLogs(hasMore);
      loadedScopesRef.current.add('logs');
    },
    [],
  );

  const syncFeaturedOrderDoc = async (
    nextOrder: string[],
    intervalSec = featuredConfig.featuredAutoplayIntervalSec,
  ) => {
    const cleanOrder = Array.from(new Set(nextOrder.filter(Boolean))).slice(0, 100);
    const cleanInterval = clampAutoplaySeconds(intervalSec);
    await withPrivilegedTokenRetry(auth.currentUser, () =>
      setDoc(
        doc(db, 'public_config', 'featured'),
        {
          featuredEventOrder: cleanOrder,
          featuredAutoplayIntervalSec: cleanInterval,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    );
    const nextCfg = {
      featuredEventOrder: cleanOrder,
      featuredAutoplayIntervalSec: cleanInterval,
    };
    setFeaturedConfig(nextCfg);
    setCacheEntry('public_config:featured', nextCfg, true);
    invalidateCache('public:bootstrap');
    const idToken = await auth.currentUser?.getIdToken(false).catch(() => '');
    if (idToken) {
      await publicMetricsApi.invalidatePublicCache(idToken);
    }
  };

  const addEvent = async (
    eventInput: Omit<CampusEvent, 'id' | 'views' | 'clicks'>,
  ): Promise<CampusEvent> => {
    const dateError = validateEventDateRange(
      eventInput.startDateTime || eventInput.isoDate,
      eventInput.endDateTime,
    );
    if (dateError) {
      throw new Error(dateError);
    }
    const ref = doc(collection(db, 'events'));
    const sanitizedPoster =
      eventInput.posterUrl && eventInput.posterUrl.startsWith('http')
        ? eventInput.posterUrl
        : '';

    await withPrivilegedTokenRetry(auth.currentUser, () => {
      const docPayload = stripUndefined({
        ...eventInput,
        id: ref.id,
        posterUrl: sanitizedPoster,
        views: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: auth.currentUser?.uid,
      });
      return setDoc(ref, docPayload);
    });
    const createdEvent: CampusEvent = {
      ...eventInput,
      id: ref.id,
      posterUrl: sanitizedPoster,
      views: 0,
      clicks: 0,
    };
    setRawEvents((prev) =>
      [...prev, createdEvent].sort((a, b) =>
        (a.isoDate || '9999-99-99').localeCompare(b.isoDate || '9999-99-99'),
      ),
    );
    patchAdminEventCache(
      (items) =>
        [...items.filter((e) => e.id !== ref.id), createdEvent].sort((a, b) =>
          (a.isoDate || '9999-99-99').localeCompare(b.isoDate || '9999-99-99'),
        ),
      createdEvent,
    );
    patchDashboardStatsLocal((prev) => {
      const isCompleted = createdEvent.lifecycleStatus === 'Completed';
      return {
        ...prev,
        eventsActive: prev.eventsActive + (isCompleted ? 0 : 1),
        eventsPast: prev.eventsPast + (isCompleted ? 1 : 0),
        eventsPublished: prev.eventsPublished + (createdEvent.publishState === 'Published' ? 1 : 0),
        eventsScheduled: prev.eventsScheduled + (createdEvent.publishState === 'Scheduled' ? 1 : 0),
        eventsDraft: prev.eventsDraft + (createdEvent.publishState === 'Draft' ? 1 : 0),
        eventsOdAvailable: prev.eventsOdAvailable + (createdEvent.odStatus === 'available' ? 1 : 0),
      };
    });
    if (isEligibleForFeaturedCarousel(createdEvent)) {
      await syncFeaturedOrderDoc([...featuredConfig.featuredEventOrder, ref.id]);
    }
    await logAdminAction(
      `${eventInput.publishState === 'Published' ? 'Published' : eventInput.publishState === 'Scheduled' ? 'Scheduled' : 'Saved Draft'} Event: ${eventInput.title}`,
      `${eventInput.title} (${ref.id})`,
    );
    if (eventInput.publishState === 'Published') {
      triggerAutoPush({ triggerType: 'new_event', eventId: ref.id });
    }
    showToast(`Event "${eventInput.title}" ${eventInput.publishState.toLowerCase()}`, 'success');
    return createdEvent;
  };

  const cleanupUnusedMedia = async (
    publicId?: string,
    ignore?: { ignoreCollection?: string; ignoreDocId?: string },
  ) => {
    if (!publicId || !auth.currentUser) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      await mediaApi.deleteIfUnreferenced(idToken, {
        publicId,
        ...(ignore?.ignoreCollection && ignore?.ignoreDocId
          ? {
              ignoreCollection: ignore.ignoreCollection,
              ignoreDocId: ignore.ignoreDocId,
            }
          : {}),
      });
    } catch {
      // Non-blocking cleanup: never interrupt saved Firestore state
    }
  };

  const updateEvent = async (id: string, patch: Partial<CampusEvent>) => {
    const previous = rawEvents.find((e) => e.id === id) ?? rawPastEvents.find((e) => e.id === id);
    const cleanPatch: Partial<CampusEvent> = { ...patch };
    if (typeof cleanPatch.posterUrl === 'string' && cleanPatch.posterUrl && !cleanPatch.posterUrl.startsWith('http')) {
      cleanPatch.posterUrl = '';
    }
    delete cleanPatch.id;

    const mergedNext = previous ? ({ ...previous, ...cleanPatch } as CampusEvent) : null;
    if (
      'startDateTime' in cleanPatch ||
      'endDateTime' in cleanPatch ||
      'isoDate' in cleanPatch
    ) {
      const startToCheck =
        mergedNext?.startDateTime ||
        cleanPatch.startDateTime ||
        mergedNext?.isoDate ||
        cleanPatch.isoDate;
      const endToCheck =
        'endDateTime' in cleanPatch ? cleanPatch.endDateTime : mergedNext?.endDateTime;
      const dateError = validateEventDateRange(startToCheck, endToCheck);
      if (dateError) {
        throw new Error(dateError);
      }
    }
    if (
      mergedNext &&
      (mergedNext.publishState !== 'Published' ||
        mergedNext.lifecycleStatus === 'Cancelled' ||
        mergedNext.lifecycleStatus === 'Completed')
    ) {
      cleanPatch.featured = false;
    }

    const firestorePatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    for (const [k, v] of Object.entries(cleanPatch)) {
      firestorePatch[k] = v === undefined ? deleteField() : v;
    }

    await withPrivilegedTokenRetry(auth.currentUser, () =>
      updateDoc(doc(db, 'events', id), firestorePatch),
    );
    if (mergedNext) {
      const nextEv = { ...mergedNext, ...cleanPatch } as CampusEvent;
      setRawEvents((prev) =>
        prev
          .map((ev) => (ev.id === id ? nextEv : ev))
          .sort((a, b) =>
            (a.isoDate || '9999-99-99').localeCompare(b.isoDate || '9999-99-99'),
          ),
      );
      setRawPastEvents((prev) => prev.map((ev) => (ev.id === id ? nextEv : ev)));
      patchAdminEventCache((items) => items.map((ev) => (ev.id === id ? nextEv : ev)), nextEv);
    } else {
      invalidateCache('events:');
      invalidateCache('public:bootstrap');
    }
    if (mergedNext && previous) {
      const nextEv = { ...mergedNext, ...cleanPatch } as CampusEvent;
      const wasCompleted = previous.lifecycleStatus === 'Completed';
      const isCompleted = nextEv.lifecycleStatus === 'Completed';
      patchDashboardStatsLocal((prevStats) => ({
        ...prevStats,
        eventsActive: Math.max(
          0,
          prevStats.eventsActive + (wasCompleted && !isCompleted ? 1 : !wasCompleted && isCompleted ? -1 : 0),
        ),
        eventsPast: Math.max(
          0,
          prevStats.eventsPast + (!wasCompleted && isCompleted ? 1 : wasCompleted && !isCompleted ? -1 : 0),
        ),
        eventsPublished: Math.max(
          0,
          prevStats.eventsPublished +
            (nextEv.publishState === 'Published' ? 1 : 0) -
            (previous.publishState === 'Published' ? 1 : 0),
        ),
        eventsScheduled: Math.max(
          0,
          prevStats.eventsScheduled +
            (nextEv.publishState === 'Scheduled' ? 1 : 0) -
            (previous.publishState === 'Scheduled' ? 1 : 0),
        ),
        eventsDraft: Math.max(
          0,
          prevStats.eventsDraft +
            (nextEv.publishState === 'Draft' ? 1 : 0) -
            (previous.publishState === 'Draft' ? 1 : 0),
        ),
        eventsOdAvailable: Math.max(
          0,
          prevStats.eventsOdAvailable +
            (nextEv.odStatus === 'available' ? 1 : 0) -
            (previous.odStatus === 'available' ? 1 : 0),
        ),
      }));
    } else if (!mergedNext) {
      invalidateCache('admin:dashboard_stats');
    }

    if (mergedNext) {
      const stillEligible = isEligibleForFeaturedCarousel({
        ...mergedNext,
        featured: cleanPatch.featured ?? mergedNext.featured,
      });
      const currentOrder = featuredConfig.featuredEventOrder;
      if (!stillEligible && currentOrder.includes(id)) {
        await syncFeaturedOrderDoc(currentOrder.filter((fid) => fid !== id));
      } else if (stillEligible && !currentOrder.includes(id)) {
        await syncFeaturedOrderDoc([...currentOrder, id]);
      }
    }

    if (
      previous?.posterPublicId &&
      'posterPublicId' in cleanPatch &&
      cleanPatch.posterPublicId !== previous.posterPublicId
    ) {
      void cleanupUnusedMedia(previous.posterPublicId);
    }

    await logAdminAction(
      `Updated Event ${cleanPatch.title ? `"${cleanPatch.title}"` : id}`,
      `${cleanPatch.title ?? previous?.title ?? id} (${id})`,
    );
    if (mergedNext?.publishState === 'Published') {
      if (previous?.publishState !== 'Published') {
        triggerAutoPush({ triggerType: 'new_event', eventId: id });
      }
      if (
        cleanPatch.odStatus &&
        cleanPatch.odStatus !== previous?.odStatus &&
        (cleanPatch.odStatus === 'available' || cleanPatch.odStatus === 'none')
      ) {
        triggerAutoPush({ triggerType: 'od_update', eventId: id });
      }
    }
    showToast('Event updated', 'success');
  };

  const cancelEvent = async (id: string) => {
    const target = rawEvents.find((e) => e.id === id);
    if (target?.lifecycleStatus === 'Cancelled') {
      return;
    }
    await withPrivilegedTokenRetry(auth.currentUser, () =>
      updateDoc(doc(db, 'events', id), {
        lifecycleStatus: 'Cancelled',
        featured: false,
        updatedAt: serverTimestamp(),
      }),
    );
    setRawEvents((prev) =>
      prev.map((ev) =>
        ev.id === id ? { ...ev, lifecycleStatus: 'Cancelled', featured: false } : ev,
      ),
    );
    patchAdminEventCache(
      (items) =>
        items.map((ev) =>
          ev.id === id ? { ...ev, lifecycleStatus: 'Cancelled', featured: false } : ev,
        ),
      target ? { ...target, lifecycleStatus: 'Cancelled', featured: false } : null,
    );
    if (featuredConfig.featuredEventOrder.includes(id)) {
      await syncFeaturedOrderDoc(featuredConfig.featuredEventOrder.filter((fid) => fid !== id));
    }
    await logAdminAction(
      `Cancelled Event: ${target?.title ?? id}`,
      `${target?.title ?? id} (${id})`,
    );
    showToast('Event marked Cancelled');
  };

  const deleteEvent = async (id: string) => {
    const target = rawEvents.find((e) => e.id === id) ?? rawPastEvents.find((e) => e.id === id);
    const resolvedPublicId =
      target?.posterPublicId?.trim() || extractCloudinaryPublicId(target?.posterUrl);

    await withPrivilegedTokenRetry(auth.currentUser, () => deleteDoc(doc(db, 'events', id)));
    setRawEvents((prev) => prev.filter((ev) => ev.id !== id));
    setRawPastEvents((prev) => prev.filter((ev) => ev.id !== id));
    patchAdminEventCache((items) => items.filter((ev) => ev.id !== id), null, id);
    if (target) {
      const wasCompleted = target.lifecycleStatus === 'Completed';
      patchDashboardStatsLocal((prevStats) => ({
        ...prevStats,
        eventsActive: Math.max(0, prevStats.eventsActive - (wasCompleted ? 0 : 1)),
        eventsPast: Math.max(0, prevStats.eventsPast - (wasCompleted ? 1 : 0)),
        eventsPublished: Math.max(
          0,
          prevStats.eventsPublished - (target.publishState === 'Published' ? 1 : 0),
        ),
        eventsScheduled: Math.max(
          0,
          prevStats.eventsScheduled - (target.publishState === 'Scheduled' ? 1 : 0),
        ),
        eventsDraft: Math.max(0, prevStats.eventsDraft - (target.publishState === 'Draft' ? 1 : 0)),
        eventsOdAvailable: Math.max(
          0,
          prevStats.eventsOdAvailable - (target.odStatus === 'available' ? 1 : 0),
        ),
      }));
    } else {
      invalidateCache('admin:dashboard_stats');
    }

    if (featuredConfig.featuredEventOrder.includes(id)) {
      await syncFeaturedOrderDoc(featuredConfig.featuredEventOrder.filter((fid) => fid !== id));
    }

    if (resolvedPublicId) {
      await cleanupUnusedMedia(resolvedPublicId, {
        ignoreCollection: 'events',
        ignoreDocId: id,
      });
    }

    if (auth.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken();
        await publicMetricsApi.invalidatePublicCache(idToken);
      } catch {
        // Non-blocking cache invalidation
      }
    }

    await logAdminAction(
      `Deleted Event: ${target?.title ?? id}`,
      `${target?.title ?? id} (${id})`,
    );
    showToast('Event and unused poster deleted');
  };

  const toggleEventFeatured = async (id: string, featured: boolean) => {
    const target = rawEvents.find((e) => e.id === id);
    if (target && target.featured === featured) {
      return;
    }
    if (
      featured &&
      target &&
      (target.publishState !== 'Published' ||
        target.lifecycleStatus === 'Cancelled' ||
        target.lifecycleStatus === 'Completed')
    ) {
      showToast('Only active published events can be featured', 'error');
      return;
    }

    const simulatedEvents = rawEvents.map((ev) => (ev.id === id ? { ...ev, featured } : ev));
    const candidateOrder = featured
      ? featuredConfig.featuredEventOrder.includes(id)
        ? featuredConfig.featuredEventOrder
        : [...featuredConfig.featuredEventOrder, id]
      : featuredConfig.featuredEventOrder.filter((fid) => fid !== id);
    const cleanOrder = normalizeFeaturedOrderIds(simulatedEvents, candidateOrder);
    const intervalSec = clampAutoplaySeconds(featuredConfig.featuredAutoplayIntervalSec);

    await withPrivilegedTokenRetry(auth.currentUser, () => {
      const batch = writeBatch(db);
      batch.update(doc(db, 'events', id), {
        featured,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'public_config', 'featured'),
        {
          featuredEventOrder: cleanOrder,
          featuredAutoplayIntervalSec: intervalSec,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return batch.commit();
    });
    setRawEvents((prev) => prev.map((ev) => (ev.id === id ? { ...ev, featured } : ev)));
    patchAdminEventCache(
      (items) => items.map((ev) => (ev.id === id ? { ...ev, featured } : ev)),
      target ? { ...target, featured } : null,
    );

    const nextCfg = {
      featuredEventOrder: cleanOrder,
      featuredAutoplayIntervalSec: intervalSec,
    };
    setFeaturedConfig(nextCfg);
    setCacheEntry('public_config:featured', nextCfg, true);

    const idToken = await auth.currentUser?.getIdToken(false).catch(() => '');
    if (idToken) {
      await publicMetricsApi.invalidatePublicCache(idToken);
    }

    await logAdminAction(
      `${featured ? 'Featured' : 'Removed from Featured'}: ${target?.title ?? id}`,
      `${target?.title ?? id} (${id})`,
    );
    showToast(
      featured
        ? `"${target?.title ?? 'Event'}" added to Featured Carousel`
        : `"${target?.title ?? 'Event'}" removed from Featured Carousel`,
      'success',
    );
  };

  const reorderFeaturedEvents = async (orderedIds: string[]) => {
    const cleanOrder = normalizeFeaturedOrderIds(rawEvents, orderedIds);
    if (cleanOrder.join('\u0001') === featuredConfig.featuredEventOrder.join('\u0001')) {
      return;
    }
    await syncFeaturedOrderDoc(cleanOrder);
    await logAdminAction(
      `Reordered Featured Events carousel (${cleanOrder.length} active)`,
      'Featured Carousel Order',
    );
    showToast('Featured Events display order saved', 'success');
  };

  const updateFeaturedAutoplayInterval = async (seconds: number) => {
    const clean = clampAutoplaySeconds(seconds);
    if (clean === featuredConfig.featuredAutoplayIntervalSec) {
      return;
    }
    await syncFeaturedOrderDoc(featuredConfig.featuredEventOrder, clean);
    await logAdminAction(
      `Updated Featured Carousel autoplay interval -> ${clean}s`,
      'Featured Carousel Settings',
    );
    showToast(`Autoplay interval set to ${clean}s`, 'success');
  };

  const updateEventOdStatus = async (id: string, odStatus: OdStatus) => {
    const target = rawEvents.find((e) => e.id === id);
    if (target && target.odStatus === odStatus) {
      return;
    }
    await withPrivilegedTokenRetry(auth.currentUser, () =>
      updateDoc(
        doc(db, 'events', id),
        stripUndefined({
          odStatus,
          updatedAt: serverTimestamp(),
        }),
      ),
    );
    setRawEvents((prev) =>
      prev.map((ev) => (ev.id === id ? { ...ev, odStatus } : ev)),
    );
    patchAdminEventCache(
      (items) => items.map((ev) => (ev.id === id ? { ...ev, odStatus } : ev)),
      target ? { ...target, odStatus } : null,
    );
    if (target) {
      const delta = (odStatus === 'available' ? 1 : 0) - (target.odStatus === 'available' ? 1 : 0);
      if (delta !== 0) {
        patchDashboardStatsLocal((prevStats) => ({
          ...prevStats,
          eventsOdAvailable: Math.max(0, prevStats.eventsOdAvailable + delta),
        }));
      }
    }
    await logAdminAction(
      `Updated OD Status -> ${odStatus} (${target?.title ?? id})`,
      `${target?.title ?? id} (${id})`,
    );
    if (
      target?.publishState === 'Published' &&
      target?.odStatus !== odStatus &&
      (odStatus === 'available' || odStatus === 'none')
    ) {
      triggerAutoPush({ triggerType: 'od_update', eventId: id });
    }
    showToast('OD status updated', 'success');
  };

  const submitPublicEvent = async (
    sub: Omit<EventSubmission, 'id' | 'status' | 'submittedAt'>,
  ) => {
    // Enforce live public event intake status for non-admin sessions so stale open tabs
    // receive an immediate, clear error before hitting Firestore write rules.
    if (!hasPrivilegedSession) {
      let intakeOpen = platformSettings.studentSubmissionsOpen;
      try {
        const liveSnap = await getDocFromServer(doc(db, 'public_config', 'global'));
        if (liveSnap.exists()) {
          const data = liveSnap.data() as Record<string, unknown>;
          if (typeof data.studentSubmissionsOpen === 'boolean') {
            intakeOpen = data.studentSubmissionsOpen;
            if (intakeOpen !== platformSettings.studentSubmissionsOpen) {
              setPlatformSettings((prev) => ({ ...prev, studentSubmissionsOpen: intakeOpen }));
            }
          }
        }
      } catch {
        // Fallback to local state; authoritative firestore.rules still enforces on write.
      }
      if (!intakeOpen) {
        throw new Error('Public event submissions are currently paused by administrators.');
      }
    }

    const trimmedDateLabel = (sub.dateLabel || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedDateLabel) && !isValidIsoCalendarDate(trimmedDateLabel)) {
      throw new Error('Enter a valid event date (YYYY-MM-DD).');
    }

    const ref = doc(collection(db, 'event_submissions'));
    const submittedAt = new Date().toISOString();
    // Enforce text-only student event submissions (posters are uploaded exclusively by admins).
    const payload: Record<string, unknown> = {
      ...sub,
      id: ref.id,
      submittedByUid: auth.currentUser?.uid,
      status: 'Pending Review',
      submittedAt,
    };
    delete payload.posterUrl;
    delete payload.posterPublicId;
    try {
      await setDoc(ref, stripUndefined(payload));
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied' && !hasPrivilegedSession) {
        throw new Error(
          'Public event submissions are currently paused or your session lacks permission.',
        );
      }
      throw err;
    }
    showToast('Event submitted for admin review', 'success');
  };

  const reviewSubmission = async (id: string, decision: 'Approved' | 'Rejected') => {
    const target = submissions.find((s) => s.id === id);
    await updateDoc(
      doc(db, 'event_submissions', id),
      stripUndefined({
        status: decision,
        reviewedAt: new Date().toISOString(),
        reviewedBy: auth.currentUser?.uid,
      }),
    );
    setSubmissions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: decision } : s)),
    );
    patchCacheEntry<PaginatedCachePayload<EventSubmission>>(
      'admin:submissions',
      (cur) => ({
        ...cur,
        items: cur.items.map((s) => (s.id === id ? { ...s, status: decision } : s)),
      }),
      true,
    );
    if (target?.status === 'Pending Review') {
      patchDashboardStatsLocal((prevStats) => ({
        ...prevStats,
        pendingSubmissions: Math.max(0, prevStats.pendingSubmissions - 1),
      }));
    }

    if (decision === 'Approved' && target) {
      const initials = target.organizer
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      await addEvent({
        title: target.title,
        organizer: target.organizer,
        organizerInitials: initials || '',
        category: target.category,
        dateLabel: target.dateLabel,
        isoDate: '',
        timeLabel: target.timeLabel,
        venue: target.venue,
        registrationDeadline: target.dateLabel ? `${target.dateLabel} · 12:00 PM` : '',
        prizeOrFee: '',
        odStatus: target.odRequested,
        lifecycleStatus: 'Upcoming',
        publishState: 'Published',
        featured: false,
        posterUrl: target.posterUrl ?? '',
        posterPublicId: target.posterPublicId,
        description: target.description,
        schedule:
          target.timeLabel || target.venue
            ? [{ time: target.timeLabel, title: 'Main Session', detail: target.venue }]
            : [],
        rules: [],
        registrationUrl: '',
      });
      await logAdminAction(
        `Approved submission: ${target.title}`,
        `${target.title} (${id})`,
      );
    } else {
      if (target?.posterPublicId) {
        void cleanupUnusedMedia(target.posterPublicId);
      }
      await logAdminAction(
        `Rejected submission: ${target?.title ?? id}`,
        `${target?.title ?? id} (${id})`,
      );
      showToast('Submission rejected');
    }
  };

  const reportIssue = async (
    issue: Omit<ReportedIssue, 'id' | 'status' | 'reportedAt' | 'priority'>,
  ) => {
    const ref = doc(collection(db, 'reported_issues'));
    await setDoc(
      ref,
      stripUndefined({
        ...issue,
        id: ref.id,
        reportedByUid: auth.currentUser?.uid,
        priority: 'Medium',
        status: 'Open',
        reportedAt: new Date().toISOString(),
      }),
    );
    showToast('Issue report logged for moderators', 'success');
  };

  const updateIssueStatus = async (id: string, status: ReportedIssue['status']) => {
    const currentIssue = issues.find((i) => i.id === id);
    if (currentIssue?.status === status) {
      return;
    }
    await updateDoc(doc(db, 'reported_issues', id), { status });
    setIssues((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)));
    patchCacheEntry<PaginatedCachePayload<ReportedIssue>>(
      'admin:issues',
      (cur) => ({
        ...cur,
        items: cur.items.map((i) => (i.id === id ? { ...i, status } : i)),
      }),
      true,
    );
    if (currentIssue) {
      const wasResolved = currentIssue.status === 'Resolved';
      const isResolved = status === 'Resolved';
      if (wasResolved !== isResolved) {
        const delta = isResolved ? -1 : 1;
        patchDashboardStatsLocal((prevStats) => ({
          ...prevStats,
          unresolvedIssues: Math.max(0, prevStats.unresolvedIssues + delta),
          highIssues:
            currentIssue.priority === 'High'
              ? Math.max(0, prevStats.highIssues + delta)
              : prevStats.highIssues,
        }));
      }
    }
    await logAdminAction(`Updated Issue ${id} -> ${status}`, `Issue (${id})`);
    showToast(`Issue marked ${status}`, 'success');
  };

  const sendContactMessage = async (
    msg: Omit<ContactMessage, 'id' | 'status' | 'receivedAt'>,
  ) => {
    const idToken = auth.currentUser
      ? await auth.currentUser.getIdToken(false).catch(() => null)
      : null;
    await publicMetricsApi.submitContactMessage(
      {
        senderName: msg.senderName,
        senderEmail: msg.senderEmail,
        category: msg.category,
        subject: msg.subject,
        message: msg.message,
      },
      idToken,
    );
    showToast('Message sent to the Campus Events team', 'success');
  };

  const updateMessageStatus = async (id: string, status: ContactMessage['status']) => {
    const currentMessage = messages.find((m) => m.id === id);
    if (currentMessage?.status === status) {
      return;
    }
    await updateDoc(doc(db, 'contact_messages', id), { status });
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
    patchCacheEntry<PaginatedCachePayload<ContactMessage>>(
      'admin:messages',
      (cur) => ({
        ...cur,
        items: cur.items.map((m) => (m.id === id ? { ...m, status } : m)),
      }),
      true,
    );
    if (currentMessage) {
      const delta = (status === 'Unread' ? 1 : 0) - (currentMessage.status === 'Unread' ? 1 : 0);
      if (delta !== 0) {
        patchDashboardStatsLocal((prevStats) => ({
          ...prevStats,
          unreadMessages: Math.max(0, prevStats.unreadMessages + delta),
        }));
      }
    }
  };

  const toggleCategory = async (id: string) => {
    if (!isSuperAdmin) {
      throw new Error('Forbidden: Super Admin access required to modify categories.');
    }
    const target = categories.find((c) => c.id === id);
    if (!target) return;
    await updateDoc(doc(db, 'categories', id), {
      enabled: !target.enabled,
      updatedAt: serverTimestamp(),
    });
    setCategories((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, enabled: !target.enabled } : c));
      setCacheEntry('categories:list', next, true);
      return next;
    });
    invalidateCache('public:bootstrap');
    await logAdminAction(
      `${!target.enabled ? 'Enabled' : 'Disabled'} category: ${target.name}`,
      `${target.name} (${id})`,
    );
    showToast('Category visibility updated');
  };

  const addCategory = async (name: string, description: string) => {
    if (!isSuperAdmin) {
      throw new Error('Forbidden: Super Admin access required to create categories.');
    }
    if (!name.trim()) return;
    const trimmed = name.trim();
    const desc = description.trim() || 'Campus event category';
    const ref = doc(collection(db, 'categories'));
    await setDoc(ref, {
      id: ref.id,
      name: trimmed,
      description: desc,
      enabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setCategories((prev) => {
      const next = [...prev, { id: ref.id, name: trimmed, description: desc, enabled: true }].sort(
        (a, b) => a.name.localeCompare(b.name),
      );
      setCacheEntry('categories:list', next, true);
      return next;
    });
    invalidateCache('public:bootstrap');
    await logAdminAction(`Added category: ${trimmed}`, `${trimmed} (${ref.id})`);
    showToast(`Added category "${trimmed}"`, 'success');
  };

  const addClub = async (
    clubInput: Omit<CampusClub, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CampusClub> => {
    const clean = sanitizeClubInput(clubInput);
    const ref = doc(collection(db, 'clubs'));
    await setDoc(
      ref,
      stripUndefined({
        ...clean,
        id: ref.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: auth.currentUser?.uid,
      }),
    );
    const createdClub: CampusClub = {
      ...clean,
      id: ref.id,
    };
    setClubs((prev) => [...prev, createdClub].sort((a, b) => a.name.localeCompare(b.name)));
    if (createdClub.publishState === 'Published') {
      setPublicClubs((prev) =>
        [...prev.filter((c) => c.id !== ref.id), createdClub].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
    }
    patchCacheEntry<PaginatedCachePayload<CampusClub>>(
      'clubs:admin',
      (cur) => ({
        ...cur,
        items: [...cur.items.filter((c) => c.id !== ref.id), createdClub].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      }),
      true,
    );
    setCacheEntry(`clubs:single:admin:${ref.id}`, createdClub, true);
    invalidateCache('clubs:public');
    invalidateCache('public:bootstrap');
    void auth.currentUser
      ?.getIdToken()
      .then((token) => publicMetricsApi.invalidatePublicCache(token))
      .catch(() => undefined);
    patchDashboardStatsLocal((prevStats) => ({
      ...prevStats,
      clubsTotal: prevStats.clubsTotal + 1,
    }));
    await logAdminAction(
      `${clean.publishState === 'Published' ? 'Published' : 'Saved Draft'} Club: ${clean.name}`,
      `${clean.name} (${ref.id})`,
    );
    if (clean.publishState === 'Published' && clean.recruitmentStatus === 'Recruiting Now') {
      triggerAutoPush({ triggerType: 'club_recruitment', clubId: ref.id });
    }
    showToast(
      `Club "${clean.name}" ${clean.publishState === 'Published' ? 'published' : 'saved as draft'}`,
      'success',
    );
    return createdClub;
  };

  const updateClub = async (id: string, patch: Partial<CampusClub>) => {
    const previous = clubs.find((c) => c.id === id);
    const mergedRaw = {
      ...(previous ?? {
        name: patch.name ?? '',
        recruitmentStatus: 'Not Recruiting' as const,
        publishState: 'Published' as const,
      }),
      ...patch,
    };
    const clean = sanitizeClubInput(mergedRaw);
    const firestorePayload: Record<string, unknown> = {
      id,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser?.uid ?? null,
    };
    for (const [k, v] of Object.entries(clean)) {
      firestorePayload[k] = v === undefined ? deleteField() : v;
    }
    await setDoc(doc(db, 'clubs', id), firestorePayload, { merge: true });
    const updatedClub = { ...clean, id } as CampusClub;
    setClubs((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, ...clean, id } : c))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    setPublicClubs((prev) => {
      if (clean.publishState !== 'Published') {
        return prev.filter((c) => c.id !== id);
      }
      const nextList = prev.some((c) => c.id === id)
        ? prev.map((c) => (c.id === id ? { ...c, ...clean, id } : c))
        : [...prev, updatedClub];
      return nextList.sort((a, b) => a.name.localeCompare(b.name));
    });
    patchCacheEntry<PaginatedCachePayload<CampusClub>>(
      'clubs:admin',
      (cur) => ({
        ...cur,
        items: cur.items
          .map((c) => (c.id === id ? { ...c, ...clean, id } : c))
          .sort((a, b) => a.name.localeCompare(b.name)),
      }),
      true,
    );
    setCacheEntry(`clubs:single:admin:${id}`, updatedClub, true);
    invalidateCache('clubs:public');
    invalidateCache('public:bootstrap');
    void auth.currentUser
      ?.getIdToken()
      .then((token) => publicMetricsApi.invalidatePublicCache(token))
      .catch(() => undefined);
    await logAdminAction(`Updated Club: ${clean.name}`, `${clean.name} (${id})`);
    if (clean.publishState === 'Published' && clean.recruitmentStatus === 'Recruiting Now') {
      triggerAutoPush({ triggerType: 'club_recruitment', clubId: id });
    }
    showToast(`Club "${clean.name}" updated`, 'success');
  };

  const deleteClub = async (id: string) => {
    const target = clubs.find((c) => c.id === id);
    await deleteDoc(doc(db, 'clubs', id));
    setClubs((prev) => prev.filter((c) => c.id !== id));
    setPublicClubs((prev) => prev.filter((c) => c.id !== id));
    patchCacheEntry<PaginatedCachePayload<CampusClub>>(
      'clubs:admin',
      (cur) => ({ ...cur, items: cur.items.filter((c) => c.id !== id) }),
      true,
    );
    invalidateCache(`clubs:single:admin:${id}`);
    invalidateCache('clubs:public');
    invalidateCache('public:bootstrap');
    void auth.currentUser
      ?.getIdToken()
      .then((token) => publicMetricsApi.invalidatePublicCache(token))
      .catch(() => undefined);
    patchDashboardStatsLocal((prevStats) => ({
      ...prevStats,
      clubsTotal: Math.max(0, prevStats.clubsTotal - 1),
    }));
    await logAdminAction(
      `Deleted Club: ${target?.name ?? id}`,
      `${target?.name ?? id} (${id})`,
    );
    showToast('Club deleted');
  };

  const updatePlatformSettings = async (
    patch: Partial<PlatformSettings>,
    options?: { syncRemote?: boolean },
  ) => {
    if (!isSuperAdmin) {
      throw new Error('Forbidden: Super Admin access required to update platform settings.');
    }
    const changedKeys = (Object.keys(patch) as Array<keyof PlatformSettings>).filter(
      (k) => patch[k] !== undefined && patch[k] !== platformSettings[k],
    );
    if (changedKeys.length === 0) {
      return;
    }

    const merged = mergePlatformSettings(platformSettings, patch);

    const syncRemote = options?.syncRemote !== false;
    if (syncRemote) {
      const touchesPublicConfig = changedKeys.some((k) => PUBLIC_CONFIG_KEYS.has(k));
      if (touchesPublicConfig) {
        const publicPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        for (const key of PUBLIC_CONFIG_KEYS) {
          if (merged[key] !== undefined) {
            publicPatch[key] = merged[key];
          }
        }
        await setDoc(doc(db, 'public_config', 'global'), publicPatch, { merge: true });
      }

      await setDoc(
        doc(db, 'platform_settings', 'global'),
        stripUndefined({
          ...merged,
          updatedAt: serverTimestamp(),
          updatedBy: auth.currentUser?.uid,
        }),
        { merge: true },
      );

      await logAdminAction(
        `Updated platform settings (${changedKeys.join(', ')})`,
        `Settings: ${changedKeys.join(', ')}`,
      );
    } else if (changedKeys.some((k) => PUBLIC_CONFIG_KEYS.has(k))) {
      invalidateCache('public:bootstrap');
    }

    setPlatformSettings(merged);
    setCacheEntry('super_admin:platform_settings', merged, true);
    setCacheEntry('public_config:global', merged, true);
    setCacheEntry(
      'public:maintenance:v1',
      {
        maintenanceMode: merged.maintenanceMode,
        maintenanceBannerMessage: merged.maintenanceBannerMessage,
        maintenanceHeading: merged.maintenanceHeading,
        maintenanceDescription: merged.maintenanceDescription,
      },
      true,
    );
    invalidateCache('public:bootstrap');
    showToast('Platform settings saved', 'success');
  };

  return (
    <AppStateContext.Provider
      value={{
        events,
        pastEvents,
        eventsLoading,
        pastEventsLoading,
        eventsError,
        hasMoreEvents,
        loadingMoreEvents,
        loadMoreEvents,
        hasMorePastEvents,
        loadingMorePastEvents,
        loadMorePastEvents,
        loadEventById,
        loadEventsForMonth,
        loadClubById,
        applyStudentStatusLocal,
        applyAdminCreatedLocal,
        applyAdminPatchedLocal,
        applyAdminDeletedLocal,
        applyPublicBannerLocal,
        applyAnalyticsResetLocal,
        applyAuditLogsLocal,
        clubs,
        clubsLoading,
        clubsError,
        hasMoreClubs,
        loadingMoreClubs,
        loadMoreClubs,
        publicClubs,
        publicClubsLoading,
        publicClubsError,
        ensurePublicClubsLoaded,
        categories,
        savedEventIds,
        studentsDirectory,
        studentsLoading,
        hasMoreStudents,
        loadingMoreStudents,
        loadMoreStudents,
        submissions,
        submissionsLoading,
        hasMoreSubmissions,
        loadingMoreSubmissions,
        loadMoreSubmissions,
        issues,
        issuesLoading,
        hasMoreIssues,
        loadingMoreIssues,
        loadMoreIssues,
        messages,
        messagesLoading,
        hasMoreMessages,
        loadingMoreMessages,
        loadMoreMessages,
        admins,
        adminsLoading,
        hasMoreAdmins,
        loadingMoreAdmins,
        loadMoreAdmins,
        auditLogs,
        auditLogsLoading,
        hasMoreAuditLogs,
        loadingMoreAuditLogs,
        loadMoreAuditLogs,
        platformSettings,
        maintenanceResolved,
        maintenanceChecking,
        refreshMaintenanceConfig,
        platformAnalytics,
        dashboardStats,
        isScopeLoaded,
        featuredConfig,
        orderedFeaturedEvents,
        toast,
        showToast,
        toggleBookmark,
        trackEventView,
        trackRegistrationClick,
        addEvent,
        updateEvent,
        cancelEvent,
        deleteEvent,
        toggleEventFeatured,
        reorderFeaturedEvents,
        updateFeaturedAutoplayInterval,
        updateEventOdStatus,
        submitPublicEvent,
        reviewSubmission,
        reportIssue,
        updateIssueStatus,
        sendContactMessage,
        updateMessageStatus,
        toggleCategory,
        addCategory,
        addClub,
        updateClub,
        deleteClub,
        updatePlatformSettings,
        ensureCollectionLoaded,
        refreshData,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}
