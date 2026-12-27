import { RefObject, useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      !el.hasAttribute('disabled') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      (el.offsetParent !== null || el === document.activeElement),
  );
}

/**
 * Traps keyboard Tab / Shift+Tab focus within an open modal dialog,
 * locks background scrolling, isolates `#root` with `inert` + `aria-hidden`
 * (when rendered via portal), and restores scroll + focus cleanly on close.
 */
export function useModalFocusTrap(options: {
  open: boolean;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  portaled?: boolean;
}) {
  const { open, containerRef, initialFocusRef, onClose, portaled = false } = options;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const prevScrollRef = useRef<number>(0);

  useEffect(() => {
    if (!open) return;

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    prevScrollRef.current = window.scrollY;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rootEl = portaled ? document.getElementById('root') : null;
    const prevAriaHidden = rootEl?.getAttribute('aria-hidden') ?? null;
    const prevInert = rootEl ? rootEl.hasAttribute('inert') : false;
    if (rootEl) {
      rootEl.setAttribute('aria-hidden', 'true');
      rootEl.setAttribute('inert', '');
    }

    const rafId = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (initialFocusRef?.current && !initialFocusRef.current.hasAttribute('disabled')) {
        initialFocusRef.current.focus({ preventScroll: true });
      } else if (container) {
        const focusables = getFocusableElements(container);
        if (focusables.length > 0) {
          focusables[0].focus({ preventScroll: true });
        } else {
          container.focus({ preventScroll: true });
        }
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      if (!active || !container.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }

      if (e.shiftKey) {
        if (active === first) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (active === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;

      if (rootEl) {
        if (prevAriaHidden === null) rootEl.removeAttribute('aria-hidden');
        else rootEl.setAttribute('aria-hidden', prevAriaHidden);
        if (!prevInert) rootEl.removeAttribute('inert');
      }

      if (window.scrollY !== prevScrollRef.current) {
        window.scrollTo({ top: prevScrollRef.current, behavior: 'instant' as ScrollBehavior });
      }
      const focusTarget = prevFocusRef.current;
      if (focusTarget && document.contains(focusTarget)) {
        focusTarget.focus({ preventScroll: true });
      }
    };
  }, [containerRef, initialFocusRef, open, portaled]);
}
