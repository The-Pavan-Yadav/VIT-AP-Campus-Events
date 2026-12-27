import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { matchesEventCategory } from '../../lib/categoryMatching';
import { matchesSearchQuery } from '../../lib/searchMatching';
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
const CLUBS_STATE_KEY = 'vitap-clubs-state-v1';

interface SavedClubsState {
  search?: string;
  selectedCategory?: string;
  recruitmentFilter?: 'All' | ClubRecruitmentStatus;
  page?: number;
  scrollY?: number;
  categoryScrollLeft?: number;
}

function readSavedClubsState(): SavedClubsState | null {
  try {
    const raw = sessionStorage.getItem(CLUBS_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedClubsState;
  } catch {
    return null;
  }
}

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
    <article className="h-full min-w-0 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/70 dark:hover:border-dark-outline/70 rounded-md p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)] hover:shadow-[0_8px_20px_-6px_rgba(24,24,27,0.10),0_2px_6px_-2px_rgba(24,24,27,0.04)] dark:hover:shadow-[0_10px_24px_-6px_rgba(0,0,0,0.52)] md:hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:md:hover:translate-y-0">
      <div className="flex flex-col gap-1.5 sm:gap-2 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] sm:text-[11px] leading-4 text-light-primary dark:text-dark-primary min-w-0">
            <span
              className="inline-flex items-center justify-center w-5 h-5 rounded-[6px] bg-light-primary-container dark:bg-dark-primary-container border border-light-primary/20 dark:border-dark-primary/25 shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[13px]">
                {getClubCategoryIcon(club.category)}
              </span>
            </span>
            <span className="truncate font-medium">{club.category || 'Campus Club'}</span>
          </span>
          <span
            className={`w-fit shrink-0 px-2 py-0.5 rounded-full border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[10px] leading-4 font-medium whitespace-nowrap ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
          >
            {recruitmentLabel}
          </span>
        </div>

        <Link
          to={`/clubs/${club.id}`}
          className="rounded-sm hover:text-light-primary dark:hover:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 transition-colors duration-200 ease-out motion-reduce:transition-none"
        >
          <h3 className="font-title text-[13.5px] leading-[18px] sm:text-[15.5px] sm:leading-[21px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface line-clamp-2">
            {club.name}
          </h3>
        </Link>

        {club.shortDescription && (
          <p className="font-body text-[12px] leading-[17px] sm:text-[13px] sm:leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
            {club.shortDescription}
          </p>
        )}

        {(dateInfo || club.eligibility) && (
          <div className="flex flex-col gap-0.5 pt-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {dateInfo && (
              <span className="font-mono text-[10.5px] sm:text-[11px] leading-4 tabular-nums truncate">
                {dateInfo}
              </span>
            )}
            {club.eligibility && (
              <span className="font-body text-[11px] sm:text-[12px] leading-4 line-clamp-1">
                {club.eligibility}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
        <Link
          to={`/clubs/${club.id}`}
          className="group/cta py-2 -my-2 font-label text-[12px] sm:text-[12.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary inline-flex items-center gap-1 whitespace-nowrap rounded-sm transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
        >
          {canApply ? (
            <>
              <span className="sm:hidden">Details</span>
              <span className="hidden sm:inline">View Details</span>
            </>
          ) : (
            <span>View Details</span>
          )}
          <span
            className="material-symbols-outlined text-[14px] transition-transform duration-200 ease-out group-hover/cta:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover/cta:translate-x-0"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </Link>

        {canApply && (
          <a
            href={club.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-7 px-2.5 rounded-[7px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.97] font-label text-[11px] leading-none font-medium whitespace-nowrap transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
          >
            <span className="sm:hidden">Apply</span>
            <span className="hidden sm:inline">Apply Now</span>
            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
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
  const navigationType = useNavigationType();
  const directorySectionRef = useRef<HTMLElement | null>(null);
  const categoryStripRef = useRef<HTMLDivElement | null>(null);
  const restoredScrollRef = useRef(false);
  const pendingScrollRef = useRef<{ scrollY: number; catLeft: number } | null>(null);
  const skipPageResetRef = useRef(false);

  const initialSaved = useMemo<SavedClubsState | null>(() => {
    if (navigationType !== 'POP') return null;
    const saved = readSavedClubsState();
    if (saved) {
      pendingScrollRef.current = {
        scrollY: typeof saved.scrollY === 'number' ? saved.scrollY : 0,
        catLeft: typeof saved.categoryScrollLeft === 'number' ? saved.categoryScrollLeft : 0,
      };
      skipPageResetRef.current = true;
    }
    return saved;
  }, [navigationType]);

  useEffect(() => {
    void ensurePublicClubsLoaded();
  }, [ensurePublicClubsLoaded]);

  const [search, setSearch] = useState<string>(() =>
    typeof initialSaved?.search === 'string' ? initialSaved.search : '',
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(() =>
    typeof initialSaved?.selectedCategory === 'string' ? initialSaved.selectedCategory : 'All',
  );
  const [recruitmentFilter, setRecruitmentFilter] = useState<'All' | ClubRecruitmentStatus>(() =>
    initialSaved?.recruitmentFilter &&
    (initialSaved.recruitmentFilter === 'All' ||
      CLUB_RECRUITMENT_STATUSES.includes(initialSaved.recruitmentFilter))
      ? initialSaved.recruitmentFilter
      : 'All',
  );
  const [page, setPage] = useState<number>(() =>
    typeof initialSaved?.page === 'number' && initialSaved.page >= 1 ? initialSaved.page : 1,
  );

  const publishedClubs = useMemo(
    () => publicClubs.filter((c) => c.publishState === 'Published'),
    [publicClubs],
  );

  const recruitingNow = useMemo(
    () => publishedClubs.filter((c) => c.recruitmentStatus === 'Recruiting Now').slice(0, 4),
    [publishedClubs],
  );

  const filteredClubs = useMemo(() => {
    return publishedClubs.filter((c) => {
      if (!matchesEventCategory(c.category, selectedCategory)) return false;
      if (recruitmentFilter !== 'All' && c.recruitmentStatus !== recruitmentFilter) return false;
      return matchesSearchQuery(search, [
        c.name,
        c.category,
        c.shortDescription,
        c.detailedDescription,
        c.activities,
        c.eligibility,
        c.facultyCoordinator,
        c.studentCoordinator,
      ]);
    });
  }, [publishedClubs, search, selectedCategory, recruitmentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClubs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedClubs = filteredClubs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    if (skipPageResetRef.current) {
      skipPageResetRef.current = false;
      return;
    }
    setPage(1);
  }, [search, selectedCategory, recruitmentFilter]);

  const hasSearch = search.trim().length > 0;
  const hasOtherFilters = selectedCategory !== 'All' || recruitmentFilter !== 'All';
  const hasFilters = hasSearch || hasOtherFilters;

  const persistState = useCallback(
    (scrollOverride?: number) => {
      try {
        const payload: SavedClubsState = {
          search,
          selectedCategory,
          recruitmentFilter,
          page,
          scrollY: typeof scrollOverride === 'number' ? scrollOverride : window.scrollY,
          categoryScrollLeft: categoryStripRef.current?.scrollLeft ?? 0,
        };
        sessionStorage.setItem(CLUBS_STATE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota errors
      }
    },
    [page, recruitmentFilter, search, selectedCategory],
  );

  useEffect(() => {
    persistState();
  }, [persistState]);

  useEffect(() => {
    let timer: number | null = null;
    const onScroll = () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        persistState(window.scrollY);
      }, 150);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [persistState]);

  useEffect(() => {
    if (restoredScrollRef.current || !pendingScrollRef.current) return;
    if (publicClubsLoading && publishedClubs.length === 0) return;
    restoredScrollRef.current = true;
    const { scrollY, catLeft } = pendingScrollRef.current;
    pendingScrollRef.current = null;
    window.requestAnimationFrame(() => {
      if (categoryStripRef.current && catLeft > 0) {
        categoryStripRef.current.scrollLeft = catLeft;
      }
      if (scrollY > 0) {
        window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
      }
    });
  }, [publicClubsLoading, publishedClubs.length]);

  const clearSearch = () => setSearch('');
  const resetNonSearchFilters = () => {
    setSelectedCategory('All');
    setRecruitmentFilter('All');
  };
  const resetAllFilters = () => {
    setSearch('');
    resetNonSearchFilters();
  };

  const emptyHeading =
    publishedClubs.length === 0
      ? 'No clubs published yet'
      : hasSearch && hasOtherFilters
        ? `No clubs found for “${search.trim()}” with these filters`
        : hasSearch
          ? `No clubs found for “${search.trim()}”`
          : 'No clubs match your filters';

  const emptyDescription =
    publishedClubs.length === 0
      ? 'Check back soon as administrators publish student chapters and recruitment cycles.'
      : hasSearch && hasOtherFilters
        ? 'Try clearing your search query or resetting the active category or status filter.'
        : hasSearch
          ? 'Check the spelling or try searching by club name, category, or interest.'
          : 'Try adjusting your category or recruitment status filter.';

  return (
    <PublicLayout>
      {/* Header & Filter Controls */}
      <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
        <div className="max-w-7xl mx-auto px-3.5 md:px-4 lg:px-6 py-3 md:py-4 lg:py-5 flex flex-col gap-2.5 md:gap-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-8">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] md:text-[11px] leading-4 uppercase tracking-[0.08em] text-light-primary dark:text-dark-primary">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                />
                <span>VIT-AP University &middot; Student Chapters</span>
              </span>
              <h1 className="font-display text-[22px] leading-[28px] md:text-[32px] md:leading-[38px] font-semibold tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface">
                Campus Clubs &amp; Communities
              </h1>
              <p className="font-body text-[13px] sm:text-[14px] leading-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Explore student-run chapters, societies, and open recruitment drives across VIT-AP.
              </p>
            </div>

            <div className="w-full lg:w-[440px] shrink-0 flex flex-col sm:flex-row gap-2">
              <label className="relative flex items-center flex-1 min-w-0">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  id="club-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search clubs, interests..."
                  aria-label="Search clubs"
                  className={`w-full h-11 md:h-10 pl-9 ${
                    search ? 'pr-9' : 'pr-3.5'
                  } rounded-lg bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-[13.5px] leading-5 text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-on-surface-variant shadow-[0_1px_2px_rgba(24,24,27,0.03)] hover:border-light-outline/60 dark:hover:border-dark-outline/60 focus:bg-light-surface dark:focus:bg-dark-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/25 focus:outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    className="absolute right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </label>

              <div className="relative inline-flex items-center shrink-0">
                <select
                  aria-label="Filter by recruitment status"
                  value={recruitmentFilter}
                  onChange={(e) =>
                    setRecruitmentFilter(e.target.value as 'All' | ClubRecruitmentStatus)
                  }
                  className={`appearance-none bg-none w-full sm:w-auto h-10 pl-3 pr-8 rounded-lg border font-label text-[12.5px] leading-none font-medium cursor-pointer transition-[background-color,border-color,color] duration-200 ease-out motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                    recruitmentFilter !== 'All'
                      ? 'bg-light-primary-container/70 dark:bg-dark-primary-container/50 border-light-primary/40 dark:border-dark-primary/40 text-light-primary dark:text-dark-primary'
                      : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-outline/60 dark:hover:border-dark-outline/60'
                  }`}
                >
                  <option value="All">All Statuses</option>
                  {CLUB_RECRUITMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {getPublicRecruitmentLabel(status)}
                    </option>
                  ))}
                </select>
                <span
                  className={`material-symbols-outlined text-[16px] absolute right-2 pointer-events-none ${
                    recruitmentFilter !== 'All'
                      ? 'text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <div
              ref={categoryStripRef}
              onScroll={() => persistState()}
              className="flex items-center gap-1.5 md:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 scroll-px-3.5 py-1 snap-x md:mx-0 md:px-0 md:scroll-px-0 md:py-0 md:flex-wrap min-w-0"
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
                    className={`shrink-0 snap-start inline-flex items-center justify-center h-8 px-3 md:px-3.5 rounded-full font-label text-[12px] md:text-[12.5px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap border active:scale-[0.97] transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary shadow-[0_1px_2px_rgba(124,29,46,0.22)]'
                        : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {cat === 'All' ? 'All Clubs' : cat}
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex w-[70px] shrink-0 justify-end">
              <button
                type="button"
                onClick={resetAllFilters}
                tabIndex={hasFilters ? 0 : -1}
                aria-hidden={!hasFilters}
                className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg font-label text-[12px] font-medium whitespace-nowrap text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-[0.97] transition-[opacity,background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  hasFilters ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  close
                </span>
                Reset
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-3.5 md:px-4 lg:px-6 pt-5 pb-20 md:py-7 min-h-[75dvh] flex flex-col gap-7 md:gap-9">
        {publicClubsLoading && publishedClubs.length === 0 ? (
          <div className="flex flex-col gap-3.5" aria-busy="true" aria-label="Loading campus clubs">
            <div className="h-7 w-48 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div
                  key={i}
                  className="h-[158px] sm:h-[168px] rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 sm:p-4 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex flex-col gap-2">
                    <div className="h-4 w-2/3 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                    <div className="h-4 w-5/6 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                    <div className="h-3 w-full rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                  </div>
                  <div className="h-3 w-20 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                </div>
              ))}
            </div>
          </div>
        ) : publicClubsError && publishedClubs.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-error/40 rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]">
            <span className="material-symbols-outlined text-[36px] text-error">cloud_off</span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {publicClubsError}
            </p>
          </div>
        ) : (
          <>
            {!hasFilters && recruitingNow.length > 0 && (
              <section className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true" />
                    <h2 className="font-headline text-[18px] md:text-[22px] leading-7 font-semibold tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                      Currently Recruiting
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecruitmentFilter('Recruiting Now')}
                    className="font-label text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap"
                  >
                    Filter open drives →
                  </button>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                  {recruitingNow.map((club) => (
                    <PublicClubCard key={`rec_${club.id}`} club={club} />
                  ))}
                </div>
              </section>
            )}

            <section
              ref={directorySectionRef}
              className="flex flex-col gap-3.5 scroll-mt-14 md:scroll-mt-20"
            >
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-headline text-[18px] md:text-[22px] leading-7 font-semibold tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                  {hasFilters ? 'Matching Clubs' : 'All Campus Clubs'}
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                  {filteredClubs.length} {filteredClubs.length === 1 ? 'club' : 'clubs'}
                </span>
              </div>

              {paginatedClubs.length === 0 ? (
                <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      {hasSearch ? 'search_off' : 'groups'}
                    </span>
                  </span>
                  <div className="flex flex-col gap-1 max-w-md">
                    <h3 className="font-title text-[16px] leading-6 font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {emptyHeading}
                    </h3>
                    <p className="font-body text-[13.5px] leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {emptyDescription}
                    </p>
                  </div>
                  {hasFilters && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {hasSearch && (
                        <button
                          type="button"
                          onClick={clearSearch}
                          className="h-9 px-4 rounded-[8px] bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary hover:opacity-90 font-label text-[12.5px] font-medium transition-opacity duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                        >
                          Clear Search
                        </button>
                      )}
                      {hasOtherFilters && (
                        <button
                          type="button"
                          onClick={resetNonSearchFilters}
                          className={`h-9 px-4 rounded-[8px] font-label text-[12.5px] font-medium transition-[background-color,border-color,opacity] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                            hasSearch
                              ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50'
                              : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary hover:opacity-90'
                          }`}
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                    {paginatedClubs.map((club) => (
                      <PublicClubCard key={club.id} club={club} />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-center sm:justify-between gap-2 pt-2">
                      <div className="flex items-center gap-2">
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
                          className="h-9 px-3.5 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-outline/70 dark:hover:border-dark-outline/70 font-label text-[12.5px] font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                        >
                          Previous
                        </button>
                        <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums px-1">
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
                          className="h-9 px-3.5 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-outline/70 dark:hover:border-dark-outline/70 font-label text-[12.5px] font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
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
