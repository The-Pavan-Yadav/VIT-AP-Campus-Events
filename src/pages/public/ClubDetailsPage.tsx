import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { formatEventCount } from '../../lib/eventFormatting';
import {
  formatClubDateLabel,
  getClubCategoryIcon,
  getPublicRecruitmentLabel,
  getRecruitmentBadgeClasses,
  isClubApplyAvailable,
} from '../../lib/clubHelpers';
import { toSafeExternalUrl } from '../../lib/safeUrl';

export function ClubDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const {
    clubs,
    clubsLoading,
    clubsError,
    publicClubs,
    publicClubsLoading,
    publicClubsError,
    events,
    ensureCollectionLoaded,
    ensurePublicClubsLoaded,
    loadClubById,
  } = useAppState();
  const { isAdmin } = useAdminAuth();
  const { isSuperAdmin } = useSuperAdminAuth();
  const isPrivileged = isAdmin || isSuperAdmin;

  useEffect(() => {
    void ensurePublicClubsLoaded();
  }, [ensurePublicClubsLoaded]);

  const club = useMemo(
    () =>
      (isPrivileged
        ? clubs.find((c) => c.id === id)
        : undefined) ??
      publicClubs.find((c) => c.id === id && c.publishState === 'Published') ??
      clubs.find((c) => c.id === id && (c.publishState === 'Published' || isPrivileged)),
    [clubs, id, isPrivileged, publicClubs],
  );

  useEffect(() => {
    if (isPrivileged) {
      void ensureCollectionLoaded('clubs');
    }
    if (id && !club && !publicClubsLoading && (!isPrivileged || !clubsLoading)) {
      void loadClubById(id);
    }
  }, [
    club,
    clubsLoading,
    ensureCollectionLoaded,
    id,
    isPrivileged,
    loadClubById,
    publicClubsLoading,
  ]);

  const upcomingClubEvents = useMemo(() => {
    if (!club) return [];
    const target = club.name.trim().toLowerCase();
    return events
      .filter(
        (ev) =>
          ev.publishState === 'Published' &&
          ev.organizer.trim().toLowerCase().includes(target),
      )
      .slice(0, 5);
  }, [club, events]);

  const cardSurfaceClass =
    'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]';

  if (!club) {
    const stillLoading = publicClubsLoading || (isPrivileged && clubsLoading);
    const activeError = publicClubsError || clubsError;
    if (stillLoading) {
      return (
        <PublicLayout>
          <div className="max-w-7xl mx-auto px-3.5 md:px-4 lg:px-6 pt-4 pb-20 md:py-6 min-h-[70dvh] flex flex-col gap-4" aria-busy="true" aria-label="Loading club details">
            <div className="h-4 w-44 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            <div className={`p-5 md:p-6 flex flex-col gap-3 ${cardSurfaceClass}`}>
              <div className="h-5 w-28 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
              <div className="h-8 w-2/3 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
              <div className="h-4 w-1/2 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            </div>
            <div className={`p-5 md:p-6 h-36 ${cardSurfaceClass} animate-pulse motion-reduce:animate-none`} />
          </div>
        </PublicLayout>
      );
    }

    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 md:px-gutter-lg py-gutter-xl min-h-[60dvh]">
          <div className={`p-gutter-xl text-center flex flex-col items-center gap-gutter-md ${cardSurfaceClass}`}>
            <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
              {activeError ? 'cloud_off' : 'groups'}
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {activeError ? 'Unable to load club' : 'Club not found'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
              {activeError || 'This club profile may have been removed or is not yet published.'}
            </p>
            <Link
              to="/clubs"
              className="px-gutter-md py-gutter-sm rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-200 ease-out motion-reduce:transition-none"
            >
              Back to Campus Clubs
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  const activityLines = (club.activities ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const hasCoordinatorBlock = Boolean(club.facultyCoordinator || club.studentCoordinator);
  const hasContactRow = Boolean(
    club.officialEmail ||
      club.contactNumber ||
      club.instagramUrl ||
      club.linkedinUrl ||
      club.websiteUrl,
  );
  const hasContactInfo = hasCoordinatorBlock || hasContactRow;
  const hasLeftColumnContent = Boolean(
    club.detailedDescription ||
      activityLines.length > 0 ||
      hasContactInfo ||
      upcomingClubEvents.length > 0,
  );
  const canApply = isClubApplyAvailable(club);
  const openDateLabel = formatClubDateLabel(club.recruitmentOpenDate);
  const deadlineLabel = formatClubDateLabel(club.recruitmentDeadline);

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-3.5 md:px-4 lg:px-6 pt-4 pb-20 md:py-6 flex flex-col gap-4 md:gap-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-label text-[12px] md:text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
          <Link
            to="/clubs"
            className="inline-flex items-center gap-1 shrink-0 rounded-sm py-0.5 hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Clubs</span>
          </Link>
          {club.category && (
            <>
              <span className="text-light-outline/60 dark:text-dark-outline/60 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-light-primary dark:text-dark-primary font-medium shrink-0">
                {club.category}
              </span>
            </>
          )}
          <span className="text-light-outline/60 dark:text-dark-outline/60 shrink-0" aria-hidden="true">
            /
          </span>
          <span className="text-light-on-surface dark:text-dark-on-surface font-medium truncate">
            {club.name}
          </span>
        </nav>

        {/* Pure Text Club Header */}
        <header className={`p-4 md:p-6 flex flex-col gap-2.5 ${cardSurfaceClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {club.category && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] leading-4 font-medium text-light-primary dark:text-dark-primary">
                  <span
                    className="inline-flex items-center justify-center w-6 h-6 rounded-[6px] bg-light-primary-container dark:bg-dark-primary-container border border-light-primary/20 dark:border-dark-primary/25 shrink-0"
                    aria-hidden="true"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {getClubCategoryIcon(club.category)}
                    </span>
                  </span>
                  <span>{club.category}</span>
                </span>
              )}
              {club.publishState === 'Draft' && (
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[10px]">
                  Draft Preview
                </span>
              )}
            </div>
            {club.recruitmentStatus !== 'Not Recruiting' && (
              <span
                className={`px-2.5 py-0.5 rounded-full border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[11.5px] font-medium ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
              >
                {getPublicRecruitmentLabel(club.recruitmentStatus)}
              </span>
            )}
          </div>

          <h1 className="font-display text-[24px] leading-[30px] sm:text-[30px] sm:leading-[36px] font-semibold tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface">
            {club.name}
          </h1>

          {club.shortDescription && (
            <p className="font-body text-[14.5px] leading-[22px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-3xl">
              {club.shortDescription}
            </p>
          )}
        </header>

        {/* Two-Column Details + Recruitment Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {hasLeftColumnContent && (
            <div className="lg:col-span-7 flex flex-col gap-4 md:gap-5">
              {(club.detailedDescription || activityLines.length > 0) && (
                <section className={`p-4 md:p-5 flex flex-col gap-3 ${cardSurfaceClass}`}>
                  <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                    Overview, Activities &amp; Impact
                  </h2>
                  {club.detailedDescription && (
                    <p className="font-body text-[14.5px] leading-[24px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                      {club.detailedDescription}
                    </p>
                  )}
                  {activityLines.length > 0 && (
                    <div className="pt-1">
                      <h3 className="font-label text-[12px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
                        Activities &amp; Highlights
                      </h3>
                      <ul className="list-disc pl-5 flex flex-col gap-1.5 font-body text-[13.5px] leading-[21px] text-light-on-surface-variant dark:text-dark-on-surface-variant marker:text-light-primary/70 dark:marker:text-dark-primary/70">
                        {activityLines.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {(hasCoordinatorBlock || hasContactRow) && (
                <section className={`p-4 md:p-5 flex flex-col gap-3 ${cardSurfaceClass}`}>
                  <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                    Coordinators &amp; Official Contacts
                  </h2>

                  {hasCoordinatorBlock && (
                    <div className={`grid grid-cols-1 ${club.facultyCoordinator && club.studentCoordinator ? 'sm:grid-cols-2' : ''} gap-3`}>
                      {club.facultyCoordinator && (
                        <div className="p-3 rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant/80">
                          <span className="font-mono text-[10.5px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Faculty Coordinator
                          </span>
                          <p className="font-title text-[14.5px] font-semibold text-light-on-surface dark:text-dark-on-surface mt-0.5">
                            {club.facultyCoordinator}
                          </p>
                        </div>
                      )}
                      {club.studentCoordinator && (
                        <div className="p-3 rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant/80">
                          <span className="font-mono text-[10.5px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Student Coordinators
                          </span>
                          <p className="font-title text-[14.5px] font-semibold text-light-on-surface dark:text-dark-on-surface mt-0.5">
                            {club.studentCoordinator}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {hasContactRow && (
                    <div className="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 min-w-0">
                        {club.officialEmail && (
                          <a
                            href={`mailto:${club.officialEmail}`}
                            className="inline-flex items-center gap-1.5 font-mono text-[12.5px] text-light-primary dark:text-dark-primary hover:underline break-all min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                          >
                            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                              mail
                            </span>
                            <span>{club.officialEmail}</span>
                          </a>
                        )}
                        {club.contactNumber && (
                          <a
                            href={`tel:${club.contactNumber.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 font-mono text-[12.5px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:underline rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                          >
                            <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                              call
                            </span>
                            <span>{club.contactNumber}</span>
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {toSafeExternalUrl(club.instagramUrl) && (
                          <a
                            href={toSafeExternalUrl(club.instagramUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:border-light-primary/40 dark:hover:border-dark-primary/40 transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                          >
                            Instagram
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              open_in_new
                            </span>
                          </a>
                        )}
                        {toSafeExternalUrl(club.linkedinUrl) && (
                          <a
                            href={toSafeExternalUrl(club.linkedinUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:border-light-primary/40 dark:hover:border-dark-primary/40 transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                          >
                            LinkedIn
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              open_in_new
                            </span>
                          </a>
                        )}
                        {toSafeExternalUrl(club.websiteUrl) && (
                          <a
                            href={toSafeExternalUrl(club.websiteUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:border-light-primary/40 dark:hover:border-dark-primary/40 transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                          >
                            Website
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              open_in_new
                            </span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {upcomingClubEvents.length > 0 && (
                <section className={`p-4 md:p-5 flex flex-col gap-2.5 ${cardSurfaceClass}`}>
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                      Upcoming Club Events
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {formatEventCount(upcomingClubEvents.length)}
                    </span>
                  </div>
                  <div className="divide-y divide-light-outline-variant/70 dark:divide-dark-outline-variant/70">
                    {upcomingClubEvents.map((ev) => (
                      <Link
                        key={ev.id}
                        to={`/events/${ev.id}`}
                        className="group py-2.5 flex items-center justify-between gap-3 rounded-sm hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                      >
                        <div className="min-w-0">
                          <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary truncate transition-colors duration-200 ease-out motion-reduce:transition-none">
                            {ev.title}
                          </p>
                          {(ev.dateLabel || ev.venue) && (
                            <p className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {[ev.dateLabel, ev.venue].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant group-hover:text-light-primary dark:group-hover:text-dark-primary group-hover:translate-x-0.5 transition-[color,transform] duration-200 ease-out motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 shrink-0"
                        >
                          chevron_right
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Right Column (Full-Width Aligned When Club Has Only Recruitment Details) */}
          <aside
            className={`${
              hasLeftColumnContent ? 'lg:col-span-5' : 'lg:col-span-12 w-full'
            } p-4 md:p-5 flex flex-col gap-3.5 lg:sticky lg:top-[84px] lg:max-h-[calc(100dvh-108px)] lg:overflow-y-auto ${cardSurfaceClass}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70">
              <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                Recruitment
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[11px] font-medium ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
              >
                {getPublicRecruitmentLabel(club.recruitmentStatus)}
              </span>
            </div>

            {(openDateLabel || deadlineLabel) && (
              <dl className={`grid ${openDateLabel && deadlineLabel ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                {openDateLabel && (
                  <div className="p-3 rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant/80">
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Opens
                    </dt>
                    <dd className="font-mono text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface mt-0.5 tabular-nums">
                      {openDateLabel}
                    </dd>
                  </div>
                )}
                {deadlineLabel && (
                  <div className="p-3 rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant/80">
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Application Deadline
                    </dt>
                    <dd className="font-mono text-[13px] font-semibold text-light-primary dark:text-dark-primary mt-0.5 tabular-nums">
                      {deadlineLabel}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {club.eligibility && (
              <div className="flex flex-col gap-1">
                <h3 className="font-label text-[12px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Eligible Branches &amp; Academic Years
                </h3>
                <p className="font-body text-[13.5px] leading-[21px] text-light-on-surface dark:text-dark-on-surface">
                  {club.eligibility}
                </p>
              </div>
            )}

            {club.selectionProcess && (
              <div className="flex flex-col gap-1">
                <h3 className="font-label text-[12px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Selection Process &amp; Requirements
                </h3>
                <p className="font-body text-[13.5px] leading-[21px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                  {club.selectionProcess}
                </p>
              </div>
            )}

            {club.recruitmentInstructions && (
              <div className="flex flex-col gap-1">
                <h3 className="font-label text-[12px] uppercase tracking-[0.04em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Recruitment Instructions
                </h3>
                <p className="font-body text-[13.5px] leading-[21px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                  {club.recruitmentInstructions}
                </p>
              </div>
            )}

            {canApply && toSafeExternalUrl(club.applyUrl) ? (
              <a
                href={toSafeExternalUrl(club.applyUrl)!}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] font-label text-[13.5px] font-medium transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface"
              >
                <span>Apply Now</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  open_in_new
                </span>
              </a>
            ) : (
              <div className="p-3 rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-body text-[13.5px] leading-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {club.recruitmentStatus === 'Recruiting Now'
                  ? hasContactInfo
                    ? 'Recruitment is open — contact the club coordinators listed on this page for application steps.'
                    : 'Recruitment is open — check back soon for official application link or coordinator contact details.'
                  : club.recruitmentStatus === 'Opening Soon'
                    ? `Applications are scheduled to open soon${openDateLabel ? ` (${openDateLabel})` : ''}.`
                    : club.recruitmentStatus === 'Recruitment Closed'
                      ? 'This recruitment cycle has closed.'
                      : 'Recruitment details have not been announced for this cycle yet.'}
              </div>
            )}
          </aside>
        </div>
      </div>
    </PublicLayout>
  );
}
