import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  assertMonotonicUniqueVersionCode,
  isValidSecureApkUrl,
  isValidSemverVersionName,
  isValidSha256Checksum,
  sanitizePublicAppUpdateMetadata,
  selectLatestPublishedRelease,
  validateAppReleasePayload,
} from '../server/appUpdatesService.mjs';

const VALID_SHA = 'A'.repeat(64);
const VALID_BASE = {
  versionName: '1.0.1',
  versionCode: 2,
  updateTitle: 'Faster Event Feed',
  releaseNotes: 'Improved feed caching and push alerts.',
  downloadUrl: 'https://github.com/vitap/app/releases/download/v1.0.1/app-release.apk',
  fileSize: '18.4 MB',
  sha256Checksum: VALID_SHA,
  updateType: 'Optional',
  reminderIntervalHours: 24,
  notifyAllUsers: true,
  publishState: 'Draft',
};

test('validateAppReleasePayload accepts valid release and normalizes checksum casing', () => {
  const clean = validateAppReleasePayload(VALID_BASE, { requireFull: true });
  assert.equal(clean.versionName, '1.0.1');
  assert.equal(clean.versionCode, 2);
  assert.equal(clean.sha256Checksum, 'a'.repeat(64));
  assert.equal(clean.reminderIntervalHours, 24);
  assert.equal(clean.notifyAllUsers, true);
  assert.equal(clean.publishState, 'Draft');
});

test('validateAppReleasePayload rejects insecure URLs, bad semver, invalid checksums, and bad intervals', () => {
  assert.equal(isValidSemverVersionName('1.0.1'), true);
  assert.equal(isValidSemverVersionName('1.0'), false);
  assert.equal(isValidSecureApkUrl('https://cdn.example.com/app.apk'), true);
  assert.equal(isValidSecureApkUrl('http://cdn.example.com/app.apk'), false);
  assert.equal(isValidSecureApkUrl('javascript:alert(1)'), false);
  assert.equal(isValidSha256Checksum('f'.repeat(63)), false);

  assert.throws(
    () => validateAppReleasePayload({ ...VALID_BASE, downloadUrl: 'http://example.com/a.apk' }),
    (err) => err.statusCode === 400,
  );
  assert.throws(
    () => validateAppReleasePayload({ ...VALID_BASE, sha256Checksum: 'not-sha256' }),
    (err) => err.statusCode === 400,
  );
  assert.throws(
    () => validateAppReleasePayload({ ...VALID_BASE, versionCode: 0 }),
    (err) => err.statusCode === 400,
  );
  assert.throws(
    () => validateAppReleasePayload({ ...VALID_BASE, reminderIntervalHours: 0 }),
    (err) => err.statusCode === 400,
  );
});

test('assertMonotonicUniqueVersionCode prevents duplicate or decreasing version codes', () => {
  const existing = [
    { id: 'r1', versionName: '1.0.0', versionCode: 1, publishState: 'Published' },
    { id: 'r2', versionName: '1.0.1', versionCode: 2, publishState: 'Draft' },
  ];

  assert.throws(
    () =>
      assertMonotonicUniqueVersionCode({
        nextVersionCode: 2,
        existingReleases: existing,
        editingReleaseId: null,
      }),
    (err) => err.statusCode === 409,
  );

  assert.throws(
    () =>
      assertMonotonicUniqueVersionCode({
        nextVersionCode: 1,
        existingReleases: existing,
        editingReleaseId: 'r2',
      }),
    (err) => err.statusCode === 409,
  );

  assert.throws(
    () =>
      assertMonotonicUniqueVersionCode({
        nextVersionCode: 1,
        existingReleases: [{ id: 'r3', versionName: '1.0.2', versionCode: 3, publishState: 'Published' }],
        editingReleaseId: null,
      }),
    (err) => err.statusCode === 400,
  );

  assert.doesNotThrow(() =>
    assertMonotonicUniqueVersionCode({
      nextVersionCode: 3,
      existingReleases: existing,
      editingReleaseId: null,
    }),
  );
});

test('selectLatestPublishedRelease and sanitizePublicAppUpdateMetadata exclude drafts and admin PII', () => {
  const releases = [
    { ...VALID_BASE, id: 'r3', versionName: '1.0.3', versionCode: 3, publishState: 'Draft' },
    {
      ...VALID_BASE,
      id: 'r2',
      versionName: '1.0.2',
      versionCode: 2,
      publishState: 'Published',
      updateType: 'Mandatory',
      createdByUid: 'secret-uid',
      createdByName: 'Super Admin',
      publishedAt: '2026-12-11T14:00:00.000Z',
    },
    {
      ...VALID_BASE,
      id: 'r1',
      versionName: '1.0.1',
      versionCode: 1,
      publishState: 'Published',
    },
  ];

  const latest = selectLatestPublishedRelease(releases);
  assert.equal(latest?.id, 'r2');

  const meta = sanitizePublicAppUpdateMetadata(latest);
  assert.equal(meta?.versionName, '1.0.2');
  assert.equal(meta?.versionCode, 2);
  assert.equal(meta?.mandatory, true);
  assert.equal(meta?.updateType, 'Mandatory');
  assert.equal('createdByUid' in (meta || {}), false);
  assert.equal('createdByName' in (meta || {}), false);
  assert.equal(sanitizePublicAppUpdateMetadata(releases[0]), null);
});

test('App Updates section is strictly isolated to Super Admin portal & backend guard', () => {
  const root = process.cwd();
  const adminLayout = fs.readFileSync(path.join(root, 'src/components/layouts/AdminLayout.tsx'), 'utf8');
  const superLayout = fs.readFileSync(path.join(root, 'src/components/layouts/SuperAdminLayout.tsx'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server/superAdminServer.mjs'), 'utf8');

  assert.ok(!adminLayout.includes('app-updates'), 'Normal Admin sidebar must not expose app-updates');
  assert.ok(superLayout.includes('/super-admin/app-updates'), 'Super Admin sidebar must include App Updates');
  assert.ok(superLayout.includes("icon: 'smartphone'"), 'Super Admin App Updates item uses smartphone icon');
  assert.ok(!app.includes('/admin/app-updates'), 'App router must not expose /admin/app-updates');
  assert.ok(app.includes('path="/super-admin/app-updates"'), 'App router registers /super-admin/app-updates inside RequireSuperAdmin');

  const guardPos = server.indexOf('const superAdmin = await verifySuperAdminRequest(req, adminAuth);');
  const routePos = server.indexOf("url.pathname === '/api/super-admin/app-updates'");
  assert.ok(guardPos > 0 && routePos > guardPos, 'Super Admin app-updates routes execute strictly after verifySuperAdminRequest');
});
