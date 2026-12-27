import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Centralized routing-aware scroll manager for public routes.
 * - Forward navigation (`PUSH` / `REPLACE`) to a new pathname resets scroll to top before paint.
 * - Browser Back / Forward (`POP`) preserves browser and page-level scroll restoration.
 * - Hash links (`#section`) scroll to the target element when present.
 * - Initial page load / refresh preserves scroll position.
 * - Admin & Super Admin portals manage their own internal scroll containers and are excluded.
 */
export function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const prevPathnameRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const prevPathname = prevPathnameRef.current;
    prevPathnameRef.current = location.pathname;

    // Leave Admin and Super Admin shells to manage their own scroll container.
    if (
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/super-admin')
    ) {
      return;
    }

    // Preserve native scroll position on initial page load / browser refresh.
    if (prevPathname === null) {
      return;
    }

    // Preserve previous page scroll restoration on browser Back / Forward (POP).
    if (navigationType === 'POP') {
      return;
    }

    // Respect hash-based anchor navigation when a matching target exists.
    if (location.hash) {
      const targetId = decodeURIComponent(location.hash.slice(1));
      if (targetId) {
        const target = document.getElementById(targetId);
        if (target) {
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
          return;
        }
      }
    }

    // Reset to top on forward navigation to a different pathname.
    if (prevPathname !== location.pathname) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [location.hash, location.pathname, navigationType]);

  return null;
}
