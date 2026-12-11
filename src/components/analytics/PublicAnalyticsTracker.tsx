import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import {
  createPublicPageViewTracker,
  getOrCreateVisitorSessionId,
  isEligiblePublicAnalyticsVisit,
} from '../../lib/analyticsTracker';
import { publicMetricsApi } from '../../lib/superAdminApi';

const FLUSH_DELAY_MS = 8_000;

export function PublicAnalyticsTracker() {
  const location = useLocation();
  const { isAdmin, loading: adminLoading } = useAdminAuth();
  const { isSuperAdmin, loading: superLoading } = useSuperAdminAuth();

  const trackerRef = useRef<ReturnType<typeof createPublicPageViewTracker> | null>(null);
  const timerRef = useRef<number | null>(null);
  const isPrivileged = isAdmin || isSuperAdmin;
  const authSettled = !adminLoading && !superLoading;
  const isPrivilegedRef = useRef(isPrivileged);
  isPrivilegedRef.current = isPrivileged;

  if (!trackerRef.current) {
    trackerRef.current = createPublicPageViewTracker(async (visitorId, pageViews) => {
      if (isPrivilegedRef.current) return;
      await publicMetricsApi.collectPageViews(visitorId, pageViews);
    });
  }

  useEffect(() => {
    const flushNow = () => {
      const tracker = trackerRef.current;
      if (!tracker || tracker.pendingCount() === 0 || isPrivilegedRef.current) return;
      void tracker.flush(getOrCreateVisitorSessionId());
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };

    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      flushNow();
    };
  }, []);

  useEffect(() => {
    if (!authSettled) return;
    const tracker = trackerRef.current;
    if (!tracker) return;

    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const isAutomated = typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
    const eligible = isEligiblePublicAnalyticsVisit({
      pathname: location.pathname,
      hostname,
      isDev: import.meta.env.DEV,
      isPrivilegedSession: isPrivileged,
      isAutomated,
    });

    const recorded = tracker.recordRouteVisit({
      pathname: location.pathname,
      locationKey: location.key || location.pathname,
      visitorId: getOrCreateVisitorSessionId(),
      eligible,
    });

    if (!recorded) return;

    if (tracker.pendingCount() >= 5) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      void tracker.flush(getOrCreateVisitorSessionId());
      return;
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (tracker.pendingCount() > 0 && !isPrivilegedRef.current) {
        void tracker.flush(getOrCreateVisitorSessionId());
      }
    }, FLUSH_DELAY_MS);
  }, [authSettled, isPrivileged, location.key, location.pathname]);

  return null;
}
