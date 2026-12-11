import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateEventLifecycleStatus,
  formatIstDateTimeDisplay,
  formatIstDisplayDate,
} from '../src/lib/eventLifecycle.ts';
import { mapDocToCampusEvent } from '../src/lib/firestoreData.ts';
import { computeIstLifecycleServer } from '../server/scheduledPublisher.mjs';

test('formatIstDisplayDate and formatIstDateTimeDisplay return empty values when dates are omitted', () => {
  assert.deepEqual(formatIstDisplayDate(''), {
    dateLabel: '',
    timeLabel: '',
    isoDate: '',
  });
  assert.equal(formatIstDateTimeDisplay(''), '');
});

test('undated incomplete events default to Upcoming on both client and server IST lifecycle calculators', () => {
  const now = new Date('2026-12-11T10:00:00+05:30');
  assert.equal(
    calculateEventLifecycleStatus(
      {
        startDateTime: '',
        endDateTime: '',
        isoDate: '',
        registrationDeadlineIso: '',
      },
      now,
    ),
    'Upcoming',
  );
  assert.equal(
    computeIstLifecycleServer(
      {
        isoDate: '',
      },
      now,
    ),
    'Upcoming',
  );
});

test('mapDocToCampusEvent handles minimal name-only Firestore event documents safely without fake placeholders', () => {
  const mapped = mapDocToCampusEvent('evt-minimal-1', {
    title: 'AI Reading Group',
    publishState: 'Published',
    odStatus: 'not-confirmed',
    lifecycleStatus: 'Upcoming',
    featured: false,
    views: 0,
    clicks: 0,
  });

  assert.equal(mapped.id, 'evt-minimal-1');
  assert.equal(mapped.title, 'AI Reading Group');
  assert.equal(mapped.organizer, '');
  assert.equal(mapped.organizerInitials, '');
  assert.equal(mapped.category, '');
  assert.equal(mapped.dateLabel, '');
  assert.equal(mapped.isoDate, '');
  assert.equal(mapped.timeLabel, '');
  assert.equal(mapped.venue, '');
  assert.equal(mapped.registrationDeadline, '');
  assert.equal(mapped.prizeOrFee, '');
  assert.equal(mapped.posterUrl, '');
  assert.equal(mapped.description, '');
  assert.equal(mapped.registrationUrl, '');
  assert.deepEqual(mapped.schedule, []);
  assert.deepEqual(mapped.rules, []);
  assert.equal(mapped.minTeamSize, undefined);
  assert.equal(mapped.maxTeamSize, undefined);
  assert.equal(mapped.capacity, undefined);
  assert.equal(mapped.mode, undefined);
});
