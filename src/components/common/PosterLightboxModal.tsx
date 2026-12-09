import { useEffect, useState } from 'react';
import { getOriginalCloudinaryUrl } from '../../lib/cloudinaryUrl';

interface PosterLightboxModalProps {
  open: boolean;
  src: string;
  alt: string;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

export function PosterLightboxModal({ open, src, alt, onClose }: PosterLightboxModalProps) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!open) {
      setZoom(1);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))));
      } else if (e.key === '0') {
        setZoom(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !src) return null;

  const fullSrc = getOriginalCloudinaryUrl(src);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen poster viewer: ${alt}`}
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col"
    >
      {/* Top toolbar */}
      <div className="flex items-center justify-between gap-gutter-sm px-4 sm:px-6 py-3 border-b border-white/15 bg-black/60 text-white shrink-0">
        <p className="font-title text-title-sm sm:text-title-md truncate pr-2">{alt}</p>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            className="w-8 h-8 rounded border border-white/20 bg-white/10 hover:bg-white/20 inline-flex items-center justify-center disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[18px]">zoom_out</span>
          </button>
          <span className="font-mono text-mono-sm min-w-[46px] text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            className="w-8 h-8 rounded border border-white/20 bg-white/10 hover:bg-white/20 inline-flex items-center justify-center disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[18px]">zoom_in</span>
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2 h-8 rounded border border-white/20 bg-white/10 hover:bg-white/20 font-label text-label-sm"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close poster viewer"
            className="w-8 h-8 rounded border border-white/20 bg-white/10 hover:bg-white/20 inline-flex items-center justify-center ml-1"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      </div>

      {/* Scrollable zoom viewport */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="flex-1 overflow-auto p-3 sm:p-6 flex items-center justify-center"
      >
        <img
          src={fullSrc}
          alt={alt}
          onClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="max-h-full max-w-full object-contain transition-transform duration-150 select-none cursor-zoom-in rounded"
        />
      </div>
    </div>
  );
}
