export interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

export interface FirestoreUsageMetrics {
  reads: number;
  writes: number;
  cacheHits: number;
  dedupedHits: number;
  quotaBackoffs: number;
  trackedViews: number;
  syncSkipped: number;
}

const SESSION_CACHE_PREFIX = 'vitap_fs_cache:';
const SESSION_VIEWS_KEY = 'vitap_tracked_views';
const SESSION_SYNC_KEY = 'vitap_last_schedule_sync_ms';

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const trackedViewsMemory = new Set<string>();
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
};

export function getFirestoreMetrics(): FirestoreUsageMetrics {
  return { ...metrics };
}

export function resetFirestoreMetrics(): void {
  metrics.reads = 0;
  metrics.writes = 0;
  metrics.cacheHits = 0;
  metrics.dedupedHits = 0;
  metrics.quotaBackoffs = 0;
  metrics.trackedViews = 0;
  metrics.syncSkipped = 0;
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

function readSessionEntry<T>(key: string): CacheEntry<T> | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (parsed && typeof parsed.fetchedAt === 'number' && 'data' in parsed) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeSessionEntry<T>(key: string, entry: CacheEntry<T>): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

export function setCacheEntry<T>(key: string, data: T, persistSession = false): void {
  const entry: CacheEntry<T> = { data, fetchedAt: Date.now() };
  memoryCache.set(key, entry);
  if (persistSession) {
    writeSessionEntry(key, entry);
  }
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

  let cached = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (!cached && persistSession) {
    cached = readSessionEntry<T>(key) ?? undefined;
    if (cached) {
      memoryCache.set(key, cached);
    }
  }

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
    metrics.reads += options?.estimatedDocCount ?? 1;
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
