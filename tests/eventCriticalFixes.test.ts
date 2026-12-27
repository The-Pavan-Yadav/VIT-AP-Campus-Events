import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  formatEntryFee,
  formatEventCount,
  formatPrizePool,
  getEventMonetaryDetails,
} from '../src/lib/eventFormatting.ts';
import {
  calculateEventLifecycleStatus,
  getEventRegistrationState,
  parseIstDeadlineMs,
} from '../src/lib/eventLifecycle.ts';
import { computeIstLifecycleServer, parseIstDeadlineMsServer } from '../server/scheduledPublisher.mjs';

test('formatEventCount handles singular and plural grammar accurately', () => {
  assert.equal(formatEventCount(0), '0 events');
  assert.equal(formatEventCount(1), '1 event');
  assert.equal(formatEventCount(2), '2 events');
  assert.equal(formatEventCount(10), '10 events');
  assert.equal(formatEventCount(-3), '0 events');
});

test('parseIstDeadlineMs treats date-only deadlines as end of day IST and respects explicit times', () => {
  // Date-only stays open until 23:59:59.999+05:30
  const dateOnlyMs = parseIstDeadlineMs('2026-12-27');
  assert.equal(dateOnlyMs, Date.parse('2026-12-27T23:59:59.999+05:30'));
  assert.equal(parseIstDeadlineMsServer('2026-12-27'), dateOnlyMs);

  // Explicit datetime respects exact IST minute
  const explicitMs = parseIstDeadlineMs('2026-12-27T17:30');
  assert.equal(explicitMs, Date.parse('2026-12-27T17:30:00+05:30'));

  // Text-only fallback date (end of day IST) & datetime
  assert.equal(
    parseIstDeadlineMs('', '27 Dec 2026'),
    Date.parse('2026-12-27T23:59:59.999+05:30'),
  );
  assert.equal(
    parseIstDeadlineMs('', '27 Dec 2026 · 05:30 PM'),
    Date.parse('2026-12-27T17:30:00+05:30'),
  );

  // Missing deadline returns NaN
  assert.equal(Number.isNaN(parseIstDeadlineMs('', '')), true);
});

test('getEventRegistrationState handles active, expired, date-only IST boundary, manual closed, missing deadline, and Happening Today overrides', () => {
  const baseUrl = 'https://example.edu/register';

  // 1. Date-only deadline is still OPEN at 23:59:50 IST on that day
  const beforeMidnight = new Date('2026-12-27T23:59:50+05:30');
  const activeBoundary = getEventRegistrationState(
    {
      isoDate: '2026-12-30',
      startDateTime: '2026-12-30T09:00',
      endDateTime: '2026-12-30T17:00',
      registrationDeadlineIso: '2026-12-27',
      registrationUrl: baseUrl,
    },
    beforeMidnight,
  );
  assert.equal(activeBoundary.isClosed, false);
  assert.equal(activeBoundary.status, 'closing-soon');
  assert.equal(activeBoundary.buttonLabel, 'Register Now');
  assert.equal(activeBoundary.canRegister, true);

  // 2. Date-only deadline CLOSES at 00:00:00 IST next day (18:30:00Z)
  const afterMidnight = new Date('2026-12-27T18:30:00Z'); // 2026-12-28 00:00 IST
  const expiredBoundary = getEventRegistrationState(
    {
      isoDate: '2026-12-30',
      startDateTime: '2026-12-30T09:00',
      endDateTime: '2026-12-30T17:00',
      registrationDeadlineIso: '2026-12-27',
      registrationUrl: baseUrl,
    },
    afterMidnight,
  );
  assert.equal(expiredBoundary.isClosed, true);
  assert.equal(expiredBoundary.status, 'closed');
  assert.equal(expiredBoundary.buttonLabel, 'Registration Closed');
  assert.equal(expiredBoundary.canRegister, false);

  // Server & client lifecycle match on date-only deadline
  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2026-12-30',
        startDateTime: '2026-12-30T09:00',
        endDateTime: '2026-12-30T17:00',
        registrationDeadlineIso: '2026-12-27',
      },
      beforeMidnight,
    ),
    'Closing Soon',
  );
  assert.equal(
    computeIstLifecycleServer(
      {
        isoDate: '2026-12-30',
        startDateTime: '2026-12-30T09:00',
        endDateTime: '2026-12-30T17:00',
        registrationDeadlineIso: '2026-12-27',
      },
      afterMidnight,
    ),
    'Registration Closed',
  );

  // 3. Explicit deadline time closes immediately after that exact IST time
  const beforeExplicit = new Date('2026-12-27T16:59:00+05:30');
  const afterExplicit = new Date('2026-12-27T17:01:00+05:30');
  const explicitEvent = {
    isoDate: '2026-12-29',
    registrationDeadlineIso: '2026-12-27T17:00',
    registrationUrl: baseUrl,
  };
  assert.equal(getEventRegistrationState(explicitEvent, beforeExplicit).canRegister, true);
  assert.equal(getEventRegistrationState(explicitEvent, afterExplicit).isClosed, true);
  assert.equal(getEventRegistrationState(explicitEvent, afterExplicit).canRegister, false);

  // 4. Happening Today event whose deadline already passed disables registration
  const todayExpired = getEventRegistrationState(
    {
      isoDate: '2026-12-27',
      startDateTime: '2026-12-27T10:00',
      endDateTime: '2026-12-27T19:00',
      registrationDeadlineIso: '2026-12-26T23:59',
      lifecycleStatus: 'Happening Today',
      registrationUrl: baseUrl,
    },
    new Date('2026-12-27T12:00:00+05:30'),
  );
  assert.equal(todayExpired.status, 'closed');
  assert.equal(todayExpired.buttonLabel, 'Registration Closed');
  assert.equal(todayExpired.canRegister, false);

  // 5. Manual Registration Closed override respected even with future deadline
  const manualClosed = getEventRegistrationState(
    {
      isoDate: '2027-01-10',
      registrationDeadlineIso: '2027-01-05T18:00',
      lifecycleStatus: 'Registration Closed',
      registrationUrl: baseUrl,
    },
    new Date('2026-12-27T12:00:00+05:30'),
  );
  assert.equal(manualClosed.status, 'closed');
  assert.equal(manualClosed.canRegister, false);

  // 6. Missing deadline stays open gracefully (and disables button if URL missing)
  const noDeadlineWithUrl = getEventRegistrationState(
    { isoDate: '2027-01-15', registrationUrl: baseUrl },
    new Date('2026-12-27T12:00:00+05:30'),
  );
  assert.equal(noDeadlineWithUrl.status, 'open');
  assert.equal(noDeadlineWithUrl.canRegister, true);

  const noDeadlineNoUrl = getEventRegistrationState(
    { isoDate: '2027-01-15', registrationUrl: '' },
    new Date('2026-12-27T12:00:00+05:30'),
  );
  assert.equal(noDeadlineNoUrl.status, 'open');
  assert.equal(noDeadlineNoUrl.canRegister, false);
});

test('formatEntryFee and formatPrizePool handle free, paid, Indian numbering, zero, and unspecified values', () => {
  // Confirmed zero / free entry fees -> Free
  for (const val of ['0', '0.00', '₹0', 'Rs 0', 'Rs. 0', 'INR 0', 'Free', 'free entry', 'No fee']) {
    assert.deepEqual(formatEntryFee(val), { display: 'Free', isFree: true }, `Expected Free for ${val}`);
  }

  // Paid entry fees -> ₹100, ₹500, ₹1,000, suffixes preserved
  assert.deepEqual(formatEntryFee('100'), { display: '₹100', isFree: false });
  assert.deepEqual(formatEntryFee('₹500'), { display: '₹500', isFree: false });
  assert.deepEqual(formatEntryFee('Rs. 1000'), { display: '₹1,000', isFree: false });
  assert.deepEqual(formatEntryFee('200 per team'), { display: '₹200 per team', isFree: false });

  // Unspecified entry fees -> null (never assumed Free!)
  for (const val of [undefined, null, '', '   ', 'N/A', 'TBD', 'none', '-', 'Not announced']) {
    assert.equal(formatEntryFee(val), null, `Expected null for ${String(val)}`);
  }

  // Prize pools -> Indian numbering; zero/unspecified -> null
  assert.equal(formatPrizePool('10000'), '₹10,000');
  assert.equal(formatPrizePool('100000'), '₹1,00,000');
  assert.equal(formatPrizePool('Rs. 50000'), '₹50,000');
  assert.equal(formatPrizePool('Cash prizes worth Rs. 100000 + goodies'), 'Cash prizes worth ₹1,00,000 + goodies');
  for (const val of [undefined, null, '', '0', '₹0', 'Rs 0', 'none', 'N/A', 'Free']) {
    assert.equal(formatPrizePool(val), null, `Expected null prize for ${String(val)}`);
  }

  // Legacy prizeOrFee separates cleanly without conflating prize and entry fee
  const separated = getEventMonetaryDetails({
    registrationFee: '',
    prizePool: '',
    prizeOrFee: '₹10000 prize pool · ₹200 per team',
  });
  assert.equal(separated.prizePool, '₹10,000 prize pool');
  assert.deepEqual(separated.entryFee, { display: '₹200 per team', isFree: false });

  const ambiguousOnlyPrize = getEventMonetaryDetails({
    registrationFee: '',
    prizePool: '',
    prizeOrFee: '₹100000 prize',
  });
  assert.equal(ambiguousOnlyPrize.prizePool, '₹1,00,000 prize');
  assert.equal(ambiguousOnlyPrize.entryFee, null);
});

test('HomePage and EventDetailsPage wire pluralization, live registration state, and 3-column layout', () => {
  const homeSrc = fs.readFileSync(path.resolve('src/pages/public/HomePage.tsx'), 'utf8');
  const detailsSrc = fs.readFileSync(path.resolve('src/pages/public/EventDetailsPage.tsx'), 'utf8');
  assert.match(homeSrc, /formatEventCount\(/);
  assert.match(homeSrc, /useIstClock/);
  assert.match(detailsSrc, /lg:col-span-3/);
  assert.match(detailsSrc, /lg:col-span-5/);
  assert.match(detailsSrc, /lg:col-span-4 lg:sticky/);
  assert.match(detailsSrc, /getEventMonetaryDetails/);
  assert.match(detailsSrc, /Entry Fee/);
  assert.match(detailsSrc, /Prize Pool/);
  assert.equal(detailsSrc.includes('Prize Pool / Entry Fee'), false);
});
