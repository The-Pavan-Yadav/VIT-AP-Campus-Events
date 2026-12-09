import { MAX_POSTER_BYTES, TARGET_OPTIMIZED_POSTER_BYTES } from './cloudinaryUrl';

export type MediaUploadPurpose = 'event_poster' | 'submission_poster' | 'issue_screenshot';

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

const API_BASE = import.meta.env.VITE_SUPER_ADMIN_API_URL?.trim().replace(/\/$/, '') ?? '';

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

export async function validateImageFileClient(file: File): Promise<ValidatedClientImage> {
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

  if (file.size > MAX_POSTER_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      oversized: true,
      detectedMime,
      width,
      height,
      bytes: file.size,
      error: `File size (${sizeMb} MB) exceeds the strict 1 MB limit. Choose a smaller image or click "Compress (~150 KB) & Upload".`,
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
 * Compresses and optimizes an image via an offscreen canvas toward ~100-200 KB while preserving crisp text readability.
 */
export async function compressImageForUpload(
  file: File,
  {
    targetMaxBytes = TARGET_OPTIMIZED_POSTER_BYTES,
    hardMaxBytes = MAX_POSTER_BYTES,
    maxDimension = 1600,
  }: { targetMaxBytes?: number; hardMaxBytes?: number; maxDimension?: number } = {},
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg'; fileName: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Unable to decode image for compression.'));
    img.src = objectUrl;
  }).finally(() => {
    URL.revokeObjectURL(objectUrl);
  });

  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  let curWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  let curHeight = Math.max(1, Math.round(img.naturalHeight * scale));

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
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    let best: Blob | null = null;
    for (const q of qualities) {
      const candidate = await canvasToBlob(canvas, mime, q);
      if (!candidate) continue;
      best = candidate;
      if (candidate.size <= targetMaxBytes) {
        return candidate;
      }
    }
    return best;
  };

  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let resultBlob = await tryEncode(curWidth, curHeight, 'image/webp', [0.86, 0.78, 0.68, 0.58]);
  if (!resultBlob || resultBlob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    resultBlob = await tryEncode(curWidth, curHeight, 'image/jpeg', [0.86, 0.78, 0.68, 0.58]);
  }

  if (resultBlob && resultBlob.size > targetMaxBytes) {
    const stepDownScale = 0.75;
    curWidth = Math.max(480, Math.round(curWidth * stepDownScale));
    curHeight = Math.max(270, Math.round(curHeight * stepDownScale));
    const smaller = await tryEncode(curWidth, curHeight, mimeType, [0.76, 0.65, 0.54]);
    if (smaller && smaller.size < resultBlob.size) {
      resultBlob = smaller;
    }
  }

  if (!resultBlob) {
    throw new Error('Browser canvas compression failed for this image.');
  }
  if (resultBlob.size > hardMaxBytes) {
    throw new Error('Compressed image still exceeds 1 MB. Please pick a smaller image.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'poster';
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  return {
    blob: resultBlob,
    mimeType,
    fileName: `${baseName}.${ext}`,
    width: curWidth,
    height: curHeight,
  };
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
