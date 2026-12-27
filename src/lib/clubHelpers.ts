import type { CampusClub, ClubRecruitmentStatus } from '../types';

export const CLUB_CATEGORIES = [
  'Technical',
  'Cultural',
  'Sports',
  'Entrepreneurship',
  'Literary',
  'Arts',
  'Social Service',
] as const;

export const CLUB_RECRUITMENT_STATUSES: ClubRecruitmentStatus[] = [
  'Recruiting Now',
  'Opening Soon',
  'Recruitment Closed',
  'Not Recruiting',
];

const CATEGORY_ICON_MAP: Record<string, string> = {
  Technical: 'terminal',
  Cultural: 'theater_comedy',
  Sports: 'sports_soccer',
  Entrepreneurship: 'rocket_launch',
  Literary: 'menu_book',
  Arts: 'palette',
  'Social Service': 'volunteer_activism',
};

export function getClubCategoryIcon(category?: string): string {
  if (!category) return 'groups';
  return CATEGORY_ICON_MAP[category] ?? 'groups';
}

export function getPublicRecruitmentLabel(status?: ClubRecruitmentStatus): string {
  if (!status || status === 'Not Recruiting') {
    return 'Not Announced';
  }
  return status;
}

export function getRecruitmentBadgeClasses(status?: ClubRecruitmentStatus): string {
  switch (status) {
    case 'Recruiting Now':
      return 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container';
    case 'Opening Soon':
      return 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container';
    case 'Recruitment Closed':
      return 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
    default:
      return 'bg-light-surface-container-low dark:bg-dark-surface-container/60 text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85';
  }
}

export function formatClubDateLabel(isoDate?: string): string {
  if (!isoDate || !isoDate.trim()) return '';
  const trimmed = isoDate.trim();
  const parsed = Date.parse(trimmed.length === 10 ? `${trimmed}T00:00:00+05:30` : trimmed);
  if (Number.isNaN(parsed)) return trimmed;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(parsed));
}

export function isClubApplyAvailable(club: Pick<CampusClub, 'recruitmentStatus' | 'applyUrl'>): boolean {
  if (club.recruitmentStatus !== 'Recruiting Now') return false;
  if (!club.applyUrl) return false;
  return /^https?:\/\//i.test(club.applyUrl.trim());
}

/**
 * Validates and normalizes text-based Club payloads.
 * Strictly requires Club Name only; strips any accidental image/logo keys.
 */
export function sanitizeClubInput(
  input: Omit<CampusClub, 'id' | 'createdAt' | 'updatedAt'> & Record<string, unknown>,
): Omit<CampusClub, 'id' | 'createdAt' | 'updatedAt'> {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) {
    throw new Error('Club Name is required.');
  }

  const opt = (val: unknown, maxLen = 4000): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const t = val.trim();
    return t ? t.slice(0, maxLen) : undefined;
  };

  const optUrl = (val: unknown): string | undefined => {
    const clean = opt(val, 2048);
    if (!clean) return undefined;
    if (!/^https?:\/\//i.test(clean)) {
      throw new Error(`Invalid URL "${clean}". Links must start with https:// or http://`);
    }
    return clean;
  };

  const recStatus: ClubRecruitmentStatus = CLUB_RECRUITMENT_STATUSES.includes(
    input.recruitmentStatus,
  )
    ? input.recruitmentStatus
    : 'Not Recruiting';

  const pubState: 'Published' | 'Draft' = input.publishState === 'Draft' ? 'Draft' : 'Published';

  return {
    name: name.slice(0, 160),
    category: opt(input.category, 80),
    shortDescription: opt(input.shortDescription, 200),
    detailedDescription: opt(input.detailedDescription, 5000),
    activities: opt(input.activities, 5000),
    featured: Boolean(input.featured),
    facultyCoordinator: opt(input.facultyCoordinator, 200),
    studentCoordinator: opt(input.studentCoordinator, 200),
    officialEmail: opt(input.officialEmail, 160),
    contactNumber: opt(input.contactNumber, 40),
    instagramUrl: optUrl(input.instagramUrl),
    linkedinUrl: optUrl(input.linkedinUrl),
    websiteUrl: optUrl(input.websiteUrl),
    recruitmentStatus: recStatus,
    recruitmentOpenDate: opt(input.recruitmentOpenDate, 40),
    recruitmentDeadline: opt(input.recruitmentDeadline, 40),
    eligibility: opt(input.eligibility, 500),
    selectionProcess: opt(input.selectionProcess, 2000),
    recruitmentInstructions: opt(input.recruitmentInstructions, 2000),
    applyUrl: optUrl(input.applyUrl),
    publishState: pubState,
  };
}
