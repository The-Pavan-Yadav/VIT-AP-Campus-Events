import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  calculateEventLifecycleStatus,
  getEventIstCalendarDays,
  getNowIst,
  isScheduledPublishDue,
  isValidOrganizerValue,
  parseIstDateTime,
} from '../src/lib/eventLifecycle.ts';

test('parseIstDateTime interprets bare date and datetime strings strictly in IST (+05:30)', () => {
  const expectedMidnight = Date.parse('2026-12-09T00:00:00+05:30');
  const expectedEvening = Date.parse('2026-12-09T18:30:00+05:30');
  assert.equal(parseIstDateTime('2026-12-09'), expectedMidnight);
  assert.equal(parseIstDateTime('2026-12-09T18:30'), expectedEvening);
});

test('getNowIst crosses midnight in IST at 18:30 UTC', () => {
  // 2026-12-09T18:35:00Z == 2026-12-10T00:05 in Asia/Kolkata (+05:30)
  const utcEvening = new Date('2026-12-09T18:35:00Z');
  const ist = getNowIst(utcEvening);
  assert.equal(ist.todayIso, '2026-12-10');
  assert.equal(ist.nowIstLocal, '2026-12-10T00:05');
});

test('calculateEventLifecycleStatus computes Upcoming, Closing Soon, Happening Today, Registration Closed, Completed, and Cancelled in IST', () => {
  // Freeze reference IST clock at 2026-12-09 14:00 IST
  const now = new Date('2026-12-09T14:00:00+05:30');

  assert.equal(
    calculateEventLifecycleStatus(
      {
        startDateTime: '2026-12-20T10:00',
        endDateTime: '2026-12-20T17:00',
        registrationDeadlineIso: '2026-12-18T18:00',
        lifecycleStatus: 'Cancelled',
      },
      now,
    ),
    'Cancelled',
  );

  assert.equal(
    calculateEventLifecycleStatus(
      {
        startDateTime: '2026-12-08T10:00',
        endDateTime: '2026-12-08T18:00',
        registrationDeadlineIso: '2026-12-07T18:00',
      },
      now,
    ),
    'Completed',
  );

  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2026-12-09',
        startDateTime: '2026-12-09T09:00',
        endDateTime: '2026-12-09T19:00',
        registrationDeadlineIso: '2026-12-08T18:00',
      },
      now,
    ),
    'Happening Today',
  );

  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2026-12-12',
        startDateTime: '2026-12-12T09:00',
        endDateTime: '2026-12-12T17:00',
        registrationDeadlineIso: '2026-12-09T12:00',
      },
      now,
    ),
    'Registration Closed',
  );

  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2026-12-15',
        startDateTime: '2026-12-15T09:00',
        endDateTime: '2026-12-15T17:00',
        registrationDeadlineIso: '2026-12-10T18:00',
      },
      now,
    ),
    'Closing Soon',
  );

  assert.equal(
    calculateEventLifecycleStatus(
      {
        isoDate: '2026-12-25',
        startDateTime: '2026-12-25T09:00',
        endDateTime: '2026-12-25T17:00',
        registrationDeadlineIso: '2026-12-20T18:00',
      },
      now,
    ),
    'Upcoming',
  );
});

test('isScheduledPublishDue triggers only for Scheduled events whose IST timestamp has passed', () => {
  const now = new Date('2026-12-09T14:00:00+05:30');
  assert.equal(isScheduledPublishDue('Scheduled', '2026-12-09T13:55', now), true);
  assert.equal(isScheduledPublishDue('Scheduled', '2026-12-09T14:05', now), false);
  assert.equal(isScheduledPublishDue('Draft', '2026-12-09T13:00', now), false);
});

test('isValidOrganizerValue hides placeholders and blank values while allowing valid clubs', () => {
  for (const invalid of ['', '   ', 'none', 'NONE', 'N/A', 'na', '-', 'Faculty Coordinator', 'faculty   coordinator', undefined]) {
    assert.equal(isValidOrganizerValue(invalid), false, `Expected invalid: ${String(invalid)}`);
  }
  assert.equal(isValidOrganizerValue('IEEE CS VIT-AP'), true);
  assert.equal(isValidOrganizerValue('ACM Student Chapter'), true);
});

test('getEventIstCalendarDays spans multi-day IST ranges cleanly and treats 00:00 end boundary as previous day', () => {
  // Single-day event without explicit end time
  assert.deepEqual(getEventIstCalendarDays({ isoDate: '2026-12-14' }), ['2026-12-14']);

  // Event ending at exact midnight (2026-12-15T00:00 IST) stays on 2026-12-14
  assert.deepEqual(
    getEventIstCalendarDays({
      isoDate: '2026-12-14',
      startDateTime: '2026-12-14T15:30',
      endDateTime: '2026-12-15T00:00',
    }),
    ['2026-12-14'],
  );

  // Multi-day event spanning Dec 13 through Dec 15 in IST
  assert.deepEqual(
    getEventIstCalendarDays({
      isoDate: '2026-12-13',
      startDateTime: '2026-12-13T09:00',
      endDateTime: '2026-12-15T18:00',
    }),
    ['2026-12-13', '2026-12-14', '2026-12-15'],
  );

  // Explicit UTC timestamps convert cleanly to Asia/Kolkata (+05:30)
  // 2026-12-12T20:00:00Z = 2026-12-13T01:30 IST; 2026-12-13T20:00:00Z = 2026-12-14T01:30 IST
  assert.deepEqual(
    getEventIstCalendarDays({
      isoDate: '2026-12-12',
      startDateTime: '2026-12-12T20:00:00Z',
      endDateTime: '2026-12-13T20:00:00Z',
    }),
    ['2026-12-13', '2026-12-14'],
  );
});

test('CalendarPage renders pastEvents, defaults selected date to Today IST, shows text titles, and Home excludes Completed', () => {
  const calendarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/public/CalendarPage.tsx'),
    'utf8',
  );
  const homeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/public/HomePage.tsx'),
    'utf8',
  );

  assert.match(calendarSrc, /pastEvents/);
  assert.match(calendarSrc, /useState<string \| null>\(istNow\.todayIso\)/);
  assert.match(calendarSrc, /getEventIstCalendarDays/);
  assert.match(calendarSrc, /LifecycleBadge status="Completed"/);
  assert.match(calendarSrc, /ensureCollectionLoaded\('past_events'\)/);
  assert.match(calendarSrc, /loadEventsForMonth/);

  assert.match(homeSrc, /e\.lifecycleStatus !== 'Completed'/);
});
