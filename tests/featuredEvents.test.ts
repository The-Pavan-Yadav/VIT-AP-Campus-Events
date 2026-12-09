import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAutoplaySeconds,
  DEFAULT_FEATURED_AUTOPLAY_SECONDS,
  isEligibleForFeaturedCarousel,
  normalizeFeaturedOrderIds,
  orderFeaturedEvents,
} from '../src/lib/featuredEvents.ts';
import type { CampusEvent } from '../src/types/index.ts';

function makeEvent(id: string, overrides: Partial<CampusEvent> = {}): CampusEvent {
  return {
    id,
    title: `Event ${id}`,
    organizer: 'VIT-AP Club',
    organizerInitials: 'VC',
    category: 'Hackathons',
    dateLabel: '10 Dec 2026',
    isoDate: '2026-12-10',
    timeLabel: '10:00 AM',
    venue: 'AB-1',
    registrationDeadline: '09 Dec 2026',
    prizeOrFee: 'Free',
    odStatus: 'available',
    lifecycleStatus: 'Upcoming',
    publishState: 'Published',
    featured: true,
    posterUrl: '',
    description: 'Campus event',
    schedule: [],
    rules: [],
    registrationUrl: '/events/' + id,
    views: 0,
    clicks: 0,
    ...overrides,
  };
}

test('clampAutoplaySeconds restricts autoplay interval to 2-30s with 5s default', () => {
  assert.equal(clampAutoplaySeconds(undefined), DEFAULT_FEATURED_AUTOPLAY_SECONDS);
  assert.equal(clampAutoplaySeconds('invalid'), 5);
  assert.equal(clampAutoplaySeconds(1), 2);
  assert.equal(clampAutoplaySeconds(5), 5);
  assert.equal(clampAutoplaySeconds(12.6), 13);
  assert.equal(clampAutoplaySeconds(99), 30);
});

test('isEligibleForFeaturedCarousel excludes cancelled, completed, draft, scheduled, and unfeatured events', () => {
  assert.equal(isEligibleForFeaturedCarousel(makeEvent('ok')), true);
  assert.equal(isEligibleForFeaturedCarousel(makeEvent('unfeatured', { featured: false })), false);
  assert.equal(isEligibleForFeaturedCarousel(makeEvent('cancelled', { lifecycleStatus: 'Cancelled' })), false);
  assert.equal(isEligibleForFeaturedCarousel(makeEvent('completed', { lifecycleStatus: 'Completed' })), false);
  assert.equal(isEligibleForFeaturedCarousel(makeEvent('draft', { publishState: 'Draft' })), false);
  assert.equal(isEligibleForFeaturedCarousel(makeEvent('scheduled', { publishState: 'Scheduled' })), false);
});

test('orderFeaturedEvents and normalizeFeaturedOrderIds respect drag-and-drop sequence and append newcomers', () => {
  const events = [
    makeEvent('ev-a', { isoDate: '2026-12-15' }),
    makeEvent('ev-b', { isoDate: '2026-12-12' }),
    makeEvent('ev-c', { isoDate: '2026-12-11' }),
    makeEvent('ev-cancelled', { lifecycleStatus: 'Cancelled' }),
    makeEvent('ev-draft', { publishState: 'Draft' }),
  ];

  const ordered = orderFeaturedEvents(events, ['ev-b', 'ev-cancelled', 'ev-a']);
  assert.deepEqual(
    ordered.map((e) => e.id),
    ['ev-b', 'ev-a', 'ev-c'],
  );

  assert.deepEqual(
    normalizeFeaturedOrderIds(events, ['ev-b', 'ev-cancelled', 'ev-a']),
    ['ev-b', 'ev-a', 'ev-c'],
  );
});
