import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

export const MAX_IMAGE_BYTES = 1024 * 1024; // Strict 1 MB maximum
export const MAX_DIMENSION_PX = 10000;

export const ALLOWED_MEDIA_PURPOSES = {
  event_poster: {
    folder: 'vitap-campus-events/posters',
    accessMode: 'upload',
    roles: ['admin', 'super_admin'],
  },
  issue_screenshot: {
    folder: 'vitap-campus-events/issue-screenshots',
    accessMode: 'authenticated',
    roles: ['admin', 'super_admin', 'student'],
  },
};

/**
 * Loads server-only environment variables from a local `.env` file without ever loading `VITE_*`
 * or overwriting explicitly provided shell variables.
 */
export function loadServerEnvFile(envFilePath = path.resolve(process.cwd(), '.env')) {
  if (!fs.existsSync(envFilePath)) return;
  const raw = fs.readFileSync(envFilePath, 'utf8');
  for (const lineRaw of raw.split(/\r?\n/)) {
    const line = lineRaw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!key || key.startsWith('VITE_') || process.env[key]) continue;
    process.env[key] = value;
  }
}

export function getCloudinaryConfig(env = process.env) {
  const cloudName = typeof env.CLOUDINARY_CLOUD_NAME === 'string' ? env.CLOUDINARY_CLOUD_NAME.trim() : '';
  const apiKey = typeof env.CLOUDINARY_API_KEY === 'string' ? env.CLOUDINARY_API_KEY.trim() : '';
  const apiSecret = typeof env.CLOUDINARY_API_SECRET === 'string' ? env.CLOUDINARY_API_SECRET.trim() : '';

  if (!cloudName || !apiKey || !apiSecret) {
    const err = new Error(
      'Cloudinary server configuration missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the backend server.',
    );
    err.statusCode = 503;
    throw err;
  }

  return { cloudName, apiKey, apiSecret };
}

function parsePngDimensions(buf) {
  if (buf.length < 24) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buf) {
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    // Start of Frame markers containing dimensions (SOF0..SOF15 excluding DHT/DAC/JPG)
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      if (offset + 9 > buf.length) return null;
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (offset + 4 > buf.length) break;
    const segmentLength = buf.readUInt16BE(offset + 2);
    if (segmentLength < 2) break;
    offset += 2 + segmentLength;
  }
  return null;
}

function parseWebpDimensions(buf) {
  if (buf.length < 30) return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (b0 | ((b1 & 0x3f) << 8));
    const height = 1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
    return { width, height };
  }
  if (chunk === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  return null;
}

/**
 * Inspects binary magic bytes & container headers to verify genuine JPG, PNG, or WebP images.
 */
export function detectAndValidateImageBuffer(buf, declaredMimeType = '', maxBytes = MAX_IMAGE_BYTES) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    const err = new Error('Uploaded image file is empty.');
    err.statusCode = 400;
    throw err;
  }
  if (buf.length > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(maxBytes % (1024 * 1024) === 0 ? 0 : 1);
    const err = new Error(`Image exceeds the strict ${maxMb} MB maximum file size limit.`);
    err.statusCode = 413;
    throw err;
  }

  let detected = null;
  let dimensions = null;

  // JPEG: FF D8 FF
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detected = { format: 'jpg', mimeType: 'image/jpeg' };
    dimensions = parseJpegDimensions(buf);
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    detected = { format: 'png', mimeType: 'image/png' };
    dimensions = parsePngDimensions(buf);
  }
  // WebP: RIFF....WEBP + VP8/VP8L/VP8X
  else if (
    buf.length >= 25 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(buf.toString('ascii', 12, 16))
  ) {
    detected = { format: 'webp', mimeType: 'image/webp' };
    dimensions = parseWebpDimensions(buf);
  }

  if (!detected) {
    const err = new Error(
      'Unsupported or corrupted image file. Only genuine JPG, JPEG, PNG, and WebP images are permitted.',
    );
    err.statusCode = 415;
    throw err;
  }

  const normMime = String(declaredMimeType || '').trim().toLowerCase();
  if (normMime) {
    const allowedMimeAlias =
      (detected.mimeType === 'image/jpeg' && (normMime === 'image/jpeg' || normMime === 'image/jpg')) ||
      normMime === detected.mimeType;
    if (!allowedMimeAlias) {
      const err = new Error(
        `File content (${detected.mimeType}) does not match declared file type (${normMime}).`,
      );
      err.statusCode = 400;
      throw err;
    }
  }

  if (!dimensions || dimensions.width < 1 || dimensions.height < 1) {
    const err = new Error('Could not read valid image dimensions from file contents.');
    err.statusCode = 400;
    throw err;
  }

  if (dimensions.width > MAX_DIMENSION_PX || dimensions.height > MAX_DIMENSION_PX) {
    const err = new Error(`Image dimensions exceed maximum ${MAX_DIMENSION_PX}x${MAX_DIMENSION_PX}px limit.`);
    err.statusCode = 400;
    throw err;
  }

  return {
    format: detected.format,
    mimeType: detected.mimeType,
    bytes: buf.length,
    width: dimensions.width,
    height: dimensions.height,
  };
}

export function decodeAndValidateBase64Image(dataBase64, declaredMimeType = '') {
  if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
    const err = new Error('Missing image data.');
    err.statusCode = 400;
    throw err;
  }

  // Strip optional data URI prefix if passed
  const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
    const err = new Error('Malformed base64 image payload.');
    err.statusCode = 400;
    throw err;
  }

  // Pre-flight size check before allocating huge buffers
  const approxBytes = Math.floor((cleanB64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES + 4) {
    const err = new Error('Image exceeds the strict 1 MB maximum file size limit.');
    err.statusCode = 413;
    throw err;
  }

  const buf = Buffer.from(cleanB64, 'base64');
  const meta = detectAndValidateImageBuffer(buf, declaredMimeType);
  return { buffer: buf, ...meta };
}

/**
 * Generates standard Cloudinary SHA-1 parameter signature (`sorted k=v&... + apiSecret`).
 */
export function signCloudinaryParams(params, apiSecret) {
  const entries = Object.entries(params)
    .filter(([, val]) => val !== undefined && val !== null && val !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  const toSign = `${entries.join('&')}${apiSecret}`;
  return crypto.createHash('sha1').update(toSign).digest('hex');
}

/**
 * Sliding-window in-memory rate limiter for upload/delete abuse protection.
 */
export function createRateLimiter({ windowMs = 10 * 60 * 1000, maxRequests = 15 } = {}) {
  const hits = new Map();
  return {
    consume(key, customMax = maxRequests, nowMs = Date.now()) {
      const cutoff = nowMs - windowMs;
      const list = (hits.get(key) ?? []).filter((t) => t > cutoff);
      if (list.length >= customMax) {
        const retryAfterSeconds = Math.max(1, Math.ceil((list[0] + windowMs - nowMs) / 1000));
        return { allowed: false, retryAfterSeconds, remaining: 0 };
      }
      list.push(nowMs);
      hits.set(key, list);
      if (hits.size > 5000) {
        // Evict stale keys deterministically
        for (const [k, tsList] of hits.entries()) {
          if (tsList.length === 0 || tsList[tsList.length - 1] <= cutoff) {
            hits.delete(k);
          }
        }
      }
      return { allowed: true, retryAfterSeconds: 0, remaining: customMax - list.length };
    },
  };
}

export async function uploadImageToCloudinary(
  { buffer, format, mimeType, purpose, fileName },
  { fetchImpl = fetch, env = process.env } = {},
) {
  const spec = ALLOWED_MEDIA_PURPOSES[purpose];
  if (!spec) {
    const err = new Error('Invalid media upload purpose.');
    err.statusCode = 400;
    throw err;
  }

  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig(env);
  const timestamp = Math.floor(Date.now() / 1000);
  const transformation =
    purpose === 'event_poster' ? 'c_limit,w_2400,h_2400,q_auto:best' : 'c_limit,w_1920,h_1920,q_auto:good';
  const signParams = {
    folder: spec.folder,
    overwrite: 'false',
    timestamp,
    transformation,
    type: spec.accessMode,
    unique_filename: 'true',
  };
  const signature = signCloudinaryParams(signParams, apiSecret);

  const safeBaseName = path.basename(String(fileName || 'poster'), path.extname(String(fileName || '')))
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 48) || 'campus-image';

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `${safeBaseName}.${format}`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', spec.folder);
  form.append('type', spec.accessMode);
  form.append('transformation', transformation);
  form.append('overwrite', 'false');
  form.append('unique_filename', 'true');
  form.append('signature', signature);

  const response = await fetchImpl(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    { method: 'POST', body: form },
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.public_id || !payload?.secure_url) {
    const msg =
      typeof payload?.error?.message === 'string'
        ? `Cloudinary upload failed: ${payload.error.message}`
        : `Cloudinary upload failed (HTTP ${response.status}).`;
    const err = new Error(msg);
    err.statusCode = response.status >= 400 && response.status < 500 ? 400 : 502;
    throw err;
  }

  return {
    url: String(payload.secure_url),
    publicId: String(payload.public_id),
    width: Number(payload.width) || undefined,
    height: Number(payload.height) || undefined,
    bytes: Number(payload.bytes) || buffer.length,
    format: String(payload.format || format),
    accessMode: spec.accessMode,
  };
}

export function buildPrivateDownloadUrl(
  { publicId, format = 'png', accessMode = 'authenticated', ttlSeconds = 60 },
  env = process.env,
) {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig(env);
  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = nowSec + ttlSeconds;
  const signParams = {
    expires_at: expiresAt,
    format,
    public_id: publicId,
    timestamp: nowSec,
    type: accessMode,
  };
  const signature = signCloudinaryParams(signParams, apiSecret);
  const qs = new URLSearchParams({
    api_key: apiKey,
    expires_at: String(expiresAt),
    format,
    public_id: publicId,
    signature,
    timestamp: String(nowSec),
    type: accessMode,
  });
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/download?${qs.toString()}`;
}

export async function destroyCloudinaryAsset(
  { publicId, accessMode = 'upload' },
  { fetchImpl = fetch, env = process.env } = {},
) {
  if (!publicId || typeof publicId !== 'string') {
    const err = new Error('Missing Cloudinary publicId.');
    err.statusCode = 400;
    throw err;
  }
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig(env);
  const timestamp = Math.floor(Date.now() / 1000);
  const signParams = {
    invalidate: 'true',
    public_id: publicId,
    timestamp,
    ...(accessMode !== 'upload' ? { type: accessMode } : {}),
  };
  const signature = signCloudinaryParams(signParams, apiSecret);

  const form = new URLSearchParams({
    public_id: publicId,
    invalidate: 'true',
    timestamp: String(timestamp),
    api_key: apiKey,
    signature,
    ...(accessMode !== 'upload' ? { type: accessMode } : {}),
  });

  const response = await fetchImpl(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      typeof payload?.error?.message === 'string'
        ? `Cloudinary delete failed: ${payload.error.message}`
        : `Cloudinary delete failed (HTTP ${response.status}).`,
    );
    err.statusCode = 502;
    throw err;
  }

  return {
    ok: true,
    result: String(payload?.result || 'unknown'),
    invalidated: true,
  };
}

/**
 * Extracts a project Cloudinary publicId from a stored Cloudinary URL when posterPublicId is absent.
 */
export function extractCloudinaryPublicIdFromUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(trimmed)) return '';
  const marker = '/vitap-campus-events/';
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return '';
  const tail = trimmed.slice(idx + 1).split(/[?#]/)[0];
  return tail.replace(/\.[a-z0-9]+$/i, '');
}

/**
 * Deletes an image (plus derived transformations via invalidate=true) with bounded transient retries.
 */
export async function destroyCloudinaryAssetWithRetry(
  { publicId, accessMode = 'upload' },
  { fetchImpl = fetch, env = process.env, retryDelaysMs = [250, 750] } = {},
) {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      const res = await destroyCloudinaryAsset(
        { publicId, accessMode },
        { fetchImpl, env },
      );
      return { ...res, attempts: attempt };
    } catch (err) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 0;
      const retryIdx = attempt - 1;
      // Do not retry deterministic 4xx configuration/validation errors
      if (retryIdx >= retryDelaysMs.length || (status >= 400 && status < 500 && status !== 429)) {
        err.cleanupAttempts = attempt;
        throw err;
      }
      const delay = retryDelaysMs[retryIdx];
      if (delay > 0) {
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
}

/**
 * Verifies zero live Firestore documents still reference `publicId` before destroying in Cloudinary.
 */
export async function countFirestoreAssetReferences(adminDb, publicId, ignore = {}) {
  const checks = [
    { collection: 'events', field: 'posterPublicId' },
    { collection: 'event_submissions', field: 'posterPublicId' },
    { collection: 'reported_issues', field: 'screenshotPublicId' },
  ];
  let refCount = 0;

  const snaps = await Promise.all(
    checks.map((c) => adminDb.collection(c.collection).where(c.field, '==', publicId).limit(5).get()),
  );

  snaps.forEach((snap, idx) => {
    const colName = checks[idx].collection;
    for (const d of snap.docs) {
      if (ignore.collection === colName && ignore.docId === d.id) continue;
      refCount += 1;
    }
  });

  return refCount;
}
