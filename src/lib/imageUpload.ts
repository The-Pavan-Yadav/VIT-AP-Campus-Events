import { MAX_POSTER_BYTES, TARGET_OPTIMIZED_POSTER_BYTES } from './cloudinaryUrl.ts';

export const MAX_RAW_IMAGE_INPUT_BYTES = 20 * 1024 * 1024; // 20 MB local input cap
export const TARGET_AI_POSTER_BYTES = 450 * 1024; // 200-500 KB quality-first target for >1 MB posters
export const SOFT_READABILITY_POSTER_BYTES = 950 * 1024; // Allow up to ~1 MB when needed for fine text & QR sharpness
export const MAX_ORIGINAL_PRESERVE_DIM = 4096;

const optimizedBlobRegistry = new WeakSet<Blob>();

export type MediaUploadPurpose = 'event_poster' | 'issue_screenshot';

export interface ValidatedClientImage {
  ok: boolean;
  error?: string;
  oversized?: boolean;
  unsupportedFormat?: boolean;
  detectedMime?: 'image/jpeg' | 'image/png' | 'image/webp';
  width?: number;
  height?: number;
  bytes: number;
}

export interface UploadedMediaAsset {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  bytes: number;
  format: string;
  accessMode: 'upload' | 'authenticated';
}

const API_BASE = import.meta.env?.VITE_SUPER_ADMIN_API_URL?.trim().replace(/\/$/, '') ?? '';

export function sniffBrowserImageMagicBytes(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 16 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function loadHtmlImageFromBlob(blob: Blob): Promise<{ width: number; height: number; img: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(objectUrl);
      if (!width || !height) {
        reject(new Error('Image has zero dimensions or is corrupted.'));
        return;
      }
      resolve({ width, height, img });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image contents. Please choose a valid JPG, PNG, or WebP file.'));
    };
    img.src = objectUrl;
  });
}

export interface OptimizedClientImage {
  file: File;
  blob: Blob;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  reductionPercent: number;
  wasCompressed: boolean;
  qualityPreservedNote?: string;
  detectedQrUrls: string[];
}

export function normalizeDetectedQrUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/^[<(\["']+/, '').replace(/[>\]"',.;]+$/, '').trim();
  if (!cleaned || /\s/.test(cleaned)) return null;
  if (/^(?:javascript|data|vbscript|file|mailto|tel):/i.test(cleaned)) return null;
  if (!/^https?:\/\//i.test(cleaned)) {
    if (!/^(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:[:/?#]|$)/i.test(cleaned)) return null;
    cleaned = `https://${cleaned}`;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function detectQrUrlsFromImageElement(img: HTMLImageElement): Promise<string[]> {
  const found: string[] = [];
  const addRaw = (val: unknown) => {
    if (typeof val !== 'string') return;
    const url = normalizeDetectedQrUrl(val);
    if (url && !found.includes(url)) found.push(url);
  };

  try {
    // 1. Native BarcodeDetector where supported (Android Chrome, Edge)
    const DetectorCtor = (
      globalThis as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;
    if (typeof DetectorCtor === 'function') {
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const results = await detector.detect(img);
      for (const item of results) {
        addRaw(item?.rawValue);
      }
    }
  } catch {
    // Fall back silently to jsQR below
  }

  if (found.length > 0) return found;

  try {
    const mod = await import('jsqr');
    const jsQR = mod.default;
    if (typeof jsQR !== 'function') return found;

    const scanCrop = (sx: number, sy: number, sw: number, sh: number, maxEdge: number) => {
      const scale = Math.min(1, maxEdge / Math.max(sw, sh));
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (code?.data) addRaw(code.data);
    };

    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    // Scan full poster first
    scanCrop(0, 0, nw, nh, 1400);
    // If no QR found and poster is tall/large, scan lower 50% (where footnotes & QR boxes usually live) at high resolution
    if (found.length === 0 && Math.max(nw, nh) > 900) {
      const cropY = Math.floor(nh * 0.48);
      scanCrop(0, cropY, nw, nh - cropY, 1400);
    }
  } catch {
    // Non-blocking QR scan fallback
  }

  return found;
}

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function computeCompressionReduction(
  originalBytes: number,
  compressedBytes: number,
): { originalBytes: number; compressedBytes: number; reductionPercent: number } {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0 || compressedBytes >= originalBytes) {
    return {
      originalBytes: Math.max(0, Math.round(originalBytes || 0)),
      compressedBytes: Math.max(0, Math.round(compressedBytes || 0)),
      reductionPercent: 0,
    };
  }
  const pct = Math.round(((originalBytes - compressedBytes) / originalBytes) * 100);
  return {
    originalBytes: Math.round(originalBytes),
    compressedBytes: Math.round(compressedBytes),
    reductionPercent: Math.max(0, Math.min(99, pct)),
  };
}

export function shouldKeepOriginalImage(params: {
  originalBytes: number;
  candidateBytes?: number;
  width: number;
  height: number;
  maxDimension: number;
  targetMaxBytes?: number;
  hardMaxBytes: number;
}): boolean {
  const { originalBytes, candidateBytes, width, height, maxDimension, hardMaxBytes } = params;
  // Never compress valid posters already below 1 MB unless dimensions exceed server cap (4096px)
  const safeOriginalBounds = Math.max(width, height) <= MAX_ORIGINAL_PRESERVE_DIM;
  if (originalBytes <= hardMaxBytes && safeOriginalBounds) {
    return true;
  }
  const withinTargetDim = Math.max(width, height) <= maxDimension;
  if (
    typeof candidateBytes === 'number' &&
    candidateBytes >= originalBytes &&
    originalBytes <= hardMaxBytes &&
    withinTargetDim
  ) {
    return true;
  }
  return false;
}

export function validateImageHeaderAndMaxBytes(
  headBytes: Uint8Array,
  fileSize: number,
  maxBytes = MAX_RAW_IMAGE_INPUT_BYTES,
): { ok: boolean; detectedMime?: 'image/jpeg' | 'image/png' | 'image/webp'; error?: string } {
  if (!fileSize || fileSize <= 0) {
    return { ok: false, error: 'Selected image file is empty.' };
  }
  const detectedMime = sniffBrowserImageMagicBytes(headBytes);
  if (!detectedMime) {
    return {
      ok: false,
      error: 'Unsupported image format. Only valid JPG, JPEG, PNG, and WebP images are allowed.',
    };
  }
  if (fileSize > maxBytes) {
    return {
      ok: false,
      detectedMime,
      error: `Image (${formatFileSizeLabel(fileSize)}) exceeds the ${formatFileSizeLabel(maxBytes)} limit.`,
    };
  }
  return { ok: true, detectedMime };
}

export async function validateImageFileClient(
  file: File,
  { maxBytes = MAX_POSTER_BYTES }: { maxBytes?: number } = {},
): Promise<ValidatedClientImage> {
  if (!file || file.size === 0) {
    return { ok: false, bytes: 0, error: 'Selected image file is empty.' };
  }

  const headBuffer = await file.slice(0, 16).arrayBuffer();
  const detectedMime = sniffBrowserImageMagicBytes(new Uint8Array(headBuffer));
  if (!detectedMime) {
    return {
      ok: false,
      bytes: file.size,
      unsupportedFormat: true,
      error: 'Unsupported image format. Only valid JPG, JPEG, PNG, and WebP images are allowed.',
    };
  }

  let width = 0;
  let height = 0;
  try {
    const decoded = await loadHtmlImageFromBlob(file);
    width = decoded.width;
    height = decoded.height;
  } catch (err) {
    return {
      ok: false,
      bytes: file.size,
      detectedMime,
      error: err instanceof Error ? err.message : 'Unable to decode image file.',
    };
  }

  if (file.size > maxBytes) {
    return {
      ok: false,
      oversized: true,
      detectedMime,
      width,
      height,
      bytes: file.size,
      error:
        maxBytes === MAX_POSTER_BYTES
          ? `File size (${formatFileSizeLabel(file.size)}) exceeds the strict 1 MB limit. Choose a smaller image or optimize below.`
          : `Image (${formatFileSizeLabel(file.size)}) exceeds the ${formatFileSizeLabel(maxBytes)} maximum input limit.`,
    };
  }

  return {
    ok: true,
    detectedMime,
    width,
    height,
    bytes: file.size,
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Quality-first adaptive image compression (90-95% initial quality, preserves <=1 MB originals untouched).
 * For posters >1 MB, targets 200-500 KB while permitting up to 1 MB to preserve small text, logos, and QR codes.
 */
export async function optimizePosterImageClient(
  file: File,
  {
    targetMaxBytes = TARGET_AI_POSTER_BYTES,
    softMaxBytes = SOFT_READABILITY_POSTER_BYTES,
    hardMaxBytes = MAX_POSTER_BYTES,
    maxDimension = 2400,
    minReadableEdge = 1280,
  }: {
    targetMaxBytes?: number;
    softMaxBytes?: number;
    hardMaxBytes?: number;
    maxDimension?: number;
    minReadableEdge?: number;
  } = {},
): Promise<OptimizedClientImage> {
  const headBuffer = await file.slice(0, 16).arrayBuffer();
  const headerCheck = validateImageHeaderAndMaxBytes(
    new Uint8Array(headBuffer),
    file.size,
    MAX_RAW_IMAGE_INPUT_BYTES,
  );
  if (!headerCheck.ok || !headerCheck.detectedMime) {
    throw new Error(headerCheck.error ?? 'Invalid image file.');
  }
  const origMime = headerCheck.detectedMime;

  const { width: origW, height: origH, img } = await loadHtmlImageFromBlob(file);
  const detectedQrUrls = await detectQrUrlsFromImageElement(img);

  // Guard: never re-compress already-optimized blobs or valid originals already <= 1 MB
  if (
    optimizedBlobRegistry.has(file) ||
    shouldKeepOriginalImage({
      originalBytes: file.size,
      width: origW,
      height: origH,
      maxDimension,
      targetMaxBytes,
      hardMaxBytes,
    })
  ) {
    return {
      file,
      blob: file,
      mimeType: origMime,
      fileName: file.name,
      width: origW,
      height: origH,
      originalBytes: file.size,
      compressedBytes: file.size,
      reductionPercent: 0,
      wasCompressed: false,
      detectedQrUrls,
    };
  }

  const tryEncode = async (
    w: number,
    h: number,
    mime: 'image/webp' | 'image/jpeg',
    qualities: number[],
  ): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    let best: Blob | null = null;
    for (const q of qualities) {
      const candidate = await canvasToBlob(canvas, mime, q);
      if (!candidate) continue;
      if (candidate.size <= targetMaxBytes) {
        return candidate;
      }
      if (!best || (best.size > hardMaxBytes && candidate.size < best.size)) {
        best = candidate;
      } else if (candidate.size <= hardMaxBytes && (!best || best.size > hardMaxBytes)) {
        best = candidate;
      }
    }
    return best;
  };

  // Pass 1: Preserve original resolution up to 2400px with high-quality 95% -> 92% -> 90% -> 86%
  const initialScale = Math.min(1, maxDimension / Math.max(origW, origH));
  let curW = Math.max(1, Math.round(origW * initialScale));
  let curH = Math.max(1, Math.round(origH * initialScale));

  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let bestBlob = await tryEncode(curW, curH, 'image/webp', [0.95, 0.92, 0.90, 0.86]);
  if (!bestBlob || bestBlob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    bestBlob = await tryEncode(curW, curH, 'image/jpeg', [0.95, 0.92, 0.90, 0.86]);
  }
  let bestW = curW;
  let bestH = curH;

  // Pass 2: Only scale down gently if still exceeding hardMaxBytes (1 MB), prioritizing high quality (0.88-0.90)
  if (bestBlob && bestBlob.size > Math.min(hardMaxBytes, softMaxBytes) && bestBlob.size > hardMaxBytes) {
    const scaleSteps = [2048, 1760, 1500, minReadableEdge, 1024];
    for (const nextEdge of scaleSteps) {
      if (Math.max(origW, origH) <= nextEdge && bestBlob.size <= hardMaxBytes) break;
      const factor = Math.min(1, nextEdge / Math.max(origW, origH));
      const candW = Math.max(1, Math.round(origW * factor));
      const candH = Math.max(1, Math.round(origH * factor));
      const candidate = await tryEncode(candW, candH, mimeType, [0.90, 0.86, 0.82]);
      if (candidate && (candidate.size <= hardMaxBytes || candidate.size < bestBlob.size)) {
        bestBlob = candidate;
        bestW = candW;
        bestH = candH;
      }
      if (bestBlob.size <= hardMaxBytes) break;
    }
  }

  // Last resort for extreme multi-megapixel files still > 1 MB
  if (bestBlob && bestBlob.size > hardMaxBytes) {
    const candW = Math.max(640, Math.round(bestW * 0.8));
    const candH = Math.max(640, Math.round(bestH * 0.8));
    const fallback = await tryEncode(candW, candH, mimeType, [0.78, 0.72]);
    if (fallback && fallback.size < bestBlob.size) {
      bestBlob = fallback;
      bestW = candW;
      bestH = candH;
    }
  }

  if (!bestBlob) {
    throw new Error('Browser canvas compression failed for this image.');
  }
  if (bestBlob.size > hardMaxBytes) {
    throw new Error(
      `Compressed image (${formatFileSizeLabel(bestBlob.size)}) still exceeds ${formatFileSizeLabel(hardMaxBytes)}. Please choose a smaller image.`,
    );
  }

  if (
    shouldKeepOriginalImage({
      originalBytes: file.size,
      candidateBytes: bestBlob.size,
      width: origW,
      height: origH,
      maxDimension,
      targetMaxBytes,
      hardMaxBytes,
    })
  ) {
    return {
      file,
      blob: file,
      mimeType: origMime,
      fileName: file.name,
      width: origW,
      height: origH,
      originalBytes: file.size,
      compressedBytes: file.size,
      reductionPercent: 0,
      wasCompressed: false,
      detectedQrUrls,
    };
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'poster';
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  const fileName = `${baseName}.${ext}`;
  const optimizedFile = new File([bestBlob], fileName, {
    type: mimeType,
    lastModified: file.lastModified,
  });
  optimizedBlobRegistry.add(optimizedFile);
  const stats = computeCompressionReduction(file.size, optimizedFile.size);
  const qualityPreservedNote =
    optimizedFile.size > targetMaxBytes
      ? 'High-quality encoding preserved up to 1 MB for fine poster text & QR codes'
      : undefined;

  return {
    file: optimizedFile,
    blob: optimizedFile,
    mimeType,
    fileName,
    width: bestW,
    height: bestH,
    originalBytes: stats.originalBytes,
    compressedBytes: stats.compressedBytes,
    reductionPercent: stats.reductionPercent,
    wasCompressed: true,
    qualityPreservedNote,
    detectedQrUrls,
  };
}

/**
 * Compresses and optimizes an image via offscreen canvas (delegating to optimizePosterImageClient).
 */
export async function compressImageForUpload(
  file: File,
  {
    targetMaxBytes = TARGET_OPTIMIZED_POSTER_BYTES,
    hardMaxBytes = MAX_POSTER_BYTES,
    maxDimension = 1600,
  }: { targetMaxBytes?: number; hardMaxBytes?: number; maxDimension?: number } = {},
): Promise<OptimizedClientImage> {
  return optimizePosterImageClient(file, {
    targetMaxBytes,
    softMaxBytes: Math.max(targetMaxBytes, SOFT_READABILITY_POSTER_BYTES),
    hardMaxBytes,
    maxDimension,
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image bytes.'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadImageWithProgress(params: {
  idToken: string;
  purpose: MediaUploadPurpose;
  blob: Blob;
  mimeType: string;
  fileName: string;
  onProgress?: (percent: number) => void;
}): Promise<UploadedMediaAsset> {
  if (!params.idToken) {
    throw new Error('Sign in with a verified VIT-AP account before uploading images.');
  }
  if (params.blob.size > MAX_POSTER_BYTES) {
    throw new Error('Maximum file size: 1 MB.');
  }

  params.onProgress?.(10);
  const dataBase64 = await blobToBase64(params.blob);
  params.onProgress?.(20);

  return new Promise<UploadedMediaAsset>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/api/media/upload`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${params.idToken}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(95, Math.max(20, Math.round(20 + (ev.loaded / ev.total) * 75)));
        params.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let body: Record<string, unknown> = {};
      try {
        body = xhr.responseText ? (JSON.parse(xhr.responseText) as Record<string, unknown>) : {};
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && typeof body.url === 'string' && typeof body.publicId === 'string') {
        params.onProgress?.(100);
        resolve({
          url: body.url,
          publicId: body.publicId,
          width: typeof body.width === 'number' ? body.width : undefined,
          height: typeof body.height === 'number' ? body.height : undefined,
          bytes: typeof body.bytes === 'number' ? body.bytes : params.blob.size,
          format: typeof body.format === 'string' ? body.format : 'webp',
          accessMode: body.accessMode === 'authenticated' ? 'authenticated' : 'upload',
        });
        return;
      }
      const message =
        typeof body.error === 'string' ? body.error : `Upload failed (HTTP ${xhr.status}).`;
      reject(new Error(message));
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading image to backend server.'));
    };

    xhr.send(
      JSON.stringify({
        purpose: params.purpose,
        mimeType: params.mimeType,
        fileName: params.fileName,
        dataBase64,
      }),
    );
  });
}
