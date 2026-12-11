import { useEffect, useState } from 'react';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminSubmissionsPage() {
  const {
    submissions,
    submissionsLoading,
    hasMoreSubmissions,
    loadingMoreSubmissions,
    loadMoreSubmissions,
    ensureCollectionLoaded,
    reviewSubmission,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('submissions');
  }, [ensureCollectionLoaded]);
  const [filter, setFilter] = useState<'All' | 'Pending Review' | 'Approved' | 'Rejected'>(
    'All',
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = submissions.filter((s) => filter === 'All' || s.status === filter);

  const handleReview = async (id: string, decision: 'Approved' | 'Rejected') => {
    setBusyId(id);
    try {
      await reviewSubmission(id, decision);
    } catch {
      showToast('Failed to update submission status', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Event Submissions Queue"
      subtitle="Verify organizer-submitted campus events before publishing to the student feed."
    >
      <div className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap gap-gutter-sm">
          {(['All', 'Pending Review', 'Approved', 'Rejected'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-gutter-md py-1.5 rounded-full border font-label text-label-md ${
                filter === tab
                  ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
                  : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-gutter-md">
          {submissionsLoading && visible.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading event submissions...
            </div>
          ) : visible.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No event submissions in this filter queue.
            </div>
          ) : (
            visible.map((sub) => (
            <article
              key={sub.id}
              className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                      {sub.id}
                    </span>
                    <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                      {sub.category}
                    </span>
                    <OdBadge status={sub.odRequested} compact />
                  </div>
                  <h2 className="font-title text-title-lg">{sub.title}</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {sub.organizer} · Submitted by {sub.submittedBy} ({sub.submitterEmail}) ·{' '}
                    {sub.submittedAt}
                  </p>
                </div>

                <span
                  className={`px-3 py-1 rounded-full font-label text-label-sm self-start ${
                    sub.status === 'Approved'
                      ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                      : sub.status === 'Rejected'
                      ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                      : 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
                  }`}
                >
                  {sub.status}
                </span>
              </div>

              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {sub.description}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {sub.dateLabel} · {sub.timeLabel} · {sub.venue}
                </span>

                {sub.status === 'Pending Review' && (
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => void handleReview(sub.id, 'Rejected')}
                      className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error font-label text-label-md disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => void handleReview(sub.id, 'Approved')}
                      className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
                    >
                      Approve &amp; Publish
                    </button>
                  </div>
                )}
              </div>
            </article>
            ))
          )}
          {hasMoreSubmissions && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMoreSubmissions}
                onClick={() => void loadMoreSubmissions()}
                className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
              >
                {loadingMoreSubmissions ? 'Loading more...' : 'Load More Submissions'}
              </button>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
