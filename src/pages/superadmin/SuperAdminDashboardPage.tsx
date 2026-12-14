import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { superAdminApi } from '../../lib/superAdminApi';

export function SuperAdminDashboardPage() {
  const {
    admins,
    auditLogs,
    events,
    pastEvents,
    studentsDirectory,
    submissions,
    issues,
    messages,
    dashboardStats,
    isScopeLoaded,
    platformSettings,
    updatePlatformSettings,
    ensureCollectionLoaded,
    showToast,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  useEffect(() => {
    void Promise.all([
      ensureCollectionLoaded('admins'),
      ensureCollectionLoaded('settings'),
      ensureCollectionLoaded('dashboard_stats'),
    ]);
  }, [ensureCollectionLoaded]);

  const metrics = useMemo(() => {
    const activeAdmins = admins.filter((a) => a.status === 'Active').length;
    const suspendedAdmins = admins.filter((a) => a.status === 'Suspended').length;
    const publishedEvents = isScopeLoaded('dashboard_stats')
      ? dashboardStats.eventsPublished
      : events.filter((e) => e.publishState === 'Published').length;
    const scheduledEvents = isScopeLoaded('dashboard_stats')
      ? dashboardStats.eventsScheduled
      : events.filter((e) => e.publishState === 'Scheduled').length;
    const totalEvents = isScopeLoaded('dashboard_stats')
      ? dashboardStats.eventsActive + dashboardStats.eventsPast
      : events.length + pastEvents.length;
    const totalStudents = isScopeLoaded('students')
      ? studentsDirectory.length
      : dashboardStats.studentsTotal;
    const activeStudents = isScopeLoaded('students')
      ? studentsDirectory.filter((s) => s.status === 'Active').length
      : dashboardStats.studentsActive;
    const pendingSubmissions = isScopeLoaded('submissions')
      ? submissions.filter((s) => s.status === 'Pending Review').length
      : dashboardStats.pendingSubmissions;
    const openIssues = isScopeLoaded('issues')
      ? issues.filter((i) => i.status !== 'Resolved').length
      : dashboardStats.unresolvedIssues;
    const unreadMessages = isScopeLoaded('messages')
      ? messages.filter((m) => m.status === 'Unread').length
      : dashboardStats.unreadMessages;

    return {
      activeAdmins,
      suspendedAdmins,
      totalEvents,
      publishedEvents,
      scheduledEvents,
      totalStudents,
      activeStudents,
      pendingSubmissions,
      openIssues,
      unreadMessages,
      totalSupportQueue: pendingSubmissions + openIssues + unreadMessages,
    };
  }, [
    admins,
    events,
    pastEvents,
    studentsDirectory,
    submissions,
    issues,
    messages,
    dashboardStats,
    isScopeLoaded,
  ]);

  const handleToggle = async (patch: Partial<typeof platformSettings>) => {
    try {
      const idToken = await getVerifiedIdToken(false);
      await superAdminApi.updatePlatformSettings(idToken, patch);
      await updatePlatformSettings(patch, { syncRemote: false });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update platform setting', 'error');
    }
  };

  return (
    <SuperAdminLayout
      title="Dashboard"
      breadcrumb="Dashboard"
      subtitle="Executive oversight across administrators, campus events, security boundaries, and live operations."
    >
      <div className="space-y-gutter-lg">
        {/* Executive KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm sm:gap-gutter-md">
          <Link
            to="/super-admin/admins"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-label text-label-sm">Administrators</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                admin_panel_settings
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-headline text-headline-md tabular-nums">{admins.length}</span>
              <span className="font-mono text-[11px] text-success">
                {metrics.activeAdmins} active · {metrics.suspendedAdmins} susp
              </span>
            </div>
          </Link>

          <Link
            to="/super-admin/events"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-label text-label-sm">Campus Events</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                event_note
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-headline text-headline-md tabular-nums">
                {metrics.totalEvents}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {metrics.publishedEvents} live · {metrics.scheduledEvents} sched
              </span>
            </div>
          </Link>

          <Link
            to="/super-admin/students"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change"
          >
            <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-label text-label-sm">Registered Students</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                group
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-headline text-headline-md tabular-nums">
                {metrics.totalStudents}
              </span>
              <span className="font-mono text-[11px] text-success">
                {metrics.activeStudents} active
              </span>
            </div>
          </Link>

          <Link
            to="/super-admin/submissions"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
          >
            <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-label text-label-sm">Support Queue</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                inbox
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                {metrics.totalSupportQueue}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {metrics.pendingSubmissions}s · {metrics.openIssues}i · {metrics.unreadMessages}m
              </span>
            </div>
          </Link>
        </div>

        {/* Directory & Audit Snapshot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          {/* Administrator Summary */}
          <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2 className="font-title text-title-md">Administrator Accounts</h2>
              <Link
                to="/super-admin/admins"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Manage all →
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {admins.length === 0 ? (
                <p className="py-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No administrator accounts created yet.
                </p>
              ) : (
                admins.slice(0, 5).map((adm) => (
                  <div
                    key={adm.uid ?? adm.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md truncate">{adm.name}</p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {adm.id} · {adm.role}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-[11px] shrink-0 ${
                        adm.status === 'Active'
                          ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                          : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                      }`}
                    >
                      {adm.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Super Admin Exclusive Recent Activity */}
          <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2 className="font-title text-title-md">Recent Admin Activity (Super Admin Only)</h2>
              <Link
                to="/super-admin/logs"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Full audit log →
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {!isScopeLoaded('logs') && auditLogs.length === 0 ? (
                <div className="py-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Audit logs load on demand when you open the activity pages to minimize database reads.
                  </p>
                  <button
                    type="button"
                    onClick={() => void ensureCollectionLoaded('logs')}
                    className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    Load recent
                  </button>
                </div>
              ) : auditLogs.length === 0 ? (
                <p className="py-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No administrative activity recorded yet.
                </p>
              ) : (
                auditLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="py-2 flex items-start justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        {log.event}
                      </p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {log.adminName || log.adminId} ({log.adminId}) ·{' '}
                        {log.targetRecord ? `${log.targetRecord} · ` : ''}
                        {log.timestamp}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Governance Controls & Shortcuts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
          <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2 className="font-title text-title-md">Global Governance Flags</h2>
              <Link
                to="/super-admin/settings"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                All settings →
              </Link>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <label className="py-2.5 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-label text-label-md">Require OD Circular Reference</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Require confirmation source before marking OD Available.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformSettings.odVerificationRequired}
                  onChange={(e) =>
                    void handleToggle({ odVerificationRequired: e.target.checked })
                  }
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </label>
              <label className="py-2.5 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-label text-label-md">Public Event Intake Open</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Allow verified VIT-AP student clubs to submit events.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformSettings.studentSubmissionsOpen}
                  onChange={(e) =>
                    void handleToggle({ studentSubmissionsOpen: e.target.checked })
                  }
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </label>
              <label className="py-2.5 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-label text-label-md">Maintenance Mode Banner</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Display maintenance notice on public discovery routes.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformSettings.maintenanceMode}
                  onChange={(e) => void handleToggle({ maintenanceMode: e.target.checked })}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </label>
            </div>
          </section>

          <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              Quick Actions &amp; Security
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/super-admin/admins/new"
                className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center gap-2 font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary">
                  person_add
                </span>
                <span>Create Admin</span>
              </Link>
              <Link
                to="/super-admin/events/new"
                className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center gap-2 font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary">
                  add_circle
                </span>
                <span>Create Event</span>
              </Link>
              <Link
                to="/super-admin/security"
                className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center gap-2 font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[17px] text-success">
                  verified_user
                </span>
                <span>Security Centre</span>
              </Link>
              <Link
                to="/super-admin/health"
                className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center gap-2 font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[17px] text-success">
                  health_and_safety
                </span>
                <span>Platform Health</span>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </SuperAdminLayout>
  );
}
