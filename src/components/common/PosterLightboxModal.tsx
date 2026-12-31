import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useModalFocusTrap } from '../../hooks/useFocusTrap';
import { getOriginalCloudinaryUrl } from '../../lib/cloudinaryUrl';

interface PosterLightboxModalProps {
  open: boolean;
  src: string;
  alt: string;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;
const SWIPE_DISMISS_THRESHOLD = 90;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export function PosterLightboxModal({ open, src, alt, onClose }: PosterLightboxModalProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [swipeY, setSwipeY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [entered, setEntered] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const lastTouchTimeRef = useRef<number>(0);
  const swipeStartYRef = useRef<number | null>(null);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSwipeY(0);
  }, []);

  const clampPan = useCallback((nextX: number, nextY: number, scale: number) => {
    if (scale <= 1) return { x: 0, y: 0 };
    const rect = viewportRef.current?.getBoundingClientRect();
    const maxX = rect ? (rect.width * (scale - 1)) / 2 : 300 * scale;
    const maxY = rect ? (rect.height * (scale - 1)) / 2 : 300 * scale;
    return {
      x: clamp(nextX, -maxX, maxX),
      y: clamp(nextY, -maxY, maxY),
    };
  }, []);

  const updateZoom = useCallback(
    (nextZoom: number) => {
      const clamped = Number(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM).toFixed(2));
      setZoom(clamped);
      setPan((curr) => clampPan(curr.x, curr.y, clamped));
      if (clamped === 1) setSwipeY(0);
    },
    [clampPan],
  );

  useModalFocusTrap({
    open: open && Boolean(src),
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onClose,
    portaled: true,
  });

  useEffect(() => {
    if (!open) {
      setEntered(false);
      resetView();
      return;
    }

    const imgEl = imgRef.current;
    setImgLoaded(Boolean(imgEl && imgEl.complete && imgEl.naturalWidth > 0));

    const rafId = window.requestAnimationFrame(() => {
      setEntered(true);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => {
          const next = Number(clamp(z + ZOOM_STEP, MIN_ZOOM, MAX_ZOOM).toFixed(2));
          setPan((curr) => clampPan(curr.x, curr.y, next));
          return next;
        });
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => {
          const next = Number(clamp(z - ZOOM_STEP, MIN_ZOOM, MAX_ZOOM).toFixed(2));
          setPan((curr) => clampPan(curr.x, curr.y, next));
          return next;
        });
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [clampPan, open, resetView]);

  // Reset image state when src changes while open
  useEffect(() => {
    setImgLoaded(false);
    setImgFailed(false);
  }, [src, open]);

  // Native non-passive wheel listener avoids browser passive-event warnings and properly cancels scroll zoom
  useEffect(() => {
    if (!open) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      updateZoom(zoomRef.current + delta);
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [open, updateZoom]);

  if (!open || !src) return null;

  const fullSrc = getOriginalCloudinaryUrl(src);
  const isDismissing = Math.abs(swipeY) > 0;
  const backdropOpacity = isDismissing
    ? clamp(0.95 - Math.abs(swipeY) / 360, 0.35, 0.95)
    : 0.95;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return; // Touch handled by dedicated touch handlers
    if (e.button !== 0) return;
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || e.pointerType === 'touch') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 4) start.moved = true;
    setPan(clampPan(start.panX + dx, start.panY + dy, zoom));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    // Clear drag flag after current click cycle
    window.setTimeout(() => {
      dragStartRef.current = null;
    }, 0);
  };

  const handleImageClick = (e: ReactMouseEvent<HTMLImageElement>) => {
    e.stopPropagation();
    // Ignore delayed synthetic click after touch double-tap so zoom does not bounce back.
    if (Date.now() - lastTouchTimeRef.current < 450) return;
    if (dragStartRef.current?.moved) return;
    if (zoom === 1) updateZoom(2);
    else resetView();
  };

  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    lastTouchTimeRef.current = Date.now();
    if (e.touches.length === 2) {
      swipeStartYRef.current = null;
      dragStartRef.current = null;
      pinchStartRef.current = {
        dist: getTouchDistance(e.touches[0], e.touches[1]),
        zoom,
      };
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        if (zoom === 1) updateZoom(2);
        else resetView();
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;

      const t = e.touches[0];
      if (zoom > 1) {
        setIsDragging(true);
        dragStartRef.current = {
          x: t.clientX,
          y: t.clientY,
          panX: pan.x,
          panY: pan.y,
          moved: false,
        };
      } else {
        swipeStartYRef.current = t.clientY;
      }
    }
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const nextDist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchStartRef.current.dist > 0) {
        const scaleRatio = nextDist / pinchStartRef.current.dist;
        updateZoom(pinchStartRef.current.zoom * scaleRatio);
      }
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      if (zoom > 1 && dragStartRef.current) {
        const dx = t.clientX - dragStartRef.current.x;
        const dy = t.clientY - dragStartRef.current.y;
        dragStartRef.current.moved = true;
        setPan(clampPan(dragStartRef.current.panX + dx, dragStartRef.current.panY + dy, zoom));
      } else if (zoom === 1 && swipeStartYRef.current !== null) {
        const dy = t.clientY - swipeStartYRef.current;
        setSwipeY(Math.max(0, dy));
      }
    }
  };

  const handleTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
    if (e.touches.length === 0) {
      setIsDragging(false);
      dragStartRef.current = null;
      if (swipeStartYRef.current !== null) {
        const shouldClose = swipeY > SWIPE_DISMISS_THRESHOLD;
        swipeStartYRef.current = null;
        if (shouldClose) {
          onClose();
        } else {
          setSwipeY(0);
        }
      }
    }
  };

  const isZoomedOrPanned = zoom !== 1 || pan.x !== 0 || pan.y !== 0;

  const modalNode = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen poster viewer: ${alt}`}
      style={{ backgroundColor: `rgba(9, 9, 11, ${backdropOpacity})` }}
      className="fixed inset-0 z-50 flex flex-col transition-colors duration-200 ease-out motion-reduce:transition-none focus:outline-none"
    >
      {/* Top toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-white/10 bg-black/50 text-white shrink-0">
        <p className="font-title text-[14px] sm:text-[15px] leading-5 font-medium truncate pr-2">
          {alt}
        </p>
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => updateZoom(zoom - ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-[8px] border border-white/20 bg-white/10 hover:bg-white/20 active:scale-95 inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              zoom_out
            </span>
          </button>
          <span
            aria-live="polite"
            className="font-mono text-[12px] min-w-[44px] text-center tabular-nums text-white/90"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => updateZoom(zoom + ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-[8px] border border-white/20 bg-white/10 hover:bg-white/20 active:scale-95 inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              zoom_in
            </span>
          </button>
          {isZoomedOrPanned && (
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset zoom"
              className="px-2.5 h-9 sm:h-8 rounded-[8px] border border-white/20 bg-white/10 hover:bg-white/20 active:scale-95 font-label text-[12px] font-medium transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              Reset
            </button>
          )}
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close poster viewer"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-[8px] border border-white/20 bg-white/10 hover:bg-white/20 active:scale-95 inline-flex items-center justify-center ml-1 transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      </div>

      {/* Interactive zoom / pan / swipe-dismiss viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          if (e.target === e.currentTarget && !dragStartRef.current?.moved) onClose();
        }}
        className={`flex-1 relative overflow-hidden p-3 sm:p-6 flex items-center justify-center touch-none ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
      >
        {!imgLoaded && !imgFailed && (
          <span
            aria-hidden="true"
            className="absolute w-10 h-10 rounded-full border-2 border-white/20 border-t-white/80 animate-spin motion-reduce:animate-none"
          />
        )}
        {imgFailed ? (
          <div
            role="img"
            aria-label={alt || 'Poster failed to load'}
            className="flex flex-col items-center justify-center gap-3 text-white/80 text-center px-6"
          >
            <span className="material-symbols-outlined text-[40px] text-white/50" aria-hidden="true">
              broken_image
            </span>
            <p className="font-body text-[14px]">Unable to load full-resolution poster.</p>
          </div>
        ) : (
          <img
            ref={imgRef}
            src={fullSrc}
            alt={alt}
            draggable={false}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            onClick={handleImageClick}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y + swipeY}px, 0) scale(${
                entered ? zoom : zoom * 0.96
              })`,
              opacity: imgLoaded ? 1 : 0,
              transitionDuration: isDragging || pinchStartRef.current ? '0ms' : '200ms',
            }}
            className={`max-h-full max-w-full w-auto h-auto object-contain select-none rounded-[8px] shadow-[0_24px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/10 transition-[transform,opacity] ease-out motion-reduce:transition-none ${
              zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
            }`}
          />
        )}
      </div>

      {/* Subtle footer hint */}
      <div className="px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-center text-white/60 font-mono text-[10.5px] sm:text-[11px] shrink-0 select-none">
        <span className="hidden sm:inline">Scroll or click to zoom · Drag to pan · Esc to close</span>
        <span className="sm:hidden">Pinch or double-tap to zoom · Swipe down to close</span>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
