import { useEffect, useState } from 'react';
import { EventPosterImage } from '../../components/common/EventPosterImage';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { auth } from '../../lib/firebase';
import { mediaApi } from '../../lib/superAdminApi';
import { ReportedIssue } from '../../types';

export function AdminIssuesPage() {
  const {
    issues,
    issuesLoading,
    hasMoreIssues,
    loadingMoreIssues,
    loadMoreIssues,
    ensureCollectionLoaded,
    updateIssueStatus,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('issues');
  }, [ensureCollectionLoaded]);
  const [filter, setFilter] = useState<'All' | ReportedIssue['status']>('All');
  const [selected, setSelected] = useState<ReportedIssue | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [screenshotBlobUrl, setScreenshotBlobUrl] = useState('');
  const [screenshotLoading, setScreenshotLoading] = useState(false);
  const [screenshotError, setScreenshotError] = useState('');

  useEffect(() => {
    let active = true;
    let createdBlob = '';
    setScreenshotError('');

    if (!selected) {
      setScreenshotBlobUrl('');
      setScreenshotLoading(false);
      return;
    }

    if (!selected.screenshotPublicId) {
      setScreenshotBlobUrl(selected.screenshotUrl ?? '');
      setScreenshotLoading(false);
      return;
    }

    const loadPrivateScreenshot = async () => {
      setScreenshotLoading(true);
      setScreenshotBlobUrl('');
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('Administrator session expired.');
        const token = await user.getIdToken();
        const blobUrl = await mediaApi.fetchPrivateScreenshotBlobUrl(token, selected.id);
        if (!active) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdBlob = blobUrl;
        setScreenshotBlobUrl(blobUrl);
      } catch (err) {
        if (active) {
          setScreenshotError(
            err instanceof Error ? err.message : 'Unable to load private screenshot.',
          );
        }
      } finally {
        if (active) setScreenshotLoading(false);
      }
    };

    void loadPrivateScreenshot();

    return () => {
      active = false;
      if (createdBlob) URL.revokeObjectURL(createdBlob);
    };
  }, [selected]);

  const visible = issues.filter((i) => filter === 'All' || i.status === filter);

  const handleStatusChange = async (id: string, status: ReportedIssue['status']) => {
    setBusyId(id);
    try {
      await updateIssueStatus(id, status);
    } catch {
      showToast('Failed to update issue status', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Reported Issues"
      subtitle="Triage broken registration links, venue conflicts, and OD discrepancy reports."
    >
      <div className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap gap-gutter-sm">
          {(['All', 'Open', 'In Review', 'Resolved'] as const).map((tab) => (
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
          {issuesLoading && visible.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading reported issues...
            </div>
          ) : visible.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No reported issues in this filter queue.
            </div>
          ) : (
            visible.map((iss) => (
            <article
              key={iss.id}
              className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    {iss.id}
                  </span>
                  <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                    {iss.issueType}
                  </span>
                  <span
                    className={`font-label text-label-sm px-2 py-0.5 rounded-full ${
                      iss.priority === 'High'
                        ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                        : 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
                    }`}
                  >
                    {iss.priority}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {iss.status}
                </span>
              </div>

              <h2 className="font-title text-title-md">{iss.eventTitle}</h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {iss.description}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Reported by {iss.reportedBy} · {iss.reportedAt}
                </span>

                <div className="flex flex-wrap items-center gap-gutter-xs">
                  {(iss.screenshotUrl || iss.screenshotPublicId) && (
                    <button
                      type="button"
                      onClick={() => setSelected(iss)}
                      className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                    >
                      View Screenshot
                    </button>
                  )}
                  {iss.status !== 'In Review' && iss.status !== 'Resolved' && (
                    <button
                      type="button"
                      disabled={busyId === iss.id}
                      onClick={() => void handleStatusChange(iss.id, 'In Review')}
                      className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-50"
                    >
                      Mark In Review
                    </button>
                  )}
                  {iss.status !== 'Resolved' && (
                    <button
                      type="button"
                      disabled={busyId === iss.id}
                      onClick={() => void handleStatusChange(iss.id, 'Resolved')}
                      className="px-gutter-md py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
                    >
                      Resolve Issue
                    </button>
                  )}
                </div>
              </div>
            </article>
            ))
          )}
          {hasMoreIssues && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMoreIssues}
                onClick={() => void loadMoreIssues()}
                className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
              >
                {loadingMoreIssues ? 'Loading more...' : 'Load More Issues'}
              </button>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Attached Screenshot · ${selected?.id ?? ''}`}
        subtitle={selected?.eventTitle}
      >
        {screenshotLoading ? (
          <div className="aspect-[16/10] rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Verifying admin authorization and decrypting private screenshot...
          </div>
        ) : screenshotError ? (
          <div className="p-gutter-md rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error font-body text-body-sm">
            {screenshotError}
          </div>
        ) : screenshotBlobUrl ? (
          <div className="aspect-[16/10] rounded overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
            <EventPosterImage
              src={screenshotBlobUrl}
              alt="Issue attachment"
              className="w-full h-full object-contain bg-light-surface-container dark:bg-dark-surface-container"
            />
          </div>
        ) : null}
      </Modal>
    </AdminLayout>
  );
}
