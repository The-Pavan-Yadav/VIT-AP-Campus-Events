import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dedupeFilterCategories,
  getCanonicalCategoryKey,
  matchesEventCategory,
  normalizeCategoryKey,
} from '../src/lib/categoryMatching.ts';

test('normalizeCategoryKey trims, lowercases, and collapses whitespace/separators', () => {
  assert.equal(normalizeCategoryKey('  Cultural   Events '), 'cultural events');
  assert.equal(normalizeCategoryKey('club_activities'), 'club activities');
  assert.equal(normalizeCategoryKey('Tech-Events'), 'tech events');
  assert.equal(normalizeCategoryKey(''), '');
  assert.equal(normalizeCategoryKey(null), '');
});

test('matchesEventCategory maps Cultural Events to Cultural and preserves other known aliases', () => {
  assert.equal(matchesEventCategory('Cultural Events', 'Cultural'), true);
  assert.equal(matchesEventCategory('cultural  event', 'Cultural'), true);
  assert.equal(matchesEventCategory('Cultural', 'Cultural Events'), true);
  assert.equal(matchesEventCategory('Club Activities', 'Clubs'), true);
  assert.equal(matchesEventCategory('Hackathon', 'Hackathons'), true);
  assert.equal(matchesEventCategory('Workshop', 'Workshops'), true);
  assert.equal(matchesEventCategory('Seminar', 'Seminars'), true);
  assert.equal(matchesEventCategory('Technical Events', 'Technical'), true);
  assert.equal(matchesEventCategory('Competition', 'Competitions'), true);
  assert.equal(matchesEventCategory('Career Opportunity', 'Career Opportunities'), true);
  assert.equal(matchesEventCategory('Sport', 'Sports'), true);
});

test('matchesEventCategory avoids loose substring false positives and handles All/blank values', () => {
  assert.equal(matchesEventCategory('Cultural Events', 'All'), true);
  assert.equal(matchesEventCategory('Cultural Events', 'Hackathons'), false);
  assert.equal(matchesEventCategory('Agricultural Fair', 'Cultural'), false);
  assert.equal(matchesEventCategory('eSports', 'Sports'), false);
  assert.equal(matchesEventCategory('Technical Workshops', 'Technical'), false);
  assert.equal(matchesEventCategory('', 'Cultural'), false);
  assert.equal(matchesEventCategory(undefined, 'Cultural'), false);
});

test('getCanonicalCategoryKey falls back safely for unknown custom categories', () => {
  assert.equal(getCanonicalCategoryKey('Alumni Meet'), 'alumni meet');
  assert.equal(matchesEventCategory('  Alumni Meet ', 'alumni meet'), true);
});

test('dedupeFilterCategories removes alias duplicates while preserving distinct categories', () => {
  const raw = [
    'Hackathons',
    'Workshops',
    'Cultural',
    'Sports',
    'Clubs',
    'Seminars',
    'Technical Events',
    'Competitions',
    'Cultural Events',
    'Club Activities',
    'cultural  event',
  ];
  assert.deepEqual(dedupeFilterCategories(raw), [
    'Hackathons',
    'Workshops',
    'Cultural',
    'Sports',
    'Clubs',
    'Seminars',
    'Technical Events',
    'Competitions',
  ]);
});

test('CalendarPage reuses categoryMatching helpers and includes Registration Closed legend', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.resolve('src/pages/public/CalendarPage.tsx'), 'utf8');
  assert.match(src, /dedupeFilterCategories/);
  assert.match(src, /matchesEventCategory/);
  assert.match(src, /Registration Closed/);
});
