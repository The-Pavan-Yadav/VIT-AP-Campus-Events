import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { FeaturedCarousel } from '../../components/common/FeaturedCarousel';
import { MobileEventCard } from '../../components/common/MobileEventCard';
import { Modal } from '../../components/common/Modal';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { dedupeFilterCategories, matchesEventCategory } from '../../lib/categoryMatching';
import { matchesSearchQuery } from '../../lib/searchMatching';
import { formatEventCount } from '../../lib/eventFormatting';
import {
  calculateEventLifecycleStatus,
  formatIstShortBannerDate,
  getEventRegistrationState,
} from '../../lib/eventLifecycle';
import { FALLBACK_PUBLIC_FILTER_CATEGORIES } from '../../lib/firestoreData';
import { EventCategory, OdStatus } from '../../types';

const HOME_STATE_KEY = 'vitap-home-state-v1';

interface SavedHomeState {
  search?: string;
  selectedCategory?: 'All' | EventCategory;
  dateFilter?: 'all' | 'today' | 'upcoming';
  odFilter?: 'all' | OdStatus;
  scrollY?: number;
  categoryScrollLeft?: number;
}

function readSavedHomeState(): SavedHomeState | null {
  try {
    const raw = sessionStorage.getItem(HOME_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedHomeState;
  } catch {
    return null;
  }
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function HomePage() {
  const {
    events,
    eventsLoading,
    eventsError,
    hasMoreEvents,
    loadingMoreEvents,
    loadMoreEvents,
    categories,
    featuredConfig,
    orderedFeaturedEvents,
    ensureCollectionLoaded,
  } = useAppState();
  const navigationType = useNavigationType();
  const isDesktop = useIsDesktop();
  const mobileCategoryRef = useRef<HTMLDivElement | null>(null);
  const restoredScrollRef = useRef(false);
  const pendingScrollRef = useRef<{ scrollY: number; catLeft: number } | null>(null);

  // Restore saved state synchronously ONLY on browser Back/Forward (POP)
  const initialSaved = useMemo<SavedHomeState | null>(() => {
    if (navigationType !== 'POP') return null;
    const saved = readSavedHomeState();
    if (saved && (typeof saved.scrollY === 'number' || typeof saved.categoryScrollLeft === 'number')) {
      pendingScrollRef.current = {
        scrollY: typeof saved.scrollY === 'number' ? saved.scrollY : 0,
        catLeft: typeof saved.categoryScrollLeft === 'number' ? saved.categoryScrollLeft : 0,
      };
    }
    return saved;
  }, [navigationType]);

  useEffect(() => {
    void ensureCollectionLoaded('events');
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded]);

  const [search, setSearch] = useState<string>(() =>
    typeof initialSaved?.search === 'string' ? initialSaved.search : '',
  );
  const [selectedCategory, setSelectedCategory] = useState<'All' | EventCategory>(() =>
    initialSaved?.selectedCategory ? initialSaved.selectedCategory : 'All',
  );
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'upcoming'>(() =>
    initialSaved?.dateFilter === 'today' || initialSaved?.dateFilter === 'upcoming'
      ? initialSaved.dateFilter
      : 'all',
  );
  const [odFilter, setOdFilter] = useState<'all' | OdStatus>(() =>
    initialSaved?.odFilter === 'available' ||
    initialSaved?.odFilter === 'not-confirmed' ||
    initialSaved?.odFilter === 'none'
      ? initialSaved.odFilter
      : 'all',
  );
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const filterCategories = useMemo<Array<'All' | EventCategory>>(() => {
    const enabledNames = categories.filter((c) => c.enabled).map((c) => c.name);
    const list = (enabledNames.length > 0 ? enabledNames : FALLBACK_PUBLIC_FILTER_CATEGORIES) as EventCategory[];
    return ['All', ...dedupeFilterCategories(list)];
  }, [categories]);

  const istNow = useIstClock();
  const istTodayLabel = useMemo(() => formatIstShortBannerDate(istNow), [istNow]);

  const publishedEvents = useMemo(
    () =>
      events
        .map((e) => {
          const liveLifecycle = calculateEventLifecycleStatus(e, istNow);
          return liveLifecycle === e.lifecycleStatus ? e : { ...e, lifecycleStatus: liveLifecycle };
        })
        .filter(
          (e) =>
            e.publishState === 'Published' &&
            e.lifecycleStatus !== 'Cancelled' &&
            e.lifecycleStatus !== 'Completed',
        ),
    [events, istNow],
  );

  const featuredEvents = orderedFeaturedEvents;

  const filteredEvents = useMemo(() => {
    return publishedEvents.filter((ev) => {
      if (!matchesEventCategory(ev.category, selectedCategory)) return false;
      if (dateFilter === 'today' && ev.lifecycleStatus !== 'Happening Today') return false;
      if (dateFilter === 'upcoming' && ev.lifecycleStatus === 'Happening Today') return false;
      if (odFilter !== 'all' && ev.odStatus !== odFilter) return false;
      if (
        !matchesSearchQuery(search, [
          ev.title,
          ev.organizer,
          ev.venue,
          ev.category,
          ev.tags,
          ev.shortDescription,
          ev.description,
          ev.dateLabel,
        ])
      ) {
        return false;
      }
      return true;
    });
  }, [publishedEvents, selectedCategory, dateFilter, odFilter, search]);

  const { todayEvents, closingSoonEvents, upcomingEvents } = useMemo(() => {
    const today = [];
    const closing = [];
    const upcoming = [];
    for (const ev of filteredEvents) {
      if (ev.lifecycleStatus === 'Happening Today') {
        today.push(ev);
      } else if (getEventRegistrationState(ev, istNow).status === 'closing-soon') {
        closing.push(ev);
      } else {
        upcoming.push(ev);
      }
    }
    return { todayEvents: today, closingSoonEvents: closing, upcomingEvents: upcoming };
  }, [filteredEvents, istNow]);

  const hasSearch = search.trim().length > 0;
  const hasOtherFilters =
    selectedCategory !== 'All' || dateFilter !== 'all' || odFilter !== 'all';
  const hasActiveSheetFilter = dateFilter !== 'all' || odFilter !== 'all';
  const hasAnyFilter = hasSearch || hasOtherFilters;

  const persistState = useCallback(
    (scrollOverride?: number) => {
      try {
        const payload: SavedHomeState = {
          search,
          selectedCategory,
          dateFilter,
          odFilter,
          scrollY: typeof scrollOverride === 'number' ? scrollOverride : window.scrollY,
          categoryScrollLeft: mobileCategoryRef.current?.scrollLeft ?? 0,
        };
        sessionStorage.setItem(HOME_STATE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota errors
      }
    },
    [dateFilter, odFilter, search, selectedCategory],
  );

  const lastKnownScrollYRef = useRef<number>(
    initialSaved && typeof initialSaved.scrollY === 'number' ? initialSaved.scrollY : 0,
  );
  const eventsSeenLoadingOrPopulatedRef = useRef<boolean>(
    eventsLoading || publishedEvents.length > 0,
  );
  useEffect(() => {
    if (eventsLoading || publishedEvents.length > 0) {
      eventsSeenLoadingOrPopulatedRef.current = true;
    }
  }, [eventsLoading, publishedEvents.length]);

  // Persist filters and search immediately; never overwrite a pending Back-navigation scrollY on mount.
  useEffect(() => {
    if (pendingScrollRef.current && !restoredScrollRef.current) return;
    persistState();
  }, [persistState]);

  useEffect(() => {
    let timer: number | null = null;
    const onScroll = () => {
      lastKnownScrollYRef.current = window.scrollY;
      if (pendingScrollRef.current && !restoredScrollRef.current) return;
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        persistState(lastKnownScrollYRef.current);
      }, 150);
    };
    const flushScroll = () => {
      if (pendingScrollRef.current && !restoredScrollRef.current) return;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      persistState(lastKnownScrollYRef.current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', flushScroll);
    return () => {
      flushScroll();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', flushScroll);
    };
  }, [persistState]);

  // Restore scroll positions only after event content is rendered on Back/Forward (POP) navigation
  useEffect(() => {
    if (restoredScrollRef.current || !pendingScrollRef.current) return;
    if (publishedEvents.length === 0) {
      // Wait for initial fetch to start/complete before giving up on scroll restoration.
      if (eventsLoading || !eventsSeenLoadingOrPopulatedRef.current) return;
    }
    const { scrollY, catLeft } = pendingScrollRef.current;
    restoredScrollRef.current = true;
    pendingScrollRef.current = null;
    const rafId = window.requestAnimationFrame(() => {
      if (mobileCategoryRef.current && catLeft > 0) {
        mobileCategoryRef.current.scrollLeft = catLeft;
      }
      if (scrollY > 0) {
        window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
        lastKnownScrollYRef.current = scrollY;
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [eventsLoading, publishedEvents.length]);

  const clearSearch = () => setSearch('');
  const resetNonSearchFilters = () => {
    setSelectedCategory('All');
    setDateFilter('all');
    setOdFilter('all');
  };
  const resetFilters = () => {
    setSearch('');
    resetNonSearchFilters();
  };

  const renderContextualEmptyState = (compact: boolean) => {
    const queryDisplay = search.trim();
    const heading =
      hasSearch && hasOtherFilters
        ? `No events found for “${queryDisplay}” with these filters`
        : hasSearch
          ? `No events found for “${queryDisplay}”`
          : 'No events match your filters';
    const description =
      hasSearch && hasOtherFilters
        ? 'Try clearing your search query or resetting the active category, date, or OD filters.'
        : hasSearch
          ? 'Check the spelling or try a different keyword such as a club name or venue.'
          : 'Try adjusting your category, date window, or OD status filter.';

    return (
      <div
        className={`bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md ${
          compact ? 'mx-3 px-4 py-10' : 'p-10'
        } text-center flex flex-col items-center gap-3 shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]`}
      >
        <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            {hasSearch ? 'search_off' : 'filter_alt_off'}
          </span>
        </span>
        <div className="flex flex-col gap-1 max-w-md">
          <h2 className="font-title text-[16px] leading-6 font-semibold text-light-on-surface dark:text-dark-on-surface">
            {heading}
          </h2>
          <p className="font-body text-[13.5px] leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {description}
          </p>
        </div>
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
      </div>
    );
  };

  return (
    <PublicLayout hideFooterOnMobile>
      {!isDesktop ? (
        /* ===================== MOBILE VIEW (Compact Native-Style App) ===================== */
        <div className="flex flex-col gap-3 pt-2.5 pb-6">
          {/* Compact Hero + Search & Category Strip */}
          <section className="px-3 flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] leading-4 font-medium tracking-[0.08em] uppercase text-light-primary dark:text-dark-primary">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                />
                <span>VIT-AP &middot; {istTodayLabel}</span>
              </span>
              <h1 className="font-headline text-[21px] leading-[27px] sm:text-[23px] sm:leading-[29px] font-semibold tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface">
                Your campus. Your opportunities.
              </h1>
            </div>

            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search events, clubs, venues..."
                aria-label="Search campus events"
                className={`w-full h-11 pl-9 ${
                  search ? 'pr-[76px]' : 'pr-11'
                } rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant/85 dark:border-dark-outline-variant text-[16px] leading-5 font-normal text-light-on-surface dark:text-dark-on-surface placeholder:text-[14px] placeholder:font-normal placeholder:text-light-outline dark:placeholder:text-dark-on-surface-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary/35 dark:focus:ring-dark-primary/35 focus:outline-none transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none`}
              />
              {search && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-9 inline-flex items-center justify-center w-8 h-8 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                aria-label="Open filters"
                className={`absolute right-1 inline-flex items-center justify-center w-8 h-8 rounded-md active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  hasActiveSheetFilter
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary border border-light-primary/30 dark:border-dark-primary/30'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  tune
                </span>
                {hasActiveSheetFilter && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary ring-2 ring-light-surface dark:ring-dark-surface" />
                )}
              </button>
            </div>

            <div
              ref={mobileCategoryRef}
              onScroll={() => persistState()}
              role="group"
              aria-label="Event categories"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 scroll-px-3 py-0.5 snap-x"
            >
              {filterCategories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 snap-start h-8 px-3 rounded-full font-label text-[12px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap border active:scale-[0.97] transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none relative after:absolute after:-inset-y-1.5 after:inset-x-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary shadow-[0_1px_2px_rgba(124,29,46,0.22)]'
                        : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:border-light-outline/60 dark:hover:border-dark-outline/60'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Automatic Swipeable Featured Events Carousel */}
          {featuredEvents.length > 0 && !hasAnyFilter && (
            <FeaturedCarousel
              events={featuredEvents}
              autoplayIntervalSec={featuredConfig.featuredAutoplayIntervalSec}
              variant="mobile"
            />
          )}

          {/* Mobile Feed Sections */}
          {eventsLoading && publishedEvents.length === 0 ? (
            <div className="px-3 grid grid-cols-2 gap-2.5 min-h-[56vh]" aria-busy="true" aria-label="Loading events">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
                >
                  <div className="aspect-[2/3] w-full bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                  <div className="p-2 flex flex-col gap-2">
                    <div className="h-3 w-2/3 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                    <div className="h-4 w-full rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                    <div className="h-9 w-full rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                  </div>
                </div>
              ))}
            </div>
          ) : eventsError && publishedEvents.length === 0 ? (
            <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[32px] text-light-error dark:text-dark-error">cloud_off</span>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {eventsError}
              </p>
            </div>
          ) : publishedEvents.length === 0 ? (
            <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                event_available
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No published campus events right now. Check back soon or submit an event.
              </p>
              <Link
                to="/submit-event"
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Submit an Event
              </Link>
            </div>
          ) : filteredEvents.length === 0 ? (
            renderContextualEmptyState(true)
          ) : (
            <>
              {todayEvents.length > 0 && (
                <section className="px-3 flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h2 className="font-title text-[14.5px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                        Happening Today
                      </h2>
                      <span className="font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatEventCount(todayEvents.length)}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] leading-4 text-light-primary dark:text-dark-primary shrink-0">
                      {istTodayLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {todayEvents.map((ev, idx) => (
                      <MobileEventCard key={ev.id} event={ev} priority={idx === 0 && featuredEvents.length === 0} />
                    ))}
                  </div>
                </section>
              )}

              {closingSoonEvents.length > 0 && (
                <section className="px-3 flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h2 className="font-title text-[14.5px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                        Closing Soon
                      </h2>
                      <span className="font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatEventCount(closingSoonEvents.length)}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] leading-4 text-warning dark:text-dark-on-warning-container shrink-0">
                      Action needed
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {closingSoonEvents.map((ev, idx) => (
                      <MobileEventCard key={ev.id} event={ev} priority={idx === 0 && featuredEvents.length === 0 && todayEvents.length === 0} />
                    ))}
                  </div>
                </section>
              )}

              {upcomingEvents.length > 0 && (
                <section className="px-3 flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h2 className="font-title text-[14.5px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                        Upcoming Events
                      </h2>
                      <span className="font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatEventCount(upcomingEvents.length)}
                      </span>
                    </div>
                    <Link
                      to="/calendar"
                      className="inline-flex items-center py-2 -my-2 px-1 font-label text-[12px] font-medium text-light-primary dark:text-dark-primary shrink-0"
                    >
                      Calendar →
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {upcomingEvents.map((ev, idx) => (
                      <MobileEventCard
                        key={ev.id}
                        event={ev}
                        priority={
                          idx === 0 &&
                          featuredEvents.length === 0 &&
                          todayEvents.length === 0 &&
                          closingSoonEvents.length === 0
                        }
                      />
                    ))}
                  </div>
                </section>
              )}

              {hasMoreEvents && (
                <div className="px-3 pt-1 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreEvents}
                    onClick={() => void loadMoreEvents()}
                    className="px-4 py-2 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
                  >
                    {loadingMoreEvents ? 'Loading more events...' : 'Load More Events'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* ===================== DESKTOP / TABLET VIEW (Public Homepage Desktop) ===================== */
        <div>
          {/* Compact Editorial Hero + Unified Search & Filter Bar */}
          <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
            <div className="max-w-7xl mx-auto px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3.5 lg:gap-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-8">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] leading-4 font-medium uppercase tracking-[0.08em] text-light-primary dark:text-dark-primary">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                    />
                    <span>VIT-AP University &middot; Campus Event Discovery</span>
                  </span>
                  <h1 className="font-display text-[28px] leading-[34px] lg:text-[34px] lg:leading-[40px] font-semibold tracking-[-0.03em] text-light-on-surface dark:text-dark-on-surface">
                    Your campus. Your opportunities.
                  </h1>
                  <p className="font-body text-[14px] leading-[21px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Hackathons, workshops, clubs, and cultural fests with verified OD status and registration deadlines.
                  </p>
                </div>

                <div className="w-full lg:w-[340px] xl:w-[380px] shrink-0">
                  <label className="relative flex items-center">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 pointer-events-none"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search hackathons, clubs, venues..."
                      aria-label="Search campus events"
                      className={`w-full h-[42px] pl-10 ${
                        search ? 'pr-10' : 'pr-4'
                      } rounded-lg bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13.5px] leading-5 text-light-on-surface dark:text-dark-on-surface placeholder:font-normal placeholder:text-light-outline dark:placeholder:text-dark-on-surface-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 focus:bg-light-surface dark:focus:bg-dark-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary/35 dark:focus:ring-dark-primary/35 focus:outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none`}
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
                </div>
              </div>

              {/* Category & Quick Filter Row — fixed-width Reset slot prevents layout shift */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <div
                  className="flex flex-wrap items-center gap-1.5 lg:gap-2 min-w-0"
                  role="group"
                  aria-label="Event categories"
                >
                  {filterCategories.map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedCategory(cat)}
                        className={`inline-flex items-center justify-center h-8 px-3.5 rounded-full font-label text-[12.5px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap border active:scale-[0.97] transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-1 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary shadow-[0_1px_2px_rgba(124,29,46,0.22)]'
                            : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 hover:text-light-on-surface dark:hover:text-dark-on-surface'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-nowrap lg:justify-end">
                  {/* Reset sits LEFT of dropdowns so both dropdowns stay right-aligned with the search field (0px gap) and never shift */}
                  <button
                    type="button"
                    onClick={resetFilters}
                    tabIndex={hasAnyFilter ? 0 : -1}
                    aria-hidden={!hasAnyFilter}
                    className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg font-label text-[12px] font-medium whitespace-nowrap text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-[0.97] transition-[opacity,background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                      hasAnyFilter ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                    Reset
                  </button>

                  <div className="relative inline-flex items-center shrink-0">
                    <select
                      aria-label="Filter by date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | 'upcoming')}
                      className={`appearance-none bg-none h-8 pl-3 pr-8 rounded-lg border font-label text-[12.5px] leading-none font-medium tracking-[-0.01em] cursor-pointer transition-[background-color,border-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                        dateFilter !== 'all'
                          ? 'bg-light-primary-container/70 dark:bg-dark-primary-container/50 border-light-primary/40 dark:border-dark-primary/40 text-light-primary dark:text-dark-primary'
                          : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-outline/60 dark:hover:border-dark-outline/60'
                      }`}
                    >
                      <option value="all">All Dates</option>
                      <option value="today">Happening Today</option>
                      <option value="upcoming">Upcoming</option>
                    </select>
                    <span
                      className={`material-symbols-outlined text-[16px] absolute right-2 pointer-events-none ${
                        dateFilter !== 'all'
                          ? 'text-light-primary dark:text-dark-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                  </div>

                  <div className="relative inline-flex items-center shrink-0">
                    <select
                      aria-label="Filter by OD status"
                      value={odFilter}
                      onChange={(e) => setOdFilter(e.target.value as 'all' | OdStatus)}
                      className={`appearance-none bg-none h-8 pl-3 pr-8 rounded-lg border font-label text-[12.5px] leading-none font-medium tracking-[-0.01em] cursor-pointer transition-[background-color,border-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                        odFilter !== 'all'
                          ? 'bg-light-primary-container/70 dark:bg-dark-primary-container/50 border-light-primary/40 dark:border-dark-primary/40 text-light-primary dark:text-dark-primary'
                          : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-outline/60 dark:hover:border-dark-outline/60'
                      }`}
                    >
                      <option value="all">All OD Statuses</option>
                      <option value="available">OD Available</option>
                      <option value="not-confirmed">OD Not Confirmed</option>
                      <option value="none">No OD</option>
                    </select>
                    <span
                      className={`material-symbols-outlined text-[16px] absolute right-2 pointer-events-none ${
                        odFilter !== 'all'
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
            </div>
          </section>

          <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 lg:py-7 flex flex-col gap-9">
            {/* Automatic Featured Events Carousel (Desktop & Tablet) */}
            {featuredEvents.length > 0 && !hasAnyFilter && (
              <FeaturedCarousel
                events={featuredEvents}
                autoplayIntervalSec={featuredConfig.featuredAutoplayIntervalSec}
                variant="desktop"
              />
            )}

            {/* Loading / Error / Empty States */}
            {eventsLoading && publishedEvents.length === 0 ? (
              <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <span className="material-symbols-outlined text-[36px] text-light-primary dark:text-dark-primary animate-pulse">
                  hourglass_top
                </span>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Loading...
                </p>
              </div>
            ) : eventsError && publishedEvents.length === 0 ? (
              <div className="bg-light-surface dark:bg-dark-surface border border-light-error/40 dark:border-dark-error/40 rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <span className="material-symbols-outlined text-[36px] text-light-error dark:text-dark-error">cloud_off</span>
                <div className="flex flex-col gap-1">
                  <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Unable to load campus events
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {eventsError}
                  </p>
                </div>
              </div>
            ) : publishedEvents.length === 0 ? (
              <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  event_available
                </span>
                <div className="flex flex-col gap-1">
                  <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    No published events yet
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Published campus events from VIT-AP clubs and departments will appear here live.
                  </p>
                </div>
                <Link
                  to="/submit-event"
                  className="px-gutter-md py-gutter-sm rounded-[8px] bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-md"
                >
                  Submit a Campus Event
                </Link>
              </div>
            ) : filteredEvents.length === 0 ? (
              renderContextualEmptyState(false)
            ) : (
              <>
                {(todayEvents.length > 0 || closingSoonEvents.length > 0) && (
                  <section className="flex flex-col gap-4">
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="font-headline text-[22px] leading-7 font-semibold tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                        Happening Today &amp; Closing Soon
                      </h2>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[11.5px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatEventCount(todayEvents.length + closingSoonEvents.length)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">
                      {[...todayEvents, ...closingSoonEvents].map((ev, idx) => (
                        <DesktopEventCard key={ev.id} event={ev} priority={idx === 0 && featuredEvents.length === 0} />
                      ))}
                    </div>
                  </section>
                )}

                {upcomingEvents.length > 0 && (
                  <section className="flex flex-col gap-4">
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="font-headline text-[22px] leading-7 font-semibold tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                        Upcoming &amp; Recently Announced
                      </h2>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[11.5px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatEventCount(upcomingEvents.length)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">
                      {upcomingEvents.map((ev, idx) => (
                        <DesktopEventCard
                          key={ev.id}
                          event={ev}
                          priority={
                            idx === 0 &&
                            featuredEvents.length === 0 &&
                            todayEvents.length === 0 &&
                            closingSoonEvents.length === 0
                          }
                        />
                      ))}
                    </div>
                  </section>
                )}

                {hasMoreEvents && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMoreEvents}
                      onClick={() => void loadMoreEvents()}
                      className="px-5 py-2 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
                    >
                      {loadingMoreEvents ? 'Loading more events...' : 'Load More Events'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile Filter Sheet Modal */}
      <Modal
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Events"
        subtitle="Refine by schedule window or On Duty (OD) availability"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Date Window
            </span>
            <div className="flex flex-wrap gap-gutter-sm">
              {[
                { id: 'all', label: 'Any Date' },
                { id: 'today', label: 'Happening Today' },
                { id: 'upcoming', label: 'Upcoming' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={dateFilter === opt.id}
                  onClick={() => setDateFilter(opt.id as 'all' | 'today' | 'upcoming')}
                  className={`min-h-[38px] px-3.5 py-2 rounded-full font-label text-label-md border active:scale-[0.97] transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                    dateFilter === opt.id
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              On Duty (OD) Status
            </span>
            <div className="flex flex-wrap gap-gutter-sm">
              {[
                { id: 'all', label: 'All' },
                { id: 'available', label: 'OD Available' },
                { id: 'not-confirmed', label: 'OD Not Confirmed' },
                { id: 'none', label: 'No OD' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={odFilter === opt.id}
                  onClick={() => setOdFilter(opt.id as 'all' | OdStatus)}
                  className={`min-h-[38px] px-3.5 py-2 rounded-full font-label text-label-md border active:scale-[0.97] transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                    odFilter === opt.id
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[40px] px-2 -ml-2 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
            >
              Reset all
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md active:scale-[0.98] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
            >
              Show {formatEventCount(filteredEvents.length)}
            </button>
          </div>
        </div>
      </Modal>
    </PublicLayout>
  );
}
