import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PLATFORM_SETTINGS,
  mergePlatformSettings,
} from '../src/lib/firestoreData.ts';
import {
  DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  DEFAULT_MAINTENANCE_DESCRIPTION,
  DEFAULT_MAINTENANCE_HEADING,
  formatExpectedBackIst,
  isMaintenanceExemptPath,
  isoToIstDateTimeLocal,
  istDateTimeLocalToIso,
  normalizeMaintenanceMode,
} from '../src/lib/maintenanceConfig.ts';

test('isMaintenanceExemptPath exempts admin, super-admin, and auth callbacks only', () => {
  const exempt = [
    '/admin',
    '/admin/',
    '/admin/login',
    '/admin/events/new',
    '/super-admin',
    '/super-admin/login',
    '/super-admin/settings',
    '/auth/action',
    '/auth/action?mode=verifyEmail',
    '/__/auth/handler',
  ];
  for (const p of exempt) {
    assert.equal(isMaintenanceExemptPath(p), true, `Expected exempt: ${p}`);
  }

  const restricted = [
    '/',
    '/calendar',
    '/clubs',
    '/clubs/acm',
    '/events/123',
    '/event-details',
    '/saved-events',
    '/submit-event',
    '/download',
    '/student/login',
    '/student/signup',
    '/student/profile',
    '/about',
    '/privacy-policy',
    '/contact-us',
    '/report-issue',
    '/administrators-fake',
  ];
  for (const p of restricted) {
    assert.equal(isMaintenanceExemptPath(p), false, `Expected restricted: ${p}`);
  }
});

test('formatExpectedBackIst formats strictly in IST and hides past estimates', () => {
  const nowMs = Date.parse('2026-12-31T08:00:00Z'); // 1:30 PM IST on 31 Dec
  assert.equal(formatExpectedBackIst('', nowMs), null);
  assert.equal(formatExpectedBackIst('invalid', nowMs), null);
  assert.equal(formatExpectedBackIst('2026-12-31T07:59:00Z', nowMs), null); // already passed

  // Same day 4:30 PM IST = 11:00 UTC
  const sameDay = formatExpectedBackIst('2026-12-31T11:00:00Z', nowMs);
  assert.equal(sameDay, 'Expected to be back by 4:30 PM IST.');

  // Next day 10:00 AM IST = 2027-01-01T04:30:00Z
  const nextDay = formatExpectedBackIst('2027-01-01T04:30:00Z', nowMs);
  assert.match(nextDay ?? '', /^Expected to be back by 1 Jan, 10:00 AM IST\.$/);
});

test('IST datetime-local conversion round-trips accurately', () => {
  const iso = istDateTimeLocalToIso('2026-12-31T16:30');
  assert.equal(iso, '2026-12-31T11:00:00.000Z');
  assert.equal(isoToIstDateTimeLocal(iso), '2026-12-31T16:30');
  assert.equal(istDateTimeLocalToIso(''), '');
  assert.equal(isoToIstDateTimeLocal(''), '');
});

test('DEFAULT_PLATFORM_SETTINGS omits odVerificationRequired and mergePlatformSettings strips legacy values', () => {
  assert.equal('odVerificationRequired' in DEFAULT_PLATFORM_SETTINGS, false);
  assert.equal(DEFAULT_PLATFORM_SETTINGS.maintenanceMode, 'off');
  assert.equal(
    DEFAULT_PLATFORM_SETTINGS.maintenanceBannerMessage,
    DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  );
  assert.equal(DEFAULT_PLATFORM_SETTINGS.maintenanceHeading, DEFAULT_MAINTENANCE_HEADING);
  assert.equal(
    DEFAULT_PLATFORM_SETTINGS.maintenanceDescription,
    DEFAULT_MAINTENANCE_DESCRIPTION,
  );

  const merged = mergePlatformSettings(DEFAULT_PLATFORM_SETTINGS, {
    odVerificationRequired: true,
    maintenanceMode: true,
    maintenanceBannerMessage: '   ',
    studentSubmissionsOpen: false,
  });
  assert.equal('odVerificationRequired' in merged, false);
  assert.equal(merged.maintenanceMode, 'banner');
  assert.equal(merged.maintenanceBannerMessage, DEFAULT_MAINTENANCE_BANNER_MESSAGE);
  assert.equal(merged.studentSubmissionsOpen, false);
  assert.equal(normalizeMaintenanceMode('fullscreen'), 'fullscreen');
});
