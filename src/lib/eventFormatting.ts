import type { CampusEvent } from '../types';

export interface FormattedEntryFee {
  display: string;
  isFree: boolean;
}

const UNSPECIFIED_MONETARY_VALUES = new Set([
  '',
  '-',
  '--',
  '---',
  'n/a',
  'na',
  'nil',
  'none',
  'null',
  'undefined',
  'tbd',
  'tba',
  'to be announced',
  'to be decided',
  'not announced',
  'not specified',
  'not applicable',
  'unknown',
]);

const FREE_PHRASES = new Set([
  'free',
  'free entry',
  'free registration',
  'free of cost',
  'free for all',
  'no fee',
  'no entry fee',
  'no registration fee',
  'complimentary',
]);

const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
});

function isUnspecifiedValue(raw?: string | number | null): boolean {
  if (raw === null || raw === undefined) return true;
  const normalized = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
  return UNSPECIFIED_MONETARY_VALUES.has(normalized);
}

function parseLeadingAmount(raw: string): {
  amount: number;
  suffix: string;
  hasCurrencyMarker: boolean;
} | null {
  const cleaned = raw
    .trim()
    .replace(/\u20B9/g, '₹')
    .replace(/\/-\s*$/, '')
    .trim();

  const match = cleaned.match(
    /^(?:(₹|rs\.?|inr)\s*)?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:(\/-))?(.*)$/i,
  );
  if (!match) return null;

  const hasCurrencyMarker = Boolean(match[1] || match[3]);
  const numStr = match[2].replace(/,/g, '');
  const amount = Number(numStr);
  if (!Number.isFinite(amount) || amount < 0) return null;

  return {
    amount,
    suffix: (match[4] || '').trim(),
    hasCurrencyMarker,
  };
}

function formatInrAmount(amount: number): string {
  return `₹${inrFormatter.format(amount)}`;
}

/**
 * Formats an event count with consistent singular/plural grammar:
 * 0 events, 1 event, 2 events, 10 events.
 */
export function formatEventCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${safe} ${safe === 1 ? 'event' : 'events'}`;
}

/**
 * Formats an event entry fee using Indian currency grouping.
 * - Unspecified / placeholder values return `null` (never assumed free).
 * - Confirmed zero or explicit free phrases return `{ display: 'Free', isFree: true }`.
 * - Paid values return `{ display: '₹100', isFree: false }`, preserving descriptive suffixes.
 */
export function formatEntryFee(raw?: string | number | null): FormattedEntryFee | null {
  if (isUnspecifiedValue(raw)) return null;

  const trimmed = String(raw).trim().replace(/\s+/g, ' ');
  const lower = trimmed.toLowerCase();

  if (FREE_PHRASES.has(lower)) {
    return { display: 'Free', isFree: true };
  }

  const parsed = parseLeadingAmount(trimmed);
  if (parsed) {
    if (parsed.amount === 0 && !parsed.suffix) {
      return { display: 'Free', isFree: true };
    }
    if (parsed.amount === 0 && /^\/?\s*(?:per\b|entry|person|head|team|student|registration)/i.test(parsed.suffix)) {
      return { display: 'Free', isFree: true };
    }
    if (parsed.amount > 0) {
      const formatted = formatInrAmount(parsed.amount);
      if (!parsed.suffix) {
        return { display: formatted, isFree: false };
      }
      const sep = /^[/(-]/.test(parsed.suffix) ? '' : ' ';
      return { display: `${formatted}${sep}${parsed.suffix}`, isFree: false };
    }
  }

  // Handle inline zero phrases such as "Free entry for VIT-AP students"
  if (/^free\b/i.test(trimmed)) {
    return { display: trimmed, isFree: true };
  }

  // Normalize inline "Rs 500" / "INR 500" / "₹500" tokens in mixed strings
  const normalized = trimmed.replace(
    /\b(?:rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)/gi,
    (_m, numStr: string) => {
      const n = Number(numStr.replace(/,/g, ''));
      return Number.isFinite(n) ? (n === 0 ? 'Free' : formatInrAmount(n)) : _m;
    },
  );
  return { display: normalized, isFree: false };
}

/**
 * Formats an event prize pool using Indian numbering (e.g. ₹10,000, ₹1,00,000).
 * Returns `null` when unspecified or zero so meaningless zero prize values are never shown.
 */
export function formatPrizePool(raw?: string | number | null): string | null {
  if (isUnspecifiedValue(raw)) return null;

  const trimmed = String(raw).trim().replace(/\s+/g, ' ');
  const lower = trimmed.toLowerCase();
  if (FREE_PHRASES.has(lower)) return null;

  const parsed = parseLeadingAmount(trimmed);
  if (parsed) {
    if (parsed.amount === 0) return null;
    const formatted = formatInrAmount(parsed.amount);
    if (!parsed.suffix) return formatted;
    const sep = /^[/(-]/.test(parsed.suffix) ? '' : ' ';
    return `${formatted}${sep}${parsed.suffix}`;
  }

  // Format currency amounts inside descriptive strings (e.g. "Cash prizes worth Rs. 100000 + goodies")
  const withFormattedInr = trimmed.replace(
    /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)/gi,
    (_m, numStr: string) => {
      const n = Number(numStr.replace(/,/g, ''));
      return Number.isFinite(n) && n > 0 ? formatInrAmount(n) : _m;
    },
  );

  // Reject pure-zero remnants
  if (/^₹?\s*0+(?:\.0+)?$/.test(withFormattedInr)) return null;
  return withFormattedInr;
}

function classifyLegacySegment(segment: string): 'fee' | 'prize' | 'unknown' {
  const lower = segment.toLowerCase();
  if (/\b(prize|pool|cash|worth|award|goodie|trophy|winning|rewards?)\b/.test(lower)) {
    return 'prize';
  }
  if (
    /\b(free|fee|entry|ticket|registration|reg\.?\s*fee|per\s+(?:person|head|team|student|member)|\/-|\bpaid\b)\b/.test(
      lower,
    )
  ) {
    return 'fee';
  }
  return 'unknown';
}

/**
 * Resolves separated Entry Fee and Prize Pool values from a CampusEvent.
 * Dedicated `registrationFee` and `prizePool` fields always take precedence;
 * legacy `prizeOrFee` segments are classified conservatively without guessing.
 */
export function getEventMonetaryDetails(
  event: Pick<CampusEvent, 'registrationFee' | 'prizePool' | 'prizeOrFee'>,
): {
  entryFee: FormattedEntryFee | null;
  prizePool: string | null;
} {
  let entryFee = formatEntryFee(event.registrationFee);
  let prizePool = formatPrizePool(event.prizePool);

  if ((!entryFee || !prizePool) && event.prizeOrFee?.trim()) {
    const segments = event.prizeOrFee
      .split(/[·|]/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const seg of segments) {
      const kind = classifyLegacySegment(seg);
      if (kind === 'fee' && !entryFee) {
        entryFee = formatEntryFee(seg);
      } else if (kind === 'prize' && !prizePool) {
        prizePool = formatPrizePool(seg);
      }
    }
  }

  return { entryFee, prizePool };
}
