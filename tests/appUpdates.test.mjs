import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  extractAndroidManifestFromApkBuffer,
  formatApkFileSize,
  parseAndroidManifestBinary,
  verifyAndExtractApkMetadata,
} from '../server/apkVerifier.mjs';
import {
  assertMonotonicUniqueVersionCode,
  isValidSecureApkUrl,
  isValidSemverVersionName,
  isValidSha256Checksum,
  sanitizePublicAppUpdateMetadata,
  selectLatestPublishedRelease,
  validateAppReleasePayload,
  validateSimplifiedPublishInput,
} from '../server/appUpdatesService.mjs';

function buildMinimalBinaryManifest({ versionCode = 7, versionName = '1.2.3' }) {
  const strings = ['versionCode', 'versionName', 'manifest', versionName];
  // Build UTF-8 ResStringPool chunk
  const strEntries = strings.map((s) => {
    const b = Buffer.from(s, 'utf8');
    return Buffer.concat([Buffer.from([s.length, b.length]), b, Buffer.from([0])]);
  });
  const offsets = [];
  let cursor = 0;
  for (const e of strEntries) {
    offsets.push(cursor);
    cursor += e.length;
  }
  const poolData = Buffer.concat(strEntries);
  const pad = (4 - (poolData.length % 4)) % 4;
  const headerSize = 28;
  const stringsStart = headerSize + strings.length * 4;
  const poolChunkSize = stringsStart + poolData.length + pad;
  const poolBuf = Buffer.alloc(poolChunkSize);
  poolBuf.writeUInt16LE(0x0001, 0);
  poolBuf.writeUInt16LE(headerSize, 2);
  poolBuf.writeUInt32LE(poolChunkSize, 4);
  poolBuf.writeUInt32LE(strings.length, 8);
  poolBuf.writeUInt32LE(0, 12);
  poolBuf.writeUInt32LE(0x100, 16); // UTF-8
  poolBuf.writeUInt32LE(stringsStart, 20);
  poolBuf.writeUInt32LE(0, 24);
  offsets.forEach((off, idx) => poolBuf.writeUInt32LE(off, headerSize + idx * 4));
  poolData.copy(poolBuf, stringsStart);

  // Build ResXMLTree_resourceMap (resIds for indices 0 and 1)
  const resMapSize = 8 + 8;
  const resMapBuf = Buffer.alloc(resMapSize);
  resMapBuf.writeUInt16LE(0x0180, 0);
  resMapBuf.writeUInt16LE(8, 2);
  resMapBuf.writeUInt32LE(resMapSize, 4);
  resMapBuf.writeUInt32LE(0x0101021b, 8); // android:versionCode
  resMapBuf.writeUInt32LE(0x0101021c, 12); // android:versionName

  // Build RES_XML_START_ELEMENT_TYPE for <manifest> with 2 attributes
  const elemSize = 16 + 20 + 2 * 20;
  const elemBuf = Buffer.alloc(elemSize);
  elemBuf.writeUInt16LE(0x0102, 0);
  elemBuf.writeUInt16LE(16, 2);
  elemBuf.writeUInt32LE(elemSize, 4);
  elemBuf.writeUInt32LE(1, 8);
  elemBuf.writeInt32LE(-1, 12);
  // ResXMLTree_attrExt at +16
  elemBuf.writeInt32LE(-1, 16); // ns
  elemBuf.writeInt32LE(2, 20); // name = "manifest"
  elemBuf.writeUInt16LE(20, 24); // attributeStart
  elemBuf.writeUInt16LE(20, 26); // attributeSize
  elemBuf.writeUInt16LE(2, 28); // attributeCount
  // attr 0: versionCode (INT_DEC)
  const a0 = 36;
  elemBuf.writeInt32LE(0, a0 + 4);
  elemBuf.writeInt32LE(-1, a0 + 8);
  elemBuf.writeUInt16LE(8, a0 + 12);
  elemBuf.writeUInt8(0x10, a0 + 15);
  elemBuf.writeInt32LE(versionCode, a0 + 16);
  // attr 1: versionName (STRING)
  const a1 = 56;
  elemBuf.writeInt32LE(1, a1 + 4);
  elemBuf.writeInt32LE(3, a1 + 8);
  elemBuf.writeUInt16LE(8, a1 + 12);
  elemBuf.writeUInt8(0x03, a1 + 15);
  elemBuf.writeInt32LE(3, a1 + 16);

  const totalSize = 8 + poolBuf.length + resMapBuf.length + elemBuf.length;
  const rootHeader = Buffer.alloc(8);
  rootHeader.writeUInt16LE(0x0003, 0);
  rootHeader.writeUInt16LE(8, 2);
  rootHeader.writeUInt32LE(totalSize, 4);
  return Buffer.concat([rootHeader, poolBuf, resMapBuf, elemBuf]);
}

function buildMinimalZipWithManifest(manifestBuf) {
  const fileName = Buffer.from('AndroidManifest.xml', 'utf8');
  const compressed = zlib.deflateRawSync(manifestBuf);

  const localHeader = Buffer.alloc(30 + fileName.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(8, 8); // deflate
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(manifestBuf.length, 22);
  localHeader.writeUInt16LE(fileName.length, 26);
  fileName.copy(localHeader, 30);

  const cdOffset = localHeader.length + compressed.length;
  const cdHeader = Buffer.alloc(46 + fileName.length);
  cdHeader.writeUInt32LE(0x02014b50, 0);
  cdHeader.writeUInt16LE(20, 4);
  cdHeader.writeUInt16LE(20, 6);
  cdHeader.writeUInt16LE(8, 10);
  cdHeader.writeUInt32LE(compressed.length, 20);
  cdHeader.writeUInt32LE(manifestBuf.length, 24);
  cdHeader.writeUInt16LE(fileName.length, 28);
  cdHeader.writeUInt32LE(0, 42);
  fileName.copy(cdHeader, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdHeader.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([localHeader, compressed, cdHeader, eocd]);
}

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

  const pageSrc = fs.readFileSync(
    path.join(root, 'src/pages/superadmin/SuperAdminAppUpdatesPage.tsx'),
    'utf8',
  );
  assert.ok(!pageSrc.includes('SHA-256'), 'Simplified UI removes manual SHA-256 input');
  assert.ok(!pageSrc.includes('Reminder Interval'), 'Simplified UI removes reminder interval input');
  assert.ok(!pageSrc.includes('Save as Draft'), 'Simplified UI removes draft clutter');
  assert.ok(!pageSrc.includes('Version Name *'), 'Simplified UI omits mandatory asterisks');
  assert.ok(pageSrc.includes('APK Download Link') && pageSrc.includes('Mandatory Update') && pageSrc.includes('Notify All Users'));
});

test('verifyAndExtractApkMetadata extracts real SHA-256, size, versionCode, and versionName from APK ZIP + AXML', async () => {
  const manifestBuf = buildMinimalBinaryManifest({ versionCode: 12, versionName: '2.1.0' });
  const apkBuf = buildMinimalZipWithManifest(manifestBuf);
  const expectedSha = crypto.createHash('sha256').update(apkBuf).digest('hex');

  const parsedDirect = parseAndroidManifestBinary(extractAndroidManifestFromApkBuffer(apkBuf));
  assert.equal(parsedDirect.versionCode, 12);
  assert.equal(parsedDirect.versionName, '2.1.0');

  const meta = await verifyAndExtractApkMetadata(
    'https://github.com/vitap/app/releases/download/v2.1.0/app-release.apk',
    {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/vnd.android.package-archive' }),
        arrayBuffer: async () => apkBuf.buffer.slice(apkBuf.byteOffset, apkBuf.byteOffset + apkBuf.byteLength),
      }),
    },
  );

  assert.equal(meta.versionCode, 12);
  assert.equal(meta.versionName, '2.1.0');
  assert.equal(meta.fileSizeBytes, apkBuf.length);
  assert.equal(meta.fileSize, formatApkFileSize(apkBuf.length));
  assert.equal(meta.sha256Checksum, expectedSha);

  await assert.rejects(
    () => verifyAndExtractApkMetadata('https://127.0.0.1/app.apk'),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () =>
      verifyAndExtractApkMetadata('https://cdn.example.com/bad.html', {
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'text/html' }),
          arrayBuffer: async () => Buffer.from('<html>not an apk</html>'),
        }),
      }),
    (err) => err.statusCode === 400,
  );

  const simplified = validateSimplifiedPublishInput({
    versionName: '2.1.0',
    releaseNotes: 'Verified release notes.',
    downloadUrl: 'https://cdn.example.com/app.apk',
    mandatory: false,
    notifyAllUsers: true,
  });
  assert.equal(simplified.updateTitle, 'VIT-AP Campus Events v2.1.0');
  assert.equal(simplified.reminderIntervalHours, 24);
  assert.equal(simplified.updateType, 'Optional');
});

test('Public /download landing page integrates with /api/public/app-update, navigation, and footer cleanly', async () => {
  const { isPublicAnalyticsPath } = await import('../src/lib/analyticsTracker.ts');
  const { isPublicTrafficPathServer } = await import('../server/analyticsService.mjs');
  const root = process.cwd();
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const layoutSrc = fs.readFileSync(path.join(root, 'src/components/layouts/PublicLayout.tsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(root, 'src/lib/superAdminApi.ts'), 'utf8');
  const downloadSrc = fs.readFileSync(path.join(root, 'src/pages/public/DownloadAppPage.tsx'), 'utf8');

  assert.equal(isPublicAnalyticsPath('/download'), true);
  assert.equal(isPublicTrafficPathServer('/download'), true);
  assert.ok(appSrc.includes('path="/download"'), 'Router mounts /download');
  assert.ok(layoutSrc.includes('to="/download"'), 'Header and footer link to /download');
  assert.ok(layoutSrc.includes('Get the App'), 'Header includes Get the App button');
  assert.ok(layoutSrc.includes('Android App'), 'Footer includes Android App link');
  assert.ok(apiSrc.includes('/api/public/app-update'), 'API helper connects to cached /api/public/app-update');
  assert.ok(downloadSrc.includes('YOUR CAMPUS. ONE APP.'));
  assert.ok(downloadSrc.includes('Campus life, at your fingertips.'));
  assert.ok(downloadSrc.includes('Download for Android'));
  assert.ok(downloadSrc.includes('Coming Soon'), 'Download page renders Coming Soon when no release is published');
  assert.ok(downloadSrc.includes('snap-x snap-mandatory'), 'Mobile showcase previews are horizontally swipeable');
  assert.ok(downloadSrc.includes('grid-cols-2'), 'Mobile feature grid uses compact two-column layout');
  assert.ok(downloadSrc.includes('safe-area-inset-bottom'), 'Sticky mobile CTA respects safe areas');
  assert.ok(
    downloadSrc.includes(
      'Your browser may display a standard security warning when downloading apps outside Google Play. This application is digitally signed and securely distributed through GitHub Releases.',
    ),
    'Download page displays browser security warning notice below download CTA',
  );
  assert.ok(!downloadSrc.includes('VIT-AP-Campus-Events-Releases'), 'APK URL must come dynamically from backend, never hardcoded');
  assert.ok(!downloadSrc.includes('example.com'), 'No dummy download links permitted in DownloadAppPage');
});
