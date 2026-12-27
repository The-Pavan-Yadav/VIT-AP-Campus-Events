import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { MobileEventCard } from '../../components/common/MobileEventCard';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { OdStatus } from '../../types';

export function SavedEventsPage() {
  const {
    events,
    pastEvents,
    eventsLoading,
    eventsError,
    savedEventIds,
    ensureCollectionLoaded,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('events');
  }, [ensureCollectionLoaded]);
  const [odFilter, setOdFilter] = useState<'all' | OdStatus>('all');

  const allPublished = [...events, ...pastEvents].filter(
    (ev) => ev.publishState === 'Published',
  );
  const savedEvents = allPublished.filter(
    (ev) =>
      savedEventIds.includes(ev.id) &&
      (odFilter === 'all' || ev.odStatus === odFilter),
  );

  return (
    <PublicLayout>
      <div className="max-w-[1060px] mx-auto px-3 md:px-gutter-lg py-3.5 md:py-gutter-xl min-h-[68dvh] flex flex-col gap-3.5 md:gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 md:gap-gutter-md pb-3 md:pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-col gap-0.5 md:gap-1">
            <span className="font-mono text-[10px] md:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
              Personal Shortlist
            </span>
            <h1 className="font-headline text-[20px] leading-7 md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Saved Events
            </h1>
            <p className="font-body text-[13px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Bookmarked events sync across devices for signed-in VIT-AP students.
            </p>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <select
              aria-label="Filter saved events by OD status"
              value={odFilter}
              onChange={(e) => setOdFilter(e.target.value as 'all' | OdStatus)}
              className="h-10 md:h-auto pl-3 pr-9 md:pl-gutter-md md:pr-9 py-1 md:py-gutter-xs rounded-lg md:rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-[16px] md:text-label-md"
            >
              <option value="all">All OD Statuses</option>
              <option value="available">OD Available</option>
              <option value="not-confirmed">OD Not Confirmed</option>
              <option value="none">No OD</option>
            </select>
          </div>
        </div>

        {eventsLoading && allPublished.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md" aria-busy="true">
            <span className="material-symbols-outlined text-[36px] text-light-primary dark:text-dark-primary animate-pulse motion-reduce:animate-none" aria-hidden="true">
              hourglass_top
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading...
            </p>
          </div>
        ) : eventsError && allPublished.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-error/40 rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-error" aria-hidden="true">cloud_off</span>
            <p className="font-body text-body-md text-error">{eventsError}</p>
          </div>
        ) : savedEvents.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md">
            <span className="material-symbols-outlined text-[40px] text-light-outline dark:text-dark-outline">
              bookmark
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                No saved events yet
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                Tap the bookmark icon on any hackathon, workshop, cultural showcase, or sports trial to track deadlines and OD status here.
              </p>
            </div>
            <Link
              to="/"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
            >
              Browse Campus Events
            </Link>
          </div>
        ) : (
          <>
            <div className="md:hidden grid grid-cols-2 gap-2.5">
              {savedEvents.map((ev) => (
                <MobileEventCard key={ev.id} event={ev} />
              ))}
            </div>
            <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-4 gap-3.5 lg:gap-4">
              {savedEvents.map((ev) => (
                <DesktopEventCard key={ev.id} event={ev} />
              ))}
            </div>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
