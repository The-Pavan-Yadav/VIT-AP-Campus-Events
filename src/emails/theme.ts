export const EMAIL_BRAND = {
  name: 'VIT-AP Campus Events',
  shortName: 'VIT-AP',
  subtitle: 'Campus Events',
  location: 'Amaravati, Andhra Pradesh',
  /**
   * Verified live deployment URL (HTTP 200 for /assets/brand-logo-v2.jpg).
   * Override via the `siteUrl` / `logoUrl` template props if a custom domain is attached later.
   */
  siteUrl: 'https://vitap-campus-events.vercel.app',
  logoUrl: 'https://vitap-campus-events.vercel.app/assets/brand-logo-v2.jpg',
  supportUrl: 'https://vitap-campus-events.vercel.app/contact-us',
  privacyUrl: 'https://vitap-campus-events.vercel.app/privacy-policy',
  termsUrl: 'https://vitap-campus-events.vercel.app/terms-and-conditions',
  year: 2026,
} as const;

/**
 * Design tokens matched directly to tailwind.config.js so transactional emails
 * feel indistinguishable from the VIT-AP Campus Events web application.
 */
export const EMAIL_COLORS = {
  // Primary brand burgundy
  burgundy: '#7C1D2E',
  burgundyHover: '#651624',
  burgundyTint: '#FDF2F4',
  burgundyBorder: '#F1D4DA',

  // Surfaces & warm paper neutrals
  canvas: '#FAF9F6',
  surface: '#FFFFFF',
  surfaceSubtle: '#F6F4EF',
  surfaceCode: '#F3F1EC',
  logoBg: '#F8F7F4',

  // Hairline borders
  border: '#E5E2DA',
  borderLight: '#ECE9E2',

  // Ink hierarchy
  ink: '#18181B',
  body: '#3F3F46',
  muted: '#52525B',
  subtle: '#71717A',
  white: '#FFFFFF',
} as const;

export const EMAIL_FONTS = {
  sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
} as const;

export function normalizeBaseUrl(rawUrl?: string): string {
  const candidate = (rawUrl || EMAIL_BRAND.siteUrl).trim();
  return candidate.replace(/\/+$/, '');
}
