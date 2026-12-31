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
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  maintenanceMode: 'off',
  maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  maintenanceHeading: DEFAULT_MAINTENANCE_HEADING,
  maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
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

  return {
    maintenanceMode: normalizeMaintenanceMode(r.maintenanceMode),
    maintenanceBannerMessage: bannerMessage,
    maintenanceHeading: heading,
    maintenanceDescription: description,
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
