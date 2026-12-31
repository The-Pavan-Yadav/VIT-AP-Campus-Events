import type { CampusEvent, EventLifecycleStatus } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Returns current wall-clock components in IST (Asia/Kolkata, UTC+05:30).
 */
export function getNowIst(now: Date = new Date()): {
  nowMs: number;
  todayIso: string;
  nowIstLocal: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const hh = map.hour === '24' ? '00' : map.hour;
  const todayIso = `${map.year}-${map.month}-${map.day}`;
  const nowIstLocal = `${todayIso}T${hh}:${map.minute}`;
  return {
    nowMs: now.getTime(),
    todayIso,
    nowIstLocal,
  };
}

/**
 * Parses a date (`YYYY-MM-DD`) or datetime (`YYYY-MM-DDTHH:mm`) strictly as IST (+05:30)
 * unless an explicit timezone offset (`Z` or `+HH:MM` / `-HH:MM`) is already present.
 */
export function parseIstDateTime(value: string | undefined): number {
  if (!value || typeof value !== 'string') return NaN;
  const trimmed = value.trim();
  if (!trimmed) return NaN;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}T00:00:00+05:30`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    return Date.parse(`${withSeconds}+05:30`);
  }
  return Date.parse(trimmed);
}

export function formatIstDisplayDate(dtLocal: string): {
  dateLabel: string;
  timeLabel: string;
  isoDate: string;
} {
  if (!dtLocal) {
    return { dateLabel: '', timeLabel: '', isoDate: '' };
  }
  const [datePart, timePart = ''] = dtLocal.split('T');
  const [yStr, mStr, dStr] = datePart.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  const dateLabel = `${(dStr ?? '01').padStart(2, '0')} ${MONTHS[mIdx]} ${yStr}`;

  let timeLabel = '';
  if (timePart) {
    const [hhStr, mmStr = '00'] = timePart.split(':');
    const hh = Number(hhStr);
    const ampm = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    timeLabel = `${String(h12).padStart(2, '0')}:${mmStr.padStart(2, '0')} ${ampm}`;
  }

  return { dateLabel, timeLabel, isoDate: datePart };
}

export function formatIstDateTimeDisplay(dtLocal: string): string {
  if (!dtLocal) return '';
  const { dateLabel, timeLabel } = formatIstDisplayDate(dtLocal);
  if (!dateLabel && !timeLabel) return '';
  return [dateLabel, timeLabel].filter(Boolean).join(' · ');
}

export function formatIstShortBannerDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(now);
}

const MONTH_INDEX_BY_NAME: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

/**
 * Parses a registration deadline strictly in IST (Asia/Kolkata, UTC+05:30).
 * - Date-only values (`YYYY-MM-DD` or `DD Mon YYYY`) remain open until end of day (`23:59:59.999+05:30`).
 * - Explicit times (`YYYY-MM-DDTHH:mm` or `DD Mon YYYY · HH:mm AM/PM`) are respected exactly.
 * - Explicit timezone offsets (`Z` / `+HH:MM` / `-HH:MM`) are preserved.
 * - Missing or unparseable deadlines return `NaN`.
 */
export function parseIstDeadlineMs(
  registrationDeadlineIso?: string,
  registrationDeadlineText?: string,
): number {
  const isoTrimmed = (registrationDeadlineIso ?? '').trim();
  if (isoTrimmed) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoTrimmed)) {
      return Date.parse(`${isoTrimmed}T23:59:59.999+05:30`);
    }
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(isoTrimmed)) {
      const withSeconds = isoTrimmed.length === 16 ? `${isoTrimmed}:00` : isoTrimmed;
      return Date.parse(`${withSeconds}+05:30`);
    }
    const parsedIso = Date.parse(isoTrimmed);
    if (!Number.isNaN(parsedIso)) return parsedIso;
  }

  const textTrimmed = (registrationDeadlineText ?? '').trim();
  if (!textTrimmed) return NaN;

  // Match formats like "27 Dec 2026" or "27 Dec 2026 · 05:30 PM" or "27 Dec 2026, 17:30 IST"
  const match = textTrimmed.match(
    /\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:\s*[·,|–-]\s*(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?/i,
  );
  if (!match) return NaN;

  const day = match[1].padStart(2, '0');
  const month = MONTH_INDEX_BY_NAME[match[2].toLowerCase()];
  const year = match[3];
  if (!month) return NaN;

  if (!match[4]) {
    return Date.parse(`${year}-${month}-${day}T23:59:59.999+05:30`);
  }

  let hour = Number(match[4]);
  const minute = Number(match[5]);
  const ampm = match[6]?.toUpperCase();
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) return NaN;

  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  if (hour < 0 || hour > 23) return NaN;

  return Date.parse(
    `${year}-${month}-${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`,
  );
}

export type RegistrationStateStatus =
  | 'open'
  | 'closing-soon'
  | 'closed'
  | 'completed'
  | 'cancelled';

export interface EventRegistrationState {
  status: RegistrationStateStatus;
  badgeLabel: string;
  buttonLabel: string;
  shortLabel: string;
  isClosed: boolean;
  isUnavailable: boolean;
  deadlineMs: number | null;
  hasExternalUrl: boolean;
  canRegister: boolean;
}

/**
 * Authoritative live IST registration state used identically across cards,
 * Event Details, and registration filters.
 * Respects manual `Registration Closed` / `Cancelled` controls and checks deadlines
 * even when an event is currently `Happening Today`.
 */
export function getEventRegistrationState(
  event: Partial<
    Pick<
      CampusEvent,
      | 'startDateTime'
      | 'endDateTime'
      | 'isoDate'
      | 'registrationDeadlineIso'
      | 'registrationDeadline'
      | 'lifecycleStatus'
      | 'registrationUrl'
    >
  >,
  now: Date = new Date(),
): EventRegistrationState {
  const hasExternalUrl = /^https?:\/\//i.test((event.registrationUrl ?? '').trim());
  const nowMs = now.getTime();
  const deadlineMs = parseIstDeadlineMs(event.registrationDeadlineIso, event.registrationDeadline);
  const resolvedDeadline = Number.isNaN(deadlineMs) ? null : deadlineMs;

  if (event.lifecycleStatus === 'Cancelled') {
    return {
      status: 'cancelled',
      badgeLabel: 'Cancelled',
      buttonLabel: 'Event Cancelled',
      shortLabel: 'Cancelled',
      isClosed: true,
      isUnavailable: true,
      deadlineMs: resolvedDeadline,
      hasExternalUrl,
      canRegister: false,
    };
  }

  const startMs = parseIstDateTime(
    event.startDateTime || (event.isoDate ? `${event.isoDate}T00:00` : ''),
  );
  const effectiveEndStr =
    event.endDateTime || (event.isoDate ? `${event.isoDate}T23:59:59` : '');
  const rawEndMs = parseIstDateTime(effectiveEndStr);
  // Guard against inverted admin typo dates (e.g. endDateTime year before startDateTime).
  const endMs =
    !Number.isNaN(rawEndMs) && !Number.isNaN(startMs) && rawEndMs < startMs
      ? event.isoDate
        ? parseIstDateTime(`${event.isoDate}T23:59:59`)
        : NaN
      : rawEndMs;
  if (
    event.lifecycleStatus === 'Completed' ||
    (!Number.isNaN(endMs) && endMs < nowMs)
  ) {
    return {
      status: 'completed',
      badgeLabel: 'Completed',
      buttonLabel: 'Event Completed',
      shortLabel: 'Completed',
      isClosed: true,
      isUnavailable: true,
      deadlineMs: resolvedDeadline,
      hasExternalUrl,
      canRegister: false,
    };
  }

  // Respect explicit manual registration closed status OR elapsed IST deadline (even on event day)
  if (
    event.lifecycleStatus === 'Registration Closed' ||
    (resolvedDeadline !== null && resolvedDeadline < nowMs)
  ) {
    return {
      status: 'closed',
      badgeLabel: 'Registration Closed',
      buttonLabel: 'Registration Closed',
      shortLabel: 'Closed',
      isClosed: true,
      isUnavailable: true,
      deadlineMs: resolvedDeadline,
      hasExternalUrl,
      canRegister: false,
    };
  }

  if (resolvedDeadline !== null && resolvedDeadline - nowMs <= 48 * 3600 * 1000) {
    return {
      status: 'closing-soon',
      badgeLabel: 'Closing Soon',
      buttonLabel: 'Register Now',
      shortLabel: 'Closing Soon',
      isClosed: false,
      isUnavailable: false,
      deadlineMs: resolvedDeadline,
      hasExternalUrl,
      canRegister: hasExternalUrl,
    };
  }

  return {
    status: 'open',
    badgeLabel: 'Registration Open',
    buttonLabel: 'Register Now',
    shortLabel: 'Open',
    isClosed: false,
    isUnavailable: false,
    deadlineMs: resolvedDeadline,
    hasExternalUrl,
    canRegister: hasExternalUrl,
  };
}

/**
 * Computes authoritative event lifecycle status in IST (Asia/Kolkata).
 */
export function calculateEventLifecycleStatus(
  params: {
    startDateTime?: string;
    endDateTime?: string;
    isoDate?: string;
    registrationDeadlineIso?: string;
    registrationDeadline?: string;
    lifecycleStatus?: EventLifecycleStatus;
  },
  now: Date = new Date(),
): EventLifecycleStatus {
  if (params.lifecycleStatus === 'Cancelled') {
    return 'Cancelled';
  }
  if (params.lifecycleStatus === 'Completed') {
    return 'Completed';
  }

  const { nowMs, todayIso } = getNowIst(now);

  const effectiveStartStr =
    params.startDateTime || (params.isoDate ? `${params.isoDate}T00:00` : '');
  const effectiveEndStr =
    params.endDateTime || (params.isoDate ? `${params.isoDate}T23:59:59` : '');

  const startMs = parseIstDateTime(effectiveStartStr);
  const rawEndMs = parseIstDateTime(effectiveEndStr);
  // Guard against inverted admin typo dates (e.g. endDateTime year before startDateTime).
  const endMs =
    !Number.isNaN(rawEndMs) && !Number.isNaN(startMs) && rawEndMs < startMs
      ? params.isoDate
        ? parseIstDateTime(`${params.isoDate}T23:59:59`)
        : NaN
      : rawEndMs;
  const deadlineMs = parseIstDeadlineMs(
    params.registrationDeadlineIso,
    params.registrationDeadline,
  );

  if (!Number.isNaN(endMs) && endMs < nowMs) {
    return 'Completed';
  }

  const startDay = effectiveStartStr ? effectiveStartStr.split('T')[0] : params.isoDate;
  if (
    startDay === todayIso ||
    (!Number.isNaN(startMs) && startMs <= nowMs && (Number.isNaN(endMs) || endMs >= nowMs))
  ) {
    return 'Happening Today';
  }

  if (params.lifecycleStatus === 'Registration Closed') {
    return 'Registration Closed';
  }

  if (!Number.isNaN(deadlineMs)) {
    if (deadlineMs < nowMs) {
      return 'Registration Closed';
    }
    if (deadlineMs - nowMs <= 48 * 3600 * 1000) {
      return 'Closing Soon';
    }
  }

  return 'Upcoming';
}

export function isScheduledPublishDue(
  publishState: string,
  scheduledPublishTime?: string,
  now: Date = new Date(),
): boolean {
  if (publishState !== 'Scheduled' || !scheduledPublishTime) return false;
  const scheduledMs = parseIstDateTime(scheduledPublishTime);
  if (Number.isNaN(scheduledMs)) return false;
  return scheduledMs <= now.getTime();
}

export function withComputedIstLifecycle(event: CampusEvent, now: Date = new Date()): CampusEvent {
  const lifecycleStatus = calculateEventLifecycleStatus(event, now);
  if (lifecycleStatus === event.lifecycleStatus) return event;
  return { ...event, lifecycleStatus };
}

/**
 * Returns every IST (Asia/Kolkata) calendar day (`YYYY-MM-DD`) spanned by an event.
 * Multi-day events include each day from start through end inclusive; events ending at
 * exact midnight (`00:00`) after start are attributed to the preceding calendar day.
 */
export function getEventIstCalendarDays(
  event: Pick<CampusEvent, 'isoDate' | 'startDateTime' | 'endDateTime'>,
): string[] {
  const startRaw = event.startDateTime?.trim();
  const parsedStartMs = startRaw ? parseIstDateTime(startRaw) : NaN;
  const startIso = !Number.isNaN(parsedStartMs)
    ? getNowIst(new Date(parsedStartMs)).todayIso
    : /^\d{4}-\d{2}-\d{2}$/.test(event.isoDate ?? '')
      ? event.isoDate
      : '';

  if (!startIso) return [];

  const endRaw = event.endDateTime?.trim();
  const parsedEndMs = endRaw ? parseIstDateTime(endRaw) : NaN;
  let endIso = startIso;
  if (!Number.isNaN(parsedEndMs)) {
    const startBoundaryMs = !Number.isNaN(parsedStartMs)
      ? parsedStartMs
      : parseIstDateTime(startIso);
    const hasExplicitTime = Boolean(endRaw && endRaw.includes('T'));
    const effectiveEndMs =
      hasExplicitTime && !Number.isNaN(startBoundaryMs) && parsedEndMs > startBoundaryMs
        ? parsedEndMs - 1
        : parsedEndMs;
    const candidateEndIso = getNowIst(new Date(effectiveEndMs)).todayIso;
    if (candidateEndIso >= startIso) {
      endIso = candidateEndIso;
    }
  }

  const startUtcMs = Date.parse(`${startIso}T00:00:00Z`);
  const endUtcMs = Date.parse(`${endIso}T00:00:00Z`);
  if (Number.isNaN(startUtcMs) || Number.isNaN(endUtcMs) || endUtcMs < startUtcMs) {
    return [startIso];
  }

  const totalDays = Math.min(62, Math.floor((endUtcMs - startUtcMs) / 86_400_000) + 1);
  const days: string[] = [];
  for (let i = 0; i < totalDays; i += 1) {
    const d = new Date(startUtcMs + i * 86_400_000);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function splitIsoParts(iso: string): { year: number; month: number; day: number; monthLabel: string } | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day, monthLabel: MONTHS[month - 1] };
}

/**
 * Formats an event date or multi-day IST date range consistently without inventing times:
 * - Single day: `19 Feb 2027` (compact: `19 Feb`)
 * - Same month & year: `19–21 Feb 2027` (compact: `19–21 Feb`)
 * - Different months, same year: `30 Jan – 2 Feb 2027` (compact: `30 Jan – 2 Feb`)
 * - Different years: `30 Dec 2026 – 2 Jan 2027` (compact: `30 Dec 26 – 2 Jan 27`)
 */
export function formatEventDateRange(
  event: Pick<CampusEvent, 'isoDate' | 'startDateTime' | 'endDateTime' | 'dateLabel'>,
  options?: { compact?: boolean },
): {
  label: string;
  isMultiDay: boolean;
  dayCount: number;
  startIso: string;
  endIso: string;
} {
  const days = getEventIstCalendarDays(event);
  if (days.length === 0) {
    return {
      label: event.dateLabel || '',
      isMultiDay: false,
      dayCount: event.dateLabel ? 1 : 0,
      startIso: '',
      endIso: '',
    };
  }

  const startIso = days[0];
  const endIso = days[days.length - 1];
  const startParts = splitIsoParts(startIso);
  const endParts = splitIsoParts(endIso);

  if (!startParts || !endParts) {
    return {
      label: event.dateLabel || startIso,
      isMultiDay: false,
      dayCount: 1,
      startIso,
      endIso: startIso,
    };
  }

  const compact = Boolean(options?.compact);
  const sDay = String(startParts.day).padStart(2, '0');
  const eDay = String(endParts.day).padStart(2, '0');

  if (days.length === 1 || startIso === endIso) {
    return {
      label: compact
        ? `${sDay} ${startParts.monthLabel}`
        : `${sDay} ${startParts.monthLabel} ${startParts.year}`,
      isMultiDay: false,
      dayCount: 1,
      startIso,
      endIso: startIso,
    };
  }

  if (startParts.year === endParts.year && startParts.month === endParts.month) {
    return {
      label: compact
        ? `${sDay}–${eDay} ${startParts.monthLabel}`
        : `${sDay}–${eDay} ${startParts.monthLabel} ${startParts.year}`,
      isMultiDay: true,
      dayCount: days.length,
      startIso,
      endIso,
    };
  }

  if (startParts.year === endParts.year) {
    return {
      label: compact
        ? `${sDay} ${startParts.monthLabel} – ${eDay} ${endParts.monthLabel}`
        : `${sDay} ${startParts.monthLabel} – ${eDay} ${endParts.monthLabel} ${startParts.year}`,
      isMultiDay: true,
      dayCount: days.length,
      startIso,
      endIso,
    };
  }

  const sy = compact ? String(startParts.year).slice(-2) : String(startParts.year);
  const ey = compact ? String(endParts.year).slice(-2) : String(endParts.year);
  return {
    label: `${sDay} ${startParts.monthLabel} ${sy} – ${eDay} ${endParts.monthLabel} ${ey}`,
    isMultiDay: true,
    dayCount: days.length,
    startIso,
    endIso,
  };
}

/**
 * Formats an event's date range together with actual start (and optional end) time.
 * For multi-day events, explicitly labels start time as `Starts HH:MM AM` (never implying
 * daily start times when only the overall start time is known).
 */
export function formatEventDateTimeText(
  event: Pick<CampusEvent, 'isoDate' | 'startDateTime' | 'endDateTime' | 'dateLabel' | 'timeLabel'>,
  options?: { includeEndTime?: boolean },
): string {
  const range = formatEventDateRange(event);
  const startTimeLabel =
    event.timeLabel?.trim() ||
    (event.startDateTime?.includes('T')
      ? formatIstDisplayDate(event.startDateTime).timeLabel
      : '');

  if (!range.isMultiDay) {
    return [range.label, startTimeLabel].filter(Boolean).join(' · ');
  }

  if (options?.includeEndTime && event.endDateTime?.includes('T')) {
    const startMs = parseIstDateTime(event.startDateTime);
    const endMs = parseIstDateTime(event.endDateTime);
    const validEnd = Number.isNaN(startMs) || Number.isNaN(endMs) || endMs >= startMs;
    const endTimeLabel = validEnd ? formatIstDisplayDate(event.endDateTime).timeLabel : '';
    if (startTimeLabel && endTimeLabel) {
      return `${range.label} · Starts ${startTimeLabel}, ends ${endTimeLabel}`;
    }
  }

  return startTimeLabel ? `${range.label} · Starts ${startTimeLabel}` : range.label;
}

function toIcsUtcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Generates an RFC 5545 `.ics` calendar invite preserving single-day and multi-day IST dates.
 */
export function buildEventIcsContent(
  event: Pick<
    CampusEvent,
    | 'id'
    | 'title'
    | 'venue'
    | 'organizer'
    | 'odStatus'
    | 'isoDate'
    | 'startDateTime'
    | 'endDateTime'
    | 'shortDescription'
  > & { description?: string },
  options?: { eventUrl?: string },
): string {
  const startStr = event.startDateTime?.trim() || event.isoDate?.trim() || '';
  const startMs = parseIstDateTime(startStr);
  const rawEndMs = event.endDateTime?.trim() ? parseIstDateTime(event.endDateTime) : NaN;
  const hasStartTime = Boolean(event.startDateTime && event.startDateTime.includes('T'));
  const eventUrl = options?.eventUrl?.trim() || '';

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VIT-AP Campus Events//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-TIMEZONE:Asia/Kolkata',
    'BEGIN:VEVENT',
    `UID:${event.id}@vitap-campus-events`,
    `DTSTAMP:${toIcsUtcStamp(Date.now())}`,
  ];

  if (!Number.isNaN(startMs)) {
    const validEndMs =
      !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : NaN;

    if (hasStartTime) {
      lines.push(`DTSTART:${toIcsUtcStamp(startMs)}`);
      const endMs = !Number.isNaN(validEndMs) ? validEndMs : startMs + 3_600_000;
      lines.push(`DTEND:${toIcsUtcStamp(endMs)}`);
    } else {
      // All-day event: ICS DTEND is exclusive (next calendar day)
      const days = getEventIstCalendarDays(event);
      const startDay = (days[0] || event.isoDate).replace(/-/g, '');
      const lastIso = days[days.length - 1] || event.isoDate;
      const exclusiveEnd = new Date(Date.parse(`${lastIso}T00:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
      lines.push(`DTSTART;VALUE=DATE:${startDay}`);
      lines.push(`DTEND;VALUE=DATE:${exclusiveEnd}`);
    }
  }

  lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
  if (event.venue) lines.push(`LOCATION:${escapeIcsText(event.venue)}`);
  if (eventUrl) lines.push(`URL:${eventUrl}`);
  const descText = event.shortDescription?.trim() || event.description?.trim() || '';
  const descParts = [
    isValidOrganizerValue(event.organizer) ? `Organizer: ${event.organizer}` : '',
    descText,
    event.odStatus === 'available'
      ? 'OD Available'
      : event.odStatus === 'none'
        ? 'No OD'
        : 'OD Not Confirmed',
    eventUrl ? `Event details: ${eventUrl}` : '',
  ].filter(Boolean);
  if (descParts.length > 0) {
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

const INVALID_ORGANIZER_VALUES = new Set([
  'none',
  'none.',
  'n/a',
  'na',
  'nil',
  'null',
  'undefined',
  '-',
  '--',
  '---',
  'tbd',
  'to be decided',
  'unknown',
  'not specified',
  'not applicable',
  'faculty coordinator',
]);

/**
 * Returns true only when an organizer or contact value is a meaningful string
 * (excluding blank values and placeholders such as "none" or "Faculty Coordinator").
 */
export function isValidOrganizerValue(value?: string): boolean {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return false;
  return !INVALID_ORGANIZER_VALUES.has(normalized);
}

/**
 * Validates that an ISO calendar date string (`YYYY-MM-DD`) represents a real calendar date.
 */
export function isValidIsoCalendarDate(value: string): boolean {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Returns the `YYYY-MM-DD` calendar date in IST for any valid date/datetime string.
 */
function toIstDateKey(value: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidIsoCalendarDate(trimmed) ? trimmed : null;
  }
  const ms = parseIstDateTime(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

/**
 * Validates chronological consistency of event start & end date/time strictly in IST (Asia/Kolkata).
 * - Overnight and multi-day events are allowed when end >= start.
 * - Returns an actionable error string when invalid, or `null` when valid.
 */
export function validateEventDateRange(
  startValue?: string,
  endValue?: string,
): string | null {
  const startTrimmed = (startValue ?? '').trim();
  const endTrimmed = (endValue ?? '').trim();

  if (!startTrimmed && !endTrimmed) return null;

  if (startTrimmed) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(startTrimmed) && !isValidIsoCalendarDate(startTrimmed)) {
      return 'Enter a valid start date (YYYY-MM-DD).';
    }
    if (Number.isNaN(parseIstDateTime(startTrimmed))) {
      return 'Enter a valid start date and time.';
    }
  }

  if (endTrimmed) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(endTrimmed) && !isValidIsoCalendarDate(endTrimmed)) {
      return 'Enter a valid end date (YYYY-MM-DD).';
    }
    if (Number.isNaN(parseIstDateTime(endTrimmed))) {
      return 'Enter a valid end date and time.';
    }
  }

  if (!startTrimmed || !endTrimmed) return null;

  const startDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(startTrimmed);
  const endDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(endTrimmed);

  if (startDateOnly || endDateOnly) {
    const startKey = toIstDateKey(startTrimmed);
    const endKey = toIstDateKey(endTrimmed);
    if (!startKey || !endKey) {
      return 'Enter valid start and end dates.';
    }
    if (endKey < startKey) {
      return 'End date cannot be earlier than the start date (IST).';
    }
    return null;
  }

  const startMs = parseIstDateTime(startTrimmed);
  const endMs = parseIstDateTime(endTrimmed);
  if (endMs < startMs) {
    return 'End date and time cannot be earlier than the start date and time (IST).';
  }
  return null;
}
