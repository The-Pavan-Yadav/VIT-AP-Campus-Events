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

/**
 * Computes authoritative event lifecycle status in IST (Asia/Kolkata).
 */
export function calculateEventLifecycleStatus(
  params: {
    startDateTime?: string;
    endDateTime?: string;
    isoDate?: string;
    registrationDeadlineIso?: string;
    lifecycleStatus?: EventLifecycleStatus;
  },
  now: Date = new Date(),
): EventLifecycleStatus {
  if (params.lifecycleStatus === 'Cancelled') {
    return 'Cancelled';
  }

  const { nowMs, todayIso } = getNowIst(now);

  const effectiveStartStr =
    params.startDateTime || (params.isoDate ? `${params.isoDate}T00:00` : '');
  const effectiveEndStr =
    params.endDateTime || (params.isoDate ? `${params.isoDate}T23:59` : '');

  const startMs = parseIstDateTime(effectiveStartStr);
  const endMs = parseIstDateTime(effectiveEndStr);
  const deadlineMs = parseIstDateTime(params.registrationDeadlineIso);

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
