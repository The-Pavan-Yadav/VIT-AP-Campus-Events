import { useEffect, useState } from 'react';

/**
 * Returns a live Date tick so IST registration statuses update automatically
 * without requiring a page reload (zero Firestore or network requests).
 */
export function useIstClock(intervalMs = 30_000): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncNow = () => setNow(new Date());
    const timer = window.setInterval(syncNow, intervalMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs]);

  return now;
}
