import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicBannerPatch,
  isValidAnnouncementRouteOrUrl,
  serializeAnnouncementDoc,
  validateAnnouncementInput,
} from '../server/announcementsHelper.mjs';

test('isValidAnnouncementRouteOrUrl permits empty strings, campus routes, and https URLs only', () => {
  assert.equal(isValidAnnouncementRouteOrUrl(''), true);
  assert.equal(isValidAnnouncementRouteOrUrl('/'), true);
  assert.equal(isValidAnnouncementRouteOrUrl('/calendar'), true);
  assert.equal(isValidAnnouncementRouteOrUrl('#register'), true);
  assert.equal(isValidAnnouncementRouteOrUrl('https://vitap.ac.in/events'), true);

  assert.equal(isValidAnnouncementRouteOrUrl('javascript:alert(1)'), false);
  assert.equal(isValidAnnouncementRouteOrUrl('//evil.example.com'), false);
  assert.equal(isValidAnnouncementRouteOrUrl('relative-path'), false);
  assert.equal(isValidAnnouncementRouteOrUrl('/' + 'a'.repeat(300)), false);
});

test('validateAnnouncementInput trims fields and rejects blank or oversized inputs', () => {
  const valid = validateAnnouncementInput({
    text: '  VITopia OD Desk Open  ',
    linkText: '  Apply Now ',
    linkHref: ' /calendar ',
  });
  assert.deepEqual(valid, {
    text: 'VITopia OD Desk Open',
    linkText: 'Apply Now',
    linkHref: '/calendar',
  });

  assert.throws(() => validateAnnouncementInput({ text: '   ' }), /required/i);
  assert.throws(() => validateAnnouncementInput({ text: 'x'.repeat(501) }), /500/);
  assert.throws(
    () => validateAnnouncementInput({ text: 'Notice', linkText: 'x'.repeat(101) }),
    /100/,
  );
  assert.throws(
    () => validateAnnouncementInput({ text: 'Notice', linkHref: 'javascript:void(0)' }),
    /Target route/,
  );

  const partial = validateAnnouncementInput({ linkText: 'Updated CTA' }, { partial: true });
  assert.deepEqual(partial, { linkText: 'Updated CTA' });
});

test('buildPublicBannerPatch synchronizes published, unpublished, and cleared banner states', () => {
  const publishedPatch = buildPublicBannerPatch({
    id: 'ann-1',
    text: 'OD Applications Closing Soon',
    linkText: 'Check Events',
    linkHref: '/calendar',
    status: 'Published',
  });
  assert.deepEqual(publishedPatch, {
    bannerEnabled: true,
    bannerText: 'OD Applications Closing Soon',
    bannerLinkText: 'Check Events',
    bannerLinkHref: '/calendar',
  });

  const unpublishedPatch = buildPublicBannerPatch(null);
  assert.deepEqual(unpublishedPatch, { bannerEnabled: false });

  const clearedPatch = buildPublicBannerPatch(null, { clearFields: true });
  assert.deepEqual(clearedPatch, {
    bannerEnabled: false,
    bannerText: '',
    bannerLinkText: '',
    bannerLinkHref: '',
  });
});

test('serializeAnnouncementDoc normalizes Firestore fields safely', () => {
  const doc = serializeAnnouncementDoc('id-123', {
    text: 'Main Notice',
    linkText: 'Open',
    linkHref: '/submit-event',
    status: 'Published',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: { _seconds: 1796810400 },
  });
  assert.equal(doc.id, 'id-123');
  assert.equal(doc.status, 'Published');
  assert.equal(doc.createdAt, '2026-12-09T10:00:00.000Z');
  assert.ok(doc.updatedAt.endsWith('Z'));
});
