import React, { useCallback, useLayoutEffect, useRef } from 'react';

function readStoredScrollTop(storageKey: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredScrollTop(storageKey: string, value: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(storageKey, String(Math.max(0, Math.round(value))));
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

/**
 * Preserves a portal sidebar nav's scroll position across route transitions,
 * badge/state updates, collapsed toggles, and mobile drawer reopens.
 */
export function usePersistentSidebarScroll(
  storageKey: string,
  deps: readonly unknown[],
) {
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const savedScrollTopRef = useRef<number>(readStoredScrollTop(storageKey));

  const syncTargetScroll = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const saved = savedScrollTopRef.current;
    if (saved > 0 && Math.abs(el.scrollTop - saved) > 1) {
      el.scrollTop = saved;
    }
  }, []);

  const setDesktopNavRef = useCallback(
    (node: HTMLElement | null) => {
      desktopNavRef.current = node;
      syncTargetScroll(node);
    },
    [syncTargetScroll],
  );

  const setMobileNavRef = useCallback(
    (node: HTMLElement | null) => {
      mobileNavRef.current = node;
      syncTargetScroll(node);
    },
    [syncTargetScroll],
  );

  const handleNavScroll = useCallback(
    (e: React.UIEvent<HTMLElement>) => {
      const next = e.currentTarget.scrollTop;
      savedScrollTopRef.current = next;
      writeStoredScrollTop(storageKey, next);
    },
    [storageKey],
  );

  // Restore synchronously after React commits DOM changes if browser or re-render reset scrollTop.
  useLayoutEffect(() => {
    syncTargetScroll(desktopNavRef.current);
    syncTargetScroll(mobileNavRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncTargetScroll, ...deps]);

  return {
    setDesktopNavRef,
    setMobileNavRef,
    handleNavScroll,
  };
}
