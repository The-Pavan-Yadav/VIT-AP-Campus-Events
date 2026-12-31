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

export type OdStatus = 'available' | 'not-confirmed' | 'none';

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
  category: EventCategory | '';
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
  rawTimestamp?: string;
  adminId: string;
  adminName?: string;
  actorUid?: string;
  event: string;
  targetRecord?: string;
  targetIp: string;
}

export type MaintenanceMode = 'off' | 'banner' | 'fullscreen';

export interface PlatformSettings {
  bannerEnabled: boolean;
  bannerText: string;
  bannerLinkText: string;
  bannerLinkHref: string;
  maintenanceMode: MaintenanceMode;
  maintenanceBannerMessage: string;
  maintenanceHeading: string;
  maintenanceDescription: string;
  maintenanceExpectedBackAt: string;
  studentSubmissionsOpen: boolean;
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

export type ClubRecruitmentStatus =
  | 'Recruiting Now'
  | 'Opening Soon'
  | 'Recruitment Closed'
  | 'Not Recruiting';

export interface CampusClub {
  id: string;
  name: string;
  category?: string;
  shortDescription?: string;
  detailedDescription?: string;
  activities?: string;
  featured?: boolean;
  facultyCoordinator?: string;
  studentCoordinator?: string;
  officialEmail?: string;
  contactNumber?: string;
  instagramUrl?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  recruitmentStatus: ClubRecruitmentStatus;
  recruitmentOpenDate?: string;
  recruitmentDeadline?: string;
  eligibility?: string;
  selectionProcess?: string;
  recruitmentInstructions?: string;
  applyUrl?: string;
  publishState: 'Published' | 'Draft';
  createdAt?: string;
  updatedAt?: string;
}

export type FcmChannelId =
  | 'new_events'
  | 'registration_reminders'
  | 'od_updates'
  | 'club_recruitment'
  | 'campus_announcements';

export type FcmTargetAudience =
  | 'topic_all'
  | 'topic_new_events'
  | 'topic_category'
  | 'topic_od'
  | 'topic_club_recruitment'
  | 'topic_reminders'
  | 'targeted_branch_year'
  | 'targeted_event_savers'
  | 'targeted_uids';

export interface NotificationSettings {
  notificationsEnabled: boolean;
  allowAdminSending: boolean;
  autoNotifyNewEvent: boolean;
  autoNotifyClosingSoon: boolean;
  autoNotifyOdChange: boolean;
  autoNotifyClubRecruitment: boolean;
  autoNotifyAnnouncement: boolean;
  adminSendPermissionOverrides?: Record<string, boolean>;
}

export interface ScheduledNotificationItem {
  id: string;
  title: string;
  body: string;
  channelId: FcmChannelId;
  targetAudience: FcmTargetAudience;
  categorySlug?: string;
  targetType?: 'event' | 'club' | 'announcement' | 'general';
  eventId?: string;
  clubId?: string;
  badgeText?: string;
  imageUrl?: string;
  critical?: boolean;
  targetBranches?: string[];
  targetYears?: string[];
  targetUids?: string[];
  scheduledAtIst: string;
  scheduledAtIso: string;
  status: 'Scheduled' | 'Sent' | 'Failed' | 'Cancelled';
  createdByUid?: string;
  createdByName?: string;
  createdByRole?: string;
  createdAt?: string;
  dispatchedAt?: string;
}

export interface NotificationLogItem {
  id: string;
  notificationId: string;
  title: string;
  body: string;
  channelId: FcmChannelId;
  type: string;
  targetType: string;
  targetAudience: FcmTargetAudience;
  targetLabel: string;
  eventId?: string;
  clubId?: string;
  badgeText?: string;
  imageUrl?: string;
  critical?: boolean;
  deliveryMode: 'topic' | 'multicast';
  status: 'Sent' | 'Partial' | 'Failed';
  targetedCount: number;
  successCount: number;
  failureCount: number;
  cleanedTokensCount: number;
  messageId?: string;
  errorSummary?: string;
  sentByUid?: string;
  sentByName?: string;
  sentByRole?: string;
  sentAt: string;
}

export interface NotificationOverviewStats {
  totalSent: number;
  sent24h: number;
  scheduledCount: number;
  topicBroadcasts: number;
  targetedDispatches: number;
  failedOrPartialCount: number;
  cleanedTokensCount: number;
  registeredDevicesCount: number;
}

export type AppReleaseUpdateType = 'Optional' | 'Mandatory';
export type AppReleasePublishState = 'Draft' | 'Published';

export interface AppRelease {
  id: string;
  versionName: string;
  versionCode: number;
  updateTitle: string;
  releaseNotes: string;
  downloadUrl: string;
  fileSize: string;
  sha256Checksum: string;
  updateType: AppReleaseUpdateType;
  reminderIntervalHours: number;
  notifyAllUsers: boolean;
  publishState: AppReleasePublishState;
  publishedAt: string | null;
  notificationSent?: boolean;
  notificationLogId?: string | null;
  createdAt: string;
  updatedAt: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
}

export interface PublicAppUpdateMetadata {
  versionName: string;
  versionCode: number;
  title: string;
  releaseNotes: string;
  downloadUrl: string;
  fileSize: string;
  sha256Checksum: string;
  updateType: AppReleaseUpdateType;
  mandatory: boolean;
  reminderIntervalHours: number;
  publishedAt: string | null;
}

export interface PublicAppUpdateResponse {
  updateAvailable: boolean;
  latestRelease: PublicAppUpdateMetadata | null;
  fetchedAt: string;
}

