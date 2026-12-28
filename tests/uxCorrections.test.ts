import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildEventIcsContent,
  calculateEventLifecycleStatus,
  formatEventDateRange,
  formatEventDateTimeText,
  getEventIstCalendarDays,
  getEventRegistrationState,
} from '../src/lib/eventLifecycle.ts';
import { matchesSearchQuery, normalizeSearchText } from '../src/lib/searchMatching.ts';

test('searchMatching normalizes hyphens, en-dashes, em-dashes, case, and whitespace', () => {
  const fields = [
    'Vasudaikam – The State-Wise Cultural Rally',
    'VITopia 2027 Organising Committee',
    'Cultural Events',
    'Main Auditorium',
    ['vitopia', 'rally'],
    'A celebration of India’s diverse heritage.',
  ];

  for (const query of [
    'state wise',
    'state-wise',
    'STATE WISE',
    'State    Wise',
    'state—wise',
    'Vasudaikam',
    'vasudaikam',
    'Cultural Rally',
    'VITopia',
    'VITopia 2027',
    '  main   auditorium  ',
  ]) {
    assert.equal(matchesSearchQuery(query, fields), true, `Expected query "${query}" to match`);
  }

  assert.equal(matchesSearchQuery('hackathon robotics', fields), false);
  assert.equal(matchesSearchQuery('statewise', fields), false);
  assert.equal(normalizeSearchText('  State—Wise  \t Rally  '), 'state wise rally');
  assert.equal(matchesSearchQuery('   ', fields), true);
});

test('formatEventDateRange and formatEventDateTimeText handle single-day, multi-day, cross-month, and cross-year IST events', () => {
  // Single day
  assert.deepEqual(
    formatEventDateRange({
      isoDate: '2027-02-19',
      startDateTime: '2027-02-19T09:30',
      endDateTime: '',
      dateLabel: '19 Feb 2027',
    }),
    {
      label: '19 Feb 2027',
      isMultiDay: false,
      dayCount: 1,
      startIso: '2027-02-19',
      endIso: '2027-02-19',
    },
  );

  // Same month multi-day (Vasudaikam)
  const vasudaikam = {
    isoDate: '2027-02-19',
    startDateTime: '2027-02-19T09:30',
    endDateTime: '2027-02-21T12:00',
    dateLabel: '19 Feb 2027',
    timeLabel: '09:30 AM',
  };
  assert.equal(formatEventDateRange(vasudaikam).label, '19–21 Feb 2027');
  assert.equal(formatEventDateRange(vasudaikam, { compact: true }).label, '19–21 Feb');
  assert.equal(formatEventDateTimeText(vasudaikam), '19–21 Feb 2027 · Starts 09:30 AM');
  assert.equal(
    formatEventDateTimeText(vasudaikam, { includeEndTime: true }),
    '19–21 Feb 2027 · Starts 09:30 AM, ends 12:00 PM',
  );
  assert.deepEqual(getEventIstCalendarDays(vasudaikam), [
    '2027-02-19',
    '2027-02-20',
    '2027-02-21',
  ]);

  // Cross-month
  assert.equal(
    formatEventDateRange({
      isoDate: '2027-01-30',
      startDateTime: '2027-01-30T10:00',
      endDateTime: '2027-02-02T17:00',
      dateLabel: '30 Jan 2027',
    }).label,
    '30 Jan – 02 Feb 2027',
  );

  // Cross-year
  assert.equal(
    formatEventDateRange({
      isoDate: '2026-12-30',
      startDateTime: '2026-12-30T10:00',
      endDateTime: '2027-01-02T18:00',
      dateLabel: '30 Dec 2026',
    }).label,
    '30 Dec 2026 – 02 Jan 2027',
  );

  // Missing time
  assert.equal(
    formatEventDateTimeText({
      isoDate: '2027-02-19',
      startDateTime: '2027-02-19',
      endDateTime: '2027-02-21',
      dateLabel: '19 Feb 2027',
      timeLabel: '',
    }),
    '19–21 Feb 2027',
  );
});

test('buildEventIcsContent emits valid DTSTART and DTEND for multi-day timed and all-day events', () => {
  const timedIcs = buildEventIcsContent({
    id: 'vasudaikam',
    title: 'Vasudaikam – The State-Wise Cultural Rally',
    venue: 'Main Auditorium',
    organizer: 'VITopia 2027',
    odStatus: 'available',
    isoDate: '2027-02-19',
    startDateTime: '2027-02-19T09:30',
    endDateTime: '2027-02-21T12:00',
    shortDescription: 'Cultural rally',
  });
  assert.match(timedIcs, /UID:vasudaikam@vitap-campus-events/);
  assert.match(timedIcs, /PRODID:-\/\/VIT-AP Campus Events\/\/EN/);
  // 2027-02-19 09:30 IST = 2027-02-19 04:00 UTC
  assert.match(timedIcs, /DTSTART:20270219T040000Z/);
  // 2027-02-21 12:00 IST = 2027-02-21 06:30 UTC
  assert.match(timedIcs, /DTEND:20270221T063000Z/);

  const allDayIcs = buildEventIcsContent({
    id: 'allday',
    title: 'Campus Fest',
    venue: '',
    organizer: 'none',
    odStatus: 'not-confirmed',
    isoDate: '2027-01-30',
    startDateTime: '2027-01-30',
    endDateTime: '2027-02-02',
    shortDescription: '',
  });
  assert.match(allDayIcs, /DTSTART;VALUE=DATE:20270130/);
  assert.match(allDayIcs, /DTEND;VALUE=DATE:20270203/);
});

test('eventLifecycle handles inverted endDateTime typo (fafafa case) and IST lifecycle transitions', () => {
  const now = new Date('2026-12-28T01:00:00+05:30');

  // Inverted endDateTime year typo (like live fafafa: start 2027-01-01, end 2026-01-01)
  // without a stored Completed override must NOT falsely compute Completed.
  const invertedStatus = calculateEventLifecycleStatus(
    {
      isoDate: '2027-01-01',
      startDateTime: '2027-01-01T09:00',
      endDateTime: '2026-01-01T17:00',
      registrationDeadlineIso: '2027-01-01T23:59',
    },
    now,
  );
  assert.equal(invertedStatus, 'Upcoming');

  // Explicit stored/manual Completed override is consistently preserved everywhere
  // so Discover, Calendar, and Event Details never disagree.
  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2027-01-01',
        startDateTime: '2027-01-01T09:00',
        endDateTime: '2026-01-01T17:00',
        lifecycleStatus: 'Completed',
      },
      now,
    ),
    'Completed',
  );
  const manualCompleted = getEventRegistrationState(
    {
      isoDate: '2027-01-01',
      startDateTime: '2027-01-01T09:00',
      endDateTime: '2026-01-01T17:00',
      lifecycleStatus: 'Completed',
      registrationUrl: 'https://example.com',
    },
    now,
  );
  assert.equal(manualCompleted.status, 'completed');
  assert.equal(manualCompleted.canRegister, false);

  // Multi-day event currently in progress
  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2026-12-27',
        startDateTime: '2026-12-27T09:00',
        endDateTime: '2026-12-29T17:00',
      },
      now,
    ),
    'Happening Today',
  );

  // Expired date-only deadline remains open until 23:59:59.999 IST
  const beforeEndOfDay = getEventRegistrationState(
    {
      isoDate: '2027-01-05',
      startDateTime: '2027-01-05T10:00',
      registrationDeadlineIso: '2026-12-28',
      registrationUrl: 'https://example.com',
    },
    new Date('2026-12-28T23:59:00+05:30'),
  );
  assert.equal(beforeEndOfDay.isClosed, false);

  const afterEndOfDay = getEventRegistrationState(
    {
      isoDate: '2027-01-05',
      startDateTime: '2027-01-05T10:00',
      registrationDeadlineIso: '2026-12-28',
      registrationUrl: 'https://example.com',
    },
    new Date('2026-12-29T00:00:01+05:30'),
  );
  assert.equal(afterEndOfDay.isClosed, true);
  assert.equal(afterEndOfDay.status, 'closed');

  // Missing registration URL keeps event open-labeled but not clickable
  const missingUrl = getEventRegistrationState(
    {
      isoDate: '2027-02-01',
      startDateTime: '2027-02-01T10:00',
      registrationUrl: '',
    },
    now,
  );
  assert.equal(missingUrl.isClosed, false);
  assert.equal(missingUrl.canRegister, false);
});

test('structural wiring checks for ScrollManager, SavedEventsPage, focus trap, and EventDetails deduplication', () => {
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const scrollSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/routing/ScrollManager.tsx'),
    'utf8',
  );
  const savedSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/public/SavedEventsPage.tsx'),
    'utf8',
  );
  const lightboxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/PosterLightboxModal.tsx'),
    'utf8',
  );
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/Modal.tsx'),
    'utf8',
  );
  const detailsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/public/EventDetailsPage.tsx'),
    'utf8',
  );

  assert.match(appSrc, /<ScrollManager\s*\/>/);
  assert.match(scrollSrc, /navigationType === 'POP'/);
  assert.match(scrollSrc, /location\.pathname\.startsWith\('\/admin'\)/);

  assert.match(savedSrc, /No saved events yet/);
  assert.match(savedSrc, /No saved events match your filters/);
  assert.match(savedSrc, /Clear Filters/);
  assert.match(savedSrc, /Try Again/);

  assert.match(lightboxSrc, /useModalFocusTrap/);
  assert.match(lightboxSrc, /createPortal/);
  assert.match(modalSrc, /useModalFocusTrap/);
  assert.match(modalSrc, /createPortal/);

  assert.match(detailsSrc, /addEventToDefaultCalendar/);
  assert.match(detailsSrc, /normalizeRuleForComparison/);
});

test('addToCalendar detects platforms and emits valid IST Android intents, Google Calendar fallback URLs, and ICS links', async () => {
  const { buildAndroidCalendarIntentUrl, buildGoogleCalendarUrl, detectCalendarPlatform } =
    await import('../src/lib/addToCalendar.ts');

  assert.equal(
    detectCalendarPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0.0.0 Mobile'),
    'android',
  );
  assert.equal(
    detectCalendarPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'),
    'ios',
  );
  assert.equal(
    detectCalendarPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5),
    'ios',
  );
  assert.equal(
    detectCalendarPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', 'Win32', 0),
    'desktop',
  );

  const eventUrl = 'https://vitap-campus-events.vercel.app/events/vasudaikam';
  const icsWithUrl = buildEventIcsContent(
    {
      id: 'vasudaikam',
      title: 'Vasudaikam',
      venue: 'Main Auditorium',
      organizer: 'VITopia 2027',
      odStatus: 'available',
      isoDate: '2027-02-19',
      startDateTime: '2027-02-19T09:30',
      endDateTime: '2027-02-21T12:00',
      shortDescription: 'Cultural rally',
    },
    { eventUrl },
  );
  assert.match(icsWithUrl, /X-WR-TIMEZONE:Asia\/Kolkata/);
  assert.match(icsWithUrl, /URL:https:\/\/vitap-campus-events\.vercel\.app\/events\/vasudaikam/);

  // Timed Google Calendar fallback URL (exact IST instants in UTC + ctz=Asia/Kolkata)
  const gcalUrl = new URL(
    buildGoogleCalendarUrl(
      {
        id: 'vasudaikam',
        title: 'Vasudaikam – Cultural Rally',
        venue: 'Main Auditorium',
        organizer: 'VITopia 2027',
        odStatus: 'available',
        isoDate: '2027-02-19',
        startDateTime: '2027-02-19T09:30',
        endDateTime: '2027-02-21T12:00',
        shortDescription: 'Cultural rally',
      },
      eventUrl,
    ),
  );
  assert.equal(gcalUrl.origin + gcalUrl.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(gcalUrl.searchParams.get('action'), 'TEMPLATE');
  assert.equal(gcalUrl.searchParams.get('text'), 'Vasudaikam – Cultural Rally');
  assert.equal(gcalUrl.searchParams.get('ctz'), 'Asia/Kolkata');
  assert.equal(gcalUrl.searchParams.get('dates'), '20270219T040000Z/20270221T063000Z');
  assert.equal(gcalUrl.searchParams.get('location'), 'Main Auditorium');
  assert.match(gcalUrl.searchParams.get('details') ?? '', /Event details: https:\/\/vitap-campus-events\.vercel\.app\/events\/vasudaikam/);

  // All-day multi-day Google Calendar URL uses exclusive end date
  const gcalAllDay = new URL(
    buildGoogleCalendarUrl({
      id: 'fest',
      title: 'Campus Fest',
      venue: '',
      organizer: 'none',
      odStatus: 'none',
      isoDate: '2027-01-30',
      startDateTime: '2027-01-30',
      endDateTime: '2027-02-02',
      shortDescription: '',
    }),
  );
  assert.equal(gcalAllDay.searchParams.get('dates'), '20270130/20270203');
  assert.equal(gcalAllDay.searchParams.get('location'), null);

  // Android intent embeds S.browser_fallback_url pointing to the exact Google Calendar HTTPS link
  const timedIntent = buildAndroidCalendarIntentUrl(
    {
      id: 'vasudaikam',
      title: 'Vasudaikam – Cultural Rally',
      venue: 'Main Auditorium',
      organizer: 'VITopia 2027',
      odStatus: 'available',
      isoDate: '2027-02-19',
      startDateTime: '2027-02-19T09:30',
      endDateTime: '2027-02-21T12:00',
      shortDescription: 'Cultural rally',
    },
    eventUrl,
  );
  assert.ok(timedIntent);
  assert.match(timedIntent, /^intent:#Intent;action=android\.intent\.action\.INSERT;type=vnd\.android\.cursor\.item\/event;/);
  assert.match(timedIntent, new RegExp(`l\\.beginTime=${Date.parse('2027-02-19T09:30:00+05:30')}`));
  assert.match(timedIntent, new RegExp(`l\\.endTime=${Date.parse('2027-02-21T12:00:00+05:30')}`));
  assert.match(timedIntent, /B\.allDay=false;/);
  assert.match(timedIntent, /S\.eventLocation=Main%20Auditorium/);
  assert.match(timedIntent, /Event%20details%3A%20https/);
  const fallbackMatch = timedIntent.match(/S\.browser_fallback_url=([^;]+)/);
  assert.ok(fallbackMatch, 'Android intent must include S.browser_fallback_url');
  const decodedFallback = decodeURIComponent(fallbackMatch[1]);
  assert.equal(decodedFallback, gcalUrl.toString());

  const allDayIntent = buildAndroidCalendarIntentUrl({
    id: 'fest',
    title: 'Campus Fest',
    venue: '',
    organizer: 'none',
    odStatus: 'none',
    isoDate: '2027-01-30',
    startDateTime: '2027-01-30',
    endDateTime: '2027-02-02',
    shortDescription: '',
  });
  assert.ok(allDayIntent);
  assert.match(allDayIntent, /B\.allDay=true;/);
  assert.match(allDayIntent, new RegExp(`l\\.beginTime=${Date.parse('2027-01-30T00:00:00Z')}`));
  assert.match(allDayIntent, new RegExp(`l\\.endTime=${Date.parse('2027-02-03T00:00:00Z')}`));
  assert.match(allDayIntent, /S\.browser_fallback_url=https%3A%2F%2Fcalendar\.google\.com%2Fcalendar%2Frender/);
});
