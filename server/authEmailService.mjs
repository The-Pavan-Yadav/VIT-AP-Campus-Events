import crypto from 'node:crypto';
import process from 'node:process';
import { Resend } from 'resend';
import { isValidStudentEmail, AUTHORIZED_SUPER_ADMIN_UID } from './superAdminAuthGuard.mjs';
import {
  renderPasswordResetTemplate as defaultRenderPasswordReset,
  renderVerifyEmailTemplate as defaultRenderVerifyEmail,
} from './generated/emailTemplates.mjs';

export const DEFAULT_AUTH_EMAIL_SITE_URL = 'https://vitap-campus-events.vercel.app';
export const GENERIC_PASSWORD_RESET_MESSAGE =
  'If an account exists for that email address, a password reset link has been sent.';
export const AUTH_EMAIL_RATE_LIMIT_COLLECTION = 'auth_email_rate_limits';

export const AUTH_EMAIL_LIMITS = {
  cooldownMs: 60_000,
  hourWindowMs: 60 * 60_000,
  dayWindowMs: 24 * 60 * 60_000,
  verifyTargetPerHour: 3,
  verifyTargetPerDay: 6,
  verifyIpPerHour: 10,
  verifyIpPerDay: 30,
  resetTargetPerHour: 3,
  resetTargetPerDay: 6,
  resetIpPerHour: 8,
  resetIpPerDay: 24,
};

function normalizeEmail(raw) {
  return String(raw ?? '').trim().toLowerCase();
}

function normalizeSiteUrl(raw) {
  const candidate = String(raw || DEFAULT_AUTH_EMAIL_SITE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back to approved production origin
  }
  return DEFAULT_AUTH_EMAIL_SITE_URL;
}

export function getAuthEmailConfig(env = process.env) {
  const customDeliveryEnabled = env.CUSTOM_EMAIL_DELIVERY_ENABLED === 'true';
  const apiKey = String(env.RESEND_API_KEY ?? '').trim();
  const from = String(env.RESEND_FROM_EMAIL ?? '').trim();
  const replyTo = String(env.RESEND_REPLY_TO ?? '').trim();
  const siteUrl = normalizeSiteUrl(env.AUTH_EMAIL_SITE_URL);
  const testMode = env.RESEND_TEST_MODE === 'true';
  const testRecipient = normalizeEmail(env.RESEND_TEST_RECIPIENT);
  const rateLimitSalt =
    String(env.RATE_LIMIT_SALT ?? env.CRON_SECRET ?? '').trim() || 'vitap-auth-email-rl-v1';

  return {
    customDeliveryEnabled,
    apiKey,
    from,
    replyTo,
    siteUrl,
    logoUrl: `${siteUrl}/assets/brand-logo-v2.jpg`,
    testMode,
    testRecipient,
    rateLimitSalt,
    isConfigured: Boolean(apiKey && from),
  };
}

export function getPublicAuthEmailStatus(env = process.env) {
  const cfg = getAuthEmailConfig(env);
  return {
    customDeliveryEnabled: cfg.customDeliveryEnabled,
    configured: cfg.isConfigured,
    testMode: cfg.testMode,
  };
}

export function isTestModeRecipientAllowed(config, recipientEmail) {
  if (!config.testMode) return true;
  if (!config.testRecipient) return false;
  return normalizeEmail(recipientEmail) === config.testRecipient;
}

export function hashAuthEmailKey(salt, namespace, rawValue) {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${namespace}:${normalizeEmail(rawValue)}`)
    .digest('hex')
    .slice(0, 40);
}

export function buildAuthEmailIdempotencyKey(salt, action, actorKey, nowMs = Date.now()) {
  const bucket = Math.floor(nowMs / AUTH_EMAIL_LIMITS.cooldownMs);
  return crypto
    .createHash('sha256')
    .update(`${salt}:idem:${action}:${normalizeEmail(actorKey)}:${bucket}`)
    .digest('hex')
    .slice(0, 40);
}

function pruneTimestamps(list, cutoffMs) {
  if (!Array.isArray(list)) return [];
  return list.filter((ts) => typeof ts === 'number' && Number.isFinite(ts) && ts > cutoffMs);
}

function checkBucketLimits(existing, nowMs, { enforceCooldown, perHour, perDay }) {
  const dayCutoff = nowMs - AUTH_EMAIL_LIMITS.dayWindowMs;
  const hourCutoff = nowMs - AUTH_EMAIL_LIMITS.hourWindowMs;
  const recentDay = pruneTimestamps(existing?.attempts, dayCutoff);
  const recentHour = recentDay.filter((ts) => ts > hourCutoff);
  const lastSentAt =
    typeof existing?.lastSentAt === 'number' && Number.isFinite(existing.lastSentAt)
      ? existing.lastSentAt
      : 0;

  if (enforceCooldown && lastSentAt > 0) {
    const elapsedMs = nowMs - lastSentAt;
    if (elapsedMs < AUTH_EMAIL_LIMITS.cooldownMs) {
      return {
        allowed: false,
        reason: 'cooldown',
        retryAfterSec: Math.max(1, Math.ceil((AUTH_EMAIL_LIMITS.cooldownMs - elapsedMs) / 1000)),
        recentDay,
        lastSentAt,
      };
    }
  }

  if (recentHour.length >= perHour) {
    const oldest = Math.min(...recentHour);
    return {
      allowed: false,
      reason: 'hourly_limit',
      retryAfterSec: Math.max(1, Math.ceil((oldest + AUTH_EMAIL_LIMITS.hourWindowMs - nowMs) / 1000)),
      recentDay,
      lastSentAt,
    };
  }

  if (recentDay.length >= perDay) {
    const oldest = Math.min(...recentDay);
    return {
      allowed: false,
      reason: 'daily_limit',
      retryAfterSec: Math.max(1, Math.ceil((oldest + AUTH_EMAIL_LIMITS.dayWindowMs - nowMs) / 1000)),
      recentDay,
      lastSentAt,
    };
  }

  return {
    allowed: true,
    reason: null,
    retryAfterSec: 0,
    recentDay,
    lastSentAt,
  };
}

/**
 * Atomically checks and reserves persistent Firestore rate-limit buckets for auth emails.
 * Document IDs are SHA-256 hashes (no raw emails, UIDs, or IP addresses stored in doc IDs).
 */
export async function claimAuthEmailRateLimit(
  adminDb,
  { action, ip, targetKey = null, salt, nowMs = Date.now(), ipOnly = false },
) {
  const isVerify = action === 'verify_email';
  const col = adminDb.collection(AUTH_EMAIL_RATE_LIMIT_COLLECTION);
  const ipDocId = hashAuthEmailKey(salt, `${action}:ip`, ip || 'unknown');
  const targetDocId =
    !ipOnly && targetKey ? hashAuthEmailKey(salt, `${action}:target`, targetKey) : null;

  const ipRef = col.doc(ipDocId);
  const targetRef = targetDocId ? col.doc(targetDocId) : null;

  const ipLimits = {
    enforceCooldown: false,
    perHour: isVerify ? AUTH_EMAIL_LIMITS.verifyIpPerHour : AUTH_EMAIL_LIMITS.resetIpPerHour,
    perDay: isVerify ? AUTH_EMAIL_LIMITS.verifyIpPerDay : AUTH_EMAIL_LIMITS.resetIpPerDay,
  };
  const targetLimits = {
    enforceCooldown: true,
    perHour: isVerify
      ? AUTH_EMAIL_LIMITS.verifyTargetPerHour
      : AUTH_EMAIL_LIMITS.resetTargetPerHour,
    perDay: isVerify ? AUTH_EMAIL_LIMITS.verifyTargetPerDay : AUTH_EMAIL_LIMITS.resetTargetPerDay,
  };

  const evaluateAndWrite = async (tx) => {
    const ipSnap = tx ? await tx.get(ipRef) : await ipRef.get();
    const targetSnap = targetRef ? (tx ? await tx.get(targetRef) : await targetRef.get()) : null;

    const ipData = ipSnap?.exists ? ipSnap.data() || {} : {};
    const ipCheck = checkBucketLimits(ipData, nowMs, ipLimits);
    if (!ipCheck.allowed) {
      return {
        allowed: false,
        scope: 'ip',
        reason: ipCheck.reason,
        retryAfterSec: ipCheck.retryAfterSec,
        targetRef,
      };
    }

    let targetCheck = null;
    if (targetRef) {
      const targetData = targetSnap?.exists ? targetSnap.data() || {} : {};
      targetCheck = checkBucketLimits(targetData, nowMs, targetLimits);
      if (!targetCheck.allowed) {
        return {
          allowed: false,
          scope: 'target',
          reason: targetCheck.reason,
          retryAfterSec: targetCheck.retryAfterSec,
          targetRef,
        };
      }
    }

    const updatedIp = {
      scope: 'ip',
      action,
      attempts: [...ipCheck.recentDay, nowMs],
      lastSentAt: nowMs,
      updatedAt: new Date(nowMs).toISOString(),
    };

    if (tx) {
      tx.set(ipRef, updatedIp);
    } else {
      await ipRef.set(updatedIp);
    }

    if (targetRef && targetCheck) {
      const updatedTarget = {
        scope: 'target',
        action,
        attempts: [...targetCheck.recentDay, nowMs],
        lastSentAt: nowMs,
        updatedAt: new Date(nowMs).toISOString(),
      };
      if (tx) {
        tx.set(targetRef, updatedTarget);
      } else {
        await targetRef.set(updatedTarget);
      }
    }

    return {
      allowed: true,
      scope: null,
      reason: null,
      retryAfterSec: 0,
      targetRef,
    };
  };

  if (typeof adminDb.runTransaction === 'function') {
    return adminDb.runTransaction((tx) => evaluateAndWrite(tx));
  }
  return evaluateAndWrite(null);
}

/**
 * Releases only the 60s target cooldown if provider dispatch fails transiently,
 * while preserving rolling hourly/daily attempt counters against abuse.
 */
async function releaseCooldownAfterProviderError(targetRef) {
  if (!targetRef) return;
  try {
    if (typeof targetRef.update === 'function') {
      await targetRef.update({ lastSentAt: 0 });
    } else if (typeof targetRef.set === 'function') {
      await targetRef.set({ lastSentAt: 0 }, { merge: true });
    }
  } catch {
    // Non-blocking cleanup
  }
}

async function sendEmailViaResend({
  config,
  to,
  subject,
  html,
  text,
  idempotencyKey,
  resendClient,
}) {
  const client = resendClient ?? new Resend(config.apiKey);
  const payload = {
    from: config.from,
    to: [to],
    subject,
    html,
    text,
    ...(config.replyTo ? { replyTo: config.replyTo } : {}),
  };

  const result = await client.emails.send(payload, { idempotencyKey });
  if (result?.error) {
    const msg =
      typeof result.error?.message === 'string'
        ? result.error.message
        : 'Email provider rejected the message.';
    const err = new Error(msg);
    err.statusCode = 502;
    throw err;
  }
  return result?.data ?? { id: null };
}

function isPrivilegedDecodedToken(decodedToken) {
  return Boolean(
    decodedToken?.uid === AUTHORIZED_SUPER_ADMIN_UID ||
      decodedToken?.role === 'super_admin' ||
      decodedToken?.super_admin === true ||
      decodedToken?.role === 'admin' ||
      decodedToken?.admin === true,
  );
}

function logAuthEmailOutcome(action, status, reason) {
  try {
    // Strictly non-PII diagnostic line: never log emails, UIDs, links, oobCodes, or secrets.
    console.info(
      '[auth-email]',
      JSON.stringify({
        action,
        status,
        ...(reason ? { reason } : {}),
      }),
    );
  } catch {
    // Non-blocking
  }
}

/**
 * Sends a custom branded Email Address Verification message via Resend using a
 * Firebase Admin generated action link. Email is derived strictly from Firebase Auth.
 */
export async function handleSendVerificationEmail({
  adminAuth,
  adminDb,
  decodedToken,
  ip,
  resendClient = null,
  renderVerify = defaultRenderVerifyEmail,
  env = process.env,
  nowMs = Date.now(),
}) {
  if (!decodedToken || typeof decodedToken.uid !== 'string' || !decodedToken.uid) {
    return {
      statusCode: 401,
      payload: { error: 'Authentication required.' },
    };
  }

  if (isPrivilegedDecodedToken(decodedToken)) {
    return {
      statusCode: 403,
      payload: { error: 'Administrator accounts do not use student verification emails.' },
    };
  }

  const userRecord = await adminAuth.getUser(decodedToken.uid);
  const email = normalizeEmail(userRecord?.email);
  if (!isValidStudentEmail(email)) {
    return {
      statusCode: 400,
      payload: { error: 'No valid email address is associated with this account.' },
    };
  }

  if (userRecord.emailVerified === true) {
    logAuthEmailOutcome('verify_email', 'skipped', 'already_verified');
    return {
      statusCode: 200,
      payload: { ok: true, alreadyVerified: true, sent: false },
    };
  }

  const config = getAuthEmailConfig(env);
  if (!config.customDeliveryEnabled || !config.isConfigured) {
    logAuthEmailOutcome('verify_email', 'fallback', 'disabled_or_unconfigured');
    return {
      statusCode: 200,
      payload: { ok: false, fallbackToFirebase: true, reason: 'disabled' },
    };
  }

  if (!isTestModeRecipientAllowed(config, email)) {
    logAuthEmailOutcome('verify_email', 'fallback', 'test_mode_restricted');
    return {
      statusCode: 200,
      payload: { ok: false, fallbackToFirebase: true, reason: 'test_mode_restricted' },
    };
  }

  const limitRes = await claimAuthEmailRateLimit(adminDb, {
    action: 'verify_email',
    ip,
    targetKey: userRecord.uid,
    salt: config.rateLimitSalt,
    nowMs,
  });

  if (!limitRes.allowed) {
    logAuthEmailOutcome('verify_email', 'rate_limited', limitRes.reason);
    return {
      statusCode: 429,
      payload: {
        error:
          limitRes.reason === 'cooldown'
            ? `Please wait ${limitRes.retryAfterSec}s before requesting another verification email.`
            : 'Too many verification email requests. Please try again later.',
        retryAfterSec: limitRes.retryAfterSec,
      },
      extraHeaders: { 'Retry-After': String(limitRes.retryAfterSec) },
    };
  }

  try {
    const actionLink = await adminAuth.generateEmailVerificationLink(email, {
      url: `${config.siteUrl}/student/verify-email?verified=1`,
      handleCodeInApp: false,
    });

    const rendered = await renderVerify({
      recipientName: userRecord.displayName || undefined,
      email,
      verificationUrl: actionLink,
      siteUrl: config.siteUrl,
      logoUrl: config.logoUrl,
    });

    const idempotencyKey = buildAuthEmailIdempotencyKey(
      config.rateLimitSalt,
      'verify_email',
      userRecord.uid,
      nowMs,
    );

    await sendEmailViaResend({
      config,
      to: email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey,
      resendClient,
    });

    logAuthEmailOutcome('verify_email', 'sent');
    return {
      statusCode: 200,
      payload: {
        ok: true,
        sent: true,
        cooldownSeconds: Math.round(AUTH_EMAIL_LIMITS.cooldownMs / 1000),
        message: 'Verification email sent.',
      },
    };
  } catch (err) {
    await releaseCooldownAfterProviderError(limitRes.targetRef);
    logAuthEmailOutcome('verify_email', 'error', 'provider_failure');
    throw err;
  }
}

/**
 * Sends a custom branded Password Reset email via Resend using a Firebase Admin
 * generated action link. Always responds generically to prevent user enumeration.
 */
export async function handleSendPasswordResetEmail({
  adminAuth,
  adminDb,
  email: rawEmail,
  ip,
  resendClient = null,
  renderReset = defaultRenderPasswordReset,
  env = process.env,
  nowMs = Date.now(),
}) {
  const email = normalizeEmail(rawEmail);
  if (!isValidStudentEmail(email)) {
    return {
      statusCode: 400,
      payload: { error: 'Enter a valid email address.' },
    };
  }

  const config = getAuthEmailConfig(env);
  if (!config.customDeliveryEnabled || !config.isConfigured) {
    logAuthEmailOutcome('password_reset', 'fallback', 'disabled_or_unconfigured');
    return {
      statusCode: 200,
      payload: { ok: false, fallbackToFirebase: true, reason: 'disabled' },
    };
  }

  // Test-mode gate: avoid looking up or leaking account status for non-owner emails.
  if (!isTestModeRecipientAllowed(config, email)) {
    const ipLimit = await claimAuthEmailRateLimit(adminDb, {
      action: 'password_reset',
      ip,
      salt: config.rateLimitSalt,
      nowMs,
      ipOnly: true,
    });
    if (!ipLimit.allowed) {
      logAuthEmailOutcome('password_reset', 'rate_limited', ipLimit.reason);
      return {
        statusCode: 429,
        payload: {
          error: 'Too many password reset requests. Please try again later.',
          retryAfterSec: ipLimit.retryAfterSec,
        },
        extraHeaders: { 'Retry-After': String(ipLimit.retryAfterSec) },
      };
    }
    logAuthEmailOutcome('password_reset', 'suppressed', 'test_mode_restricted');
    return {
      statusCode: 200,
      payload: { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE },
    };
  }

  const limitRes = await claimAuthEmailRateLimit(adminDb, {
    action: 'password_reset',
    ip,
    targetKey: email,
    salt: config.rateLimitSalt,
    nowMs,
  });

  if (!limitRes.allowed) {
    if (limitRes.scope === 'ip') {
      logAuthEmailOutcome('password_reset', 'rate_limited', limitRes.reason);
      return {
        statusCode: 429,
        payload: {
          error: 'Too many password reset requests. Please try again later.',
          retryAfterSec: limitRes.retryAfterSec,
        },
        extraHeaders: { 'Retry-After': String(limitRes.retryAfterSec) },
      };
    }
    // Target cooldown/quota returns generic 200 so attackers cannot enumerate existing accounts.
    logAuthEmailOutcome('password_reset', 'suppressed', limitRes.reason);
    return {
      statusCode: 200,
      payload: { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE },
    };
  }

  let userRecord = null;
  try {
    userRecord = await adminAuth.getUserByEmail(email);
  } catch (err) {
    const code = typeof err?.code === 'string' ? err.code : '';
    if (code === 'auth/user-not-found' || code === 'auth/invalid-email') {
      logAuthEmailOutcome('password_reset', 'suppressed', 'account_unavailable');
      return {
        statusCode: 200,
        payload: { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE },
      };
    }
    await releaseCooldownAfterProviderError(limitRes.targetRef);
    logAuthEmailOutcome('password_reset', 'error', 'lookup_failure');
    throw err;
  }

  if (!userRecord || userRecord.disabled === true || !userRecord.email) {
    logAuthEmailOutcome('password_reset', 'suppressed', 'account_unavailable');
    return {
      statusCode: 200,
      payload: { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE },
    };
  }

  try {
    const actionLink = await adminAuth.generatePasswordResetLink(userRecord.email, {
      url: `${config.siteUrl}/student/login`,
      handleCodeInApp: false,
    });

    const rendered = await renderReset({
      recipientName: userRecord.displayName || undefined,
      email: userRecord.email,
      resetUrl: actionLink,
      siteUrl: config.siteUrl,
      logoUrl: config.logoUrl,
    });

    const idempotencyKey = buildAuthEmailIdempotencyKey(
      config.rateLimitSalt,
      'password_reset',
      userRecord.email,
      nowMs,
    );

    await sendEmailViaResend({
      config,
      to: userRecord.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey,
      resendClient,
    });

    logAuthEmailOutcome('password_reset', 'sent');
    return {
      statusCode: 200,
      payload: { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE },
    };
  } catch (err) {
    await releaseCooldownAfterProviderError(limitRes.targetRef);
    logAuthEmailOutcome('password_reset', 'error', 'provider_failure');
    throw err;
  }
}

const previewTestRateState = {
  lastSentByTemplate: new Map(),
  sentTimestamps: [],
};

export function resetPreviewEmailTestRateLimit() {
  previewTestRateState.lastSentByTemplate.clear();
  previewTestRateState.sentTimestamps = [];
}

function constantTimeEquals(a, b) {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function redactEmail(email) {
  const normalized = normalizeEmail(email);
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Preview-only test endpoint for sending the two branded React Email templates
 * using clearly mock action links — requires zero Firebase Admin credentials.
 *
 * Security invariants:
 * - Strictly blocked (404) on Production (`VERCEL_ENV === 'production'`).
 * - Allowed only on Vercel Preview (`VERCEL_ENV === 'preview'`) or local dev.
 * - Requires Bearer token matching `PREVIEW_EMAIL_TEST_SECRET` (or `CRON_SECRET`).
 * - Requires `RESEND_TEST_MODE === 'true'` and a valid `RESEND_TEST_RECIPIENT`.
 * - Ignores any caller-supplied recipient address; sends strictly to `RESEND_TEST_RECIPIENT`.
 */
export async function handlePreviewEmailTest({
  authorizationHeader,
  template = 'both',
  dryRun = false,
  recipientName = 'Preview Test User',
  resendClient = null,
  renderVerify = defaultRenderVerifyEmail,
  renderReset = defaultRenderPasswordReset,
  env = process.env,
  nowMs = Date.now(),
}) {
  const vercelEnv = String(env.VERCEL_ENV ?? '').trim().toLowerCase();
  const isLocalDev = !env.VERCEL && String(env.NODE_ENV ?? '').trim().toLowerCase() !== 'production';
  if (vercelEnv === 'production' || (vercelEnv !== 'preview' && !isLocalDev)) {
    return {
      statusCode: 404,
      payload: { error: 'Not found.' },
    };
  }

  const expectedSecret = String(env.PREVIEW_EMAIL_TEST_SECRET ?? env.CRON_SECRET ?? '').trim();
  if (!expectedSecret) {
    return {
      statusCode: 503,
      payload: {
        error:
          'Preview email test endpoint is disabled until PREVIEW_EMAIL_TEST_SECRET is configured.',
      },
    };
  }

  const match =
    typeof authorizationHeader === 'string'
      ? authorizationHeader.match(/^Bearer\s+(.+)$/i)
      : null;
  const providedSecret = match ? match[1].trim() : '';
  if (!providedSecret || !constantTimeEquals(providedSecret, expectedSecret)) {
    return {
      statusCode: 401,
      payload: { error: 'Unauthorized: Valid Preview test bearer token required.' },
    };
  }

  const config = getAuthEmailConfig(env);
  if (!config.customDeliveryEnabled || !config.isConfigured) {
    return {
      statusCode: 503,
      payload: {
        error:
          'Resend delivery is not enabled/configured in this environment (check CUSTOM_EMAIL_DELIVERY_ENABLED, RESEND_API_KEY, RESEND_FROM_EMAIL).',
      },
    };
  }

  if (!config.testMode || !isValidStudentEmail(config.testRecipient)) {
    return {
      statusCode: 403,
      payload: {
        error:
          'Preview email test requires RESEND_TEST_MODE=true and a valid RESEND_TEST_RECIPIENT.',
      },
    };
  }

  const requested = String(template || 'both').trim().toLowerCase();
  const targets =
    requested === 'verify-email'
      ? ['verify-email']
      : requested === 'password-reset'
        ? ['password-reset']
        : requested === 'both'
          ? ['verify-email', 'password-reset']
          : null;

  if (!targets) {
    return {
      statusCode: 400,
      payload: {
        error: 'Invalid template. Use "verify-email", "password-reset", or "both".',
      },
    };
  }

  // In-memory Preview cooldown & hourly cap (prevents accidental duplicate loops)
  if (!dryRun) {
    const hourCutoff = nowMs - AUTH_EMAIL_LIMITS.hourWindowMs;
    previewTestRateState.sentTimestamps = previewTestRateState.sentTimestamps.filter(
      (ts) => ts > hourCutoff,
    );
    if (previewTestRateState.sentTimestamps.length + targets.length > 6) {
      return {
        statusCode: 429,
        payload: { error: 'Preview test hourly send cap reached (6 emails/hr).' },
        extraHeaders: { 'Retry-After': '3600' },
      };
    }
    for (const t of targets) {
      const lastMs = previewTestRateState.lastSentByTemplate.get(t) ?? 0;
      if (lastMs > 0 && nowMs - lastMs < AUTH_EMAIL_LIMITS.cooldownMs) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((AUTH_EMAIL_LIMITS.cooldownMs - (nowMs - lastMs)) / 1000),
        );
        return {
          statusCode: 429,
          payload: {
            error: `Preview test cooldown active for ${t}. Wait ${retryAfterSec}s before retrying.`,
            retryAfterSec,
          },
          extraHeaders: { 'Retry-After': String(retryAfterSec) },
        };
      }
    }
  }

  const safeName = String(recipientName || 'Preview Test User').trim().slice(0, 80) || 'Preview Test User';
  const results = [];

  for (const t of targets) {
    const mockUrl =
      t === 'verify-email'
        ? `${config.siteUrl}/auth/action?mode=verifyEmail&oobCode=PREVIEW_TEST_NOT_A_REAL_CODE`
        : `${config.siteUrl}/auth/action?mode=resetPassword&oobCode=PREVIEW_TEST_NOT_A_REAL_CODE`;

    const rendered =
      t === 'verify-email'
        ? await renderVerify({
            recipientName: safeName,
            email: config.testRecipient,
            verificationUrl: mockUrl,
            siteUrl: config.siteUrl,
            logoUrl: config.logoUrl,
          })
        : await renderReset({
            recipientName: safeName,
            email: config.testRecipient,
            resetUrl: mockUrl,
            siteUrl: config.siteUrl,
            logoUrl: config.logoUrl,
          });

    const subject = `[PREVIEW TEST] ${rendered.subject}`;

    if (dryRun) {
      results.push({
        template: t,
        subject,
        dryRun: true,
        htmlBytes: rendered.html.length,
        textChars: rendered.text.length,
      });
      continue;
    }

    const idempotencyKey = buildAuthEmailIdempotencyKey(
      config.rateLimitSalt,
      `preview_${t}`,
      config.testRecipient,
      nowMs,
    );

    const data = await sendEmailViaResend({
      config,
      to: config.testRecipient,
      subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey,
      resendClient,
    });

    previewTestRateState.lastSentByTemplate.set(t, nowMs);
    previewTestRateState.sentTimestamps.push(nowMs);
    results.push({
      template: t,
      subject,
      id: data?.id ?? null,
    });
  }

  logAuthEmailOutcome('preview_test', dryRun ? 'dry_run' : 'sent', requested);
  return {
    statusCode: 200,
    payload: {
      ok: true,
      previewOnly: true,
      dryRun: Boolean(dryRun),
      recipient: redactEmail(config.testRecipient),
      mockLinksUsed: true,
      results,
    },
  };
}
