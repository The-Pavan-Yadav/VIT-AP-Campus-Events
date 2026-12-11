const VISITOR_SESSION_KEY = 'vitap_analytics_visitor_id';
const EXCLUDED_PATH_PREFIXES = ['/admin', '/super-admin', '/student'];

export interface AnalyticsEligibilityContext {
  pathname: string;
  hostname: string;
  isDev: boolean;
  isPrivilegedSession: boolean;
  isAutomated?: boolean;
}

export function isPublicAnalyticsPath(pathname: string): boolean {
  const clean = pathname.split('?')[0].trim();
  if (!clean) return false;
  if (EXCLUDED_PATH_PREFIXES.some((prefix) => clean.startsWith(prefix))) {
    return false;
  }
  if (
    clean === '/' ||
    clean === '/calendar' ||
    clean === '/clubs' ||
    clean === '/saved-events' ||
    clean === '/download' ||
    clean === '/event-details' ||
    clean === '/submit-event' ||
    clean === '/about' ||
    clean === '/privacy-policy' ||
    clean === '/terms-and-conditions' ||
    clean === '/cookie-policy' ||
    clean === '/contact-us' ||
    clean === '/report-issue' ||
    /^\/clubs\/[A-Za-z0-9_-]{1,128}$/.test(clean) ||
    /^\/events\/[A-Za-z0-9_-]{1,128}$/.test(clean)
  ) {
    return true;
  }
  return false;
}

export function isLocalOrDevEnvironment(hostname: string, isDev: boolean): boolean {
  if (isDev) return true;
  const host = hostname.trim().toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function isEligiblePublicAnalyticsVisit(ctx: AnalyticsEligibilityContext): boolean {
  if (ctx.isAutomated) return false;
  if (ctx.isPrivilegedSession) return false;
  if (isLocalOrDevEnvironment(ctx.hostname, ctx.isDev)) return false;
  return isPublicAnalyticsPath(ctx.pathname);
}

export function detectCorruptedHistoricalViews(views: number, clicks: number): boolean {
  if (views >= 500 && clicks === 0) return true;
  if (views >= 1000 && views > Math.max(500, clicks * 100)) return true;
  return false;
}

export function getOrCreateVisitorSessionId(): string {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const existing = sessionStorage.getItem(VISITOR_SESSION_KEY);
      if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) {
        return existing;
      }
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(VISITOR_SESSION_KEY, generated);
      return generated;
    } catch {
      // ignore storage failure
    }
  }
  return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface QueuedPageView {
  path: string;
  viewId: string;
}

/**
 * Creates a batched, idempotent public route tracker:
 * - Deduplicates StrictMode double mounts / rapid identical key fires.
 * - Buffers page views and flushes in batches without blocking UI or re-triggering renders.
 */
export function createPublicPageViewTracker(
  onFlushBatch: (visitorId: string, pageViews: QueuedPageView[]) => Promise<void> | void,
) {
  const queue: QueuedPageView[] = [];
  const recordedLocationKeys = new Set<string>();
  let lastPathRecorded = '';
  let lastRecordedAtMs = 0;

  const recordRouteVisit = (params: {
    pathname: string;
    locationKey: string;
    visitorId: string;
    nowMs?: number;
    eligible: boolean;
  }): boolean => {
    if (!params.eligible) return false;
    const nowMs = params.nowMs ?? Date.now();
    const dedupToken = `${params.locationKey}:${params.pathname}`;

    // StrictMode mounts the same location.key twice within milliseconds; record strictly once.
    if (recordedLocationKeys.has(dedupToken)) {
      return false;
    }
    if (params.pathname === lastPathRecorded && nowMs - lastRecordedAtMs < 800) {
      return false;
    }

    recordedLocationKeys.add(dedupToken);
    if (recordedLocationKeys.size > 200) {
      const first = recordedLocationKeys.values().next().value;
      if (first) recordedLocationKeys.delete(first);
    }

    lastPathRecorded = params.pathname;
    lastRecordedAtMs = nowMs;

    const viewId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `pv_${nowMs}_${queue.length}`;

    queue.push({ path: params.pathname, viewId });
    return true;
  };

  const flush = async (visitorId: string): Promise<number> => {
    if (queue.length === 0) return 0;
    const batch = queue.splice(0, queue.length);
    await onFlushBatch(visitorId, batch);
    return batch.length;
  };

  const pendingCount = () => queue.length;

  return { recordRouteVisit, flush, pendingCount };
}
