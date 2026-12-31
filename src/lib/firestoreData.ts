import { Timestamp } from 'firebase/firestore';
import type {
  AdminCategoryConfig,
  CampusClub,
  CampusEvent,
  ClubRecruitmentStatus,
  ContactMessage,
  EventCategory,
  EventSubmission,
  PlatformSettings,
  ReportedIssue,
} from '../types';
import { isValidOrganizerValue, withComputedIstLifecycle } from './eventLifecycle.ts';
import {
  DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  DEFAULT_MAINTENANCE_DESCRIPTION,
  DEFAULT_MAINTENANCE_HEADING,
  normalizeMaintenanceMode,
} from './maintenanceConfig.ts';
export { isValidOrganizerValue };

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  bannerEnabled: false,
  bannerText: '',
  bannerLinkText: '',
  bannerLinkHref: '/',
  maintenanceMode: 'off',
  maintenanceBannerMessage: DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  maintenanceHeading: DEFAULT_MAINTENANCE_HEADING,
  maintenanceDescription: DEFAULT_MAINTENANCE_DESCRIPTION,
  maintenanceExpectedBackAt: '',
  studentSubmissionsOpen: true,
  privacySummary:
    'VIT AP Campus Events collects only your verified account email, registration number, academic branch, year of study, event interests, and bookmarked event preferences.',
  termsSummary:
    'VIT AP Campus Events is an independent campus discovery platform. Event dates, registration portals, and On Duty (OD) approvals remain governed by respective student clubs and VIT-AP University authorities.',
  cookieSummary:
    'VIT AP Campus Events uses essential browser storage and Firebase Authentication persistence strictly for session continuity and theme preference without third-party advertising trackers.',
  aboutSummary:
    'An official-grade campus discovery hub built for VIT-AP University students to track hackathons, workshops, cultural fests, and verified On Duty (OD) opportunities.',
};

/**
 * Safely merges raw Firestore/API platform settings into current state while
 * stripping deprecated `odVerificationRequired` and normalizing legacy boolean
 * `maintenanceMode` into 'off' | 'banner' | 'fullscreen'.
 */
export function mergePlatformSettings(
  base: PlatformSettings,
  raw: Record<string, unknown> | Partial<PlatformSettings> | null | undefined,
): PlatformSettings {
  if (!raw || typeof raw !== 'object') return base;
  const copy = { ...(raw as Record<string, unknown>) };
  delete copy.odVerificationRequired;
  const next: PlatformSettings = {
    ...base,
    ...(copy as Partial<PlatformSettings>),
  };
  if ('maintenanceMode' in copy) {
    next.maintenanceMode = normalizeMaintenanceMode(copy.maintenanceMode);
  }
  if (typeof copy.maintenanceBannerMessage === 'string' && !copy.maintenanceBannerMessage.trim()) {
    next.maintenanceBannerMessage = DEFAULT_MAINTENANCE_BANNER_MESSAGE;
  }
  if (typeof copy.maintenanceHeading === 'string' && !copy.maintenanceHeading.trim()) {
    next.maintenanceHeading = DEFAULT_MAINTENANCE_HEADING;
  }
  if (typeof copy.maintenanceDescription === 'string' && !copy.maintenanceDescription.trim()) {
    next.maintenanceDescription = DEFAULT_MAINTENANCE_DESCRIPTION;
  }
  if (typeof copy.maintenanceExpectedBackAt !== 'string' && 'maintenanceExpectedBackAt' in copy) {
    next.maintenanceExpectedBackAt = '';
  }
  return next;
}

export const FALLBACK_PUBLIC_FILTER_CATEGORIES: EventCategory[] = [
  'Hackathons',
  'Workshops',
  'Cultural',
  'Sports',
  'Clubs',
  'Seminars',
];

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function formatFirestoreTimestamp(raw: unknown): string {
  if (raw instanceof Timestamp) {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    })
      .format(raw.toDate())
      .replace(',', ' ·');
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      })
        .format(new Date(parsed))
        .replace(',', ' ·');
    }
    return raw;
  }
  return '—';
}

export function normalizeOdStatus(raw: unknown): CampusEvent['odStatus'] {
  if (raw === 'available') return 'available';
  if (raw === 'none') return 'none';
  // Safely treat historical 'pending' and any unconfirmed/unknown value as 'not-confirmed'
  return 'not-confirmed';
}

export function mapDocToCampusEvent(id: string, data: Record<string, unknown>): CampusEvent {
  const raw: CampusEvent = {
    id,
    title: String(data.title ?? ''),
    organizer: typeof data.organizer === 'string' ? data.organizer : '',
    organizerInitials:
      typeof data.organizerInitials === 'string' ? data.organizerInitials : '',
    category:
      typeof data.category === 'string' ? (data.category as EventCategory | '') : '',
    tags: Array.isArray(data.tags) ? data.tags.map(String) : undefined,
    shortDescription:
      typeof data.shortDescription === 'string' ? data.shortDescription : undefined,
    dateLabel: typeof data.dateLabel === 'string' ? data.dateLabel : '',
    isoDate: typeof data.isoDate === 'string' ? data.isoDate : '',
    timeLabel: typeof data.timeLabel === 'string' ? data.timeLabel : '',
    startDateTime: typeof data.startDateTime === 'string' ? data.startDateTime : undefined,
    endDateTime: typeof data.endDateTime === 'string' ? data.endDateTime : undefined,
    mode:
      data.mode === 'Online' || data.mode === 'Hybrid' || data.mode === 'Offline (On Campus)'
        ? data.mode
        : undefined,
    venue: typeof data.venue === 'string' ? data.venue : '',
    registrationDeadline:
      typeof data.registrationDeadline === 'string' ? data.registrationDeadline : '',
    registrationDeadlineIso:
      typeof data.registrationDeadlineIso === 'string'
        ? data.registrationDeadlineIso
        : undefined,
    registrationFee:
      typeof data.registrationFee === 'string' ? data.registrationFee : undefined,
    prizePool: typeof data.prizePool === 'string' ? data.prizePool : undefined,
    capacity: typeof data.capacity === 'number' ? data.capacity : undefined,
    eligibility: typeof data.eligibility === 'string' ? data.eligibility : undefined,
    minTeamSize: typeof data.minTeamSize === 'number' ? data.minTeamSize : undefined,
    maxTeamSize: typeof data.maxTeamSize === 'number' ? data.maxTeamSize : undefined,
    prizeOrFee: typeof data.prizeOrFee === 'string' ? data.prizeOrFee : '',
    odStatus: normalizeOdStatus(data.odStatus),
    organizerContactName:
      typeof data.organizerContactName === 'string' ? data.organizerContactName : undefined,
    organizerPhone:
      typeof data.organizerPhone === 'string' ? data.organizerPhone : undefined,
    organizerEmail:
      typeof data.organizerEmail === 'string' ? data.organizerEmail : undefined,
    officialAnnouncementUrl:
      typeof data.officialAnnouncementUrl === 'string'
        ? data.officialAnnouncementUrl
        : undefined,
    visibility:
      data.visibility === 'Public (All Visitors & Students)' ||
      data.visibility === 'VIT-AP Logged-in Students Only' ||
      data.visibility === 'Unlisted (Direct Link Only)'
        ? data.visibility
        : undefined,
    scheduledPublishTime:
      typeof data.scheduledPublishTime === 'string' ? data.scheduledPublishTime : undefined,
    lifecycleStatus:
      data.lifecycleStatus === 'Happening Today' ||
      data.lifecycleStatus === 'Closing Soon' ||
      data.lifecycleStatus === 'Upcoming' ||
      data.lifecycleStatus === 'Registration Closed' ||
      data.lifecycleStatus === 'Completed' ||
      data.lifecycleStatus === 'Cancelled'
        ? data.lifecycleStatus
        : 'Upcoming',
    publishState:
      data.publishState === 'Published' ||
      data.publishState === 'Draft' ||
      data.publishState === 'Scheduled'
        ? data.publishState
        : 'Published',
    featured: Boolean(data.featured),
    posterUrl: typeof data.posterUrl === 'string' ? data.posterUrl : '',
    posterPublicId: typeof data.posterPublicId === 'string' && data.posterPublicId ? data.posterPublicId : undefined,
    description: String(data.description ?? ''),
    schedule: Array.isArray(data.schedule)
      ? (data.schedule as CampusEvent['schedule'])
      : [],
    rules: Array.isArray(data.rules) ? data.rules.map(String) : [],
    registrationUrl: typeof data.registrationUrl === 'string' ? data.registrationUrl : '',
    views: typeof data.views === 'number' ? data.views : 0,
    clicks: typeof data.clicks === 'number' ? data.clicks : 0,
  };

  return withComputedIstLifecycle(raw);
}

export function mapDocToSubmission(id: string, data: Record<string, unknown>): EventSubmission {
  return {
    id,
    title: String(data.title ?? ''),
    organizer: String(data.organizer ?? ''),
    submittedBy: String(data.submittedBy ?? ''),
    submitterEmail: String(data.submitterEmail ?? ''),
    category: (data.category as EventCategory) ?? 'Workshops',
    dateLabel: String(data.dateLabel ?? ''),
    timeLabel: String(data.timeLabel ?? ''),
    venue: String(data.venue ?? ''),
    odRequested: normalizeOdStatus(data.odRequested),
    description: String(data.description ?? ''),
    posterUrl: typeof data.posterUrl === 'string' && data.posterUrl ? data.posterUrl : undefined,
    posterPublicId:
      typeof data.posterPublicId === 'string' && data.posterPublicId
        ? data.posterPublicId
        : undefined,
    status:
      data.status === 'Approved' || data.status === 'Rejected'
        ? data.status
        : 'Pending Review',
    submittedAt: formatFirestoreTimestamp(data.submittedAt),
  };
}

export function mapDocToIssue(id: string, data: Record<string, unknown>): ReportedIssue {
  return {
    id,
    eventTitle: String(data.eventTitle ?? ''),
    issueType: String(data.issueType ?? ''),
    description: String(data.description ?? ''),
    reportedBy: String(data.reportedBy ?? ''),
    reportedAt: formatFirestoreTimestamp(data.reportedAt),
    priority:
      data.priority === 'High' || data.priority === 'Low' ? data.priority : 'Medium',
    status:
      data.status === 'In Review' || data.status === 'Resolved' ? data.status : 'Open',
    screenshotUrl:
      typeof data.screenshotUrl === 'string' && data.screenshotUrl
        ? data.screenshotUrl
        : undefined,
    screenshotPublicId:
      typeof data.screenshotPublicId === 'string' && data.screenshotPublicId
        ? data.screenshotPublicId
        : undefined,
  };
}

export function mapDocToMessage(id: string, data: Record<string, unknown>): ContactMessage {
  return {
    id,
    senderName: String(data.senderName ?? ''),
    senderEmail: String(data.senderEmail ?? ''),
    subject: String(data.subject ?? ''),
    category: String(data.category ?? 'General Support'),
    message: String(data.message ?? ''),
    receivedAt: formatFirestoreTimestamp(data.receivedAt),
    status:
      data.status === 'Read' || data.status === 'Replied' ? data.status : 'Unread',
  };
}

export function mapDocToCategory(id: string, data: Record<string, unknown>): AdminCategoryConfig {
  return {
    id,
    name: String(data.name ?? ''),
    description: String(data.description ?? ''),
    enabled: data.enabled !== false,
  };
}

export function mapDocToClub(id: string, data: Record<string, unknown>): CampusClub {
  const optStr = (val: unknown): string | undefined =>
    typeof val === 'string' && val.trim() ? val.trim() : undefined;
  const rawStatus = data.recruitmentStatus;
  const recruitmentStatus: ClubRecruitmentStatus =
    rawStatus === 'Recruiting Now' ||
    rawStatus === 'Opening Soon' ||
    rawStatus === 'Recruitment Closed' ||
    rawStatus === 'Not Recruiting'
      ? rawStatus
      : 'Not Recruiting';

  return {
    id,
    name: String(data.name ?? ''),
    category: optStr(data.category),
    shortDescription: optStr(data.shortDescription),
    detailedDescription: optStr(data.detailedDescription),
    activities: optStr(data.activities),
    featured: Boolean(data.featured),
    facultyCoordinator: optStr(data.facultyCoordinator),
    studentCoordinator: optStr(data.studentCoordinator),
    officialEmail: optStr(data.officialEmail),
    contactNumber: optStr(data.contactNumber),
    instagramUrl: optStr(data.instagramUrl),
    linkedinUrl: optStr(data.linkedinUrl),
    websiteUrl: optStr(data.websiteUrl),
    recruitmentStatus,
    recruitmentOpenDate: optStr(data.recruitmentOpenDate),
    recruitmentDeadline: optStr(data.recruitmentDeadline),
    eligibility: optStr(data.eligibility),
    selectionProcess: optStr(data.selectionProcess),
    recruitmentInstructions: optStr(data.recruitmentInstructions),
    applyUrl: optStr(data.applyUrl),
    publishState: data.publishState === 'Draft' ? 'Draft' : 'Published',
    createdAt: data.createdAt ? formatFirestoreTimestamp(data.createdAt) : undefined,
    updatedAt: data.updatedAt ? formatFirestoreTimestamp(data.updatedAt) : undefined,
  };
}
