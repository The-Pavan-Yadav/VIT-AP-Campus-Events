import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  ALLOWED_MEDIA_PURPOSES,
  buildPrivateDownloadUrl,
  createRateLimiter,
  decodeAndValidateBase64Image,
  destroyCloudinaryAsset,
  detectAndValidateImageBuffer,
  MAX_IMAGE_BYTES,
  signCloudinaryParams,
  uploadImageToCloudinary,
} from '../server/cloudinaryService.mjs';
import { handleApiRequest } from '../server/superAdminServer.mjs';
import {
  buildCloudinaryTransformedUrl,
  getOriginalCloudinaryUrl,
  getResponsivePosterProps,
} from '../src/lib/cloudinaryUrl.ts';

// Minimal valid 1x1 PNG binary
const VALID_PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

// Minimal valid JPEG SOF0 header + EOI
const VALID_JPEG_HEADER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x20, 0x01, 0x01, 0x11,
  0x00, 0xff, 0xd9,
]);

// Minimal valid WebP VP8X container (32x18)
const VALID_WEBP_VP8X = Buffer.from([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x18, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, // WEBP
  0x56, 0x50, 0x38, 0x58, // VP8X
  0x0a, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x1f, 0x00, 0x00, // width - 1 = 31 -> 32
  0x11, 0x00, 0x00, // height - 1 = 17 -> 18
]);

test('detectAndValidateImageBuffer accepts real PNG, JPEG, and WebP headers with valid dimensions', () => {
  const pngMeta = detectAndValidateImageBuffer(VALID_PNG_1X1, 'image/png');
  assert.equal(pngMeta.format, 'png');
  assert.equal(pngMeta.width, 1);
  assert.equal(pngMeta.height, 1);

  const jpgMeta = detectAndValidateImageBuffer(VALID_JPEG_HEADER, 'image/jpeg');
  assert.equal(jpgMeta.format, 'jpg');
  assert.equal(jpgMeta.width, 32);
  assert.equal(jpgMeta.height, 16);

  const webpMeta = detectAndValidateImageBuffer(VALID_WEBP_VP8X, 'image/webp');
  assert.equal(webpMeta.format, 'webp');
  assert.equal(webpMeta.width, 32);
  assert.equal(webpMeta.height, 18);
});

test('detectAndValidateImageBuffer rejects SVG/HTML/PDF/oversized and MIME-spoofed files', () => {
  assert.throws(
    () => detectAndValidateImageBuffer(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml'),
    { statusCode: 415 },
  );
  assert.throws(
    () => detectAndValidateImageBuffer(Buffer.from('%PDF-1.7\n'), 'application/pdf'),
    { statusCode: 415 },
  );
  assert.throws(
    () => detectAndValidateImageBuffer(VALID_PNG_1X1, 'image/jpeg'),
    { statusCode: 400 },
  );

  const oversized = Buffer.concat([VALID_PNG_1X1, Buffer.alloc(MAX_IMAGE_BYTES + 1 - VALID_PNG_1X1.length)]);
  assert.throws(() => detectAndValidateImageBuffer(oversized, 'image/png'), { statusCode: 413 });

  const b64Oversized = Buffer.alloc(MAX_IMAGE_BYTES + 100).toString('base64');
  assert.throws(() => decodeAndValidateBase64Image(b64Oversized, 'image/png'), { statusCode: 413 });
});

test('signCloudinaryParams generates exact sorted SHA-1 signature', () => {
  const secret = 'test_secret_xyz';
  const params = { timestamp: 1700000000, folder: 'vitap-campus-events/posters', type: 'upload' };
  const expected = crypto
    .createHash('sha1')
    .update(`folder=vitap-campus-events/posters&timestamp=1700000000&type=upload${secret}`)
    .digest('hex');
  assert.equal(signCloudinaryParams(params, secret), expected);
});

test('uploadImageToCloudinary and destroyCloudinaryAsset enforce folders, authenticated mode, and server signatures', async () => {
  const testEnv = {
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-key',
    CLOUDINARY_API_SECRET: 'test-secret',
  };

  let capturedUrl = '';
  let capturedForm = null;
  const mockFetch = async (url, init) => {
    capturedUrl = url;
    capturedForm = init.body;
    return new Response(
      JSON.stringify({
        secure_url: 'https://res.cloudinary.com/test-cloud/image/authenticated/s--abc--/v1/vitap-campus-events/issue-screenshots/shot1.png',
        public_id: 'vitap-campus-events/issue-screenshots/shot1',
        width: 1,
        height: 1,
        bytes: VALID_PNG_1X1.length,
        format: 'png',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const result = await uploadImageToCloudinary(
    {
      buffer: VALID_PNG_1X1,
      format: 'png',
      mimeType: 'image/png',
      purpose: 'issue_screenshot',
      fileName: 'bug-screen.png',
    },
    { fetchImpl: mockFetch, env: testEnv },
  );

  assert.equal(capturedUrl, 'https://api.cloudinary.com/v1_1/test-cloud/image/upload');
  assert.equal(capturedForm.get('folder'), 'vitap-campus-events/issue-screenshots');
  assert.equal(capturedForm.get('type'), 'authenticated');
  assert.equal(result.accessMode, 'authenticated');

  let destroyBody = '';
  const destroyRes = await destroyCloudinaryAsset(
    { publicId: result.publicId, accessMode: 'authenticated' },
    {
      env: testEnv,
      fetchImpl: async (url, init) => {
        assert.equal(url, 'https://api.cloudinary.com/v1_1/test-cloud/image/destroy');
        destroyBody = init.body;
        return new Response(JSON.stringify({ result: 'ok' }), { status: 200 });
      },
    },
  );
  assert.equal(destroyRes.ok, true);
  assert.match(destroyBody, /type=authenticated/);
  assert.match(destroyBody, /invalidate=true/);

  const signedDl = buildPrivateDownloadUrl(
    { publicId: result.publicId, format: 'png', accessMode: 'authenticated', ttlSeconds: 60 },
    testEnv,
  );
  assert.match(signedDl, /^https:\/\/api\.cloudinary\.com\/v1_1\/test-cloud\/image\/download\?/);
  assert.match(signedDl, /type=authenticated/);
  assert.match(signedDl, /signature=[a-f0-9]{40}/);
});

test('createRateLimiter enforces sliding-window upload limits cleanly', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  assert.equal(limiter.consume('uid:u1', 2, 1000).allowed, true);
  assert.equal(limiter.consume('uid:u1', 2, 2000).allowed, true);
  const blocked = limiter.consume('uid:u1', 2, 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 57);
  // Window expires cleanly after 61s
  assert.equal(limiter.consume('uid:u1', 2, 62_000).allowed, true);
});

test('cloudinaryUrl builds responsive f_auto,q_auto transformations and ignores non-Cloudinary URLs', () => {
  const raw = 'https://res.cloudinary.com/demo/image/upload/v17000/vitap-campus-events/posters/hack.webp';
  const transformed = buildCloudinaryTransformedUrl(raw, { width: 800 });
  assert.equal(
    transformed,
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:best,c_limit,w_800/v17000/vitap-campus-events/posters/hack.webp',
  );
  const resp = getResponsivePosterProps(raw);
  assert.match(resp.srcSet ?? '', /w_720.*720w/);
  assert.match(resp.srcSet ?? '', /w_1800.*1800w/);

  const fullOrig = getOriginalCloudinaryUrl(raw);
  assert.equal(
    fullOrig,
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:best/v17000/vitap-campus-events/posters/hack.webp',
  );
  assert.doesNotMatch(fullOrig, /c_fill|c_crop/);

  const external = 'https://example.com/poster.jpg';
  assert.equal(buildCloudinaryTransformedUrl(external, { width: 800 }), external);
  assert.equal(getResponsivePosterProps(external).srcSet, undefined);
});

test('Backend API blocks student poster uploads while preserving admin event_poster & student issue_screenshot permissions', async () => {
  assert.equal('submission_poster' in ALLOWED_MEDIA_PURPOSES, false);
  assert.deepEqual(ALLOWED_MEDIA_PURPOSES.event_poster.roles, ['admin', 'super_admin']);
  assert.deepEqual(ALLOWED_MEDIA_PURPOSES.issue_screenshot.roles, ['admin', 'super_admin', 'student']);

  const adminAuth = {
    async verifyIdToken(token) {
      if (token === 'student-token') {
        return {
          uid: 'stu-123',
          email: 'student@vitapstudent.ac.in',
          email_verified: true,
        };
      }
      throw new Error('invalid');
    },
  };
  const adminDb = {
    collection() {
      return {
        doc() {
          return {
            async get() {
              return { exists: true, data: () => ({ status: 'Active' }) };
            },
          };
        },
      };
    },
  };

  const makeUploadReq = (purpose) => {
    let status = 200;
    let body = null;
    const req = {
      method: 'POST',
      url: '/api/media/upload',
      headers: {
        host: 'vitap-campus-events.vercel.app',
        authorization: 'Bearer student-token',
      },
      body: { purpose, mimeType: 'image/png', dataBase64: VALID_PNG_1X1.toString('base64') },
      socket: { remoteAddress: '203.0.113.10' },
    };
    const res = {
      setHeader() {},
      writeHead(code) { status = code; },
      end(raw) { body = raw ? JSON.parse(raw) : null; },
    };
    return { req, res, result: () => ({ status, body }) };
  };

  // Deprecated student submission_poster purpose must be rejected with HTTP 400
  const subAttempt = makeUploadReq('submission_poster');
  await handleApiRequest(subAttempt.req, subAttempt.res, { adminDb, adminAuth });
  assert.equal(subAttempt.result().status, 400);

  // Admin-only event_poster purpose must be rejected for students with HTTP 403
  const posterAttempt = makeUploadReq('event_poster');
  await handleApiRequest(posterAttempt.req, posterAttempt.res, { adminDb, adminAuth });
  assert.equal(posterAttempt.result().status, 403);
});
