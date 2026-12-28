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

function toSafeIcsFilename(title: string, fallbackId: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || fallbackId || 'event'}.ics`;
}

/**
 * Builds a provider-neutral Android ACTION_INSERT calendar intent URI so the OS opens
 * the user's preferred/default calendar app with prefilled event details for confirmation.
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
 * Opens the device's default calendar handler directly without OAuth, provider branding,
 * or custom picker menus, falling back to an RFC 5545 `.ics` file when direct launch is unsupported.
 */
export function addEventToDefaultCalendar(
  event: CalendarEventInput,
  eventUrl: string,
  onFallback?: () => void,
): 'android-intent' | 'ios-native' | 'ics-download' {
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
      let handedOff = false;
      const markHandedOff = () => {
        handedOff = true;
      };
      const cleanup = () => {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', markHandedOff);
        window.removeEventListener('blur', markHandedOff);
      };
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') markHandedOff();
      };

      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', markHandedOff, { once: true });
      window.addEventListener('blur', markHandedOff, { once: true });

      const link = document.createElement('a');
      link.href = intentUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        cleanup();
        if (!handedOff && document.visibilityState === 'visible') {
          downloadIcsFile(event, eventUrl);
          onFallback?.();
        }
      }, 950);

      return 'android-intent';
    }
  }

  downloadIcsFile(event, eventUrl);
  return 'ics-download';
}
