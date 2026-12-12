import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';

export function AdminFutureEventsPage() {
  const {
    events,
    eventsLoading,
    hasMoreEvents,
    loadingMoreEvents,
    loadMoreEvents,
    ensureCollectionLoaded,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('events');
  }, [ensureCollectionLoaded]);
  const { routeBase } = usePortalShell();
  const upcoming = events.filter(
    (e) =>
      e.publishState === 'Scheduled' ||
      e.lifecycleStatus === 'Upcoming' ||
      e.lifecycleStatus === 'Closing Soon',
  );

  return (
    <AdminLayout
      title="Future & Scheduled Events"
      subtitle="Editorial schedule and upcoming campus release pipeline (IST)."
      actions={
        <Link
          to={`${routeBase}/events/new`}
          className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
        >
          Schedule Event
        </Link>
      }
    >
      <div className="flex flex-col gap-gutter-lg">
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg">Upcoming &amp; Scheduled Pipeline</h2>
          {eventsLoading && upcoming.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading scheduled events...
            </p>
          ) : upcoming.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No upcoming or scheduled events yet. Create a scheduled or published event to populate this pipeline.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
              {upcoming.map((ev) => (
                <div
                  key={ev.id}
                  className="p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      {(ev.dateLabel || ev.timeLabel) ? (
                        <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                          {[ev.dateLabel, ev.timeLabel].filter(Boolean).join(' · ')}
                        </span>
                      ) : (
                        <span />
                      )}
                      <OdBadge status={ev.odStatus} compact />
                    </div>
                    <h3 className="font-title text-title-md">{ev.title}</h3>
                    {(ev.organizer || ev.venue) && (
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {[ev.organizer, ev.venue].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <span className="font-mono text-mono-sm">{ev.publishState}</span>
                    <Link
                      to={`${routeBase}/events/${ev.id}/edit`}
                      className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Edit Schedule →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
          {hasMoreEvents && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMoreEvents}
                onClick={() => void loadMoreEvents()}
                className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
              >
                {loadingMoreEvents ? 'Loading...' : 'Load More Scheduled & Future Events'}
              </button>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
