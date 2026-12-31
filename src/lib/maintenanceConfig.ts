import type { MaintenanceMode } from '../types';

export const DEFAULT_MAINTENANCE_BANNER_MESSAGE =
  'Scheduled maintenance is in progress. Some features may be temporarily unavailable.';

export const DEFAULT_MAINTENANCE_STATUS_LABEL = 'SYSTEM MAINTENANCE';

export const DEFAULT_MAINTENANCE_HEADING = "We'll be back soon.";

export const DEFAULT_MAINTENANCE_DESCRIPTION =
  'VIT AP Campus Events is currently undergoing maintenance to improve your experience. Thank you for your patience.';

export const DEFAULT_MAINTENANCE_SUPPORTING_TEXT = 'Please check back shortly.';

export const MAINTENANCE_LIMITS = {
  bannerMessage: 300,
  heading: 120,
  description: 500,
} as const;

export interface MaintenanceConfig {
  maintenanceMode: MaintenanceMode;
  maintenanceBannerMessage: string;
  maintenanceHeading: string;
  maintenanceDescription: string;
  maintenanceExpectedBackAt: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  maintenanceMode: 'off',
  maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  maintenanceHeading: DEFAULT_MAINTENANCE_HEADING,
  maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
  maintenanceExpectedBackAt: '',
};

/**
 * Normalizes legacy boolean or string values into the single authoritative
 * operational state: 'off' | 'banner' | 'fullscreen'.
 * Legacy `true` maps safely to 'banner'.
 */
export function normalizeMaintenanceMode(raw: unknown): MaintenanceMode {
  if (raw === 'fullscreen') return 'fullscreen';
  if (raw === 'banner') return 'banner';
  if (raw === true) return 'banner';
  return 'off';
}

export function extractMaintenanceConfig(
  raw: Record<string, unknown> | Partial<MaintenanceConfig> | null | undefined,
): MaintenanceConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MAINTENANCE_CONFIG };
  }
  const r = raw as Record<string, unknown>;
  const bannerMessage =
    typeof r.maintenanceBannerMessage === 'string' && r.maintenanceBannerMessage.trim()
      ? r.maintenanceBannerMessage.trim().slice(0, MAINTENANCE_LIMITS.bannerMessage)
      : DEFAULT_MAINTENANCE_BANNER_MESSAGE;
  const heading =
    typeof r.maintenanceHeading === 'string' && r.maintenanceHeading.trim()
      ? r.maintenanceHeading.trim().slice(0, MAINTENANCE_LIMITS.heading)
      : DEFAULT_MAINTENANCE_HEADING;
  const description =
    typeof r.maintenanceDescription === 'string' && r.maintenanceDescription.trim()
      ? r.maintenanceDescription.trim().slice(0, MAINTENANCE_LIMITS.description)
      : DEFAULT_MAINTENANCE_DESCRIPTION;
  const rawEta = typeof r.maintenanceExpectedBackAt === 'string' ? r.maintenanceExpectedBackAt.trim() : '';
  const etaMs = rawEta ? Date.parse(rawEta) : NaN;
  const maintenanceExpectedBackAt = rawEta && !Number.isNaN(etaMs) ? new Date(etaMs).toISOString() : '';

  return {
    maintenanceMode: normalizeMaintenanceMode(r.maintenanceMode),
    maintenanceBannerMessage: bannerMessage,
    maintenanceHeading: heading,
    maintenanceDescription: description,
    maintenanceExpectedBackAt,
  };
}

/**
 * Routes that MUST always remain accessible even during Full-Screen Maintenance Mode
 * so administrators can sign in and essential auth callbacks continue working.
 */
export function isMaintenanceExemptPath(pathname: string): boolean {
  const path = (pathname || '/').split('?')[0].split('#')[0] || '/';
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path === '/super-admin' ||
    path.startsWith('/super-admin/') ||
    path === '/auth/action' ||
    path.startsWith('/auth/action/') ||
    path.startsWith('/__/auth')
  );
}

/**
 * Formats an ISO timestamp strictly in IST (Asia/Kolkata).
 * Returns null if missing, invalid, or already in the past (never auto-disables maintenance).
 */
export function formatExpectedBackIst(isoString: string | undefined, nowMs = Date.now()): string | null {
  if (!isoString || !isoString.trim()) return null;
  const targetMs = Date.parse(isoString);
  if (Number.isNaN(targetMs) || targetMs <= nowMs) return null;

  const targetDate = new Date(targetMs);
  const nowDate = new Date(nowMs);

  const dayKeyFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const sameDay = dayKeyFmt.format(targetDate) === dayKeyFmt.format(nowDate);

  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(targetDate)
    .toUpperCase();

  if (sameDay) {
    return `Expected to be back by ${timeStr} IST.`;
  }

  const dateStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
  }).format(targetDate);

  return `Expected to be back by ${dateStr}, ${timeStr} IST.`;
}

/** Converts an ISO timestamp into a `datetime-local` input value interpreted as IST (UTC+05:30). */
export function isoToIstDateTimeLocal(isoString: string | undefined): string {
  if (!isoString || !isoString.trim()) return '';
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return '';
  const istMs = ms + 330 * 60_000;
  const d = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}`;
}

/** Converts a `datetime-local` string entered in IST (`YYYY-MM-DDTHH:mm`) to an ISO UTC string. */
export function istDateTimeLocalToIso(localValue: string): string {
  const trimmed = localValue.trim();
  if (!trimmed) return '';
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return '';
  const [, y, mo, d, h, mi] = m;
  const iso = `${y}-${mo}-${d}T${h}:${mi}:00+05:30`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? '' : new Date(ms).toISOString();
}
