export type EventCategory =
  | 'Hackathons'
  | 'Workshops'
  | 'Technical Events'
  | 'Cultural'
  | 'Cultural Events'
  | 'Club Activities'
  | 'Competitions'
  | 'Clubs'
  | 'Seminars'
  | 'Career Opportunities'
  | 'Sports';

export type OdStatus = 'available' | 'pending' | 'not-confirmed' | 'none';

export type EventLifecycleStatus =
  | 'Happening Today'
  | 'Closing Soon'
  | 'Upcoming'
  | 'Registration Closed'
  | 'Completed'
  | 'Cancelled';

export type PublishState = 'Published' | 'Draft' | 'Scheduled';

export interface CampusEvent {
  id: string;
  title: string;
  organizer: string;
  organizerInitials: string;
  category: EventCategory;
  tags?: string[];
  shortDescription?: string;
  dateLabel: string;
  isoDate: string;
  timeLabel: string;
  startDateTime?: string;
  endDateTime?: string;
  mode?: 'Offline (On Campus)' | 'Online' | 'Hybrid';
  venue: string;
  registrationDeadline: string;
  registrationDeadlineIso?: string;
  registrationFee?: string;
  prizePool?: string;
  capacity?: number;
  eligibility?: string;
  minTeamSize?: number;
  maxTeamSize?: number;
  prizeOrFee: string;
  odStatus: OdStatus;
  odAuthority?: string;
  odTimeSlots?: string;
  odEligibilityConditions?: string;
  odApplicationUrl?: string;
  odApplicationDeadline?: string;
  odConfirmationSource?: string;
  odNotes?: string;
  organizerContactName?: string;
  organizerPhone?: string;
  organizerEmail?: string;
  officialAnnouncementUrl?: string;
  visibility?:
    | 'Public (All Visitors & Students)'
    | 'VIT-AP Logged-in Students Only'
    | 'Unlisted (Direct Link Only)';
  scheduledPublishTime?: string;
  lifecycleStatus: EventLifecycleStatus;
  publishState: PublishState;
  featured: boolean;
  posterUrl: string;
  posterPublicId?: string;
  description: string;
  schedule: { time: string; title: string; detail: string }[];
  rules: string[];
  registrationUrl: string;
  views: number;
  clicks: number;
}

export interface StudentProfileData {
  id: string;
  name: string;
  initials: string;
  email: string;
  regNo: string;
  branch: string;
  year: string;
  interests: EventCategory[];
  emailNotifications: boolean;
  odAlerts: boolean;
  status: 'Active' | 'Suspended';
  savedCount: number;
  savedEventIds?: string[];
}

export interface AdminCategoryConfig {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface EventSubmission {
  id: string;
  title: string;
  organizer: string;
  submittedBy: string;
  submitterEmail: string;
  category: EventCategory;
  dateLabel: string;
  timeLabel: string;
  venue: string;
  odRequested: OdStatus;
  posterUrl?: string;
  posterPublicId?: string;
  description: string;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  submittedAt: string;
}

export interface ReportedIssue {
  id: string;
  eventTitle: string;
  issueType: string;
  description: string;
  reportedBy: string;
  reportedAt: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Review' | 'Resolved';
  screenshotUrl?: string;
  screenshotPublicId?: string;
}

export interface ContactMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  category: string;
  message: string;
  receivedAt: string;
  status: 'Unread' | 'Read' | 'Replied';
}

export interface AdminAccount {
  id: string;
  uid?: string;
  name: string;
  email: string;
  role: 'Platform Admin' | 'Events Moderator' | 'OD Coordinator';
  department: string;
  status: 'Active' | 'Suspended';
  lastLogin: string;
}

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  adminId: string;
  adminName?: string;
  actorUid?: string;
  event: string;
  targetRecord?: string;
  targetIp: string;
}

export interface PlatformSettings {
  bannerEnabled: boolean;
  bannerText: string;
  bannerLinkText: string;
  bannerLinkHref: string;
  maintenanceMode: boolean;
  studentSubmissionsOpen: boolean;
  odVerificationRequired: boolean;
  privacySummary: string;
  termsSummary: string;
  cookieSummary?: string;
  aboutSummary?: string;
}

export interface PlatformAnalyticsSummary {
  totalPageViews: number;
  uniqueVisitors: number;
  resetAt?: string;
  updatedAt?: string;
}

export interface CampusAnnouncement {
  id: string;
  text: string;
  linkText: string;
  linkHref: string;
  status: 'Published' | 'Unpublished';
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface FeaturedCarouselConfig {
  featuredEventOrder: string[];
  featuredAutoplayIntervalSec: number;
}
