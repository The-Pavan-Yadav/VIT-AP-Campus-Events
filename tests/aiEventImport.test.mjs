import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  cleanExtractedUrl,
  clearAiExtractionCacheForTest,
  extractEventWithGemini,
  resolveGenerationConfigForModel,
  sanitizeExtractedEventPayload,
  validateAndDecodeAiSourceAttachment,
} from '../server/aiEventImportService.mjs';
import { handleApiRequest } from '../server/superAdminServer.mjs';
import {
  buildEventPayloadFromAiDraft,
  buildPreviewCampusEventFromDraft,
  findPotentialDuplicateEvents,
  validateAiImportSourceFile,
} from '../src/lib/aiEventImport.ts';
import {
  computeCompressionReduction,
  formatFileSizeLabel,
  MAX_RAW_IMAGE_INPUT_BYTES,
  normalizeDetectedQrUrl,
  shouldKeepOriginalImage,
  validateImageHeaderAndMaxBytes,
} from '../src/lib/imageUpload.ts';

function buildMinimalPngBuffer(width = 640, height = 960) {
  const buf = Buffer.alloc(32, 0);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR chunk length (13) + type + width + height
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 4, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function buildMinimalPdfBuffer() {
  return Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf8');
}

function makeFakeGeminiClient(payloadObj) {
  const calls = [];
  const callOptions = [];
  return {
    calls,
    callOptions,
    interactions: {
      async create(params, options) {
        calls.push(params);
        callOptions.push(options);
        return {
          status: 'completed',
          output_text: JSON.stringify(payloadObj),
        };
      },
    },
  };
}

function makeCompleteMockPayload() {
  return {
    title: 'VTAPP National Hackathon 2026',
    category: 'Hackathons',
    tags: ['AI', 'Cloud', '36-hour'],
    shortDescription: '36-hour national inter-university hackathon hosted at VIT-AP.',
    description: 'Build production prototypes across AI, cloud systems, and campus tooling.',
    startDate: '2026-12-20',
    startTime: '09:30',
    endDate: '2026-12-21',
    endTime: '18:00',
    mode: 'Offline (On Campus)',
    venue: 'AB-1 Auditorium, VIT-AP',
    registrationDeadlineDate: '2026-12-18',
    registrationDeadlineTime: '23:59',
    registrationUrl: 'https://forms.vitap.ac.in/vtapp-2026',
    registrationFee: '₹250 / Team',
    prizePool: '₹75,000 + Certificates',
    capacity: 150,
    eligibility: 'All B.Tech & M.Tech students',
    minTeamSize: 2,
    maxTeamSize: 4,
    organizerClubOrDept: 'SCOPE & MSC VIT-AP',
    organizerName: 'Ananya Rao',
    contactName: 'Ananya Rao',
    contactPhone: '+91 98490 21450',
    contactEmail: 'vtapp.hack@vitap.ac.in',
    officialAnnouncementUrl: 'https://vitap.ac.in/notices/vtapp-2026',
    odStatus: 'available',
    odEligibilityNote: 'Registered teams participating full-time',
    odTimeSlotsNote: '9:30 AM – 6:00 PM IST',
    schedule: [{ time: '9:30 AM', title: 'Opening Ceremony', detail: 'AB-1 Auditorium' }],
    rules: ['Carry college ID cards at check-in.'],
    additionalInfo: 'Bring your own extension cords.',
    conflicts: [],
    promptInjectionDetected: false,
  };
}

test('extractEventWithGemini handles complete PNG poster with structured model output', async () => {
  clearAiExtractionCacheForTest();
  const client = makeFakeGeminiClient(makeCompleteMockPayload());
  const pngB64 = buildMinimalPngBuffer().toString('base64');

  const res = await extractEventWithGemini(
    { attachmentBase64: pngB64, attachmentMimeType: 'image/png' },
    { geminiClient: client, env: { GEMINI_API_KEY: 'test-key-never-logged' } },
  );

  assert.equal(res.ok, true);
  assert.equal(res.model, 'gemini-3.5-flash-lite');
  assert.equal(res.deduped, false);
  assert.equal(typeof res.timingsMs?.totalMs, 'number');
  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].store, false);
  assert.equal(client.callOptions[0]?.retries?.strategy, 'none');
  assert.equal(client.calls[0].generation_config?.thinking_level, 'minimal');
  assert.equal(client.calls[0].input[0].type, 'image');
  assert.equal(client.calls[0].input[0].resolution, 'high');
  assert.equal(res.fieldSources.title, 'poster');
  assert.equal(res.formPrefill.startDate, '2026-12-20');
  assert.equal(res.formPrefill.startTime, '09:30');
  assert.equal(res.formPrefill.title, 'VTAPP National Hackathon 2026');
  assert.equal(res.formPrefill.startDateTime, '2026-12-20T09:30');
  assert.equal(res.formPrefill.endDateTime, '2026-12-21T18:00');
  assert.equal(res.formPrefill.odStatus, 'available');
  assert.equal(res.formPrefill.minTeamSize, '2');
  assert.equal(res.formPrefill.maxTeamSize, '4');
  assert.ok(res.formPrefill.description.includes('Bring your own extension cords.'));
});

test('Strict missing information policy leaves missing fields null/blank and strips placeholders', async () => {
  clearAiExtractionCacheForTest();
  const client = makeFakeGeminiClient({
    title: 'Robotics Open House',
    category: 'Unknown',
    tags: [],
    shortDescription: 'N/A',
    description: 'TBD',
    startDate: '2026-12-28',
    startTime: null,
    endDate: null,
    endTime: null,
    mode: null,
    venue: 'Not Provided',
    registrationDeadlineDate: null,
    registrationDeadlineTime: null,
    registrationUrl: 'javascript:alert(1)',
    registrationFee: 'Not Specified',
    prizePool: '-',
    capacity: null,
    eligibility: 'Not mentioned',
    minTeamSize: null,
    maxTeamSize: null,
    organizerClubOrDept: null,
    organizerName: null,
    contactName: null,
    contactPhone: 'N/A',
    contactEmail: 'invalid-email',
    officialAnnouncementUrl: 'TBD',
    odStatus: 'not-confirmed',
    odEligibilityNote: null,
    odTimeSlotsNote: null,
    schedule: [],
    rules: [],
    additionalInfo: 'none',
    conflicts: [],
    promptInjectionDetected: false,
  });

  const res = await extractEventWithGemini(
    { text: 'Robotics Open House on December 28, 2026.' },
    { geminiClient: client, env: { GEMINI_API_KEY: 'test-key' } },
  );

  assert.equal(res.formPrefill.title, 'Robotics Open House');
  assert.equal(res.formPrefill.category, '');
  assert.equal(res.formPrefill.venue, '');
  assert.equal(res.formPrefill.registrationFee, '');
  assert.equal(res.formPrefill.eligibility, '');
  assert.equal(res.formPrefill.registrationUrl, '');
  assert.equal(res.formPrefill.organizerEmail, '');
  assert.equal(res.formPrefill.organizerPhone, '');
  assert.equal(res.formPrefill.description, '');
  // Date without explicit time NEVER fabricates 09:00 or 17:00; preserves date independently
  assert.equal(res.formPrefill.startDate, '2026-12-28');
  assert.equal(res.formPrefill.startTime, '');
  assert.equal(res.formPrefill.startDateTime, '');
  assert.equal(res.formPrefill.endDateTime, '');
  assert.equal(res.formPrefill.odStatus, 'not-confirmed');
  assert.ok(res.partialDateHints.some((h) => h.includes('2026-12-28')));
  assert.ok(res.missingFields.includes('Start Time'));
  assert.ok(res.missingFields.includes('Venue'));
  assert.ok(res.missingFields.includes('Registration Fee'));

  const preview = buildPreviewCampusEventFromDraft(
    res.formPrefill,
    'blob:http://localhost:5173/mock-poster',
  );
  assert.equal(preview.dateLabel, '28 Dec 2026');
  assert.equal(preview.timeLabel, '');
  assert.equal(preview.posterUrl, 'blob:http://localhost:5173/mock-poster');
});

test('Shortened URL normalization, model minimal thinking config, and timeout handling', async () => {
  clearAiExtractionCacheForTest();
  assert.equal(cleanExtractedUrl('bit.ly/codefest26'), 'https://bit.ly/codefest26');
  assert.equal(cleanExtractedUrl('forms.gle/vitap99.'), 'https://forms.gle/vitap99');
  assert.equal(cleanExtractedUrl('javascript:alert(1)'), null);

  assert.equal(resolveGenerationConfigForModel('gemini-3.5-flash-lite').thinking_level, 'minimal');
  assert.equal(resolveGenerationConfigForModel('gemini-4-hydrogen').thinking_level, 'low');

  const slowClient = {
    interactions: {
      create(_params, { signal }) {
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      },
    },
  };

  await assert.rejects(
    () =>
      extractEventWithGemini(
        { text: 'Simple 760-char text-only announcement without any poster image' },
        { geminiClient: slowClient, env: { GEMINI_API_KEY: 'test-key' }, timeoutMs: 250 },
      ),
    (err) =>
      err.statusCode === 504 &&
      /announcement text/i.test(err.message) &&
      !/poster/i.test(err.message),
  );

  const badModelClient = {
    interactions: {
      async create() {
        const err = new Error('Model not found');
        err.status = 404;
        throw err;
      },
    },
  };
  await assert.rejects(
    () =>
      extractEventWithGemini(
        { text: 'Check distinct error mapping for invalid model' },
        {
          geminiClient: badModelClient,
          env: { GEMINI_API_KEY: 'test-key', GEMINI_EVENT_IMPORT_MODEL: 'invalid-model' },
        },
      ),
    (err) => err.statusCode === 502 && err.message.includes('invalid-model'),
  );
});

test('Combined PDF + announcement text extraction and duplicate request caching', async () => {
  clearAiExtractionCacheForTest();
  const client = makeFakeGeminiClient(makeCompleteMockPayload());
  const pdfB64 = buildMinimalPdfBuffer().toString('base64');

  const first = await extractEventWithGemini(
    {
      text: 'Email notice: VTAPP National Hackathon 2026 starts Dec 20.',
      attachmentBase64: pdfB64,
      attachmentMimeType: 'application/pdf',
    },
    { geminiClient: client, env: { GEMINI_API_KEY: 'test-key' } },
  );
  assert.equal(first.deduped, false);
  assert.equal(client.calls[0].input[0].type, 'document');
  assert.equal(client.calls[0].input[0].mime_type, 'application/pdf');

  const second = await extractEventWithGemini(
    {
      text: 'Email notice: VTAPP National Hackathon 2026 starts Dec 20.',
      attachmentBase64: pdfB64,
      attachmentMimeType: 'application/pdf',
    },
    { geminiClient: client, env: { GEMINI_API_KEY: 'test-key' } },
  );
  assert.equal(second.deduped, true);
  assert.equal(client.calls.length, 1, 'Identical extraction must deduplicate without extra Gemini call');
});

test('Conflicts, inverted team sizes, and prompt injection flags are surfaced safely', () => {
  const sanitized = sanitizeExtractedEventPayload({
    title: 'Cloud Workshop',
    startDate: '2026-12-22',
    startTime: '14:00',
    endDate: '2026-12-22',
    endTime: '10:00',
    minTeamSize: 5,
    maxTeamSize: 2,
    odStatus: 'not-confirmed',
    conflicts: ['Poster states CB-101 while email mentions AB-2 Seminar Hall.'],
    promptInjectionDetected: true,
  });

  assert.equal(sanitized.formPrefill.startDateTime, '2026-12-22T14:00');
  assert.equal(sanitized.formPrefill.endDateTime, '');
  assert.equal(sanitized.formPrefill.minTeamSize, '');
  assert.equal(sanitized.formPrefill.maxTeamSize, '');
  assert.equal(sanitized.promptInjectionDetected, true);
  assert.ok(sanitized.conflicts.some((c) => c.includes('CB-101')));
  assert.ok(sanitized.conflicts.some((c) => c.includes('before start date/time')));
  assert.ok(sanitized.conflicts.some((c) => c.includes('security filtering')));
});

test('Duplicate event detector matches existing cached events without extra Firestore reads', () => {
  const existing = [
    {
      id: 'ev-1',
      title: 'VTAPP National Hackathon 2026',
      isoDate: '2026-12-20',
      publishState: 'Published',
    },
    {
      id: 'ev-2',
      title: 'Cultural Night Auditions',
      isoDate: '2026-12-25',
      publishState: 'Draft',
    },
  ];

  const dupes = findPotentialDuplicateEvents('VTAPP National Hackathon', '2026-12-20T09:30', existing);
  assert.equal(dupes.length, 1);
  assert.equal(dupes[0].event.id, 'ev-1');
});

test('Invalid attachments, oversized files, and Gemini API quota errors are handled cleanly', async () => {
  clearAiExtractionCacheForTest();
  assert.throws(
    () =>
      validateAndDecodeAiSourceAttachment({
        dataBase64: Buffer.from('<svg onload="alert(1)"></svg>').toString('base64'),
        mimeType: 'image/png',
      }),
    (err) => err.statusCode === 415,
  );

  const oversized = Buffer.alloc(3 * 1024 * 1024 + 32, 0x41).toString('base64');
  assert.throws(
    () => validateAndDecodeAiSourceAttachment({ dataBase64: oversized, mimeType: 'application/pdf' }),
    (err) => err.statusCode === 413,
  );

  const quotaClient = {
    interactions: {
      async create() {
        const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
        err.status = 429;
        throw err;
      },
    },
  };
  await assert.rejects(
    () =>
      extractEventWithGemini(
        { text: 'Valid announcement text' },
        { geminiClient: quotaClient, env: { GEMINI_API_KEY: 'secret-value-not-exposed' } },
      ),
    (err) => err.statusCode === 429 && !err.message.includes('secret-value-not-exposed'),
  );
});

test('POST /api/admin/ai/extract-event enforces Admin/Super Admin authorization and blocks students & visitors', async () => {
  clearAiExtractionCacheForTest();
  const callApi = async (token, bodyObj) => {
    const raw = JSON.stringify(bodyObj);
    const req = new Readable({
      read() {
        this.push(raw);
        this.push(null);
      },
    });
    req.method = 'POST';
    req.url = '/api/admin/ai/extract-event';
    req.headers = token ? { authorization: `Bearer ${token}` } : {};
    req.socket = { remoteAddress: '203.0.113.20' };

    let statusCode = 200;
    let body = '';
    const res = {
      writeHead(code) {
        statusCode = code;
      },
      end(chunk) {
        if (chunk) body += chunk;
      },
    };

    const dbStub = {
      collection(col) {
        return {
          doc(id) {
            return {
              async get() {
                if (col === 'admins' && id === 'admin-uid-1') {
                  return { exists: true, data: () => ({ id: 'ADM-001', status: 'Active', name: 'Mod' }) };
                }
                return { exists: false, data: () => undefined };
              },
            };
          },
        };
      },
    };

    const authStub = {
      async verifyIdToken(t) {
        if (t === 'student-tok') return { uid: 'stu-1', role: 'student', email_verified: true };
        if (t === 'admin-tok') return { uid: 'admin-uid-1', role: 'admin', admin: true };
        if (t === 'super-tok') return { uid: 'UIrYD9I1iVdDxjgzsP04vUi8i1M2', role: 'super_admin', super_admin: true };
        throw new Error('bad token');
      },
    };

    await handleApiRequest(req, res, {
      adminDb: dbStub,
      adminAuth: authStub,
      geminiClient: makeFakeGeminiClient(makeCompleteMockPayload()),
      env: { GEMINI_API_KEY: 'test-gemini-key', ALLOWED_ORIGIN: 'https://vitap-campus-events.vercel.app' },
    });

    return { statusCode, json: body ? JSON.parse(body) : null };
  };

  assert.equal((await callApi('', { text: 'Event' })).statusCode, 401);
  assert.equal((await callApi('student-tok', { text: 'Event' })).statusCode, 403);
  const adminRes = await callApi('admin-tok', { text: 'VTAPP National Hackathon 2026' });
  assert.equal(adminRes.statusCode, 200);
  assert.equal(adminRes.json.formPrefill.title, 'VTAPP National Hackathon 2026');
  assert.equal(typeof adminRes.json.timingsMs?.firebaseAuthMs, 'number');
  assert.equal(typeof adminRes.json.timingsMs?.bodyReadMs, 'number');
  assert.equal(typeof adminRes.json.timingsMs?.geminiApiMs, 'number');
  assert.equal(typeof adminRes.json.timingsMs?.totalMs, 'number');
  const superRes = await callApi('super-tok', { text: 'VTAPP Super Admin Import Check' });
  assert.equal(superRes.statusCode, 200);
});

test('AI Event Import UI routes and sidebar items are isolated strictly to Admin CMS and Super Admin portals', () => {
  const root = process.cwd();
  const adminLayout = fs.readFileSync(path.join(root, 'src/components/layouts/AdminLayout.tsx'), 'utf8');
  const superLayout = fs.readFileSync(path.join(root, 'src/components/layouts/SuperAdminLayout.tsx'), 'utf8');
  const publicLayout = fs.readFileSync(path.join(root, 'src/components/layouts/PublicLayout.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');

  assert.ok(adminLayout.includes('/admin/events/import') && adminLayout.includes('auto_awesome'));
  assert.ok(superLayout.includes('/super-admin/events/import') && superLayout.includes('auto_awesome'));
  assert.ok(!publicLayout.includes('AI Event Import') && !publicLayout.includes('/events/import'));
  assert.ok(appSrc.includes('path="/admin/events/import"'));
  assert.ok(appSrc.includes('path="/super-admin/events/import"'));
});

test('buildEventPayloadFromAiDraft builds incomplete Draft payloads safely and avoids blob leaks', () => {
  const incompleteDraft = sanitizeExtractedEventPayload({
    title: '',
    startDate: '2026-12-29',
    startTime: null,
    odStatus: 'not-confirmed',
    schedule: [{ time: '10:00 AM', title: 'Check-In', detail: 'Main Lobby' }],
    rules: ['Carry student ID'],
  }).formPrefill;

  const draftPayload = buildEventPayloadFromAiDraft(incompleteDraft, {
    posterUrl: 'blob:http://localhost:5173/local-only',
    publishState: 'Draft',
  });
  assert.equal(draftPayload.title, 'Untitled Draft Event');
  assert.equal(draftPayload.publishState, 'Draft');
  assert.equal(draftPayload.featured, false);
  assert.equal(draftPayload.posterUrl, '');
  assert.equal(draftPayload.isoDate, '2026-12-29');
  assert.equal(draftPayload.dateLabel, '29 Dec 2026');
  assert.equal(draftPayload.timeLabel, '');
  assert.equal(draftPayload.schedule.length, 1);
  assert.equal(draftPayload.rules.length, 1);

  const draftWithCloudinary = buildEventPayloadFromAiDraft(incompleteDraft, {
    posterUrl: 'https://res.cloudinary.com/demo/image/upload/v1/poster.webp',
    posterPublicId: 'campus-events/posters/abc',
    publishState: 'Draft',
  });
  assert.equal(
    draftWithCloudinary.posterUrl,
    'https://res.cloudinary.com/demo/image/upload/v1/poster.webp',
  );
  assert.equal(draftWithCloudinary.posterPublicId, 'campus-events/posters/abc');

  const importPageSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/admin/AdminAiImportPage.tsx'),
    'utf8',
  );
  assert.ok(importPageSrc.includes('Save as Draft'));
  assert.ok(importPageSrc.includes('Review &amp; Publish'));
  assert.ok(importPageSrc.includes('savedDraftId'));
  assert.ok(importPageSrc.includes('optimizePosterImageClient'));
});

test('Client image compression helpers accept up to 20 MB images, separate PDF limits, and never enlarge optimized files', async () => {
  assert.equal(MAX_RAW_IMAGE_INPUT_BYTES, 20 * 1024 * 1024);
  assert.equal(formatFileSizeLabel(145 * 1024), '145 KB');
  assert.equal(formatFileSizeLabel(4.5 * 1024 * 1024), '4.50 MB');

  assert.deepEqual(computeCompressionReduction(5_000_000, 150_000), {
    originalBytes: 5_000_000,
    compressedBytes: 150_000,
    reductionPercent: 97,
  });
  assert.deepEqual(computeCompressionReduction(100_000, 125_000), {
    originalBytes: 100_000,
    compressedBytes: 125_000,
    reductionPercent: 0,
  });

  // Never re-encode/enlarge already-optimized files within dimensions & <= 150 KB
  assert.equal(
    shouldKeepOriginalImage({
      originalBytes: 112 * 1024,
      width: 1000,
      height: 1500,
      maxDimension: 1600,
      targetMaxBytes: 150 * 1024,
      hardMaxBytes: 1024 * 1024,
    }),
    true,
  );
  // Keep original if compressed candidate is larger than original
  assert.equal(
    shouldKeepOriginalImage({
      originalBytes: 220 * 1024,
      candidateBytes: 260 * 1024,
      width: 1080,
      height: 1350,
      maxDimension: 1400,
      targetMaxBytes: 150 * 1024,
      hardMaxBytes: 1024 * 1024,
    }),
    true,
  );

  // Header & 20 MB boundary validation
  const pngHead = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(validateImageHeaderAndMaxBytes(pngHead, 18 * 1024 * 1024).ok, true);
  assert.equal(validateImageHeaderAndMaxBytes(pngHead, 21 * 1024 * 1024).ok, false);
  assert.equal(validateImageHeaderAndMaxBytes(new Uint8Array(Buffer.from('<svg></svg>')), 5000).ok, false);

  // validateAiImportSourceFile accepts up to 20 MB image but keeps PDF strictly capped at 3 MB
  const bigValidPng = {
    size: 18 * 1024 * 1024,
    slice: () => new Blob([pngHead]),
  };
  const bigImgCheck = await validateAiImportSourceFile(bigValidPng);
  assert.equal(bigImgCheck.ok, true);
  assert.equal(bigImgCheck.kind, 'image');

  const tooBigImgCheck = await validateAiImportSourceFile({
    size: 21 * 1024 * 1024,
    slice: () => new Blob([pngHead]),
  });
  assert.equal(tooBigImgCheck.ok, false);

  const pdfHead = new Uint8Array(Buffer.from('%PDF-1.4\n1 0 obj', 'ascii'));
  const bigPdfCheck = await validateAiImportSourceFile({
    size: 4 * 1024 * 1024,
    slice: () => new Blob([pdfHead]),
  });
  assert.equal(bigPdfCheck.ok, false);
  assert.equal(normalizeDetectedQrUrl('bit.ly/codefest26'), 'https://bit.ly/codefest26');
  assert.equal(normalizeDetectedQrUrl('javascript:alert(1)'), null);
});

test('Combined poster + text extraction merges disparate details, preserves multi-contacts, QR links & source badges', async () => {
  clearAiExtractionCacheForTest();
  const pngB64 = buildMinimalPngBuffer().toString('base64');
  const mergedClient = makeFakeGeminiClient({
    title: 'DesignCraft Summit 2026',
    category: 'Workshops',
    shortDescription: 'Hands-on UI/UX systems workshop hosted at VIT-AP.',
    description: 'Two-track product design clinic covering Figma variables and design tokens.',
    startDate: '2026-12-27',
    startTime: null,
    endDate: null,
    endTime: null,
    mode: 'Offline (On Campus)',
    venue: null, // Conflicting venue between poster & text cleared
    registrationDeadlineDate: '2026-12-25',
    registrationDeadlineTime: '20:00',
    registrationUrl: null, // Will be populated automatically by locally decoded poster QR URL
    registrationFee: '₹100',
    prizePool: '₹15,000',
    eligibility: 'Open to all B.Tech students',
    minTeamSize: 1,
    maxTeamSize: 2,
    organizerClubOrDept: 'Design Club VIT-AP',
    organizerName: 'Rohan Verma',
    contactPhone: '+91 98490 11111, +91 91234 22222',
    contactPhones: ['+91 98490 11111', '+91 91234 22222'],
    contactEmail: 'design.club@vitap.ac.in, rohan.v@vitap.ac.in',
    contactEmails: ['design.club@vitap.ac.in', 'rohan.v@vitap.ac.in'],
    odStatus: 'available',
    schedule: [{ time: '10:00 AM', title: 'Tokens Workshop', detail: 'CB-204' }],
    rules: ['Bring laptops with Figma installed.'],
    fieldSources: {
      title: 'both',
      category: 'poster',
      startDate: 'poster',
      prizePool: 'poster',
      registrationFee: 'text',
      registrationDeadlineDate: 'text',
      registrationDeadlineTime: 'text',
      organizerClubOrDept: 'both',
      contactPhone: 'both',
      contactEmail: 'text',
      odStatus: 'text',
    },
    conflicts: ['Poster lists AB-1 Auditorium whereas email announcement lists CB-204 Lab.'],
    promptInjectionDetected: false,
  });

  const combinedRes = await extractEventWithGemini(
    {
      text: 'Complete email body with ₹100 fee, deadline Dec 25 8:00 PM, OD Available, CB-204 Lab.',
      attachmentBase64: pngB64,
      attachmentMimeType: 'image/png',
      detectedQrUrls: ['forms.gle/designcraft26'],
    },
    { geminiClient: mergedClient, env: { GEMINI_API_KEY: 'test-key' } },
  );

  // Verify BOTH poster image and complete text + QR URL entered Gemini payload
  assert.equal(mergedClient.calls[0].input.length, 2);
  assert.equal(mergedClient.calls[0].input[0].type, 'image');
  assert.ok(mergedClient.calls[0].input[1].text.includes('Complete email body'));
  assert.ok(mergedClient.calls[0].input[1].text.includes('https://forms.gle/designcraft26'));

  // Verify QR registration link merge, partial date preservation, multi-contacts & single Firestore-safe primary email
  assert.equal(combinedRes.formPrefill.registrationUrl, 'https://forms.gle/designcraft26');
  assert.equal(combinedRes.formPrefill.startDate, '2026-12-27');
  assert.equal(combinedRes.formPrefill.startTime, '');
  assert.equal(combinedRes.formPrefill.organizerPhone, '+91 98490 11111, +91 91234 22222');
  assert.equal(combinedRes.formPrefill.organizerEmail, 'design.club@vitap.ac.in');
  assert.ok(combinedRes.formPrefill.description.includes('rohan.v@vitap.ac.in'));
  assert.equal(combinedRes.formPrefill.venue, '');
  assert.ok(combinedRes.conflicts.some((c) => c.includes('CB-204 Lab')));

  // Verify Source Attribution mapping (From Both / From Poster / From Text)
  assert.equal(combinedRes.formPrefill.fieldSources.title, 'both');
  assert.equal(combinedRes.formPrefill.fieldSources.category, 'poster');
  assert.equal(combinedRes.formPrefill.fieldSources.registrationFee, 'text');
  assert.equal(combinedRes.formPrefill.fieldSources.registrationUrl, 'poster');
  assert.equal(combinedRes.formPrefill.fieldSources.organizerPhone, 'both');
  assert.equal(combinedRes.formPrefill.fieldSources.venue, undefined);

  // Verify Create Event / Draft payload & Live Preview retain everything cleanly
  const draftPayload = buildEventPayloadFromAiDraft(combinedRes.formPrefill, { publishState: 'Draft' });
  assert.equal(draftPayload.organizerPhone, '+91 98490 11111, +91 91234 22222');
  assert.equal(draftPayload.organizerEmail, 'design.club@vitap.ac.in');
  assert.equal(draftPayload.registrationUrl, 'https://forms.gle/designcraft26');
  assert.equal(draftPayload.isoDate, '2026-12-27');
  assert.equal(draftPayload.timeLabel, '');

  const preview = buildPreviewCampusEventFromDraft(combinedRes.formPrefill, 'blob:http://localhost/poster');
  assert.equal(preview.dateLabel, '27 Dec 2026');
  assert.equal(preview.prizeOrFee, '₹15,000 · ₹100');
});
