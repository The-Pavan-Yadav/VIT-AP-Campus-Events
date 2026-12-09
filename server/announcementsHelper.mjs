/**
 * Pure validation, formatting, and public-banner synchronization helpers
 * for Admin CMS Announcements. Kept separate so unit tests can verify rules
 * alignment without requiring live Firebase credentials.
 */

const SAFE_ROUTE_OR_EMPTY_REGEX = /^(|\/|#register|\/[a-zA-Z0-9][a-zA-Z0-9/_.-]*)$/;
const HTTP_URL_REGEX = /^https?:\/\/.+$/;

export function isValidAnnouncementRouteOrUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length > 300) return false;
  if (SAFE_ROUTE_OR_EMPTY_REGEX.test(trimmed)) return true;
  return trimmed.length >= 10 && HTTP_URL_REGEX.test(trimmed);
}

export function validateAnnouncementInput(input, { partial = false } = {}) {
  const payload = input && typeof input === 'object' ? input : {};
  const result = {};

  if (!partial || 'text' in payload) {
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    if (!text) {
      const err = new Error('Announcement text is required.');
      err.statusCode = 400;
      throw err;
    }
    if (text.length > 500) {
      const err = new Error('Announcement text must be 500 characters or fewer.');
      err.statusCode = 400;
      throw err;
    }
    result.text = text;
  }

  if (!partial || 'linkText' in payload) {
    const linkText = typeof payload.linkText === 'string' ? payload.linkText.trim() : '';
    if (linkText.length > 100) {
      const err = new Error('Action link label must be 100 characters or fewer.');
      err.statusCode = 400;
      throw err;
    }
    result.linkText = linkText;
  }

  if (!partial || 'linkHref' in payload) {
    const linkHref = typeof payload.linkHref === 'string' ? payload.linkHref.trim() : '';
    if (!isValidAnnouncementRouteOrUrl(linkHref)) {
      const err = new Error(
        'Target route must be empty, a campus route like /calendar, #register, or an https:// URL (max 300 chars).',
      );
      err.statusCode = 400;
      throw err;
    }
    result.linkHref = linkHref;
  }

  return result;
}

export function serializeAnnouncementDoc(id, data) {
  const toIso = (val) => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val?.toDate === 'function') return val.toDate().toISOString();
    if (typeof val?._seconds === 'number') return new Date(val._seconds * 1000).toISOString();
    return '';
  };

  return {
    id,
    text: typeof data?.text === 'string' ? data.text : '',
    linkText: typeof data?.linkText === 'string' ? data.linkText : '',
    linkHref: typeof data?.linkHref === 'string' ? data.linkHref : '',
    status: data?.status === 'Published' ? 'Published' : 'Unpublished',
    createdAt: toIso(data?.createdAt),
    updatedAt: toIso(data?.updatedAt),
    publishedAt: toIso(data?.publishedAt) || undefined,
    createdBy: typeof data?.createdBy === 'string' ? data.createdBy : undefined,
    updatedBy: typeof data?.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}

export function buildPublicBannerPatch(activeAnnouncement, { clearFields = false } = {}) {
  if (activeAnnouncement && activeAnnouncement.status === 'Published' && activeAnnouncement.text) {
    return {
      bannerEnabled: true,
      bannerText: activeAnnouncement.text,
      bannerLinkText: activeAnnouncement.linkText ?? '',
      bannerLinkHref: activeAnnouncement.linkHref ?? '',
    };
  }

  if (clearFields) {
    return {
      bannerEnabled: false,
      bannerText: '',
      bannerLinkText: '',
      bannerLinkHref: '',
    };
  }

  return {
    bannerEnabled: false,
  };
}
