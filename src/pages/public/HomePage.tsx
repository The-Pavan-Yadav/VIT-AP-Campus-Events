import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { FeaturedCarousel } from '../../components/common/FeaturedCarousel';
import { MobileEventCard } from '../../components/common/MobileEventCard';
import { Modal } from '../../components/common/Modal';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { formatEventCount } from '../../lib/eventFormatting';
import {
  calculateEventLifecycleStatus,
  formatIstShortBannerDate,
  getEventRegistrationState,
} from '../../lib/eventLifecycle';
import { FALLBACK_PUBLIC_FILTER_CATEGORIES } from '../../lib/firestoreData';
import { EventCategory, OdStatus } from '../../types';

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

  useEffect(() => {
    void ensureCollectionLoaded('events');
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | EventCategory>('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'upcoming'>('all');
  const [odFilter, setOdFilter] = useState<'all' | OdStatus>('all');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const filterCategories = useMemo<Array<'All' | EventCategory>>(() => {
    const enabledNames = categories.filter((c) => c.enabled).map((c) => c.name);
    const list = (enabledNames.length > 0 ? enabledNames : FALLBACK_PUBLIC_FILTER_CATEGORIES) as EventCategory[];
    return ['All', ...list];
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
    const q = search.trim().toLowerCase();
    return publishedEvents.filter((ev) => {
      if (selectedCategory !== 'All' && ev.category !== selectedCategory) return false;
      if (dateFilter === 'today' && ev.lifecycleStatus !== 'Happening Today') return false;
      if (dateFilter === 'upcoming' && ev.lifecycleStatus === 'Happening Today') return false;
      if (odFilter !== 'all' && ev.odStatus !== odFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.organizer} ${ev.venue} ${ev.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [publishedEvents, selectedCategory, dateFilter, odFilter, search]);

  const todayEvents = filteredEvents.filter((e) => e.lifecycleStatus === 'Happening Today');
  const closingSoonEvents = filteredEvents.filter((e) => {
    if (e.lifecycleStatus === 'Happening Today') return false;
    return getEventRegistrationState(e, istNow).status === 'closing-soon';
  });
  const upcomingEvents = filteredEvents.filter(
    (e) =>
      e.lifecycleStatus !== 'Happening Today' &&
      getEventRegistrationState(e, istNow).status !== 'closing-soon',
  );

  const hasActiveSheetFilter = dateFilter !== 'all' || odFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('All');
    setDateFilter('all');
    setOdFilter('all');
  };

  return (
    <PublicLayout hideFooterOnMobile>
      {/* ===================== MOBILE VIEW (Compact Native-Style App) ===================== */}
      <div className="md:hidden flex flex-col gap-3.5 pt-3 pb-6">
        {/* Compact Hero + Search & Category Strip */}
        <section className="px-3 flex flex-col gap-2.5">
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
              className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline absolute left-3 pointer-events-none"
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
              className={`w-full h-10 pl-9 ${
                search ? 'pr-[72px]' : 'pr-11'
              } rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[13.5px] leading-5 text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline shadow-[0_1px_2px_rgba(24,24,27,0.03)] hover:border-light-outline/60 dark:hover:border-dark-outline/60 focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/25 focus:outline-none transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-9 inline-flex items-center justify-center w-7 h-7 rounded-md text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50"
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
              className={`absolute right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-md active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50 ${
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
            role="group"
            aria-label="Event categories"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 scroll-px-3 py-1 snap-x"
          >
            {filterCategories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 snap-start h-8 px-3 rounded-full font-label text-[12px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap border active:scale-[0.97] transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50 ${
                    active
                      ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary shadow-[0_1px_2px_rgba(24,24,27,0.12)]'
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
        {featuredEvents.length > 0 && !search && selectedCategory === 'All' && !hasActiveSheetFilter && (
          <FeaturedCarousel
            events={featuredEvents}
            autoplayIntervalSec={featuredConfig.featuredAutoplayIntervalSec}
            variant="mobile"
          />
        )}

        {/* Mobile Feed Sections (YouTube-style 16:9 Rectangular Cards) */}
        {eventsLoading && publishedEvents.length === 0 ? (
          <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-light-primary dark:text-dark-primary animate-pulse">
              hourglass_top
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading...
            </p>
          </div>
        ) : eventsError && publishedEvents.length === 0 ? (
          <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-error">cloud_off</span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {eventsError}
            </p>
          </div>
        ) : publishedEvents.length === 0 ? (
          <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-light-outline dark:text-dark-outline">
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
          <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-light-outline dark:text-dark-outline">
              event_busy
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No campus events match your current filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {todayEvents.length > 0 && (
              <section className="px-3 flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-title text-[14px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    Happening Today
                  </h2>
                  <span className="font-mono text-[10px] leading-4 text-light-primary dark:text-dark-primary">
                    {istTodayLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {todayEvents.map((ev) => (
                    <MobileEventCard key={ev.id} event={ev} />
                  ))}
                </div>
              </section>
            )}

            {closingSoonEvents.length > 0 && (
              <section className="px-3 flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-title text-[14px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    Closing Soon
                  </h2>
                  <span className="font-mono text-[10px] leading-4 text-warning">Action needed</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {closingSoonEvents.map((ev) => (
                    <MobileEventCard key={ev.id} event={ev} />
                  ))}
                </div>
              </section>
            )}

            {upcomingEvents.length > 0 && (
              <section className="px-3 flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-title text-[14px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    Upcoming Events
                  </h2>
                  <Link
                    to="/calendar"
                    className="font-label text-[11px] text-light-primary dark:text-dark-primary"
                  >
                    Calendar →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {upcomingEvents.map((ev) => (
                    <MobileEventCard key={ev.id} event={ev} />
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
                  className="px-4 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
                >
                  {loadingMoreEvents ? 'Loading more events...' : 'Load More Events'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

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
                  onClick={() => setDateFilter(opt.id as 'all' | 'today' | 'upcoming')}
                  className={`px-gutter-md py-1.5 rounded-full font-label text-label-md border ${
                    dateFilter === opt.id
                      ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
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
                  onClick={() => setOdFilter(opt.id as 'all' | OdStatus)}
                  className={`px-gutter-md py-1.5 rounded-full font-label text-label-md border ${
                    odFilter === opt.id
                      ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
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
              className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              Reset all
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Show {formatEventCount(filteredEvents.length)}
            </button>
          </div>
        </div>
      </Modal>

      {/* ===================== DESKTOP / TABLET VIEW (Public Homepage Desktop) ===================== */}
      <div className="hidden md:block">
        {/* Editorial Hero + Search & Filter Controls */}
        <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
          <div className="max-w-[1060px] mx-auto px-6 py-6 lg:py-8 flex flex-col gap-5 lg:gap-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 lg:gap-8">
              <div className="flex flex-col gap-2 max-w-[580px]">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] leading-4 font-medium uppercase tracking-[0.09em] text-light-primary dark:text-dark-primary">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                  />
                  <span>VIT-AP University &middot; Campus Event Discovery</span>
                </span>
                <h1 className="font-display text-[32px] leading-[38px] lg:text-[42px] lg:leading-[46px] font-semibold tracking-[-0.03em] text-light-on-surface dark:text-dark-on-surface">
                  Your campus. Your opportunities.
                </h1>
                <p className="font-body text-[14.5px] leading-[22px] lg:text-[15.5px] lg:leading-[24px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-[520px]">
                  Hackathons, workshops, clubs, and cultural fests across campus — with verified On Duty (OD) status and registration deadlines in one place.
                </p>
              </div>

              <div className="w-full lg:w-[340px] xl:w-[380px] shrink-0">
                <label className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline absolute left-3.5 pointer-events-none"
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
                    className={`w-full h-10 pl-10 ${
                      search ? 'pr-10' : 'pr-4'
                    } rounded-lg bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[13.5px] leading-5 text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline shadow-[0_1px_2px_rgba(24,24,27,0.03)] hover:border-light-outline/60 dark:hover:border-dark-outline/60 focus:bg-light-surface dark:focus:bg-dark-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/25 focus:outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none`}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-md text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  )}
                </label>
              </div>
            </div>

            {/* Category & Quick Filter Row */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <div
                className="flex flex-wrap items-center gap-2 min-w-0"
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
                      className={`inline-flex items-center justify-center h-8 px-3.5 rounded-full font-label text-[12.5px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap border active:scale-[0.97] transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50 focus-visible:ring-offset-1 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface ${
                        active
                          ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary shadow-[0_1px_2px_rgba(24,24,27,0.12)]'
                          : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <div className="relative inline-flex items-center">
                  <select
                    aria-label="Filter by date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | 'upcoming')}
                    className={`appearance-none bg-none h-8 pl-3 pr-8 rounded-lg border font-label text-[12.5px] leading-none font-medium tracking-[-0.01em] cursor-pointer transition-[background-color,border-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50 ${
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
                        : 'text-light-outline dark:text-dark-outline'
                    }`}
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </div>

                <div className="relative inline-flex items-center">
                  <select
                    aria-label="Filter by OD status"
                    value={odFilter}
                    onChange={(e) => setOdFilter(e.target.value as 'all' | OdStatus)}
                    className={`appearance-none bg-none h-8 pl-3 pr-8 rounded-lg border font-label text-[12.5px] leading-none font-medium tracking-[-0.01em] cursor-pointer transition-[background-color,border-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50 ${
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
                        : 'text-light-outline dark:text-dark-outline'
                    }`}
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </div>

                {(search || selectedCategory !== 'All' || dateFilter !== 'all' || odFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-[0.97] transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50 dark:focus-visible:ring-dark-primary/50"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-[1060px] mx-auto px-6 py-7 lg:py-8 flex flex-col gap-10">
          {/* Automatic Featured Events Carousel (Desktop & Tablet) */}
          {featuredEvents.length > 0 &&
            !search &&
            selectedCategory === 'All' &&
            dateFilter === 'all' &&
            odFilter === 'all' && (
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
            <div className="bg-light-surface dark:bg-dark-surface border border-error/40 rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <span className="material-symbols-outlined text-[36px] text-error">cloud_off</span>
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
              <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline">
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
                className="px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-md"
              >
                Submit a Campus Event
              </Link>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline">
                event_busy
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  No matching campus events
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Try clearing one of your active category, date, or OD filters.
                </p>
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-md"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              {(todayEvents.length > 0 || closingSoonEvents.length > 0) && (
                <section className="flex flex-col gap-gutter-md">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Happening Today &amp; Closing Soon
                    </h2>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {formatEventCount(todayEvents.length + closingSoonEvents.length)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 lg:gap-4">
                    {[...todayEvents, ...closingSoonEvents].map((ev) => (
                      <DesktopEventCard key={ev.id} event={ev} />
                    ))}
                  </div>
                </section>
              )}

              {upcomingEvents.length > 0 && (
                <section className="flex flex-col gap-gutter-md">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Upcoming &amp; Recently Announced
                    </h2>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {formatEventCount(upcomingEvents.length)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 lg:gap-4">
                    {upcomingEvents.map((ev) => (
                      <DesktopEventCard key={ev.id} event={ev} />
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
                    className="px-5 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
                  >
                    {loadingMoreEvents ? 'Loading more events...' : 'Load More Events'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
