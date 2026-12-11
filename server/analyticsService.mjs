import { createRateLimiter } from './cloudinaryService.mjs';

const AUTOMATED_UA_PATTERN =
  /(bot|crawler|spider|headlesschrome|lighthouse|pingdom|uptimerobot|vercel-cron|curl\/|wget\/|python-requests|go-http-client|healthcheck)/i;

const PRIVATE_OR_NON_PUBLIC_PREFIXES = [
  '/admin',
  '/super-admin',
  '/student/login',
  '/student/signup',
  '/student/onboarding',
  '/student/profile',
];

const PUBLIC_PATHS = new Set([
  '/',
  '/calendar',
  '/clubs',
  '/saved-events',
  '/download',
  '/event-details',
  '/submit-event',
  '/about',
  '/privacy-policy',
  '/terms-and-conditions',
  '/cookie-policy',
  '/contact-us',
  '/report-issue',
]);

export function isPublicTrafficPathServer(pathname) {
  if (typeof pathname !== 'string') return false;
  const clean = pathname.split('?')[0].trim();
  if (!clean) return false;
  if (PRIVATE_OR_NON_PUBLIC_PREFIXES.some((p) => clean.startsWith(p))) {
    return false;
  }
  if (PUBLIC_PATHS.has(clean)) return true;
  if (/^\/clubs\/[A-Za-z0-9_-]{1,128}$/.test(clean)) return true;
  if (/^\/events\/[A-Za-z0-9_-]{1,128}$/.test(clean)) return true;
  return false;
}

export function isAutomatedTrafficUserAgent(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return false;
  return AUTOMATED_UA_PATTERN.test(userAgent);
}

export function getIstDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Sliding-window IP rate limiters + idempotency key cache preventing artificial
 * count inflation, StrictMode duplicates, or bot bursts.
 */
export function createAnalyticsCollectorState() {
  const collectLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 });
  const trackLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20 });
  const seenIdempotencyKeys = new Map();

  const pruneKeys = (nowMs) => {
    if (seenIdempotencyKeys.size < 500) return;
    const cutoff = nowMs - 10 * 60_000;
    for (const [key, ts] of seenIdempotencyKeys.entries()) {
      if (ts < cutoff) seenIdempotencyKeys.delete(key);
    }
  };

  const claimKey = (key, nowMs = Date.now()) => {
    if (typeof key !== 'string' || !key.trim()) return false;
    const clean = key.trim().slice(0, 160);
    pruneKeys(nowMs);
    if (seenIdempotencyKeys.has(clean)) return false;
    seenIdempotencyKeys.set(clean, nowMs);
    return true;
  };

  const clearKeys = () => {
    seenIdempotencyKeys.clear();
  };

  return { collectLimiter, trackLimiter, claimKey, clearKeys };
}

export function sanitizePageViewBatch(rawBatch) {
  if (!Array.isArray(rawBatch)) return [];
  const accepted = [];
  for (const item of rawBatch.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const path = typeof item.path === 'string' ? item.path.trim().slice(0, 200) : '';
    const viewId = typeof item.viewId === 'string' ? item.viewId.trim().slice(0, 128) : '';
    if (!viewId || !isPublicTrafficPathServer(path)) continue;
    accepted.push({ path, viewId });
  }
  return accepted;
}

export function detectInflatedEventViews(views, clicks) {
  const safeViews = Number(views) || 0;
  const safeClicks = Number(clicks) || 0;
  if (safeViews >= 500 && safeClicks === 0) return true;
  if (safeViews >= 1000 && safeViews > Math.max(500, safeClicks * 100)) return true;
  return false;
}
