import { useEffect, useRef, useState } from 'react';
import { getResponsivePosterProps } from '../../lib/cloudinaryUrl';

interface EventPosterImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  width?: number;
  height?: number;
}

const CARD_POSTER_WIDTHS = [240, 360, 480, 720, 1080];

export function EventPosterImage({
  src,
  alt,
  className = '',
  sizes,
  priority = false,
  width = 400,
  height = 600,
}: EventPosterImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const failed = Boolean(src && failedSrc === src);
  const loaded = Boolean(src && loadedSrc === src);

  useEffect(() => {
    if (!src) return;
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth > 0) {
        setLoadedSrc(src);
        setFailedSrc((prev) => (prev === src ? null : prev));
      } else {
        setFailedSrc(src);
        setLoadedSrc((prev) => (prev === src ? null : prev));
      }
    }
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt || 'Event poster unavailable'}
        className="w-full h-full rounded-[6px] bg-light-surface-container-high/60 dark:bg-dark-surface-container-high/50 border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center gap-2 p-3 text-center"
      >
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-outline dark:text-dark-outline">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            event_note
          </span>
        </span>
        <span className="font-label text-[11px] leading-[15px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2 max-w-[90%]">
          {alt}
        </span>
      </div>
    );
  }

  const responsive = getResponsivePosterProps(src, sizes, {
    widths: CARD_POSTER_WIDTHS,
    quality: 'auto:good',
  });

  return (
    <span className="relative w-full h-full flex items-center justify-center">
      {!loaded && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-[6px] bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none"
        />
      )}
      <img
        ref={imgRef}
        key={src}
        src={responsive.src}
        srcSet={responsive.srcSet}
        sizes={responsive.sizes}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        onLoad={() => setLoadedSrc(src)}
        onError={() => setFailedSrc(src)}
        className={`relative z-[1] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </span>
  );
}
