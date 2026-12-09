import { useEffect, useState } from 'react';
import { getResponsivePosterProps } from '../../lib/cloudinaryUrl';

interface EventPosterImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
}

export function EventPosterImage({
  src,
  alt,
  className = '',
  sizes,
}: EventPosterImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`w-full h-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex flex-col items-center justify-center gap-1 p-4 text-center ${className}`}
      >
        <span
          className="material-symbols-outlined text-[24px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
          aria-hidden="true"
        >
          event_note
        </span>
        <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  const responsive = getResponsivePosterProps(src, sizes);

  return (
    <img
      src={responsive.src}
      srcSet={responsive.srcSet}
      sizes={responsive.sizes}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
