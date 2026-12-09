import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function AdminDashboardPage() {
  const {
    events,
    pastEvents,
    submissions,
    issues,
    messages,
    studentsDirectory,
    auditLogs,
  } = useAppState();

  const metrics = useMemo(() => {
    const activeCatalog = events.filter((e) => e.publishState !== 'Draft');
    const totalEventsCount = events.length + pastEvents.length;
    const upcomingCount = activeCatalog.filter(
      (e) => e.lifecycleStatus === 'Upcoming' || e.lifecycleStatus === 'Closing Soon',
    ).length;
    const odEnabledCount = activeCatalog.filter((e) => e.odStatus === 'available').length;
    const odPendingCount = activeCatalog.filter((e) => e.odStatus === 'not-confirmed').length;
    const noOdCount = activeCatalog.filter((e) => e.odStatus === 'none').length;
    const draftNotConfirmedCount = events.filter((e) => e.publishState === 'Draft').length;
    const odPct = activeCatalog.length
      ? ((odEnabledCount / activeCatalog.length) * 100).toFixed(1)
      : '0.0';
    const pendingSubs = submissions.filter((s) => s.status === 'Pending Review').length;
    const unresolvedIssues = issues.filter((i) => i.status !== 'Resolved').length;
    const highIssues = issues.filter((i) => i.status !== 'Resolved' && i.priority === 'High').length;
    const unreadMsgs = messages.filter((m) => m.status === 'Unread').length;
    const closingSoonCount = activeCatalog.filter((e) => e.lifecycleStatus === 'Closing Soon').length;

    return {
      totalEventsCount,
      upcomingCount,
      odEnabledCount,
      odPendingCount,
      noOdCount,
      draftNotConfirmedCount,
      odPct,
      pendingSubs,
      unresolvedIssues,
      highIssues,
      unreadMsgs,
      closingSoonCount,
      activeTotal: Math.max(1, activeCatalog.length + draftNotConfirmedCount),
    };
  }, [events, pastEvents, submissions, issues, messages]);

  const timelineEvents = useMemo(
    () =>
      events
        .filter((e) => e.publishState !== 'Draft')
        .slice(0, 4),
    [events],
  );

  const weeklyTraffic = useMemo(() => {
    const allLive = [...events.filter((e) => e.publishState !== 'Draft'), ...pastEvents];
    const buckets = new Map<string, { views: number; clicks: number }>();
    for (const day of WEEKDAY_ORDER) {
      buckets.set(day, { views: 0, clicks: 0 });
    }
    for (const ev of allLive) {
      if (!ev.isoDate) continue;
      const d = new Date(`${ev.isoDate}T12:00:00+05:30`);
      if (Number.isNaN(d.getTime())) continue;
      const weekday = new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        timeZone: 'Asia/Kolkata',
      }).format(d);
      const curr = buckets.get(weekday);
      if (curr) {
        curr.views += ev.views;
        curr.clicks += ev.clicks;
      }
    }
    const maxScore = Math.max(
      1,
      ...Array.from(buckets.values()).map((b) => b.views + b.clicks),
    );
    return WEEKDAY_ORDER.map((day) => {
      const b = buckets.get(day)!;
      const score = b.views + b.clicks;
      const pct = score > 0 ? Math.max(12, Math.round((score / maxScore) * 100)) : 6;
      return {
        day,
        views: b.views,
        clicks: b.clicks,
        height: `${pct}%`,
        tone:
          score === maxScore && score > 0
            ? 'bg-light-primary dark:bg-dark-primary'
            : score > 0
            ? 'bg-light-primary/75 dark:bg-dark-primary/75'
            : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest',
      };
    });
  }, [events, pastEvents]);

  const totalWeeklyViews = weeklyTraffic.reduce((sum, d) => sum + d.views, 0);
  const peakDay = weeklyTraffic.reduce(
    (best, d) => (d.views + d.clicks > best.views + best.clicks ? d : best),
    weeklyTraffic[0],
  ).day;

  return (
    <AdminLayout title="Dashboard Overview" breadcrumb="Dashboard">
      <div className="space-y-gutter-lg">
        {/* Overview Title & Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div>
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Dashboard Overview
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Real-time campus event operations, OD approvals, and community queues.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <Link
              to="/admin/submissions"
              className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline"
            >
              Review Submissions ({metrics.pendingSubs})
            </Link>
            <Link
              to="/admin/od"
              className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline"
            >
              Manage OD Status
            </Link>
            <Link
              to="/admin/announcements"
              className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline"
            >
              Post Announcement
            </Link>
          </div>
        </div>

        {/* 8 Compact KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm sm:gap-gutter-md">
          <Link
            to="/admin/events"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Events
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {metrics.totalEventsCount}
              </span>
              <span className="font-mono text-[11px] text-success">
                +{events.filter((e) => e.publishState === 'Published').length} active
              </span>
            </div>
          </Link>

          <Link
            to="/admin/future-events"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Upcoming Events
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {metrics.upcomingCount}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Next 30d
              </span>
            </div>
          </Link>

          <Link
            to="/admin/od"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              OD-Enabled Events
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {metrics.odEnabledCount}
              </span>
              <span className="font-mono text-[11px] text-success">{metrics.odPct}%</span>
            </div>
          </Link>

          <Link
            to="/admin/students"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Registered Students
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {studentsDirectory.length}
              </span>
              <span className="font-mono text-[11px] text-success">
                {studentsDirectory.filter((s) => s.status === 'Active').length} active
              </span>
            </div>
          </Link>

          <Link
            to="/admin/submissions"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Pending Submissions
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                {metrics.pendingSubs}
              </span>
              <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
                Needs review
              </span>
            </div>
          </Link>

          <Link
            to="/admin/issues"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Unresolved Issues
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-warning tabular-nums">
                {metrics.unresolvedIssues}
              </span>
              <span className="font-mono text-[11px] text-warning">
                {metrics.highIssues} high
              </span>
            </div>
          </Link>

          <Link
            to="/admin/messages"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Unread Messages
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {metrics.unreadMsgs}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Inbox
              </span>
            </div>
          </Link>

          <Link
            to="/admin/future-events"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Closing Soon
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                {metrics.closingSoonCount}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                &lt; 48 hrs
              </span>
            </div>
          </Link>
        </div>

        {/* Compact Analytics Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          {/* Traffic & Registration Vertical Bar Chart */}
          <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Event Views &amp; Registration Clicks
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  7-day campus discovery volume
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {totalWeeklyViews.toLocaleString()} views
              </span>
            </div>

            <div className="grid grid-cols-7 gap-gutter-sm items-end h-32 pt-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant pb-2">
              {weeklyTraffic.map((bar) => (
                <div
                  key={bar.day}
                  title={`${bar.day}: ${bar.views} views · ${bar.clicks} clicks`}
                  className="flex flex-col items-center gap-1 h-full justify-end group"
                >
                  <div
                    className={`w-full max-w-[28px] rounded-sm transition-opacity duration-state-change group-hover:opacity-80 ${bar.tone}`}
                    style={{ height: bar.height }}
                  />
                  <span
                    className={`font-mono text-[11px] ${
                      bar.day === peakDay && totalWeeklyViews > 0
                        ? 'text-light-on-surface dark:text-dark-on-surface font-medium'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {bar.day}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* OD Status Distribution */}
          <div className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-md">
            <div>
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                OD Status Distribution
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Across {metrics.activeTotal} active &amp; draft events
              </p>
            </div>

            <div className="w-full h-3 rounded-full overflow-hidden flex bg-light-surface-container dark:bg-dark-surface-container">
              <div
                className="bg-success h-full"
                style={{ width: `${Math.round((metrics.odEnabledCount / metrics.activeTotal) * 100)}%` }}
              />
              <div
                className="bg-warning h-full"
                style={{ width: `${Math.round((metrics.odPendingCount / metrics.activeTotal) * 100)}%` }}
              />
              <div
                className="bg-light-outline dark:bg-dark-outline h-full"
                style={{ width: `${Math.round((metrics.noOdCount / metrics.activeTotal) * 100)}%` }}
              />
              <div
                className="bg-light-surface-container-highest dark:bg-dark-surface-container-highest h-full"
                style={{ width: `${Math.round((metrics.draftNotConfirmedCount / metrics.activeTotal) * 100)}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  OD Available
                </span>
                <span className="font-mono tabular-nums">{metrics.odEnabledCount}</span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-warning" />
                  OD Pending
                </span>
                <span className="font-mono tabular-nums">{metrics.odPendingCount}</span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-light-outline dark:bg-dark-outline" />
                  No OD
                </span>
                <span className="font-mono tabular-nums">{metrics.noOdCount}</span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                  Not Confirmed
                </span>
                <span className="font-mono tabular-nums">{metrics.draftNotConfirmedCount}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Upcoming Timeline & Recent Admin Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Upcoming Event Timeline
              </h2>
              <Link
                to="/admin/future-events"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {timelineEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/admin/events/${ev.id}/edit`}
                  className="py-gutter-sm flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container-low/60 px-1 rounded transition-colors duration-state-change"
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant w-16 shrink-0">
                      {ev.dateLabel.replace(' 2026', '')}
                    </span>
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {ev.title}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {ev.venue} · {ev.organizer}
                      </p>
                    </div>
                  </div>
                  <OdBadge status={ev.odStatus} compact />
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Recent Admin Activity
              </h2>
              <Link
                to="/admin/logs"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Audit log
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {auditLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="py-gutter-sm flex items-start justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {log.event}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {log.adminId} · {log.timestamp}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
