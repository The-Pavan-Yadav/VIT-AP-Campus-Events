import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { AUTHORIZED_SUPER_ADMIN_UID } from '../../lib/authRoles';
import { formatFirestoreTimestamp } from '../../lib/firestoreData';
import { FirebaseConnectivityReport, verifyFirebaseConnectivity } from '../../lib/firebase';
import { superAdminApi } from '../../lib/superAdminApi';
import { AdminAuditLog } from '../../types';

function useEnrichedAuditLogs() {
  const {
    admins,
    auditLogs,
    auditLogsLoading,
    hasMoreAuditLogs,
    loadingMoreAuditLogs,
    loadMoreAuditLogs,
    ensureCollectionLoaded,
    showToast,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  useEffect(() => {
    void Promise.all([
      ensureCollectionLoaded('admins'),
      ensureCollectionLoaded('logs'),
    ]);
  }, [ensureCollectionLoaded]);
  const [apiLogs, setApiLogs] = useState<AdminAuditLog[] | null>(null);
  const [apiHasMore, setApiHasMore] = useState<boolean>(false);
  const [apiCursor, setApiCursor] = useState<string | null>(null);
  const [apiLoadingMore, setApiLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState(false);

  const enriched = useMemo(() => {
    const adminNameById = new Map<string, string>();
    const adminNameByUid = new Map<string, string>();
    for (const adm of admins) {
      if (adm.name) {
        adminNameById.set(adm.id, adm.name);
        if (adm.uid) adminNameByUid.set(adm.uid, adm.name);
      }
    }

    return (apiLogs ?? auditLogs).map((log) => {
      const resolvedName =
        log.adminName ||
        (log.adminId === 'SUPER-ADMIN'
          ? 'Super Admin'
          : log.adminId === 'SYSTEM-SCHEDULER'
            ? 'IST Scheduler'
            : (log.actorUid ? adminNameByUid.get(log.actorUid) : undefined) ||
              adminNameById.get(log.adminId) ||
              log.adminId);
      return {
        ...log,
        adminName: resolvedName,
        targetRecord: log.targetRecord || '—',
      };
    });
  }, [admins, apiLogs, auditLogs]);

  const refreshFromServer = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const idToken = await getVerifiedIdToken(false);
      const res = await superAdminApi.listAuditLogs(idToken, 50);
      setApiLogs(
        res.logs.map((l) => ({
          ...l,
          timestamp: formatFirestoreTimestamp(l.timestamp),
        })),
      );
      setApiHasMore(Boolean(res.hasMore));
      setApiCursor(res.nextCursor ?? null);
      showToast('Audit records synced from server', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch audit logs', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const loadMore = async () => {
    if (apiLogs !== null) {
      if (!apiHasMore || !apiCursor || apiLoadingMore) return;
      setApiLoadingMore(true);
      try {
        const idToken = await getVerifiedIdToken(false);
        const res = await superAdminApi.listAuditLogs(idToken, 50, apiCursor);
        const nextItems = res.logs.map((l) => ({
          ...l,
          timestamp: formatFirestoreTimestamp(l.timestamp),
        }));
        setApiLogs((prev) => {
          const byId = new Map<string, AdminAuditLog>();
          for (const item of prev ?? []) byId.set(item.id, item);
          for (const item of nextItems) byId.set(item.id, item);
          return Array.from(byId.values());
        });
        setApiHasMore(Boolean(res.hasMore));
        setApiCursor(res.nextCursor ?? null);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to load more logs', 'error');
      } finally {
        setApiLoadingMore(false);
      }
      return;
    }
    await loadMoreAuditLogs();
  };

  return {
    logs: enriched,
    loading: auditLogsLoading,
    refreshing,
    refreshFromServer,
    hasMore: apiLogs !== null ? apiHasMore : hasMoreAuditLogs,
    loadingMore: apiLogs !== null ? apiLoadingMore : loadingMoreAuditLogs,
    loadMore,
  };
}

export function SuperAdminRecentActivityPage() {
  const { logs, loading, refreshing, refreshFromServer } = useEnrichedAuditLogs();
  const [category, setCategory] = useState<'all' | 'events' | 'auth' | 'admins' | 'platform'>('all');

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      const text = `${log.event} ${log.targetRecord}`.toLowerCase();
      if (category === 'events') return /event|od|featured|submission|issue/.test(text);
      if (category === 'auth') return /sign in|sign out|password|accessed|revoked/.test(text);
      if (category === 'admins') return /admin|student/.test(text);
      if (category === 'platform') return /setting|announcement|category|cloudinary/.test(text);
      return true;
    });
  }, [logs, category]);

  return (
    <SuperAdminLayout
      title="Recent Admin Activity"
      breadcrumb="Recent Admin Activity"
      subtitle="Live timeline of privileged administrative operations across events, accounts, and security."
      actions={
        <button
          type="button"
          onClick={() => void refreshFromServer()}
          disabled={refreshing}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-50"
        >
          <span
            className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          >
            refresh
          </span>
          Sync Server
        </button>
      }
    >
      <div className="space-y-gutter-md">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'All Activity'],
              ['events', 'Events & Moderation'],
              ['auth', 'Auth & Sessions'],
              ['admins', 'Admin & Student Accounts'],
              ['platform', 'Settings & Media'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors ${
                category === key
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {loading && filtered.length === 0 ? (
            <p className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading recent administrative activity...
            </p>
          ) : filtered.length === 0 ? (
            <p className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No administrative events recorded for this filter.
            </p>
          ) : (
            filtered.slice(0, 60).map((log) => (
              <div
                key={log.id}
                className="p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                    {log.event}
                  </p>
                  <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {log.adminName} ({log.adminId}) · Record: {log.targetRecord} · IP: {log.targetIp}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  {log.timestamp}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </SuperAdminLayout>
  );
}

export function SuperAdminActivityLogsPage() {
  const { logs, loading, refreshing, refreshFromServer, hasMore, loadingMore, loadMore } =
    useEnrichedAuditLogs();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      `${l.adminName} ${l.adminId} ${l.event} ${l.targetRecord} ${l.targetIp} ${l.timestamp}`
        .toLowerCase()
        .includes(q),
    );
  }, [logs, search]);

  const exportCsv = () => {
    const escape = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Timestamp', 'Administrator', 'Admin ID', 'Action', 'Affected Record', 'IP'].join(',');
    const rows = filtered.map((l) =>
      [l.timestamp, l.adminName ?? '', l.adminId, l.event, l.targetRecord ?? '', l.targetIp]
        .map(escape)
        .join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vitap-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SuperAdminLayout
      title="Activity Logs"
      breadcrumb="Activity Logs"
      subtitle="Immutable backend audit trail visible exclusively to the Super Admin."
    >
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by admin name, ID, action, record, IP..."
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-body-sm w-full sm:w-80"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshFromServer()}
              disabled={refreshing}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-50"
            >
              <span
                className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
              Refresh
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                download
              </span>
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Timestamp</th>
                <th className="px-gutter-md py-gutter-sm">Administrator</th>
                <th className="px-gutter-md py-gutter-sm">Action</th>
                <th className="px-gutter-md py-gutter-sm">Affected Record</th>
                <th className="px-gutter-md py-gutter-sm">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-gutter-md py-gutter-lg text-center text-body-sm">
                    Loading audit logs...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-gutter-md py-gutter-lg text-center text-body-sm">
                    No matching audit records found.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id}>
                    <td className="px-gutter-md py-gutter-sm font-mono text-[11px] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="font-label text-label-sm">{log.adminName}</div>
                      <div className="font-mono text-[10px] text-light-primary dark:text-dark-primary">
                        {log.adminId}
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                      {log.event}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-[220px] truncate">
                      {log.targetRecord}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      {log.targetIp}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {hasMore && (
          <div className="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadMore()}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
            >
              {loadingMore ? 'Loading more audit logs...' : 'Load More Audit Logs'}
            </button>
          </div>
        )}
      </section>
    </SuperAdminLayout>
  );
}

export function SuperAdminLoginHistoryPage() {
  const { logs, loading, refreshing, refreshFromServer, hasMore, loadingMore, loadMore } =
    useEnrichedAuditLogs();

  const authEvents = useMemo(
    () =>
      logs.filter((l) =>
        /sign in|sign out|accessed admin cms|password reset|suspended|reactivated/i.test(
          l.event,
        ),
      ),
    [logs],
  );

  return (
    <SuperAdminLayout
      title="Administrator Login History"
      breadcrumb="Administrator Login History"
      subtitle="Authentication, Admin CMS entry, sign-out, and session revocation records."
      actions={
        <button
          type="button"
          onClick={() => void refreshFromServer()}
          disabled={refreshing}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-50"
        >
          <span
            className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          >
            refresh
          </span>
          Refresh
        </button>
      }
    >
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Timestamp</th>
                <th className="px-gutter-md py-gutter-sm">Administrator</th>
                <th className="px-gutter-md py-gutter-sm">Session Event</th>
                <th className="px-gutter-md py-gutter-sm">Account / Target</th>
                <th className="px-gutter-md py-gutter-sm">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {loading && authEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-gutter-md py-gutter-lg text-center text-body-sm">
                    Loading login history...
                  </td>
                </tr>
              ) : authEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-gutter-md py-gutter-lg text-center text-body-sm">
                    No administrator login or session events recorded yet.
                  </td>
                </tr>
              ) : (
                authEvents.map((log) => (
                  <tr key={log.id}>
                    <td className="px-gutter-md py-gutter-sm font-mono text-[11px] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="font-label text-label-sm">{log.adminName}</div>
                      <div className="font-mono text-[10px] text-light-primary dark:text-dark-primary">
                        {log.adminId}
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                      {log.event}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {log.targetRecord}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      {log.targetIp}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {hasMore && (
          <div className="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadMore()}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
            >
              {loadingMore ? 'Loading more audit logs...' : 'Load More Audit Logs'}
            </button>
          </div>
        )}
      </section>
    </SuperAdminLayout>
  );
}

export function SuperAdminSecurityCentrePage() {
  const {
    admins,
    studentsDirectory,
    dashboardStats,
    isScopeLoaded,
    applyAdminPatchedLocal,
    ensureCollectionLoaded,
    showToast,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      ensureCollectionLoaded('admins'),
      ensureCollectionLoaded('dashboard_stats'),
    ]);
  }, [ensureCollectionLoaded]);

  const activeAdmins = admins.filter((a) => a.status === 'Active');
  const suspendedAdmins = admins.filter((a) => a.status === 'Suspended');
  const suspendedStudentsCount = isScopeLoaded('students')
    ? studentsDirectory.filter((s) => s.status === 'Suspended').length
    : dashboardStats.studentsSuspended;

  const handleRevokeAdmin = async (uid: string, name: string) => {
    if (busyUid) return;
    setBusyUid(uid);
    try {
      const idToken = await getVerifiedIdToken(true);
      await superAdminApi.updateAdmin(idToken, { id: uid, patch: { status: 'Suspended' } });
      applyAdminPatchedLocal(uid, { status: 'Suspended' });
      showToast(`Suspended ${name} and revoked all active sessions`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke admin', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <SuperAdminLayout
      title="Security Centre"
      breadcrumb="Security Centre"
      subtitle="Role isolation boundaries, Firebase Auth custom-claim policies, and active session revocation."
    >
      <div className="space-y-gutter-lg">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md space-y-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Authorization Model
            </span>
            <p className="font-title text-title-md">3 Strict Roles</p>
            <p className="font-mono text-[11px] text-success">
              super_admin · admin · student
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md space-y-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Pinned Super Admin UID
            </span>
            <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary break-all">
              {AUTHORIZED_SUPER_ADMIN_UID}
            </p>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Single-owner lock enforced on client, API, and rules.
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md space-y-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Revoked Accounts
            </span>
            <p className="font-title text-title-md tabular-nums">
              {suspendedAdmins.length} Admins · {suspendedStudentsCount} Students
            </p>
            <Link
              to="/super-admin/admins/suspended"
              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
            >
              Inspect suspended →
            </Link>
          </div>
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-sm">
          <h2 className="font-title text-title-lg">Active Firestore &amp; Backend Protections</h2>
          <ul className="space-y-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant list-disc pl-5">
            <li>
              <strong>Audit Log Isolation (`admin_logs`):</strong> Firestore client reads allowed only for `isSuperAdmin()`; all client creates/updates/deletes denied (`if false`); backend `/api/super-admin/audit-logs` enforces `verifySuperAdminRequest`.
            </li>
            <li>
              <strong>Private Media Protection:</strong> Report-an-Issue screenshots stored under Cloudinary `authenticated` delivery mode and streamed only to active administrators via `/api/admin/media/screenshot`.
            </li>
            <li>
              <strong>Student Verification &amp; RegNo Uniqueness:</strong> Registration requires verified email ownership with server-enforced `student_reg_nos` uniqueness transactions.
            </li>
          </ul>
        </section>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-title text-title-md">
              Emergency Session Revocation ({activeAdmins.length} Active Admins)
            </h2>
          </div>
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {activeAdmins.length === 0 ? (
              <p className="p-gutter-md text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No active normal administrators currently provisioned.
              </p>
            ) : (
              activeAdmins.map((adm) => {
                const uid = adm.uid ?? adm.id;
                return (
                  <div
                    key={uid}
                    className="p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-label text-label-md">
                        {adm.name} <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">({adm.id})</span>
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {adm.email} · {adm.role} · Last login: {adm.lastLogin}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyUid === uid}
                      onClick={() => void handleRevokeAdmin(uid, adm.name)}
                      className="px-3 py-1 rounded border border-light-error dark:border-dark-error text-light-error dark:text-dark-error font-label text-label-sm hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 disabled:opacity-50 shrink-0"
                    >
                      {busyUid === uid ? 'Revoking...' : 'Suspend & Revoke Session'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </SuperAdminLayout>
  );
}

export function SuperAdminPlatformHealthPage() {
  const {
    events,
    studentsDirectory,
    submissions,
    issues,
    dashboardStats,
    isScopeLoaded,
    ensureCollectionLoaded,
  } = useAppState();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    void ensureCollectionLoaded('dashboard_stats');
  }, [ensureCollectionLoaded]);
  const [fbReport, setFbReport] = useState<FirebaseConnectivityReport | null>(null);
  const [apiHealth, setApiHealth] = useState<{
    ok: boolean;
    status: number;
    adminSdkConfigured?: boolean;
    cloudinaryConfigured?: boolean;
    latencyMs?: number;
  } | null>(null);

  const runDiagnostics = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const fb = await verifyFirebaseConnectivity();
      setFbReport(fb);

      const started = performance.now();
      const res = await fetch('/api/health');
      const latencyMs = Math.round(performance.now() - started);
      const data = await res.json().catch(() => ({}));
      setApiHealth({
        ok: res.ok && Boolean(data?.ok),
        status: res.status,
        adminSdkConfigured: data?.adminSdkConfigured,
        cloudinaryConfigured: data?.cloudinaryConfigured,
        latencyMs,
      });
    } catch {
      setApiHealth({ ok: false, status: 0 });
    } finally {
      setChecking(false);
    }
  };

  return (
    <SuperAdminLayout
      title="Platform Health"
      breadcrumb="Platform Health"
      subtitle="Live connectivity diagnostics across Firebase Auth, Cloud Firestore, Vercel API, and Cloudinary."
      actions={
        <button
          type="button"
          onClick={() => void runDiagnostics()}
          disabled={checking}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
        >
          <span
            className={`material-symbols-outlined text-[16px] ${checking ? 'animate-spin' : ''}`}
            aria-hidden="true"
          >
            {checking ? 'progress_activity' : 'monitor_heart'}
          </span>
          {checking ? 'Running Check...' : 'Run Live Diagnostics'}
        </button>
      }
    >
      <div className="space-y-gutter-lg">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-2">
            <h2 className="font-title text-title-md">Firebase Web SDK &amp; Firestore</h2>
            {fbReport ? (
              <div className="space-y-1.5 font-mono text-[12px]">
                <p>Project ID: {fbReport.projectId}</p>
                <p>Auth Ready: {fbReport.authReady ? 'YES' : 'NO'}</p>
                <p>Firestore Reachable: {fbReport.firestoreReachable ? 'YES' : 'NO'}</p>
                <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Detail: {fbReport.firestoreDetail}
                </p>
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Click &ldquo;Run Live Diagnostics&rdquo; to probe Firebase Auth readiness and Firestore rules enforcement.
              </p>
            )}
          </section>

          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-2">
            <h2 className="font-title text-title-md">Backend API &amp; Cloudinary</h2>
            {apiHealth ? (
              <div className="space-y-1.5 font-mono text-[12px]">
                <p>Endpoint Status: HTTP {apiHealth.status} ({apiHealth.ok ? 'HEALTHY' : 'UNAVAILABLE'})</p>
                <p>Latency: {apiHealth.latencyMs ?? '—'} ms</p>
                <p>Admin SDK Configured: {apiHealth.adminSdkConfigured ? 'YES' : 'NO'}</p>
                <p>Cloudinary Configured: {apiHealth.cloudinaryConfigured ? 'YES' : 'NO'}</p>
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Click &ldquo;Run Live Diagnostics&rdquo; to inspect `/api/health`, Admin SDK, and Cloudinary configuration.
              </p>
            )}
          </section>
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg">
          <h2 className="font-title text-title-md mb-gutter-sm">Live Synced Collection Telemetry</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md font-mono text-[12px]">
            <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Active Events</div>
              <div className="text-title-md font-semibold mt-1">
                {isScopeLoaded('dashboard_stats') ? dashboardStats.eventsActive : events.length}
              </div>
            </div>
            <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Student Profiles</div>
              <div className="text-title-md font-semibold mt-1">
                {isScopeLoaded('dashboard_stats')
                  ? dashboardStats.studentsTotal
                  : studentsDirectory.length}
              </div>
            </div>
            <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Submissions</div>
              <div className="text-title-md font-semibold mt-1">
                {isScopeLoaded('dashboard_stats')
                  ? dashboardStats.submissionsTotal
                  : submissions.length}
              </div>
            </div>
            <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Issues Logged</div>
              <div className="text-title-md font-semibold mt-1">
                {isScopeLoaded('dashboard_stats') ? dashboardStats.issuesTotal : issues.length}
              </div>
            </div>
          </div>
        </section>
      </div>
    </SuperAdminLayout>
  );
}
