export const MAX_POSTER_BYTES = 1024 * 1024; // 1 MB strict cap
export const TARGET_OPTIMIZED_POSTER_BYTES = 450 * 1024; // 200-500 KB quality-first target for large >1 MB posters

const CLOUDINARY_UPLOAD_MARKER = '/image/upload/';

export function isCloudinaryPublicUploadUrl(url: string): boolean {
  return (
    typeof url === 'string' &&
    url.startsWith('https://res.cloudinary.com/') &&
    url.includes(CLOUDINARY_UPLOAD_MARKER)
  );
}

/**
 * Extracts a project Cloudinary publicId from a Cloudinary URL when posterPublicId was not persisted.
 */
export function extractCloudinaryPublicId(url?: string | null): string {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://res.cloudinary.com/')) return '';
  const marker = '/vitap-campus-events/';
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return '';
  const tail = trimmed.slice(idx + 1).split(/[?#]/)[0];
  return tail.replace(/\.[a-z0-9]+$/i, '');
}

/**
 * Injects Cloudinary automatic format (`f_auto`), adaptive quality (`q_auto:good`),
 * and non-cropping width limiting (`c_limit,w_<px>`) while leaving external or local URLs intact.
 */
export function buildCloudinaryTransformedUrl(
  url: string,
  options: { width?: number; quality?: string; format?: string } = {},
): string {
  if (!isCloudinaryPublicUploadUrl(url)) return url;

  const idx = url.indexOf(CLOUDINARY_UPLOAD_MARKER);
  if (idx === -1) return url;
  const prefix = url.slice(0, idx + CLOUDINARY_UPLOAD_MARKER.length);
  const suffix = url.slice(idx + CLOUDINARY_UPLOAD_MARKER.length);

  // Skip if URL already defines explicit delivery transforms before version/public_id
  const firstSegment = suffix.split('/')[0] ?? '';
  if (firstSegment && !/^v\d+$/.test(firstSegment) && (firstSegment.includes(',') || firstSegment.includes('_'))) {
    return url;
  }

  const parts = [`f_${options.format ?? 'auto'}`, `q_${options.quality ?? 'auto:best'}`];
  if (options.width && options.width > 0) {
    parts.push('c_limit', `w_${Math.round(options.width)}`);
  }
  return `${prefix}${parts.join(',')}/${suffix}`;
}

/**
 * Returns full-resolution uncropped Cloudinary URL (`f_auto,q_auto:best`) for zoom inspection.
 */
export function getOriginalCloudinaryUrl(url: string): string {
  return buildCloudinaryTransformedUrl(url, { quality: 'auto:best' });
}

/**
 * Returns crisp, high-resolution `src`, `srcSet`, and `sizes` without aggressive quality loss.
 */
export function getResponsivePosterProps(
  url: string,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 480px',
): { src: string; srcSet?: string; sizes?: string } {
  if (!isCloudinaryPublicUploadUrl(url)) {
    return { src: url };
  }

  const widths = [720, 1200, 1800];
  const srcSet = widths
    .map((w) => `${buildCloudinaryTransformedUrl(url, { width: w, quality: 'auto:best' })} ${w}w`)
    .join(', ');

  return {
    src: buildCloudinaryTransformedUrl(url, { width: 1200, quality: 'auto:best' }),
    srcSet,
    sizes,
  };
}
