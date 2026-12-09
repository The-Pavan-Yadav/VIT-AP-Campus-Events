import { useMemo, useState } from 'react';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminAnalyticsPage() {
  const { events, pastEvents, showToast } = useAppState();
  const [range, setRange] = useState<'All Live Events' | 'Active & Upcoming' | 'Completed Events'>('All Live Events');

  const allStatsEvents = useMemo(() => {
    const base =
      range === 'Active & Upcoming'
        ? events.filter((e) => e.publishState !== 'Draft')
        : range === 'Completed Events'
        ? pastEvents
        : [...events.filter((e) => e.publishState !== 'Draft'), ...pastEvents];
    return [...base].sort((a, b) => b.views - a.views);
  }, [events, pastEvents, range]);

  const totalViews = allStatsEvents.reduce((s, e) => s + e.views, 0);
  const totalClicks = allStatsEvents.reduce((s, e) => s + e.clicks, 0);
  const ctr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(1) : '0.0';
  const odEnabledCount = allStatsEvents.filter((e) => e.odStatus === 'available').length;
  const odSharePct = allStatsEvents.length > 0
    ? ((odEnabledCount / allStatsEvents.length) * 100).toFixed(1)
    : '0.0';

  return (
    <AdminLayout
      title="Platform Analytics"
      breadcrumb="Analytics"
      subtitle="Live Firestore event engagement, OD availability share, and link click metrics."
      actions={
        <select
          aria-label="Analytics range"
          value={range}
          onChange={(e) => {
            setRange(e.target.value as typeof range);
            showToast(`Analytics filter updated: ${e.target.value}`);
          }}
          className="px-gutter-sm py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
        >
          <option>All Live Events</option>
          <option>Active &amp; Upcoming</option>
          <option>Completed Events</option>
        </select>
      }
    >
      <div className="space-y-gutter-lg">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Page Views
            </span>
            <p className="font-headline text-headline-md mt-1 tabular-nums">
              {totalViews.toLocaleString()}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Registration Clicks
            </span>
            <p className="font-headline text-headline-md mt-1 tabular-nums">
              {totalClicks.toLocaleString()}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Click-Through Rate
            </span>
            <p className="font-headline text-headline-md mt-1 tabular-nums text-success">
              {ctr}%
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              OD-Enabled Share
            </span>
            <p className="font-headline text-headline-md mt-1 tabular-nums">{odSharePct}%</p>
          </div>
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-title text-title-md">Event Conversion Breakdown</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="px-gutter-md py-gutter-sm">Event</th>
                  <th className="px-gutter-md py-gutter-sm">Category</th>
                  <th className="px-gutter-md py-gutter-sm">OD Status</th>
                  <th className="px-gutter-md py-gutter-sm">Views</th>
                  <th className="px-gutter-md py-gutter-sm">Clicks</th>
                  <th className="px-gutter-md py-gutter-sm text-right">Conversion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {allStatsEvents.map((ev) => {
                  const views = ev.views;
                  const clicks = ev.clicks;
                  const rate = views > 0 ? ((clicks / views) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={ev.id}>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md">
                        {ev.title}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                        {ev.category}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <OdBadge status={ev.odStatus} compact />
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">
                        {views.toLocaleString()}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">
                        {clicks.toLocaleString()}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-right tabular-nums text-light-primary dark:text-dark-primary">
                        {rate}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
