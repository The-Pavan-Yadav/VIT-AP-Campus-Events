import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import { auth } from '../../lib/firebase';
import { mediaApi, PosterCleanupReport } from '../../lib/superAdminApi';

interface AdminEventsPageProps {
  view: 'all' | 'published' | 'drafts' | 'past';
}

const VIEW_META = {
  all: {
    title: 'All Events',
    breadcrumb: 'All Events',
    subtitle: 'Complete campus event repository across published, scheduled, and draft states.',
  },
  published: {
    title: 'Published Events',
    breadcrumb: 'Published Events',
    subtitle: 'Events currently live on the public student discovery feed.',
  },
  drafts: {
    title: 'Drafts',
    breadcrumb: 'Drafts',
    subtitle: 'Unpublished event drafts awaiting poster verification or OD confirmation.',
  },
  past: {
    title: 'Past Events',
    breadcrumb: 'Past Events',
    subtitle: 'Completed campus events archived with final attendance & conversion metrics.',
  },
};

export function AdminEventsPage({ view }: AdminEventsPageProps) {
  const {
    events,
    pastEvents,
    eventsLoading,
    pastEventsLoading,
    eventsError,
    hasMoreEvents,
    loadingMoreEvents,
    loadMoreEvents,
    hasMorePastEvents,
    loadingMorePastEvents,
    loadMorePastEvents,
    ensureCollectionLoaded,
    categories,
    updateEvent,
    cancelEvent,
    deleteEvent,
    refreshData,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded(view === 'past' ? 'past_events' : 'events');
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded, view]);
  const { isSuperAdminShell, routeBase } = usePortalShell();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [cleanupReport, setCleanupReport] = useState<PosterCleanupReport | null>(null);

  const runDryRunReport = async () => {
    if (!auth.currentUser) return;
    setCleanupLoading(true);
    setCleanupModalOpen(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const report = await mediaApi.dryRunPosterCleanup(idToken);
      setCleanupReport(report);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate dry-run report', 'error');
      setCleanupModalOpen(false);
    } finally {
      setCleanupLoading(false);
    }
  };

  const executeHistoricalCleanup = async () => {
    if (!auth.currentUser || cleanupLoading) return;
    setCleanupLoading(true);
    try {
      const idToken = await auth.currentUser.getIdToken(true);
      const result = await mediaApi.executePosterCleanup(idToken);
      setCleanupReport(result);
      await refreshData('events');
      showToast(
        `Cleaned ${result.postersDeletedCount ?? 0} poster(s), archived ${result.archivedCount ?? 0} event(s)`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Poster cleanup failed', 'error');
    } finally {
      setCleanupLoading(false);
    }
  };

  const meta = VIEW_META[view];

  const sourceList = useMemo(() => {
    if (view === 'past') return pastEvents;
    if (view === 'published') return events.filter((e) => e.publishState === 'Published');
    if (view === 'drafts') return events.filter((e) => e.publishState === 'Draft');
    return events;
  }, [events, pastEvents, view]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceList.filter((ev) => {
      if (categoryFilter !== 'All' && ev.category !== categoryFilter) return false;
      if (q && !`${ev.title} ${ev.organizer} ${ev.venue}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sourceList, search, categoryFilter]);

  return (
    <AdminLayout
      title={meta.title}
      breadcrumb={meta.breadcrumb}
      subtitle={meta.subtitle}
      actions={
        view === 'past' ? (
          <button
            type="button"
            onClick={() => void runDryRunReport()}
            className="inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              cleaning_services
            </span>
            <span>Poster Cleanup Report</span>
          </button>
        ) : isSuperAdminShell ? (
          <Link
            to={`${routeBase}/events/new`}
            className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              add
            </span>
            Create Event
          </Link>
        ) : undefined
      }
    >
      <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <span className="font-title text-title-md">
            {meta.title} ({filtered.length})
          </span>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, club, venue..."
              className="px-gutter-md py-1.5 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-gutter-md py-1.5 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              <option value="All">All Categories</option>
              {(categories.length > 0
                ? categories.filter((c) => c.enabled).map((c) => c.name)
                : ['Hackathons', 'Workshops', 'Cultural', 'Sports', 'Clubs', 'Seminars']
              ).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {eventsError ? (
          <div className="p-gutter-lg text-center font-body text-body-md text-light-error dark:text-dark-error">
            {eventsError}
          </div>
        ) : (view === 'past' ? pastEventsLoading : eventsLoading) && sourceList.length === 0 ? (
          <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Loading events from Cloud Firestore...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No events match this view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="px-gutter-md py-gutter-sm">Event</th>
                  <th className="px-gutter-md py-gutter-sm">Date &amp; Venue</th>
                  <th className="px-gutter-md py-gutter-sm">OD Status</th>
                  <th className="px-gutter-md py-gutter-sm">Lifecycle</th>
                  <th className="px-gutter-md py-gutter-sm">State</th>
                  <th className="px-gutter-md py-gutter-sm text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {filtered.map((ev) => (
                  <tr
                    key={ev.id}
                    className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="font-title text-title-md">{ev.title}</div>
                      {(ev.organizer || ev.category) && (
                        <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {[ev.organizer, ev.category].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="font-mono text-mono-sm tabular-nums">{ev.dateLabel || '—'}</div>
                      {ev.venue && (
                        <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {ev.venue}
                        </div>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <OdBadge status={ev.odStatus} compact />
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <LifecycleBadge status={ev.lifecycleStatus} />
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm">
                      {ev.publishState}
                    </td>
                    <td className="px-gutter-md py-gutter-sm text-right">
                      <div className="inline-flex items-center gap-1">
                        {(ev.publishState === 'Draft' || ev.publishState === 'Scheduled') && (
                          <button
                            type="button"
                            onClick={() => void updateEvent(ev.id, { publishState: 'Published' })}
                            className="px-2.5 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                          >
                            Publish
                          </button>
                        )}
                        {view !== 'past' && (
                          <>
                            {ev.lifecycleStatus !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => void cancelEvent(ev.id)}
                                title="Cancel event"
                                aria-label={`Cancel ${ev.title}`}
                                className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-warning"
                              >
                                <span className="material-symbols-outlined text-[16px]">event_busy</span>
                              </button>
                            )}
                            <Link
                              to={`${routeBase}/events/${ev.id}/edit`}
                              aria-label={`Edit ${ev.title}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ id: ev.id, title: ev.title })}
                              aria-label={`Delete ${ev.title}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </>
                        )}
                        {view === 'past' && (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {ev.views.toLocaleString()} views
                            </span>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ id: ev.id, title: ev.title })}
                              aria-label={`Delete ${ev.title}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(view === 'past' ? hasMorePastEvents : hasMoreEvents) && (
          <div className="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-center">
            <button
              type="button"
              disabled={view === 'past' ? loadingMorePastEvents : loadingMoreEvents}
              onClick={() => void (view === 'past' ? loadMorePastEvents() : loadMoreEvents())}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
            >
              {(view === 'past' ? loadingMorePastEvents : loadingMoreEvents)
                ? 'Loading more events...'
                : view === 'past'
                  ? 'Load More Past Events'
                  : 'Load More Events'}
            </button>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Event"
        subtitle="Remove this event from the Admin CMS catalog."
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md">
            Are you sure you want to delete <strong>{deleteTarget?.title}</strong>?
          </p>
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
              <button
                type="button"
                onClick={async () => {
                  if (deleteTarget) await deleteEvent(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-gutter-md py-gutter-xs rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md"
              >
                Delete Event
              </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={cleanupModalOpen}
        onClose={() => setCleanupModalOpen(false)}
        title="Completed Event Poster Cleanup"
        subtitle="Dry-run audit of completed events and Cloudinary poster assets."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-gutter-md">
          {cleanupLoading && !cleanupReport ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Scanning published events in IST...
            </p>
          ) : cleanupReport ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                <div className="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <span className="font-mono text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Completed Found
                  </span>
                  <p className="font-title text-title-md tabular-nums">
                    {cleanupReport.completedCandidatesCount}
                  </p>
                </div>
                <div className="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <span className="font-mono text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {cleanupReport.dryRun ? 'Posters To Delete' : 'Posters Deleted'}
                  </span>
                  <p className="font-title text-title-md tabular-nums text-light-primary dark:text-dark-primary">
                    {cleanupReport.dryRun
                      ? (cleanupReport.postersToDeleteCount ?? 0)
                      : (cleanupReport.postersDeletedCount ?? 0)}
                  </p>
                </div>
                <div className="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <span className="font-mono text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Shared Preserved
                  </span>
                  <p className="font-title text-title-md tabular-nums">
                    {cleanupReport.sharedAssetsPreservedCount}
                  </p>
                </div>
                <div className="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <span className="font-mono text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Failed Retries
                  </span>
                  <p className="font-title text-title-md tabular-nums">
                    {cleanupReport.failedDeletions?.length ?? 0}
                  </p>
                </div>
              </div>

              {cleanupReport.candidates.length > 0 ? (
                <div className="max-h-60 overflow-y-auto divide-y divide-light-outline-variant dark:divide-dark-outline-variant border border-light-outline-variant dark:border-dark-outline-variant rounded">
                  {cleanupReport.candidates.map((cand) => (
                    <div key={cand.id} className="p-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-label text-label-sm truncate">{cand.title}</p>
                        <p className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {cand.endDateTime || cand.isoDate || 'Ended'} · {cand.currentLifecycleStatus} → Completed
                        </p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[10px]">
                        {cand.posterAction}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  All ended events are already archived as text-only without leftover posters.
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() => setCleanupModalOpen(false)}
                  className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
                >
                  Close
                </button>
                {cleanupReport.dryRun && cleanupReport.completedCandidatesCount > 0 && (
                  <button
                    type="button"
                    disabled={cleanupLoading}
                    onClick={() => void executeHistoricalCleanup()}
                    className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
                  >
                    {cleanupLoading ? 'Cleaning...' : 'Run Historical Cleanup'}
                  </button>
                )}
              </div>
            </>
          ) : null}
        </div>
      </Modal>
    </AdminLayout>
  );
}
