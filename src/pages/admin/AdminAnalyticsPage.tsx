import { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { Modal } from '../../components/common/Modal';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { detectCorruptedHistoricalViews } from '../../lib/analyticsTracker';
import { formatEventCount } from '../../lib/eventFormatting';
import { superAdminApi } from '../../lib/superAdminApi';

export function AdminAnalyticsPage() {
  const {
    events,
    pastEvents,
    platformAnalytics,
    ensureCollectionLoaded,
    applyAnalyticsResetLocal,
    showToast,
  } = useAppState();
  const { isSuperAdmin, getVerifiedIdToken } = useSuperAdminAuth();

  const [range, setRange] = useState<'All Live Events' | 'Active & Upcoming' | 'Completed Events'>(
    'All Live Events',
  );

  useEffect(() => {
    void ensureCollectionLoaded('analytics');
    void ensureCollectionLoaded('events');
    if (range !== 'Active & Upcoming') {
      void ensureCollectionLoaded('past_events');
    }
  }, [ensureCollectionLoaded, range]);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEventCounters, setResetEventCounters] = useState(true);
  const [confirmText, setConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);

  const allStatsEvents = useMemo(() => {
    if (range === 'Active & Upcoming') return events;
    if (range === 'Completed Events') return pastEvents;
    return [...events, ...pastEvents];
  }, [events, pastEvents, range]);

  const totalEventViews = allStatsEvents.reduce((s, e) => s + e.views, 0);
  const totalClicks = allStatsEvents.reduce((s, e) => s + e.clicks, 0);
  const ctr = totalEventViews > 0 ? ((totalClicks / totalEventViews) * 100).toFixed(1) : '0.0';
  const odCount = allStatsEvents.filter((e) => e.odStatus === 'available').length;

  const corruptedCount = useMemo(
    () =>
      [...events, ...pastEvents].filter((e) =>
        detectCorruptedHistoricalViews(e.views, e.clicks),
      ).length,
    [events, pastEvents],
  );

  const handleExportCsv = () => {
    const header = 'Title,Category,Lifecycle,OD Status,Event Views,Clicks,Historical Anomaly\n';
    const rows = allStatsEvents
      .map(
        (e) =>
          `"${e.title.replace(/"/g, '""')}",${e.category},${e.lifecycleStatus},${e.odStatus},${e.views},${e.clicks},${detectCorruptedHistoricalViews(e.views, e.clicks) ? 'Yes' : 'No'}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vitap-events-analytics.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Analytics exported as CSV.', 'success');
  };

  const handleConfirmReset = async () => {
    if (confirmText.trim().toUpperCase() !== 'RESET' || resetting) return;
    setResetting(true);
    try {
      const token = await getVerifiedIdToken();
      const res = await superAdminApi.resetAnalytics(token, { resetEventCounters });
      applyAnalyticsResetLocal(resetEventCounters, res?.resetAt);
      showToast(
        resetEventCounters
          ? 'Platform analytics and event view counters have been reset.'
          : 'Site page views and visitor counters have been reset.',
        'success',
      );
      setResetModalOpen(false);
      setConfirmText('');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to reset analytics.';
      showToast(msg, 'error');
    } finally {
      setResetting(false);
    }
  };

  return (
    <AdminLayout breadcrumb="Analytics" title="Platform Analytics">
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-display text-display-sm text-light-on-surface dark:text-dark-on-surface">
              Platform Analytics
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Genuine public site traffic separated from per-event views and registration clicks.
              {platformAnalytics.resetAt ? ` Last reset: ${platformAnalytics.resetAt}.` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Analytics range"
              value={range}
              onChange={(e) => setRange(e.target.value as typeof range)}
              className="h-9 px-3 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              <option>All Live Events</option>
              <option>Active & Upcoming</option>
              <option>Completed Events</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              Export CSV
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setConfirmText('');
                  setResetEventCounters(true);
                  setResetModalOpen(true);
                }}
                className="h-9 px-3 rounded-sm border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-label text-label-md hover:bg-red-100 dark:hover:bg-red-950/60 inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">restart_alt</span>
                Reset Analytics
              </button>
            )}
          </div>
        </div>

        {corruptedCount > 0 && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                warning
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-md font-semibold">
                  Historical View Inflation Detected ({corruptedCount}{' '}
                  {corruptedCount === 1 ? 'event' : 'events'})
                </span>
                <p className="font-body text-body-xs text-amber-800 dark:text-amber-300">
                  Legacy event view counters recorded inflated counts prior to session deduplication
                  and bot filtering. Existing data is preserved untouched.
                  {isSuperAdmin
                    ? ' You can use "Reset Analytics" to clear corrupted counters cleanly.'
                    : ' Contact the Super Admin if a clean analytics baseline reset is required.'}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-gutter-md">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Page Views
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1">
              {platformAnalytics.totalPageViews.toLocaleString()}
            </p>
            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
              Verified public traffic
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Unique Visitors
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1">
              {platformAnalytics.uniqueVisitors.toLocaleString()}
            </p>
            <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Deduplicated sessions
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Event Views
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1">
              {totalEventViews.toLocaleString()}
            </p>
            <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Across {formatEventCount(allStatsEvents.length)}
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Registration Clicks
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1">
              {totalClicks.toLocaleString()}
            </p>
            <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Outbound form clicks
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Click-Through Rate
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1">
              {ctr}%
            </p>
            <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Clicks per event view
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              OD-Enabled Share
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1">
              {odCount} / {allStatsEvents.length}
            </p>
            <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              With approved OD slots
            </span>
          </div>
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
          <h2 className="font-display text-title-sm text-light-on-surface dark:text-dark-on-surface mb-gutter-md">
            Event Conversion Breakdown
          </h2>
          {allStatsEvents.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No live event analytics recorded yet. Metrics update once events are published.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <th className="py-2 pr-4">Event</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Event Views</th>
                    <th className="py-2 px-3">Clicks</th>
                    <th className="py-2 pl-3 text-right">CTR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 font-body text-body-sm">
                  {allStatsEvents.map((ev) => {
                    const rowCtr =
                      ev.views > 0 ? `${((ev.clicks / ev.views) * 100).toFixed(1)}%` : '0.0%';
                    const inflated = detectCorruptedHistoricalViews(ev.views, ev.clicks);
                    return (
                      <tr key={ev.id}>
                        <td className="py-2.5 pr-4 font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {ev.title}
                        </td>
                        <td className="py-2.5 px-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {ev.category}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-light-on-surface dark:text-dark-on-surface">
                          <span className="inline-flex items-center gap-2">
                            <span>{ev.views.toLocaleString()}</span>
                            {inflated && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-label text-[10px] font-semibold">
                                Historical Inflation
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-light-on-surface dark:text-dark-on-surface">
                          {ev.clicks.toLocaleString()}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono text-xs text-light-primary dark:text-dark-primary font-semibold">
                          {rowCtr}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {isSuperAdmin && (
        <Modal
          open={resetModalOpen}
          onClose={() => {
            if (!resetting) setResetModalOpen(false);
          }}
          title="Reset Platform Analytics"
          subtitle="Super Admin Exclusive Action"
        >
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              This resets site page view totals, unique visitor counts, daily buckets, and
              deduplication session markers so traffic starts from zero. Event listings, dates,
              posters, and accounts remain intact.
            </p>

            <label className="flex items-start gap-2.5 cursor-pointer select-none p-2.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <input
                type="checkbox"
                checked={resetEventCounters}
                onChange={(e) => setResetEventCounters(e.target.checked)}
                className="mt-0.5 accent-light-primary dark:accent-dark-primary"
              />
              <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                Also reset per-event <span className="font-mono text-xs">views</span> and{' '}
                <span className="font-mono text-xs">clicks</span> counters (recommended to clear
                corrupted historical views).
              </span>
            </label>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="analytics-reset-confirm"
                className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Type <span className="font-mono font-bold text-red-600">RESET</span> to confirm:
              </label>
              <input
                id="analytics-reset-confirm"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="RESET"
                autoComplete="off"
                className="h-10 px-3 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </div>

            <div className="flex items-center justify-end gap-gutter-sm pt-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetModalOpen(false)}
                className="h-9 px-4 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmText.trim().toUpperCase() !== 'RESET' || resetting}
                onClick={() => void handleConfirmReset()}
                className="h-9 px-4 rounded-sm bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-label text-label-md font-semibold"
              >
                {resetting ? 'Resetting…' : 'Confirm Analytics Reset'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AdminLayout>
  );
}
