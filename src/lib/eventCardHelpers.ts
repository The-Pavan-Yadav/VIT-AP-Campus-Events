import { CampusEvent, OdStatus } from '../types';
import {
  EventRegistrationState,
  formatIstDisplayDate,
  getEventIstCalendarDays,
} from './eventLifecycle';

const UPPER_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

const TITLE_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export interface CardDateBadge {
  primary: string;
  secondary: string;
  isRangeCrossMonth: boolean;
}

/**
 * Formats an event's IST date (or multi-day range) for the floating card date badge:
 * - Single day: `19` / `FEB 2027`
 * - Multi-day same month: `19–21` / `FEB 2027`
 * - Multi-day cross-month (same year): `30 Jan` / `– 2 Feb 27`
 * - Multi-day cross-year: `30 Dec` / `– 2 Jan 27`
 */
export function getCardDateBadge(
  event: Pick<CampusEvent, 'isoDate' | 'startDateTime' | 'endDateTime'>,
): CardDateBadge | null {
  const days = getEventIstCalendarDays(event);
  if (days.length === 0) return null;

  const start = parseIsoParts(days[0]);
  const end = parseIsoParts(days[days.length - 1]);
  if (!start || !end) return null;

  const sDay = String(start.day);
  const eDay = String(end.day);

  if (days.length === 1 || days[0] === days[days.length - 1]) {
    return {
      primary: sDay,
      secondary: `${UPPER_MONTHS[start.month - 1]} ${start.year}`,
      isRangeCrossMonth: false,
    };
  }

  if (start.year === end.year && start.month === end.month) {
    return {
      primary: `${sDay}–${eDay}`,
      secondary: `${UPPER_MONTHS[start.month - 1]} ${start.year}`,
      isRangeCrossMonth: false,
    };
  }

  const endShortYear = String(end.year).slice(-2);
  return {
    primary: `${sDay} ${TITLE_MONTHS[start.month - 1]}`,
    secondary: `– ${eDay} ${TITLE_MONTHS[end.month - 1]} ${endShortYear}`,
    isRangeCrossMonth: true,
  };
}

/**
 * Returns `Starts 9:30 AM` when an actual IST start time exists, otherwise empty string.
 */
export function getCardStartTimeText(
  event: Pick<CampusEvent, 'startDateTime' | 'timeLabel'>,
): string {
  const rawLabel = (event.timeLabel ?? '').trim();
  const timeMatch = rawLabel.match(/(\d{1,2}:\d{2}\s*[AP]M|\d{1,2}\s*[AP]M)/i);
  if (timeMatch) {
    const cleaned = timeMatch[1].replace(/\s+/g, ' ').replace(/^0(\d)/, '$1').toUpperCase();
    return `Starts ${cleaned}`;
  }
  if (event.startDateTime?.includes('T')) {
    const formatted = formatIstDisplayDate(event.startDateTime).timeLabel;
    if (formatted) return `Starts ${formatted.replace(/^0(\d)/, '$1')}`;
  }
  return '';
}

export interface CardRegistrationMeta {
  label: string;
  deadlineText: string;
  dotClass: string;
  textClass: string;
}

export function getCardRegistrationMeta(
  regState: EventRegistrationState,
  rawDeadline?: string,
): CardRegistrationMeta {
  const cleanedDeadline = (rawDeadline ?? '')
    .split('·')[0]
    .replace(/\([^)]*\)/g, '')
    .trim();

  if (regState.status === 'completed') {
    return {
      label: 'Completed',
      deadlineText: '',
      dotClass: 'bg-light-outline dark:bg-dark-outline',
      textClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    };
  }

  if (regState.status === 'cancelled') {
    return {
      label: 'Cancelled',
      deadlineText: '',
      dotClass: 'bg-[#B83A3A] dark:bg-[#FCA5A5]',
      textClass: 'text-[#A12C2C] dark:text-[#FCA5A5]',
    };
  }

  if (regState.status === 'closed') {
    return {
      label: 'Registration closed',
      deadlineText: cleanedDeadline,
      dotClass: 'bg-[#B83A3A] dark:bg-[#FCA5A5]',
      textClass: 'text-[#A12C2C] dark:text-[#FCA5A5]',
    };
  }

  if (regState.status === 'closing-soon') {
    return {
      label: 'Closing soon',
      deadlineText: cleanedDeadline,
      dotClass: 'bg-[#B45309] dark:bg-[#FBBF24]',
      textClass: 'text-[#9A4B06] dark:text-[#FCD34D]',
    };
  }

  return {
    label: 'Registration open',
    deadlineText: cleanedDeadline,
    dotClass: 'bg-[#15803D] dark:bg-[#4ADE80]',
    textClass: 'text-[#15803D] dark:text-[#86EFAC]',
  };
}

export interface CardOdMeta {
  label: string;
  icon: string;
  colorClass: string;
}

export function getCardOdMeta(status: OdStatus): CardOdMeta {
  if (status === 'available') {
    return {
      label: 'OD Available',
      icon: 'verified_user',
      colorClass: 'text-[#166534] dark:text-[#4ADE80]',
    };
  }
  if (status === 'none') {
    return {
      label: 'No OD',
      icon: 'shield',
      colorClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    };
  }
  return {
    label: 'Not Confirmed',
    icon: 'schedule',
    colorClass: 'text-[#9A4B06] dark:text-[#FCD34D]',
  };
}
