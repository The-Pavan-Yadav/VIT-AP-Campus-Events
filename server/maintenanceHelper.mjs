export const MAINTENANCE_MODES = new Set(['off', 'banner', 'fullscreen']);

export const DEFAULT_MAINTENANCE_BANNER_MESSAGE =
  'Scheduled maintenance is in progress. Some features may be temporarily unavailable.';

export const DEFAULT_MAINTENANCE_HEADING = "We'll be back soon.";

export const DEFAULT_MAINTENANCE_DESCRIPTION =
  'VIT AP Campus Events is currently undergoing maintenance to improve your experience. Thank you for your patience.';

export const MAINTENANCE_LIMITS = {
  bannerMessage: 300,
  heading: 120,
  description: 500,
  expectedBackAt: 64,
};

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Normalizes legacy boolean or string `maintenanceMode` values into the single
 * authoritative operational state: 'off' | 'banner' | 'fullscreen'.
 * Legacy `true` maps safely to 'banner' (never accidentally locks public access).
 */
export function normalizeMaintenanceMode(raw) {
  if (raw === 'fullscreen') return 'fullscreen';
  if (raw === 'banner') return 'banner';
  if (raw === true) return 'banner';
  return 'off';
}

export function sanitizeMaintenanceText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

export function normalizeExpectedBackAt(raw) {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAINTENANCE_LIMITS.expectedBackAt) return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

export function extractMaintenanceConfig(data) {
  const src = data && typeof data === 'object' ? data : {};
  const bannerRaw = sanitizeMaintenanceText(
    src.maintenanceBannerMessage,
    MAINTENANCE_LIMITS.bannerMessage,
  );
  const headingRaw = sanitizeMaintenanceText(src.maintenanceHeading, MAINTENANCE_LIMITS.heading);
  const descRaw = sanitizeMaintenanceText(
    src.maintenanceDescription,
    MAINTENANCE_LIMITS.description,
  );
  const eta = normalizeExpectedBackAt(src.maintenanceExpectedBackAt);

  return {
    maintenanceMode: normalizeMaintenanceMode(src.maintenanceMode),
    maintenanceBannerMessage: bannerRaw || DEFAULT_MAINTENANCE_BANNER_MESSAGE,
    maintenanceHeading: headingRaw || DEFAULT_MAINTENANCE_HEADING,
    maintenanceDescription: descRaw || DEFAULT_MAINTENANCE_DESCRIPTION,
    maintenanceExpectedBackAt: eta || '',
  };
}

/**
 * Strips deprecated `odVerificationRequired` from any public config payload
 * and normalizes maintenance fields for consistent web consumption.
 */
export function sanitizePublicGlobalConfig(rawDoc) {
  if (!rawDoc || typeof rawDoc !== 'object') {
    return {
      ...extractMaintenanceConfig({}),
    };
  }
  const copy = { ...rawDoc };
  delete copy.odVerificationRequired;
  const maint = extractMaintenanceConfig(copy);
  return {
    ...copy,
    ...maint,
  };
}

const ALLOWED_SETTINGS_KEYS = new Set([
  'bannerEnabled',
  'bannerText',
  'bannerLinkText',
  'bannerLinkHref',
  'maintenanceMode',
  'maintenanceBannerMessage',
  'maintenanceHeading',
  'maintenanceDescription',
  'maintenanceExpectedBackAt',
  'studentSubmissionsOpen',
  'privacySummary',
  'termsSummary',
  'cookieSummary',
  'aboutSummary',
]);

export const PUBLIC_SETTINGS_KEYS = new Set([
  'bannerEnabled',
  'bannerText',
  'bannerLinkText',
  'bannerLinkHref',
  'maintenanceMode',
  'maintenanceBannerMessage',
  'maintenanceHeading',
  'maintenanceDescription',
  'maintenanceExpectedBackAt',
  'studentSubmissionsOpen',
  'privacySummary',
  'termsSummary',
  'cookieSummary',
  'aboutSummary',
]);

function isValidBannerHref(href) {
  if (typeof href !== 'string' || href.length > 300) return false;
  if (href === '' || href === '/' || href === '#register') return true;
  if (/^\/[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(href)) return true;
  return /^https?:\/\/.+$/i.test(href);
}

/**
 * Validates and diffs a Super Admin `PATCH /api/super-admin/settings` payload.
 * - Explicitly ignores deprecated `odVerificationRequired`.
 * - Enforces single authoritative `maintenanceMode` enum ('off' | 'banner' | 'fullscreen').
 * - Returns only changed fields so unchanged saves cause 0 Firestore writes & 0 audit logs.
 */
export function validatePlatformSettingsPatch(body, currentDoc = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid settings payload.' };
  }

  const sanitized = {};
  for (const [key, value] of Object.entries(body)) {
    // Deprecated governance flag: silently ignored and never enforced or re-saved.
    if (key === 'odVerificationRequired') continue;
    if (!ALLOWED_SETTINGS_KEYS.has(key)) continue;

    if (key === 'bannerEnabled' || key === 'studentSubmissionsOpen') {
      if (typeof value !== 'boolean') {
        return { ok: false, error: `${key} must be a boolean.` };
      }
      sanitized[key] = value;
      continue;
    }

    if (key === 'maintenanceMode') {
      if (typeof value === 'boolean') {
        sanitized.maintenanceMode = normalizeMaintenanceMode(value);
        continue;
      }
      if (typeof value !== 'string' || !MAINTENANCE_MODES.has(value)) {
        return {
          ok: false,
          error: 'maintenanceMode must be "off", "banner", or "fullscreen".',
        };
      }
      sanitized.maintenanceMode = value;
      continue;
    }

    if (key === 'maintenanceBannerMessage') {
      if (typeof value !== 'string') {
        return { ok: false, error: 'Maintenance banner message must be text.' };
      }
      const clean = sanitizeMaintenanceText(value, MAINTENANCE_LIMITS.bannerMessage);
      if (value.trim().length > MAINTENANCE_LIMITS.bannerMessage) {
        return {
          ok: false,
          error: `Maintenance banner message must be ${MAINTENANCE_LIMITS.bannerMessage} characters or fewer.`,
        };
      }
      sanitized.maintenanceBannerMessage = clean || DEFAULT_MAINTENANCE_BANNER_MESSAGE;
      continue;
    }

    if (key === 'maintenanceHeading') {
      if (typeof value !== 'string') {
        return { ok: false, error: 'Maintenance heading must be text.' };
      }
      const clean = sanitizeMaintenanceText(value, MAINTENANCE_LIMITS.heading);
      if (value.trim().length > MAINTENANCE_LIMITS.heading) {
        return {
          ok: false,
          error: `Maintenance heading must be ${MAINTENANCE_LIMITS.heading} characters or fewer.`,
        };
      }
      sanitized.maintenanceHeading = clean || DEFAULT_MAINTENANCE_HEADING;
      continue;
    }

    if (key === 'maintenanceDescription') {
      if (typeof value !== 'string') {
        return { ok: false, error: 'Maintenance description must be text.' };
      }
      const clean = sanitizeMaintenanceText(value, MAINTENANCE_LIMITS.description);
      if (value.trim().length > MAINTENANCE_LIMITS.description) {
        return {
          ok: false,
          error: `Maintenance description must be ${MAINTENANCE_LIMITS.description} characters or fewer.`,
        };
      }
      sanitized.maintenanceDescription = clean || DEFAULT_MAINTENANCE_DESCRIPTION;
      continue;
    }

    if (key === 'maintenanceExpectedBackAt') {
      const normalized = normalizeExpectedBackAt(value);
      if (normalized === null) {
        return {
          ok: false,
          error: 'Expected restoration time must be a valid date/time or blank.',
        };
      }
      sanitized.maintenanceExpectedBackAt = normalized;
      continue;
    }

    if (key === 'bannerText') {
      if (typeof value !== 'string') return { ok: false, error: 'bannerText must be text.' };
      sanitized.bannerText = sanitizeMaintenanceText(value, 500);
      continue;
    }

    if (key === 'bannerLinkText') {
      if (typeof value !== 'string') return { ok: false, error: 'bannerLinkText must be text.' };
      sanitized.bannerLinkText = sanitizeMaintenanceText(value, 100);
      continue;
    }

    if (key === 'bannerLinkHref') {
      const clean = typeof value === 'string' ? value.trim() : '';
      if (!isValidBannerHref(clean)) {
        return { ok: false, error: 'Invalid bannerLinkHref URL or route.' };
      }
      sanitized.bannerLinkHref = clean || '/';
      continue;
    }

    if (
      key === 'privacySummary' ||
      key === 'termsSummary' ||
      key === 'cookieSummary' ||
      key === 'aboutSummary'
    ) {
      if (typeof value !== 'string') return { ok: false, error: `${key} must be text.` };
      sanitized[key] = sanitizeMaintenanceText(value, 10000);
      continue;
    }
  }

  const changedPatch = {};
  const publicPatch = {};
  const current = currentDoc && typeof currentDoc === 'object' ? currentDoc : {};
  const currentMaint = extractMaintenanceConfig(current);

  for (const [key, nextVal] of Object.entries(sanitized)) {
    const prevVal =
      key in currentMaint ? currentMaint[key] : current[key];
    if (prevVal !== nextVal) {
      changedPatch[key] = nextVal;
      if (PUBLIC_SETTINGS_KEYS.has(key)) {
        publicPatch[key] = nextVal;
      }
    }
  }

  return {
    ok: true,
    changedPatch,
    publicPatch,
    changedKeys: Object.keys(changedPatch),
  };
}

export function describeSettingsAuditEvent(changedPatch, changedKeys) {
  if ('maintenanceMode' in changedPatch) {
    const mode = changedPatch.maintenanceMode;
    const otherKeys = changedKeys.filter((k) => k !== 'maintenanceMode');
    const prefix =
      mode === 'fullscreen'
        ? 'Enabled Full-Screen Maintenance Mode'
        : mode === 'banner'
          ? 'Enabled Maintenance Banner'
          : 'Disabled Maintenance Mode';
    return otherKeys.length > 0 ? `${prefix} (${otherKeys.join(', ')})` : prefix;
  }
  return `Updated platform settings (${changedKeys.join(', ')})`;
}
