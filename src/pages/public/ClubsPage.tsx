import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import {
  CLUB_CATEGORIES,
  CLUB_RECRUITMENT_STATUSES,
  formatClubDateLabel,
  getClubCategoryIcon,
  getPublicRecruitmentLabel,
  getRecruitmentBadgeClasses,
  isClubApplyAvailable,
} from '../../lib/clubHelpers';
import { CampusClub, ClubRecruitmentStatus } from '../../types';

const PAGE_SIZE = 24;

function PublicClubCard({ club }: { club: CampusClub }) {
  const canApply = isClubApplyAvailable(club);
  const recruitmentLabel = getPublicRecruitmentLabel(club.recruitmentStatus);
  const dateInfo =
    club.recruitmentStatus === 'Opening Soon' && club.recruitmentOpenDate
      ? `Opens ${formatClubDateLabel(club.recruitmentOpenDate)}`
      : club.recruitmentDeadline
        ? `${club.recruitmentStatus === 'Recruitment Closed' ? 'Closed' : 'Closes'} ${formatClubDateLabel(club.recruitmentDeadline)}`
        : '';

  return (
    <article className="h-full min-w-0 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline rounded-md p-2.5 sm:p-gutter-md flex flex-col justify-between gap-2 sm:gap-gutter-sm transition-colors duration-state-change">
      <div className="flex flex-col gap-1 sm:gap-1.5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] sm:text-[11px] text-light-primary dark:text-dark-primary min-w-0 truncate">
            <span className="material-symbols-outlined text-[13px] sm:text-[14px] shrink-0" aria-hidden="true">
              {getClubCategoryIcon(club.category)}
            </span>
            <span className="truncate">{club.category || 'Campus Club'}</span>
          </span>
          <span
            className={`w-fit shrink-0 px-1.5 sm:px-2 py-0.5 rounded-full font-label text-[9.5px] sm:text-[10px] leading-3.5 sm:leading-4 whitespace-nowrap ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
          >
            {recruitmentLabel}
          </span>
        </div>

        <Link
          to={`/clubs/${club.id}`}
          className="hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change"
        >
          <h3 className="font-title text-[13px] leading-[1.3] sm:text-title-md text-light-on-surface dark:text-dark-on-surface line-clamp-2">
            {club.name}
          </h3>
        </Link>

        {club.shortDescription && (
          <p className="font-body text-[11.5px] leading-[1.4] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
            {club.shortDescription}
          </p>
        )}

        {(dateInfo || club.eligibility) && (
          <div className="flex flex-col gap-0.5 pt-0.5 sm:pt-1 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {dateInfo && (
              <span className="font-mono text-[10px] sm:text-[11px] tabular-nums truncate">
                {dateInfo}
              </span>
            )}
            {club.eligibility && (
              <span className="font-body text-[10.5px] sm:text-[11.5px] line-clamp-1">
                {club.eligibility}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="pt-1.5 sm:pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-1.5 sm:gap-2">
        <Link
          to={`/clubs/${club.id}`}
          className="font-label text-[11px] sm:text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary inline-flex items-center gap-0.5 sm:gap-1 whitespace-nowrap"
        >
          {canApply ? (
            <>
              <span className="sm:hidden">Details</span>
              <span className="hidden sm:inline">View Details</span>
            </>
          ) : (
            <span>View Details</span>
          )}
          <span className="material-symbols-outlined text-[13px] sm:text-[14px]" aria-hidden="true">
            arrow_forward
          </span>
        </Link>

        {canApply && (
          <a
            href={club.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-[10px] sm:text-[11px] leading-4 whitespace-nowrap transition-opacity duration-state-change inline-flex items-center gap-0.5 sm:gap-1 shrink-0"
          >
            <span className="sm:hidden">Apply</span>
            <span className="hidden sm:inline">Apply Now</span>
            <span className="material-symbols-outlined text-[11px] sm:text-[12px]" aria-hidden="true">
              open_in_new
            </span>
          </a>
        )}
      </div>
    </article>
  );
}

export function ClubsPage() {
  const {
    publicClubs,
    publicClubsLoading,
    publicClubsError,
    ensurePublicClubsLoaded,
  } = useAppState();
  const directorySectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    void ensurePublicClubsLoaded();
  }, [ensurePublicClubsLoaded]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [recruitmentFilter, setRecruitmentFilter] = useState<'All' | ClubRecruitmentStatus>('All');
  const [page, setPage] = useState(1);

  const publishedClubs = useMemo(
    () => publicClubs.filter((c) => c.publishState === 'Published'),
    [publicClubs],
  );

  const recruitingNow = useMemo(
    () => publishedClubs.filter((c) => c.recruitmentStatus === 'Recruiting Now').slice(0, 4),
    [publishedClubs],
  );

  const filteredClubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedClubs.filter((c) => {
      if (selectedCategory !== 'All' && (c.category ?? '') !== selectedCategory) return false;
      if (recruitmentFilter !== 'All' && c.recruitmentStatus !== recruitmentFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.category ?? ''} ${c.shortDescription ?? ''} ${c.eligibility ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [publishedClubs, search, selectedCategory, recruitmentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClubs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedClubs = filteredClubs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, selectedCategory, recruitmentFilter]);

  const hasFilters = Boolean(search.trim()) || selectedCategory !== 'All' || recruitmentFilter !== 'All';

  return (
    <PublicLayout>
      {/* Header & Filter Controls */}
      <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
        <div className="max-w-7xl mx-auto px-3 sm:px-gutter-lg py-3 sm:py-5 md:py-gutter-xl flex flex-col gap-2.5 sm:gap-gutter-md">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 sm:gap-gutter-md">
            <div className="flex flex-col gap-0.5 sm:gap-1 max-w-2xl">
              <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-light-primary dark:text-dark-primary">
                VIT-AP University · Student Chapters &amp; Communities
              </span>
              <h1 className="font-headline text-[20px] leading-[1.2] sm:text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Campus Clubs &amp; Communities
              </h1>
              <p className="font-body text-xs sm:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Explore student-run chapters, societies, and open recruitment drives across VIT-AP.
              </p>
            </div>

            <div className="w-full lg:w-96 flex flex-col sm:flex-row gap-1.5 sm:gap-2">
              <label className="relative flex items-center flex-1">
                <span
                  className="material-symbols-outlined text-[17px] sm:text-[18px] text-light-outline dark:text-dark-outline absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  id="club-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search clubs by name or interest..."
                  className="w-full pl-9 pr-3 py-1.5 sm:py-2 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-xs sm:text-body-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>
              <select
                aria-label="Filter by recruitment status"
                value={recruitmentFilter}
                onChange={(e) =>
                  setRecruitmentFilter(e.target.value as 'All' | ClubRecruitmentStatus)
                }
                className="pl-3 pr-9 py-1.5 sm:py-2 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs sm:text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                <option value="All">All Statuses</option>
                {CLUB_RECRUITMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {getPublicRecruitmentLabel(status)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pt-0.5"
            role="group"
            aria-label="Club categories"
          >
            {(['All', ...CLUB_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 px-2.5 sm:px-gutter-md py-1 sm:py-1.5 rounded-full font-label text-[11px] sm:text-label-sm border transition-colors duration-state-change ${
                    active
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                      : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                  }`}
                >
                  {cat === 'All' ? 'All Clubs' : cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-3 sm:px-gutter-lg py-4 sm:py-6 md:py-gutter-xl flex flex-col gap-5 sm:gap-gutter-xl">
        {publicClubsLoading && publishedClubs.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-light-primary dark:text-dark-primary animate-pulse">
              hourglass_top
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading...
            </p>
          </div>
        ) : publicClubsError && publishedClubs.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-error/40 rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-error">cloud_off</span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {publicClubsError}
            </p>
          </div>
        ) : (
          <>
            {!hasFilters && recruitingNow.length > 0 && (
              <section className="flex flex-col gap-2.5 sm:gap-gutter-md">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-success" />
                    <h2 className="font-headline text-base sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Currently Recruiting
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecruitmentFilter('Recruiting Now')}
                    className="font-label text-xs sm:text-label-sm text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap"
                  >
                    Filter open drives →
                  </button>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-gutter-md">
                  {recruitingNow.map((club) => (
                    <PublicClubCard key={`rec_${club.id}`} club={club} />
                  ))}
                </div>
              </section>
            )}

            <section
              ref={directorySectionRef}
              className="flex flex-col gap-2.5 sm:gap-gutter-md scroll-mt-14 md:scroll-mt-20"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-headline text-base sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {hasFilters ? 'Matching Clubs' : 'All Campus Clubs'}
                </h2>
                <span className="font-mono text-xs sm:text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                  {filteredClubs.length} {filteredClubs.length === 1 ? 'club' : 'clubs'}
                </span>
              </div>

              {paginatedClubs.length === 0 ? (
                <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                  <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline">
                    groups
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      {publishedClubs.length === 0 ? 'No clubs published yet' : 'No matching clubs'}
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {publishedClubs.length === 0
                        ? 'Check back soon as administrators publish student chapters and recruitment cycles.'
                        : 'Try clearing one of your active search or recruitment filters.'}
                    </p>
                  </div>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setSelectedCategory('All');
                        setRecruitmentFilter('All');
                      }}
                      className="px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-md"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-gutter-md">
                    {paginatedClubs.map((club) => (
                      <PublicClubCard key={club.id} club={club} />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 pb-1">
                      <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => {
                            setPage((p) => Math.max(1, p - 1));
                            directorySectionRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }}
                          className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs sm:text-label-sm disabled:opacity-40"
                        >
                          Previous
                        </button>
                        <span className="font-mono text-xs sm:text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          Page {safePage} of {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => {
                            setPage((p) => Math.min(totalPages, p + 1));
                            directorySectionRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }}
                          className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs sm:text-label-sm disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
