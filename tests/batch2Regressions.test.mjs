import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  formatEntryFee,
  formatPrizePool,
  getEventMonetaryDetails,
} from '../src/lib/eventFormatting.ts';
import {
  doesEventOverlapMonth,
  handleApiRequest,
  invalidatePublicBootstrapCache,
} from '../server/superAdminServer.mjs';

test('formatEntryFee and formatPrizePool preserve non-monetary ordinals and format real INR values', () => {
  // Zero / free fees
  assert.deepEqual(formatEntryFee('0'), { display: 'Free', isFree: true });
  assert.deepEqual(formatEntryFee('Rs 0'), { display: 'Free', isFree: true });
  assert.deepEqual(formatEntryFee('₹0'), { display: 'Free', isFree: true });
  assert.deepEqual(formatEntryFee('Free'), { display: 'Free', isFree: true });
  assert.deepEqual(formatEntryFee('Free entry'), { display: 'Free', isFree: true });

  // Numeric & inline INR fees
  assert.deepEqual(formatEntryFee('100'), { display: '₹100', isFree: false });
  assert.deepEqual(formatEntryFee('Rs. 250 per team'), {
    display: '₹250 per team',
    isFree: false,
  });
  assert.deepEqual(formatEntryFee('Rs 100 - Rs 200'), {
    display: '₹100 - ₹200',
    isFree: false,
  });

  // Missing / unspecified fees remain hidden
  assert.equal(formatEntryFee(''), null);
  assert.equal(formatEntryFee(undefined), null);
  assert.equal(formatEntryFee('TBD'), null);
  assert.equal(formatEntryFee('N/A'), null);

  // Ordinals and non-monetary text MUST remain unchanged (never prefixed with ₹)
  assert.equal(formatPrizePool('1st Prize'), '1st Prize');
  assert.equal(formatPrizePool('2nd Prize'), '2nd Prize');
  assert.equal(formatPrizePool('1st Prize: Rs. 50000'), '1st Prize: ₹50,000');
  assert.equal(
    formatPrizePool('24-hour hackathon prizes worth Rs 50000'),
    '24-hour hackathon prizes worth ₹50,000',
  );
  assert.equal(formatPrizePool('Rs. 50000 + Rs. 25000 goodies'), '₹50,000 + ₹25,000 goodies');
  assert.equal(formatPrizePool('100000'), '₹1,00,000');
  assert.equal(formatPrizePool('0'), null);
  assert.deepEqual(formatEntryFee('18+ only, Free entry'), {
    display: '18+ only, Free entry',
    isFree: false,
  });

  // Prize information never appears as registration fees
  const details = getEventMonetaryDetails({
    registrationFee: '',
    prizePool: '',
    prizeOrFee: '1st Prize · 2nd Prize · Free entry',
  });
  assert.deepEqual(details.entryFee, { display: 'Free', isFree: true });
  assert.equal(details.prizePool, '1st Prize');
});

test('doesEventOverlapMonth handles cross-month, cross-year, leap-year, single-day, and IST midnight', () => {
  // Cross-year multi-day event: Dec 30 2026 -> Jan 2 2027 IST
  const newYear = {
    isoDate: '2026-12-30',
    endDateTime: '2027-01-02T18:00:00+05:30',
  };
  assert.equal(doesEventOverlapMonth(newYear, '2026-12'), true);
  assert.equal(doesEventOverlapMonth(newYear, '2027-01'), true);
  assert.equal(doesEventOverlapMonth(newYear, '2026-11'), false);
  assert.equal(doesEventOverlapMonth(newYear, '2027-02'), false);

  // Exact midnight IST end boundary (Jan 1 00:00 IST) MUST NOT spill into January
  const endsAtMidnight = {
    isoDate: '2026-12-31',
    endDateTime: '2027-01-01T00:00:00+05:30',
  };
  assert.equal(doesEventOverlapMonth(endsAtMidnight, '2026-12'), true);
  assert.equal(doesEventOverlapMonth(endsAtMidnight, '2027-01'), false);

  // Leap year 2028 (Feb 28 -> Mar 1)
  const leap = {
    isoDate: '2028-02-28',
    endDateTime: '2028-03-01T12:00:00+05:30',
  };
  assert.equal(doesEventOverlapMonth(leap, '2028-02'), true);
  assert.equal(doesEventOverlapMonth(leap, '2028-03'), true);

  // Single-day event
  const single = { isoDate: '2026-12-14' };
  assert.equal(doesEventOverlapMonth(single, '2026-12'), true);
  assert.equal(doesEventOverlapMonth(single, '2026-11'), false);
});

test('GET /api/public/events?month=2027-01 returns cross-year multi-day event when >100 published events exist', async () => {
  invalidatePublicBootstrapCache();
  const docs = [];
  // 105 unrelated events in July 2026 so the 100-doc bootstrap cache is saturated
  for (let i = 0; i < 105; i += 1) {
    docs.push({
      id: `ev-${i}`,
      data: () => ({
        title: `Event ${i}`,
        isoDate: `2026-07-${String((i % 28) + 1).padStart(2, '0')}`,
        publishState: 'Published',
        lifecycleStatus: 'Completed',
      }),
    });
  }
  // Cross-year multi-day event starting Dec 30 2026 and ending Jan 2 2027
  docs.push({
    id: 'ev-newyear',
    data: () => ({
      title: 'New Year Fest',
      isoDate: '2026-12-30',
      endDateTime: '2027-01-02T20:00:00+05:30',
      publishState: 'Published',
      lifecycleStatus: 'Upcoming',
    }),
  });

  const capturedRanges = [];
  const mockDb = {
    collection: (col) => ({
      where: (field, op, val) => {
        const filters = [{ field, op, val }];
        const builder = {
          where: (f2, op2, v2) => {
            filters.push({ field: f2, op: op2, val: v2 });
            return builder;
          },
          limit: (n) => ({
            get: async () => {
              if (col === 'events' && filters.some((f) => f.field === 'isoDate')) {
                capturedRanges.push({ filters, limit: n });
                const matched = docs.filter((d) => {
                  const data = d.data();
                  return filters.every((f) => {
                    if (f.op === '==') return data[f.field] === f.val;
                    if (f.op === '>=') return data[f.field] >= f.val;
                    if (f.op === '<=') return data[f.field] <= f.val;
                    return true;
                  });
                });
                return { docs: matched.slice(0, n) };
              }
              const matched = docs.filter((d) => {
                const data = d.data();
                return filters.every((f) => (f.op === '==' ? data[f.field] === f.val : true));
              });
              return { docs: matched.slice(0, n) };
            },
          }),
        };
        return builder;
      },
      doc: () => ({ get: async () => ({ exists: false, data: () => undefined }) }),
      limit: () => ({ get: async () => ({ docs: [] }) }),
    }),
  };

  const req = Readable.from([]);
  req.method = 'GET';
  req.url = '/api/public/events?month=2027-01';
  req.headers = {};
  req.socket = { remoteAddress: '127.0.0.1' };
  let statusCode = 200;
  let body = '';
  const res = {
    writeHead(code) {
      statusCode = code;
    },
    end(chunk = '') {
      body += chunk;
    },
  };
  await handleApiRequest(req, res, { adminDb: mockDb, adminAuth: {} });
  assert.equal(statusCode, 200);
  const parsed = JSON.parse(body);
  assert.ok(
    parsed.events.some((e) => e.id === 'ev-newyear'),
    'Cross-year Dec 30 -> Jan 2 event must appear in 2027-01 query',
  );
  assert.equal(capturedRanges.length, 1);
  const gte = capturedRanges[0].filters.find((f) => f.op === '>=');
  assert.equal(gte.val, '2026-10-31'); // 62-day lookback before 2027-01-01
});

test('Batch 2 UI/cache/compression regression guards', () => {
  const createSrc = fs.readFileSync(
    new URL('../src/pages/admin/CreateEventPage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(createSrc, /if \(isEdit && !existing\)/);
  assert.match(createSrc, /submitLockRef\.current/);
  assert.match(createSrc, /editLoadState === 'not_found'/);
  assert.match(createSrc, /OD Not Confirmed \(Legacy/);
  assert.match(createSrc, /const draftButtonLabel = isEditingDraft \? 'Update Draft' : 'Save Draft'/);
  assert.match(createSrc, /'Update Event'\s*:\s*'Publish Event'/);
  assert.match(createSrc, /const previewPosterSrc = posterUrl \|\| pendingPosterPreviewUrl;/);

  const aiSrc = fs.readFileSync(
    new URL('../src/pages/admin/AdminAiImportPage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(aiSrc, /saveLockRef\.current/);
  assert.match(aiSrc, /return loadEventById\(draftId\)/);

  const downloadSrc = fs.readFileSync(
    new URL('../src/pages/public/DownloadAppPage.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(downloadSrc, /3-State OD Clarity/);
  assert.doesNotMatch(downloadSrc, /OD Not Confirmed/);

  const uploadSrc = fs.readFileSync(
    new URL('../src/lib/imageUpload.ts', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(uploadSrc, /Math\.min\(hardMaxBytes, softMaxBytes\)/);

  const cacheSrc = fs.readFileSync(
    new URL('../src/lib/firestoreCache.ts', import.meta.url),
    'utf8',
  );
  assert.match(cacheSrc, /'events:month:admin:'/);
  assert.match(cacheSrc, /'events:single:admin:'/);
});
