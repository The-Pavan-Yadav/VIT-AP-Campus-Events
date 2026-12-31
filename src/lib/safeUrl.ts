/**
 * Centralized URL and contact-link validation helpers.
 *
 * - External URLs strictly permit `http:` and `https:` schemes only.
 * - Rejects `javascript:`, `data:`, `vbscript:`, `file:`, control characters,
 *   protocol-relative `//` URLs, and malformed strings.
 * - Internal routes permit single-leading-slash relative paths without backslashes.
 * - Contact links (`mailto:` / `tel:`) are validated through dedicated helpers.
 */

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

export function toSafeExternalUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function toSafeInternalOrExternalLink(
  raw?: string | null,
): { kind: 'internal' | 'external'; href: string } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return null;

  // Allow safe internal SPA routes (must start with single '/', never '//' or contain '\')
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;
    return { kind: 'internal', href: trimmed };
  }

  // Allow safe anchor hash links within the current page
  if (/^#[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return { kind: 'internal', href: trimmed };
  }

  const ext = toSafeExternalUrl(trimmed);
  if (ext) {
    return { kind: 'external', href: ext };
  }
  return null;
}

export function toSafeMailtoHref(email?: string | null): string | null {
  if (typeof email !== 'string') return null;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254 || CONTROL_CHARS_RE.test(trimmed)) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return `mailto:${trimmed}`;
}

export function toSafeTelHref(phone?: string | null): string | null {
  if (typeof phone !== 'string') return null;
  const trimmed = phone.trim();
  if (!trimmed || trimmed.length > 40 || CONTROL_CHARS_RE.test(trimmed)) return null;
  const cleaned = trimmed.replace(/[\s()-]/g, '');
  if (!/^\+?\d{6,15}$/.test(cleaned)) return null;
  return `tel:${cleaned}`;
}
