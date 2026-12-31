import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  toSafeExternalUrl,
  toSafeInternalOrExternalLink,
  toSafeMailtoHref,
  toSafeTelHref,
} from '../src/lib/safeUrl.ts';
import { buildFcmContractMessage } from '../server/fcmNotificationService.mjs';

test('safeUrl validates http/https external links, internal routes, mailto, and tel while blocking unsafe schemes', () => {
  assert.equal(toSafeExternalUrl('https://forms.gle/abc123'), 'https://forms.gle/abc123');
  assert.equal(toSafeExternalUrl('http://example.edu/info'), 'http://example.edu/info');
  assert.equal(toSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(toSafeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(toSafeExternalUrl('vbscript:msgbox(1)'), null);
  assert.equal(toSafeExternalUrl('file:///etc/passwd'), null);
  assert.equal(toSafeExternalUrl('not-a-url'), null);
  assert.equal(toSafeExternalUrl('https://evil.com/\nheader'), null);
  assert.equal(toSafeExternalUrl(''), null);

  assert.deepEqual(toSafeInternalOrExternalLink('/clubs'), {
    kind: 'internal',
    href: '/clubs',
  });
  assert.deepEqual(toSafeInternalOrExternalLink('#register'), {
    kind: 'internal',
    href: '#register',
  });
  assert.deepEqual(toSafeInternalOrExternalLink('https://vitap.ac.in'), {
    kind: 'external',
    href: 'https://vitap.ac.in/',
  });
  assert.equal(toSafeInternalOrExternalLink('//evil.example/phish'), null);
  assert.equal(toSafeInternalOrExternalLink('/\\evil'), null);
  assert.equal(toSafeInternalOrExternalLink('javascript:void(0)'), null);

  assert.equal(toSafeMailtoHref('club@vitap.ac.in'), 'mailto:club@vitap.ac.in');
  assert.equal(toSafeMailtoHref('bad-email'), null);
  assert.equal(toSafeTelHref('+91 98765 43210'), 'tel:+919876543210');
  assert.equal(toSafeTelHref('javascript:123'), null);
});

test('FCM contract adds deep-link target field while preserving Android v1.0.3 backward compatibility', () => {
  const evMsg = buildFcmContractMessage({
    type: 'new_event',
    targetType: 'event',
    eventId: 'ev-42',
    title: 'New Hackathon',
    body: 'Register now',
  });
  assert.equal(evMsg.data.targetType, 'event');
  assert.equal(evMsg.data.target, 'event_details');
  assert.equal(evMsg.data.eventId, 'ev-42');
  assert.equal(evMsg.message.android.notification.clickAction, 'FLUTTER_NOTIFICATION_CLICK');

  const clubMsg = buildFcmContractMessage({
    type: 'club_recruitment',
    targetType: 'club',
    clubId: 'club-7',
    title: 'ACM Recruiting',
    body: 'Applications open',
  });
  assert.equal(clubMsg.data.targetType, 'club');
  assert.equal(clubMsg.data.target, 'club_details');
  assert.equal(clubMsg.data.clubId, 'club-7');

  const annMsg = buildFcmContractMessage({
    type: 'campus_announcement',
    targetType: 'announcement',
    title: 'Notice',
    body: 'Campus schedule update',
  });
  assert.equal(annMsg.data.target, 'announcement');

  const updMsg = buildFcmContractMessage({
    type: 'app_update',
    targetType: 'general',
    title: 'Update available',
    body: 'Version 1.0.4 ready',
  });
  assert.equal(updMsg.data.target, 'app_update');
});

test('Batch 3 auth, isolation, profile, and external-link wiring regressions', () => {
  const stuAuthSrc = fs.readFileSync(
    new URL('../src/context/StudentAuthContext.tsx', import.meta.url),
    'utf8',
  );
  assert.match(stuAuthSrc, /authSessionSeqRef/);
  assert.match(stuAuthSrc, /setVerificationPendingEmail\(null\);[\s\S]{0,60}\}, \[\]\);/);
  assert.match(stuAuthSrc, /student-auth:redirect-finalize/);
  assert.match(stuAuthSrc, /const wasUnverified = !cred\.user\.emailVerified;/);
  assert.match(stuAuthSrc, /buildStudentActionCodeSettings\(undefined, '\/student\/verify-email\?verified=1'\)/);

  const verifySrc = fs.readFileSync(
    new URL('../src/pages/student/StudentVerifyEmailPage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(verifySrc, /signingOutRef\.current = true;/);
  assert.doesNotMatch(verifySrc, /if \(returnedVerifiedFlag\) \{[\s\S]{0,80}setVerifiedSuccess\(true\)/);

  const loginSrc = fs.readFileSync(
    new URL('../src/pages/student/StudentLoginPage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(loginSrc, /submitLockRef\.current/);
  assert.match(loginSrc, /addEventListener\('pageshow'/);

  const profileSrc = fs.readFileSync(
    new URL('../src/pages/student/StudentProfilePage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(profileSrc, /\[\.\.\.events, \.\.\.pastEvents\]/);

  const superSrc = fs.readFileSync(
    new URL('../src/context/SuperAdminAuthContext.tsx', import.meta.url),
    'utf8',
  );
  assert.match(superSrc, /if \(!authorized\) \{\s*invalidatePrivilegedCaches\(\);\s*setCacheActiveUid\(null\);/);

  const cacheSrc = fs.readFileSync(
    new URL('../src/lib/firestoreCache.ts', import.meta.url),
    'utf8',
  );
  assert.match(cacheSrc, /'auth:student_profile:'/);

  const layoutSrc = fs.readFileSync(
    new URL('../src/components/layouts/PublicLayout.tsx', import.meta.url),
    'utf8',
  );
  assert.match(layoutSrc, /toSafeInternalOrExternalLink\(platformSettings\.bannerLinkHref\)/);

  const serverSrc = fs.readFileSync(
    new URL('../server/superAdminServer.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(serverSrc, /verifyAdminRequest\(req\)/);
});
