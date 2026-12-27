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
 * Returns a lightweight thumbnail URL (`f_auto,q_auto:good,c_limit,w_<px>`) for small previews
 * (such as device mockup cards) to avoid downloading full-resolution posters.
 */
export function getThumbnailCloudinaryUrl(url: string, width = 120): string {
  return buildCloudinaryTransformedUrl(url, { width, quality: 'auto:good' });
}

/**
 * Returns responsive `src`, `srcSet`, and `sizes` matched to device pixel ratio
 * without cropping or stretching event posters.
 */
export function getResponsivePosterProps(
  url: string,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 480px',
  options?: { widths?: number[]; quality?: string },
): { src: string; srcSet?: string; sizes?: string } {
  if (!isCloudinaryPublicUploadUrl(url)) {
    return { src: url };
  }

  const widths = options?.widths ?? [240, 360, 480, 720, 1200, 1800];
  const quality = options?.quality ?? 'auto:best';
  const defaultWidth = widths.includes(720) ? 720 : widths[Math.floor(widths.length / 2)] ?? 720;
  const srcSet = widths
    .map((w) => `${buildCloudinaryTransformedUrl(url, { width: w, quality })} ${w}w`)
    .join(', ');

  return {
    src: buildCloudinaryTransformedUrl(url, { width: defaultWidth, quality }),
    srcSet,
    sizes,
  };
}
