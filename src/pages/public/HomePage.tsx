import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { EventPosterImage } from '../../components/common/EventPosterImage';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { MobileEventCard } from '../../components/common/MobileEventCard';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { formatIstShortBannerDate } from '../../lib/eventLifecycle';
import { FALLBACK_PUBLIC_FILTER_CATEGORIES } from '../../lib/firestoreData';
import { EventCategory, OdStatus } from '../../types';

export function HomePage() {
  const { events, eventsLoading, eventsError, categories, savedEventIds, toggleBookmark } =
    useAppState();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | EventCategory>('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'upcoming'>('all');
  const [odFilter, setOdFilter] = useState<'all' | OdStatus>('all');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  const filterCategories = useMemo<Array<'All' | EventCategory>>(() => {
    const enabledNames = categories.filter((c) => c.enabled).map((c) => c.name);
    const list = (enabledNames.length > 0 ? enabledNames : FALLBACK_PUBLIC_FILTER_CATEGORIES) as EventCategory[];
    return ['All', ...list];
  }, [categories]);

  const istTodayLabel = useMemo(() => formatIstShortBannerDate(), []);

  const publishedEvents = useMemo(
    () =>
      events.filter(
        (e) =>
          e.publishState === 'Published' &&
          e.lifecycleStatus !== 'Cancelled' &&
          e.lifecycleStatus !== 'Completed',
      ),
    [events],
  );

  const featuredEvents = useMemo(
    () => publishedEvents.filter((e) => e.featured),
    [publishedEvents],
  );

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
  const closingSoonEvents = filteredEvents.filter((e) => e.lifecycleStatus === 'Closing Soon');
  const upcomingEvents = filteredEvents.filter(
    (e) => e.lifecycleStatus !== 'Happening Today' && e.lifecycleStatus !== 'Closing Soon',
  );

  const spotlight = featuredEvents[0] ?? publishedEvents[0];
  const hasActiveSheetFilter = dateFilter !== 'all' || odFilter !== 'all';

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setFeaturedIndex(Math.max(0, Math.min(idx, Math.max(0, featuredEvents.length - 1))));
  };

  const goToFeatured = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
    setFeaturedIndex(idx);
  };

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('All');
    setDateFilter('all');
    setOdFilter('all');
  };

  return (
    <PublicLayout hideFooterOnMobile>
      {/* ===================== MOBILE VIEW (Public Homepage Mobile) ===================== */}
      <div className="md:hidden flex flex-col gap-6 pt-4 pb-8">
        {/* Welcome Hero + Full-Width Search & Category Strip */}
        <section className="px-4 flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[11px] leading-4 tracking-wider uppercase text-light-primary dark:text-dark-primary">
              VIT-AP · {istTodayLabel}
            </span>
            <h1 className="font-headline text-headline-lg-mobile font-semibold text-light-on-surface dark:text-dark-on-surface">
              Your campus. Your opportunities.
            </h1>
          </div>

          <div className="relative flex items-center">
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
              placeholder="Search events, clubs, or venues"
              aria-label="Search campus events"
              className="w-full h-11 pl-10 pr-12 rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px] leading-5 text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              aria-label="Open filters"
              className="absolute right-1.5 inline-flex items-center justify-center w-8 h-8 rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 transition-all duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                tune
              </span>
              {hasActiveSheetFilter && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
            {filterCategories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 h-8 px-3.5 rounded-full font-label text-[12px] leading-4 font-medium transition-colors duration-state-change ${
                    active
                      ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
                      : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        {/* Swipeable Featured Events Carousel */}
        {featuredEvents.length > 0 && !search && selectedCategory === 'All' && !hasActiveSheetFilter && (
          <section className="flex flex-col gap-3">
            <div className="px-4 flex items-baseline justify-between">
              <h2 className="font-title text-[16px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                Featured Events
              </h2>
              <span className="font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {featuredIndex + 1} / {featuredEvents.length}
              </span>
            </div>

            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth"
            >
              {featuredEvents.map((ev) => (
                <MobileEventCard key={ev.id} event={ev} slideMode />
              ))}
            </div>

            <div className="flex items-center justify-center gap-1.5" aria-label="Featured event pagination">
              {featuredEvents.map((ev, idx) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => goToFeatured(idx)}
                  aria-label={`Featured slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-state-change ${
                    idx === featuredIndex
                      ? 'w-5 bg-light-primary dark:bg-dark-primary'
                      : 'w-1.5 bg-light-outline-variant dark:bg-dark-outline-variant'
                  }`}
                />
              ))}
            </div>
          </section>
        )}

        {/* Mobile Feed Sections (YouTube-style 16:9 Rectangular Cards) */}
        {eventsLoading && publishedEvents.length === 0 ? (
          <div className="px-4 py-12 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-light-primary dark:text-dark-primary animate-pulse">
              hourglass_top
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading live campus events...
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
              <section className="px-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-title text-[16px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    Happening Today
                  </h2>
                  <span className="font-mono text-[11px] leading-4 text-light-primary dark:text-dark-primary">
                    {istTodayLabel}
                  </span>
                </div>
                <div className="flex flex-col gap-5">
                  {todayEvents.map((ev) => (
                    <MobileEventCard key={ev.id} event={ev} />
                  ))}
                </div>
              </section>
            )}

            {closingSoonEvents.length > 0 && (
              <section className="px-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-title text-[16px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    Closing Soon
                  </h2>
                  <span className="font-mono text-[11px] leading-4 text-warning">Action needed</span>
                </div>
                <div className="flex flex-col gap-5">
                  {closingSoonEvents.map((ev) => (
                    <MobileEventCard key={ev.id} event={ev} />
                  ))}
                </div>
              </section>
            )}

            {upcomingEvents.length > 0 && (
              <section className="px-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-title text-[16px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    Upcoming Events
                  </h2>
                  <Link
                    to="/calendar"
                    className="font-label text-[12px] text-light-primary dark:text-dark-primary"
                  >
                    Calendar
                  </Link>
                </div>
                <div className="flex flex-col gap-5">
                  {upcomingEvents.map((ev) => (
                    <MobileEventCard key={ev.id} event={ev} />
                  ))}
                </div>
              </section>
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
              Show {filteredEvents.length} events
            </button>
          </div>
        </div>
      </Modal>

      {/* ===================== DESKTOP / TABLET VIEW (Public Homepage Desktop) ===================== */}
      <div className="hidden md:block">
        {/* Editorial Hero + Filter Controls */}
        <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
          <div className="max-w-7xl mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm max-w-2xl">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                  VIT-AP University · Campus Event Discovery
                </span>
                <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">
                  Your campus. Your opportunities.
                </h1>
                <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Everything happening across clubs, schools, auditoriums, and sports arenas—with verified On Duty (OD) status and registration deadlines in one place.
                </p>
              </div>

              <div className="w-full lg:w-96 flex flex-col gap-gutter-xs">
                <label className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline absolute left-gutter-md pointer-events-none"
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
                    className="w-full pl-10 pr-gutter-md py-gutter-sm rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Category & Quick Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Event categories">
                {filterCategories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCategory(cat)}
                      className={`inline-flex items-center px-gutter-md py-gutter-xs rounded-full font-label text-label-md border transition-colors duration-state-change ${
                        active
                          ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
                          : 'bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-gutter-sm">
                <select
                  aria-label="Filter by date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | 'upcoming')}
                  className="px-gutter-md py-gutter-xs rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-0"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Happening Today</option>
                  <option value="upcoming">Upcoming</option>
                </select>

                <select
                  aria-label="Filter by OD status"
                  value={odFilter}
                  onChange={(e) => setOdFilter(e.target.value as 'all' | OdStatus)}
                  className="px-gutter-md py-gutter-xs rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-0"
                >
                  <option value="all">All OD Statuses</option>
                  <option value="available">OD Available</option>
                  <option value="not-confirmed">OD Not Confirmed</option>
                  <option value="none">No OD</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-section">
          {/* Featured Event Spotlight */}
          {spotlight && !search && selectedCategory === 'All' && dateFilter === 'all' && odFilter === 'all' && (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Featured Event
                </h2>
                <Link
                  to="/calendar"
                  className="inline-flex items-center gap-1 font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
                >
                  View full calendar
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                <Link
                  to={`/events/${spotlight.id}`}
                  className="lg:col-span-5 relative aspect-[2/3] max-h-[540px] w-full flex items-center justify-center bg-light-surface-container dark:bg-dark-surface-container border-b lg:border-b-0 lg:border-r border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
                >
                  <EventPosterImage
                    src={spotlight.posterUrl}
                    alt={spotlight.title}
                    className="w-full h-full object-contain"
                  />
                </Link>

                <div className="lg:col-span-7 p-gutter-lg flex flex-col justify-between gap-gutter-lg">
                  <div className="flex flex-col gap-gutter-md">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                        {spotlight.category}
                      </span>
                      <LifecycleBadge status={spotlight.lifecycleStatus} />
                      <OdBadge status={spotlight.odStatus} />
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <h3 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                        {spotlight.title}
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {spotlight.organizer}
                      </p>
                    </div>

                    <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-3">
                      {spotlight.description}
                    </p>

                    <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Date &amp; Time
                        </span>
                        <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {spotlight.dateLabel} · {spotlight.timeLabel}
                        </span>
                      </div>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Venue
                        </span>
                        <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                          {spotlight.venue}
                        </span>
                      </div>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Registration Deadline
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {spotlight.registrationDeadline}
                        </span>
                      </div>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Prize Pool / Entry
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {spotlight.prizeOrFee}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <Link
                      to={`/events/${spotlight.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity duration-state-change font-label text-label-lg"
                    >
                      Register Now
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(spotlight.id)}
                      aria-label="Save featured event"
                      className={`inline-flex items-center justify-center w-10 h-10 rounded border transition-colors duration-state-change ${
                        savedEventIds.includes(spotlight.id)
                          ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[18px] ${
                          savedEventIds.includes(spotlight.id) ? 'material-symbols-filled' : ''
                        }`}
                      >
                        bookmark
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Loading / Error / Empty States */}
          {eventsLoading && publishedEvents.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <span className="material-symbols-outlined text-[36px] text-light-primary dark:text-dark-primary animate-pulse">
                hourglass_top
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Loading live campus events from Cloud Firestore...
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
                      {todayEvents.length + closingSoonEvents.length} events
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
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
                      {upcomingEvents.length} events
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                    {upcomingEvents.map((ev) => (
                      <DesktopEventCard key={ev.id} event={ev} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
