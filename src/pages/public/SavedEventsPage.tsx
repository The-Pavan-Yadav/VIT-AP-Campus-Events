import { useEffect, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { MobileEventCard } from '../../components/common/MobileEventCard';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { formatEventCount } from '../../lib/eventFormatting';
import { OdStatus } from '../../types';

const SAVED_STATE_KEY = 'vitap-saved-events-state-v1';

function readSavedOdFilter(): 'all' | OdStatus {
  try {
    const raw = sessionStorage.getItem(SAVED_STATE_KEY);
    if (!raw) return 'all';
    const parsed = JSON.parse(raw) as { odFilter?: string };
    if (
      parsed.odFilter === 'available' ||
      parsed.odFilter === 'not-confirmed' ||
      parsed.odFilter === 'none'
    ) {
      return parsed.odFilter;
    }
  } catch {
    // Ignore storage errors
  }
  return 'all';
}

export function SavedEventsPage() {
  const {
    events,
    pastEvents,
    eventsLoading,
    eventsError,
    savedEventIds,
    ensureCollectionLoaded,
    refreshData,
  } = useAppState();
  const { user: studentUser, isStudent, emailVerified } = useStudentAuth();
  const navigationType = useNavigationType();

  useEffect(() => {
    void ensureCollectionLoaded('events');
  }, [ensureCollectionLoaded]);

  const [odFilter, setOdFilter] = useState<'all' | OdStatus>(() =>
    navigationType === 'POP' ? readSavedOdFilter() : 'all',
  );
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(SAVED_STATE_KEY, JSON.stringify({ odFilter }));
    } catch {
      // Ignore storage errors
    }
  }, [odFilter]);

  const isSignedInStudent = Boolean(studentUser && isStudent && emailVerified);

  const allPublishedById = new Map<string, (typeof events)[number]>();
  for (const ev of [...events, ...pastEvents]) {
    if (ev.publishState === 'Published') {
      allPublishedById.set(ev.id, ev);
    }
  }
  const allPublished = Array.from(allPublishedById.values());

  // Separate all saved events from filtered saved events so active filters never falsely show "No saved events yet".
  const allSavedEvents = allPublished.filter((ev) => savedEventIds.includes(ev.id));
  const filteredSavedEvents = allSavedEvents.filter(
    (ev) => odFilter === 'all' || ev.odStatus === odFilter,
  );
  const hasActiveFilter = odFilter !== 'all';

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await refreshData('public');
    } finally {
      setRetrying(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-[1060px] mx-auto px-3 md:px-gutter-lg py-3.5 md:py-gutter-xl min-h-[68dvh] flex flex-col gap-3.5 md:gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 md:gap-gutter-md pb-3 md:pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-col gap-0.5 md:gap-1">
            <span className="font-mono text-[10px] md:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
              Personal Shortlist
            </span>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h1 className="font-headline text-[20px] leading-7 md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Saved Events
              </h1>
              {allSavedEvents.length > 0 && (
                <span className="font-mono text-[11px] md:text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {hasActiveFilter
                    ? `${filteredSavedEvents.length} of ${formatEventCount(allSavedEvents.length)}`
                    : formatEventCount(allSavedEvents.length)}
                </span>
              )}
            </div>
            <p className="font-body text-[13px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isSignedInStudent ? (
                'Bookmarked events sync across devices with your student account.'
              ) : (
                <>
                  Guest bookmarks are kept for this session.{' '}
                  <Link
                    to="/student/login"
                    className="font-medium text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Sign in
                  </Link>{' '}
                  to sync them across devices.
                </>
              )}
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
          <div
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md"
            aria-busy="true"
          >
            <span
              className="material-symbols-outlined text-[36px] text-light-primary dark:text-dark-primary animate-pulse motion-reduce:animate-none"
              aria-hidden="true"
            >
              hourglass_top
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading...
            </p>
          </div>
        ) : eventsError && allPublished.length === 0 ? (
          <div
            role="alert"
            className="bg-light-surface dark:bg-dark-surface border border-light-error/40 dark:border-dark-error/40 rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md"
          >
            <span className="material-symbols-outlined text-[36px] text-light-error dark:text-dark-error" aria-hidden="true">
              cloud_off
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Unable to load saved events
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                {eventsError}
              </p>
            </div>
            <button
              type="button"
              disabled={retrying}
              onClick={() => void handleRetry()}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-primary dark:text-dark-primary hover:border-light-primary/50 dark:hover:border-dark-primary/50 disabled:opacity-50"
            >
              {retrying ? 'Retrying...' : 'Try Again'}
            </button>
          </div>
        ) : allSavedEvents.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-[40px] text-light-outline dark:text-dark-outline"
              aria-hidden="true"
            >
              bookmark
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                No saved events yet
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                Save events you&apos;re interested in to find them here and keep track of deadlines and OD status.
              </p>
            </div>
            <Link
              to="/"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
            >
              Browse Campus Events
            </Link>
          </div>
        ) : filteredSavedEvents.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl min-h-[264px] text-center flex flex-col items-center justify-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-[40px] text-light-outline dark:text-dark-outline"
              aria-hidden="true"
            >
              filter_alt_off
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                No saved events match your filters
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                You have {formatEventCount(allSavedEvents.length)} saved. Try changing your OD filter or clearing your filters.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOdFilter('all')}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            <div className="md:hidden grid grid-cols-2 gap-2.5">
              {filteredSavedEvents.map((ev) => (
                <MobileEventCard key={ev.id} event={ev} />
              ))}
            </div>
            <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-4 gap-3.5 lg:gap-4">
              {filteredSavedEvents.map((ev) => (
                <DesktopEventCard key={ev.id} event={ev} />
              ))}
            </div>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
