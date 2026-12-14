import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import {
  formatClubDateLabel,
  getClubCategoryIcon,
  getPublicRecruitmentLabel,
  getRecruitmentBadgeClasses,
  isClubApplyAvailable,
} from '../../lib/clubHelpers';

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

  if (!club) {
    const stillLoading = publicClubsLoading || (isPrivileged && clubsLoading);
    const activeError = publicClubsError || clubsError;
    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 md:px-gutter-lg py-gutter-xl">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline">
              {stillLoading ? 'hourglass_top' : activeError ? 'cloud_off' : 'groups'}
            </span>
            {stillLoading ? (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Loading...
              </p>
            ) : (
              <>
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {activeError ? 'Unable to load club' : 'Club not found'}
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                  {activeError || 'This club profile may have been removed or is not yet published.'}
                </p>
              </>
            )}
            <Link
              to="/clubs"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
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
      <div className="max-w-7xl mx-auto px-3 sm:px-gutter-lg py-5 md:py-gutter-xl flex flex-col gap-gutter-lg">
        <div>
          <Link
            to="/clubs"
            className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Campus Clubs</span>
          </Link>
        </div>

        {/* Pure Text Club Header */}
        <header className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {club.category && (
                <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {getClubCategoryIcon(club.category)}
                  </span>
                  <span>{club.category}</span>
                </span>
              )}
              {club.publishState === 'Draft' && (
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-[10px]">
                  Draft Preview
                </span>
              )}
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
            >
              {getPublicRecruitmentLabel(club.recruitmentStatus)}
            </span>
          </div>

          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {club.name}
          </h1>

          {club.shortDescription && (
            <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-3xl">
              {club.shortDescription}
            </p>
          )}
        </header>

        {/* Two-Column Details + Recruitment Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {hasLeftColumnContent && (
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            {(club.detailedDescription || activityLines.length > 0) && (
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Overview, Activities &amp; Impact
                </h2>
                {club.detailedDescription && (
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                    {club.detailedDescription}
                  </p>
                )}
                {activityLines.length > 0 && (
                  <div>
                    <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface mb-1.5">
                      Activities &amp; Highlights
                    </h3>
                    <ul className="list-disc pl-5 flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {activityLines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {(hasCoordinatorBlock || hasContactRow) && (
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Coordinators &amp; Official Contacts
                </h2>

                {hasCoordinatorBlock && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    {club.facultyCoordinator && (
                      <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Faculty Coordinator
                        </span>
                        <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface mt-0.5">
                          {club.facultyCoordinator}
                        </p>
                      </div>
                    )}
                    {club.studentCoordinator && (
                      <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Student Coordinators
                        </span>
                        <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface mt-0.5">
                          {club.studentCoordinator}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {hasContactRow && (
                  <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="flex flex-wrap items-center gap-3">
                      {club.officialEmail && (
                        <a
                          href={`mailto:${club.officialEmail}`}
                          className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-light-primary dark:text-dark-primary hover:underline break-all min-w-0"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            mail
                          </span>
                          <span>{club.officialEmail}</span>
                        </a>
                      )}
                      {club.contactNumber && (
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {club.contactNumber}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      {club.instagramUrl && (
                        <a
                          href={club.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        >
                          Instagram
                        </a>
                      )}
                      {club.linkedinUrl && (
                        <a
                          href={club.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        >
                          LinkedIn
                        </a>
                      )}
                      {club.websiteUrl && (
                        <a
                          href={club.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        >
                          Website
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {upcomingClubEvents.length > 0 && (
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Upcoming Club Events
                </h2>
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {upcomingClubEvents.map((ev) => (
                    <Link
                      key={ev.id}
                      to={`/events/${ev.id}`}
                      className="py-2.5 flex items-center justify-between gap-gutter-md hover:opacity-80"
                    >
                      <div className="min-w-0">
                        <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          {ev.title}
                        </p>
                        {(ev.dateLabel || ev.venue) && (
                          <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {[ev.dateLabel, ev.venue].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline shrink-0">
                        chevron_right
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
            </div>
          )}

          {/* Right Column (or Full-Width When Club Has Only Recruitment Details) */}
          <aside
            className={`${
              hasLeftColumnContent ? 'lg:col-span-5' : 'lg:col-span-12 max-w-2xl w-full'
            } bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md lg:sticky lg:top-20`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Recruitment
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
              >
                {getPublicRecruitmentLabel(club.recruitmentStatus)}
              </span>
            </div>

            {(openDateLabel || deadlineLabel) && (
              <dl className="grid grid-cols-2 gap-gutter-sm">
                {openDateLabel && (
                  <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
                    <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Opens
                    </dt>
                    <dd className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface mt-0.5 tabular-nums">
                      {openDateLabel}
                    </dd>
                  </div>
                )}
                {deadlineLabel && (
                  <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
                    <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Application Deadline
                    </dt>
                    <dd className="font-mono text-mono-md text-light-primary dark:text-dark-primary mt-0.5 tabular-nums">
                      {deadlineLabel}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {club.eligibility && (
              <div className="flex flex-col gap-1">
                <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Eligible Branches &amp; Academic Years
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {club.eligibility}
                </p>
              </div>
            )}

            {club.selectionProcess && (
              <div className="flex flex-col gap-1">
                <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Selection Process &amp; Requirements
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                  {club.selectionProcess}
                </p>
              </div>
            )}

            {club.recruitmentInstructions && (
              <div className="flex flex-col gap-1">
                <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Recruitment Instructions
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                  {club.recruitmentInstructions}
                </p>
              </div>
            )}

            {canApply ? (
              <a
                href={club.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 inline-flex items-center justify-center gap-2 px-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-lg transition-opacity duration-state-change"
              >
                <span>Apply Now</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  open_in_new
                </span>
              </a>
            ) : (
              <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
