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
  extractMaintenanceConfig,
  isMaintenanceExemptPath,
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

test('extractMaintenanceConfig ignores historical maintenanceExpectedBackAt values', () => {
  const cfg = extractMaintenanceConfig({
    maintenanceMode: 'fullscreen',
    maintenanceHeading: 'Scheduled upgrade',
    maintenanceExpectedBackAt: '2027-01-01T11:00:00Z',
  } as Record<string, unknown>);
  assert.equal(cfg.maintenanceMode, 'fullscreen');
  assert.equal(cfg.maintenanceHeading, 'Scheduled upgrade');
  assert.equal('maintenanceExpectedBackAt' in cfg, false);
});

test('DEFAULT_PLATFORM_SETTINGS omits deprecated flags and mergePlatformSettings strips legacy values', () => {
  assert.equal('odVerificationRequired' in DEFAULT_PLATFORM_SETTINGS, false);
  assert.equal('maintenanceExpectedBackAt' in DEFAULT_PLATFORM_SETTINGS, false);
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
    maintenanceExpectedBackAt: '2027-01-01T11:00:00Z',
    maintenanceMode: true,
    maintenanceBannerMessage: '   ',
    studentSubmissionsOpen: false,
  });
  assert.equal('odVerificationRequired' in merged, false);
  assert.equal('maintenanceExpectedBackAt' in merged, false);
  assert.equal(merged.maintenanceMode, 'banner');
  assert.equal(merged.maintenanceBannerMessage, DEFAULT_MAINTENANCE_BANNER_MESSAGE);
  assert.equal(merged.studentSubmissionsOpen, false);
  assert.equal(normalizeMaintenanceMode('fullscreen'), 'fullscreen');
});
