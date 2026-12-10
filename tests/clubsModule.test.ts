import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatClubDateLabel,
  getClubCategoryIcon,
  getRecruitmentBadgeClasses,
  isClubApplyAvailable,
  sanitizeClubInput,
} from '../src/lib/clubHelpers.ts';
import { isPublicAnalyticsPath } from '../src/lib/analyticsTracker.ts';
import { isPublicTrafficPathServer } from '../server/analyticsService.mjs';

test('sanitizeClubInput enforces mandatory Club Name only and omits optional fields cleanly', () => {
  assert.throws(
    () =>
      sanitizeClubInput({
        name: '   ',
        recruitmentStatus: 'Not Recruiting',
        publishState: 'Published',
      }),
    /Club Name is required/,
  );

  // Minimal club with ONLY name succeeds and strips any accidental image/logo fields
  const minimal = sanitizeClubInput({
    name: '  IEEE Computer Society  ',
    recruitmentStatus: 'Not Recruiting',
    publishState: 'Published',
    logoUrl: 'https://example.com/logo.png',
    posterUrl: 'https://example.com/poster.png',
  });

  assert.equal(minimal.name, 'IEEE Computer Society');
  assert.equal(minimal.category, undefined);
  assert.equal(minimal.shortDescription, undefined);
  assert.equal('logoUrl' in minimal, false);
  assert.equal('posterUrl' in minimal, false);
});

test('sanitizeClubInput validates external links safely and preserves optional recruitment metadata', () => {
  assert.throws(
    () =>
      sanitizeClubInput({
        name: 'OSC VIT-AP',
        recruitmentStatus: 'Recruiting Now',
        publishState: 'Published',
        applyUrl: 'javascript:alert(1)',
      }),
    /Invalid URL/,
  );

  const valid = sanitizeClubInput({
    name: 'GDG On Campus VIT-AP',
    category: 'Technical',
    recruitmentStatus: 'Recruiting Now',
    recruitmentOpenDate: '2026-12-01',
    recruitmentDeadline: '2026-12-20',
    eligibility: 'All B.Tech & M.Tech students',
    applyUrl: 'https://vitap.ac.in/clubs/gdg/apply',
    publishState: 'Published',
  });

  assert.equal(valid.category, 'Technical');
  assert.equal(valid.recruitmentDeadline, '2026-12-20');
  assert.equal(valid.applyUrl, 'https://vitap.ac.in/clubs/gdg/apply');
});

test('isClubApplyAvailable & display helpers behave consistently across recruitment statuses', () => {
  assert.equal(
    isClubApplyAvailable({
      recruitmentStatus: 'Recruiting Now',
      applyUrl: 'https://vitap.ac.in/apply',
    }),
    true,
  );
  assert.equal(
    isClubApplyAvailable({
      recruitmentStatus: 'Opening Soon',
      applyUrl: 'https://vitap.ac.in/apply',
    }),
    false,
  );
  assert.equal(
    isClubApplyAvailable({
      recruitmentStatus: 'Recruiting Now',
      applyUrl: '',
    }),
    false,
  );

  assert.equal(getClubCategoryIcon('Technical'), 'terminal');
  assert.equal(getClubCategoryIcon(undefined), 'groups');
  assert.match(getRecruitmentBadgeClasses('Recruiting Now'), /success-container/);
  assert.equal(formatClubDateLabel('2026-12-20'), '20 Dec 2026');
});

test('Public analytics trackers recognize /clubs routes while excluding admin club routes', () => {
  assert.equal(isPublicAnalyticsPath('/clubs'), true);
  assert.equal(isPublicAnalyticsPath('/clubs/ieee-cs'), true);
  assert.equal(isPublicAnalyticsPath('/admin/clubs'), false);
  assert.equal(isPublicAnalyticsPath('/super-admin/clubs'), false);

  assert.equal(isPublicTrafficPathServer('/clubs'), true);
  assert.equal(isPublicTrafficPathServer('/clubs/gdg-vitap'), true);
  assert.equal(isPublicTrafficPathServer('/admin/clubs/recruitment'), false);
});
