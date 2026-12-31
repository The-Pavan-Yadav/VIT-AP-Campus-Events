export interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
  uid?: string;
}

export interface FirestoreUsageMetrics {
  reads: number;
  writes: number;
  cacheHits: number;
  dedupedHits: number;
  quotaBackoffs: number;
  trackedViews: number;
  syncSkipped: number;
  readsByCollection: Record<string, number>;
}

const SESSION_CACHE_PREFIX = 'vitap_fs_cache:';
const SESSION_UID_KEY = 'vitap_fs_cache_uid';
const SESSION_VIEWS_KEY = 'vitap_tracked_views';
const SESSION_SYNC_KEY = 'vitap_last_schedule_sync_ms';

const PRIVILEGED_KEY_PREFIXES = [
  'auth:admin_profile:',
  'auth:student_profile:',
  'events:admin',
  'events:past:admin',
  'events:month:admin:',
  'events:single:admin:',
  'clubs:admin',
  'clubs:single:admin:',
  'admin:',
  'super_admin:',
];

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const trackedViewsMemory = new Set<string>();
let activeCacheUid: string | null = null;
let lastScheduleSyncMemoryMs = 0;
let quotaBackoffUntilMs = 0;

const metrics: FirestoreUsageMetrics = {
  reads: 0,
  writes: 0,
  cacheHits: 0,
  dedupedHits: 0,
  quotaBackoffs: 0,
  trackedViews: 0,
  syncSkipped: 0,
  readsByCollection: {},
};

function isPrivilegedCacheKey(key: string): boolean {
  return PRIVILEGED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function getFirestoreMetrics(): FirestoreUsageMetrics {
  return {
    ...metrics,
    readsByCollection: { ...metrics.readsByCollection },
  };
}

export function resetFirestoreMetrics(): void {
  metrics.reads = 0;
  metrics.writes = 0;
  metrics.cacheHits = 0;
  metrics.dedupedHits = 0;
  metrics.quotaBackoffs = 0;
  metrics.trackedViews = 0;
  metrics.syncSkipped = 0;
  metrics.readsByCollection = {};
}

export function recordFirestoreRead(collectionOrScope: string, count = 1): void {
  const safeCount = Number.isFinite(count) && count > 0 ? count : 1;
  metrics.reads += safeCount;
  metrics.readsByCollection[collectionOrScope] =
    (metrics.readsByCollection[collectionOrScope] ?? 0) + safeCount;
}

export function recordFirestoreWrite(count = 1): void {
  metrics.writes += count;
}

export function isQuotaOrUnavailableError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota exceeded')
  );
}

export function setCacheActiveUid(uid: string | null): void {
  const normalized = uid ? String(uid) : null;
  let storedUid: string | null = null;
  if (typeof sessionStorage !== 'undefined') {
    try {
      storedUid = sessionStorage.getItem(SESSION_UID_KEY);
    } catch {
      // ignore
    }
  }

  if (normalized !== activeCacheUid || (normalized && storedUid && storedUid !== normalized)) {
    invalidatePrivilegedCaches();
  }

  activeCacheUid = normalized;
  if (typeof sessionStorage !== 'undefined') {
    try {
      if (normalized) {
        sessionStorage.setItem(SESSION_UID_KEY, normalized);
      } else {
        sessionStorage.removeItem(SESSION_UID_KEY);
      }
    } catch {
      // ignore
    }
  }
}

export function getCacheActiveUid(): string | null {
  if (activeCacheUid) return activeCacheUid;
  if (typeof sessionStorage !== 'undefined') {
    try {
      return sessionStorage.getItem(SESSION_UID_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export function invalidatePrivilegedCaches(): void {
  for (const prefix of PRIVILEGED_KEY_PREFIXES) {
    invalidateCache(prefix);
  }
}

function readSessionEntry<T>(key: string): CacheEntry<T> | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !('data' in parsed)) {
      return null;
    }
    if (isPrivilegedCacheKey(key)) {
      const currentUid = getCacheActiveUid();
      if (!currentUid || parsed.uid !== currentUid) {
        sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${key}`);
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionEntry<T>(key: string, entry: CacheEntry<T>): void {
  if (typeof sessionStorage === 'undefined') return;
  if (isPrivilegedCacheKey(key)) {
    const currentUid = getCacheActiveUid();
    if (!currentUid) return;
    entry = { ...entry, uid: currentUid };
  }
  try {
    sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

export function setCacheEntry<T>(key: string, data: T, persistSession = false): void {
  const currentUid = isPrivilegedCacheKey(key) ? getCacheActiveUid() ?? undefined : undefined;
  const entry: CacheEntry<T> = { data, fetchedAt: Date.now(), ...(currentUid ? { uid: currentUid } : {}) };
  memoryCache.set(key, entry);
  if (persistSession) {
    writeSessionEntry(key, entry);
  }
}

export function getCacheEntry<T>(key: string, persistSession = false): CacheEntry<T> | null {
  let cached = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (!cached && persistSession) {
    cached = readSessionEntry<T>(key) ?? undefined;
    if (cached) {
      memoryCache.set(key, cached);
    }
  }
  if (!cached) return null;
  if (isPrivilegedCacheKey(key)) {
    const currentUid = getCacheActiveUid();
    if (currentUid && cached.uid && cached.uid !== currentUid) {
      memoryCache.delete(key);
      return null;
    }
  }
  return cached;
}

export function patchCacheEntry<T>(
  key: string,
  updater: (current: T) => T,
  persistSession = false,
): boolean {
  const existing = getCacheEntry<T>(key, persistSession);
  if (!existing) return false;
  const nextData = updater(existing.data);
  const entry: CacheEntry<T> = {
    data: nextData,
    fetchedAt: existing.fetchedAt,
    ...(existing.uid ? { uid: existing.uid } : {}),
  };
  memoryCache.set(key, entry);
  if (persistSession) {
    writeSessionEntry(key, entry);
  }
  return true;
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    if (typeof sessionStorage !== 'undefined') {
      try {
        const toRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i += 1) {
          const k = sessionStorage.key(i);
          if (k?.startsWith(SESSION_CACHE_PREFIX)) toRemove.push(k);
        }
        toRemove.forEach((k) => sessionStorage.removeItem(k));
      } catch {
        // ignore
      }
    }
    return;
  }

  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const k = sessionStorage.key(i);
        if (k?.startsWith(`${SESSION_CACHE_PREFIX}${prefix}`)) toRemove.push(k);
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // ignore
    }
  }
}

export function resetQuotaBackoff(): void {
  quotaBackoffUntilMs = 0;
}

export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  options?: {
    forceRefresh?: boolean;
    persistSession?: boolean;
    estimatedDocCount?: number;
  },
): Promise<T> {
  const now = Date.now();
  const force = options?.forceRefresh === true;
  const persistSession = options?.persistSession === true;

  const cached = getCacheEntry<T>(key, persistSession) ?? undefined;

  if (!force && cached && now - cached.fetchedAt <= ttlMs) {
    metrics.cacheHits += 1;
    return cached.data;
  }

  if (!force && now < quotaBackoffUntilMs && cached) {
    metrics.cacheHits += 1;
    return cached.data;
  }

  const existingInFlight = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existingInFlight) {
    metrics.dedupedHits += 1;
    return existingInFlight;
  }

  const pending = (async () => {
    recordFirestoreRead(key, options?.estimatedDocCount ?? 1);
    try {
      const data = await fetcher();
      quotaBackoffUntilMs = 0;
      setCacheEntry(key, data, persistSession);
      return data;
    } catch (err) {
      if (isQuotaOrUnavailableError(err)) {
        metrics.quotaBackoffs += 1;
        quotaBackoffUntilMs = Date.now() + 60_000;
        if (cached) {
          return cached.data;
        }
      }
      throw err;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, pending);
  return pending;
}

/**
 * Ensures each event view is tracked at most once per browser session so
 * re-renders, StrictMode mounts, or Firestore refreshes never create write loops.
 */
export function claimSessionEventView(eventId: string): boolean {
  if (!eventId) return false;
  if (trackedViewsMemory.has(eventId)) return false;

  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(SESSION_VIEWS_KEY);
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      if (Array.isArray(list) && list.includes(eventId)) {
        trackedViewsMemory.add(eventId);
        return false;
      }
      const updated = Array.isArray(list) ? [...list.slice(-99), eventId] : [eventId];
      sessionStorage.setItem(SESSION_VIEWS_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
  }

  trackedViewsMemory.add(eventId);
  metrics.trackedViews += 1;
  return true;
}

export function resetTrackedViewsForTest(): void {
  trackedViewsMemory.clear();
  lastScheduleSyncMemoryMs = 0;
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(SESSION_VIEWS_KEY);
      sessionStorage.removeItem(SESSION_SYNC_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * Prevents calling /api/public/sync-scheduled on every route change / refresh.
 */
export function claimScheduledSyncWindow(
  cooldownMs = 5 * 60_000,
  nowMs = Date.now(),
): boolean {
  let lastMs = lastScheduleSyncMemoryMs;
  if (typeof sessionStorage !== 'undefined') {
    try {
      const stored = Number(sessionStorage.getItem(SESSION_SYNC_KEY) || 0);
      if (Number.isFinite(stored) && stored > lastMs) {
        lastMs = stored;
      }
    } catch {
      // ignore
    }
  }

  if (nowMs - lastMs < cooldownMs) {
    metrics.syncSkipped += 1;
    return false;
  }

  lastScheduleSyncMemoryMs = nowMs;
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(SESSION_SYNC_KEY, String(nowMs));
    } catch {
      // ignore
    }
  }
  return true;
}
