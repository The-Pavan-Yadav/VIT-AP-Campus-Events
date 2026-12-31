import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import test from 'node:test';
import { isValidIsoCalendarDate, validateEventDateRange } from '../src/lib/eventLifecycle.ts';
import {
  clearGuestSavedEventIds,
  GUEST_SAVED_EVENTS_SESSION_KEY,
  mergeSavedEventIds,
  normalizeSavedEventIds,
  readGuestSavedEventIds,
  writeGuestSavedEventIds,
} from '../src/lib/guestBookmarks.ts';
import { handleApiRequest } from '../server/superAdminServer.mjs';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

test('Guest bookmarks persist in sessionStorage, deduplicate IDs, cap at 200, and clear cleanly', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readGuestSavedEventIds(storage), []);

  writeGuestSavedEventIds(['ev-1', 'ev-2', 'ev-1', '  ev-2  ', '', 'ev-3'], storage);
  assert.deepEqual(readGuestSavedEventIds(storage), ['ev-1', 'ev-2', 'ev-3']);
  assert.ok(storage.getItem(GUEST_SAVED_EVENTS_SESSION_KEY)?.includes('ev-1'));

  const merged = mergeSavedEventIds(['ev-2', 'ev-4'], readGuestSavedEventIds(storage));
  assert.deepEqual(merged, ['ev-2', 'ev-4', 'ev-1', 'ev-3']);

  const many = Array.from({ length: 250 }, (_, i) => `ev-${i}`);
  assert.equal(normalizeSavedEventIds(many).length, 200);

  clearGuestSavedEventIds(storage);
  assert.deepEqual(readGuestSavedEventIds(storage), []);
  assert.equal(storage.getItem(GUEST_SAVED_EVENTS_SESSION_KEY), null);
});

test('IST event date validation rejects inverted/invalid dates and allows overnight & multi-day events', () => {
  // Invalid calendar dates
  assert.equal(isValidIsoCalendarDate('2026-02-30'), false);
  assert.equal(isValidIsoCalendarDate('2026-13-01'), false);
  assert.equal(isValidIsoCalendarDate('2026-12-31'), true);
  assert.equal(isValidIsoCalendarDate('2028-02-29'), true);

  // Inverted year (matches live "fafafa" anomaly: start 2027-01-01, end 2026-01-01T17:00)
  assert.ok(validateEventDateRange('2027-01-01', '2026-01-01T17:00'));
  assert.ok(validateEventDateRange('2027-01-01T10:00', '2026-01-01T17:00'));

  // Same-day earlier end time
  assert.ok(validateEventDateRange('2026-12-31T15:00', '2026-12-31T14:59'));

  // Invalid date-only string
  assert.ok(validateEventDateRange('2026-02-30', '2026-03-01'));

  // Legitimate overnight & multi-day events MUST pass
  assert.equal(validateEventDateRange('2026-12-31T22:00', '2027-01-01T02:00'), null);
  assert.equal(validateEventDateRange('2027-02-19T09:30', '2027-02-21T12:00'), null);
  assert.equal(validateEventDateRange('2027-02-19', '2027-02-21'), null);
  assert.equal(validateEventDateRange('2026-12-31T10:00', '2026-12-31T10:00'), null);
  assert.equal(validateEventDateRange('2026-12-31T10:00', ''), null);
});

test('Unknown /api/public/* routes return 404 JSON while protected endpoints still return 401', async () => {
  async function invoke(method, url) {
    const req = Readable.from([]);
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost' };
    let statusCode = 200;
    const headers = {};
    let body = '';
    const res = {
      headersSent: false,
      writeHead(code, hdrs) {
        statusCode = code;
        Object.assign(headers, hdrs);
        this.headersSent = true;
      },
      end(chunk) {
        if (chunk) body += String(chunk);
      },
    };
    await handleApiRequest(req, res, {
      adminDb: { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }) }) },
      adminAuth: { verifyIdToken: async () => { throw new Error('missing'); } },
    });
    return { statusCode, headers, json: JSON.parse(body || '{}') };
  }

  const unknownPublic = await invoke('GET', '/api/public/does-not-exist');
  assert.equal(unknownPublic.statusCode, 404);
  assert.match(String(unknownPublic.json.error || ''), /not found/i);

  const protectedRoute = await invoke('PATCH', '/api/super-admin/settings');
  assert.equal(protectedRoute.statusCode, 401);
});

test('ReportIssuePage, AppStateContext, CreateEventPage, and AdminAiImportPage wire auth & date validation', () => {
  const reportSrc = readFileSync(new URL('../src/pages/legal/ReportIssuePage.tsx', import.meta.url), 'utf8');
  const appStateSrc = readFileSync(new URL('../src/context/AppStateContext.tsx', import.meta.url), 'utf8');
  const createEventSrc = readFileSync(new URL('../src/pages/admin/CreateEventPage.tsx', import.meta.url), 'utf8');
  const aiImportSrc = readFileSync(new URL('../src/pages/admin/AdminAiImportPage.tsx', import.meta.url), 'utf8');

  assert.match(reportSrc, /authLoading && authTimedOut/);
  assert.match(reportSrc, /retryStudentAuth/);
  assert.match(reportSrc, /\/student\/verify-email/);
  assert.match(appStateSrc, /readGuestSavedEventIds/);
  assert.match(appStateSrc, /writeGuestSavedEventIds/);
  assert.match(appStateSrc, /clearGuestSavedEventIds/);
  assert.match(appStateSrc, /validateEventDateRange\(/);
  assert.match(createEventSrc, /dateRangeError/);
  assert.match(aiImportSrc, /validateEventDateRange\(/);
});
