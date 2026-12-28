import type { CampusEvent } from '../types/index.ts';
import {
  buildEventIcsContent,
  getEventIstCalendarDays,
  isValidOrganizerValue,
  parseIstDateTime,
} from './eventLifecycle.ts';

export type CalendarPlatform = 'android' | 'ios' | 'desktop';

type CalendarEventInput = Pick<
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
> & { description?: string };

export function detectCalendarPlatform(
  userAgent?: string,
  platform?: string,
  maxTouchPoints?: number,
): CalendarPlatform {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const plat = platform ?? (typeof navigator !== 'undefined' ? navigator.platform : '');
  const touch = maxTouchPoints ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  if (/iPhone|iPad|iPod/i.test(ua) || (plat === 'MacIntel' && touch > 1)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

function buildEventDescription(event: CalendarEventInput, eventUrl: string): string {
  const descText = event.shortDescription?.trim() || event.description?.trim() || '';
  return [
    isValidOrganizerValue(event.organizer) ? `Organizer: ${event.organizer}` : '',
    descText,
    event.odStatus === 'available'
      ? 'OD Available'
      : event.odStatus === 'none'
        ? 'No OD'
        : 'OD Not Confirmed',
    eventUrl ? `Event details: ${eventUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function toUtcCompactStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function toSafeIcsFilename(title: string, fallbackId: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || fallbackId || 'event'}.ics`;
}

/**
 * Builds a prefilled HTTPS Google Calendar TEMPLATE URL with accurate IST timezone
 * and single-day / multi-day (timed or all-day) date ranges.
 */
export function buildGoogleCalendarUrl(event: CalendarEventInput, eventUrl = ''): string {
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', event.title);
  url.searchParams.set('ctz', 'Asia/Kolkata');

  const startStr = event.startDateTime?.trim() || event.isoDate?.trim() || '';
  const startMs = parseIstDateTime(startStr);
  const hasStartTime = Boolean(event.startDateTime && event.startDateTime.includes('T'));
  const rawEndMs = event.endDateTime?.trim() ? parseIstDateTime(event.endDateTime) : NaN;

  if (!Number.isNaN(startMs)) {
    if (hasStartTime) {
      const endMs = !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : startMs + 3_600_000;
      url.searchParams.set('dates', `${toUtcCompactStamp(startMs)}/${toUtcCompactStamp(endMs)}`);
    } else {
      const days = getEventIstCalendarDays(event);
      const startIso = days[0] || event.isoDate;
      const lastIso = days[days.length - 1] || startIso;
      const lastUtc = Date.parse(`${lastIso}T00:00:00Z`);
      if (startIso && !Number.isNaN(lastUtc)) {
        const startCompact = startIso.replace(/-/g, '');
        const exclusiveEndCompact = new Date(lastUtc + 86_400_000)
          .toISOString()
          .slice(0, 10)
          .replace(/-/g, '');
        url.searchParams.set('dates', `${startCompact}/${exclusiveEndCompact}`);
      }
    }
  }

  if (event.venue?.trim()) {
    url.searchParams.set('location', event.venue.trim());
  }

  const description = buildEventDescription(event, eventUrl.trim());
  if (description) {
    url.searchParams.set('details', description);
  }

  return url.toString();
}

/**
 * Builds a provider-neutral Android ACTION_INSERT calendar intent URI with
 * `S.browser_fallback_url` set to the prefilled HTTPS Google Calendar link so Chromium
 * opens the installed calendar app when available, or opens the prefilled webpage otherwise.
 * Never downloads an `.ics` file on Android.
 */
export function buildAndroidCalendarIntentUrl(
  event: CalendarEventInput,
  eventUrl = '',
): string | null {
  const startStr = event.startDateTime?.trim() || event.isoDate?.trim() || '';
  const startMs = parseIstDateTime(startStr);
  if (Number.isNaN(startMs)) return null;

  const hasStartTime = Boolean(event.startDateTime && event.startDateTime.includes('T'));
  const rawEndMs = event.endDateTime?.trim() ? parseIstDateTime(event.endDateTime) : NaN;

  let beginTime: number;
  let endTime: number;
  let allDay: boolean;

  if (hasStartTime) {
    beginTime = startMs;
    endTime = !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : startMs + 3_600_000;
    allDay = false;
  } else {
    const days = getEventIstCalendarDays(event);
    const startIso = days[0] || event.isoDate;
    const lastIso = days[days.length - 1] || startIso;
    const startUtc = Date.parse(`${startIso}T00:00:00Z`);
    const lastUtc = Date.parse(`${lastIso}T00:00:00Z`);
    if (Number.isNaN(startUtc) || Number.isNaN(lastUtc)) return null;
    beginTime = startUtc;
    endTime = lastUtc + 86_400_000;
    allDay = true;
  }

  const description = buildEventDescription(event, eventUrl.trim());
  const fallbackUrl = buildGoogleCalendarUrl(event, eventUrl);
  const parts = [
    'action=android.intent.action.INSERT',
    'type=vnd.android.cursor.item/event',
    `S.title=${encodeURIComponent(event.title)}`,
    `l.beginTime=${beginTime}`,
    `l.endTime=${endTime}`,
    `B.allDay=${allDay ? 'true' : 'false'}`,
  ];

  if (event.venue?.trim()) {
    parts.push(`S.eventLocation=${encodeURIComponent(event.venue.trim())}`);
  }
  if (description) {
    parts.push(`S.description=${encodeURIComponent(description)}`);
  }
  parts.push(`S.browser_fallback_url=${encodeURIComponent(fallbackUrl)}`);

  return `intent:#Intent;${parts.join(';')};end`;
}

export function downloadIcsFile(event: CalendarEventInput, eventUrl = ''): void {
  const ics = buildEventIcsContent(event, { eventUrl });
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = toSafeIcsFilename(event.title, event.id);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Opens the device's default calendar handler directly without OAuth or custom picker menus:
 * - Android: ACTION_INSERT intent with native `S.browser_fallback_url` to Google Calendar HTTPS
 *   (never downloads an `.ics` file automatically on Android).
 * - iOS: inline `data:text/calendar` URI triggering the native Calendar confirmation sheet.
 * - Desktop: RFC 5545 `.ics` file download for the OS default calendar app.
 */
export function addEventToDefaultCalendar(
  event: CalendarEventInput,
  eventUrl: string,
): 'android-intent' | 'android-web' | 'ios-native' | 'ics-download' {
  const platform = detectCalendarPlatform();

  if (platform === 'ios') {
    const ics = buildEventIcsContent(event, { eventUrl });
    const dataUrl = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
    window.location.href = dataUrl;
    return 'ios-native';
  }

  if (platform === 'android') {
    const intentUrl = buildAndroidCalendarIntentUrl(event, eventUrl);
    if (intentUrl) {
      const link = document.createElement('a');
      link.href = intentUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      return 'android-intent';
    }

    const webUrl = buildGoogleCalendarUrl(event, eventUrl);
    window.open(webUrl, '_blank', 'noopener,noreferrer');
    return 'android-web';
  }

  downloadIcsFile(event, eventUrl);
  return 'ics-download';
}
