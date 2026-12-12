import { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { auth } from '../../lib/firebase';
import { adminStudentsApi } from '../../lib/superAdminApi';
import { StudentProfileData } from '../../types';

export function AdminStudentsPage() {
  const {
    studentsDirectory,
    studentsLoading,
    hasMoreStudents,
    loadingMoreStudents,
    loadMoreStudents,
    dashboardStats,
    isScopeLoaded,
    ensureCollectionLoaded,
    applyStudentStatusLocal,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('students');
  }, [ensureCollectionLoaded]);

  useEffect(() => {
    if (hasMoreStudents) {
      void ensureCollectionLoaded('dashboard_stats');
    }
  }, [ensureCollectionLoaded, hasMoreStudents]);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Suspended'>('All');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const branches = useMemo(() => {
    const set = new Set<string>();
    for (const s of studentsDirectory) {
      if (s.branch.trim()) set.add(s.branch.trim());
    }
    return ['All', ...Array.from(set).sort()];
  }, [studentsDirectory]);

  const stats = useMemo(() => {
    if (hasMoreStudents && isScopeLoaded('dashboard_stats')) {
      return {
        total: dashboardStats.studentsTotal,
        active: dashboardStats.studentsActive,
        suspended: dashboardStats.studentsSuspended,
        branchesCount: Math.max(0, branches.length - 1),
      };
    }
    const active = studentsDirectory.filter((s) => s.status === 'Active').length;
    const suspended = studentsDirectory.filter((s) => s.status === 'Suspended').length;
    return {
      total: studentsDirectory.length,
      active,
      suspended,
      branchesCount: Math.max(0, branches.length - 1),
    };
  }, [studentsDirectory, branches, hasMoreStudents, isScopeLoaded, dashboardStats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentsDirectory.filter((s) => {
      if (branchFilter !== 'All' && s.branch.trim() !== branchFilter) return false;
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.regNo} ${s.email} ${s.branch} ${s.year}`
        .toLowerCase()
        .includes(q);
    });
  }, [studentsDirectory, search, branchFilter, statusFilter]);

  const handleToggleStatus = async (stu: StudentProfileData) => {
    if (busyUid) return;
    const current = auth.currentUser;
    if (!current) {
      showToast('Administrator session required', 'error');
      return;
    }

    const nextStatus: StudentProfileData['status'] =
      stu.status === 'Active' ? 'Suspended' : 'Active';
    setBusyUid(stu.id);
    try {
      const token = await current.getIdToken(true);
      await adminStudentsApi.setStudentStatus(token, stu.id, nextStatus);
      applyStudentStatusLocal(stu.id, nextStatus);
      showToast(
        nextStatus === 'Suspended'
          ? `Suspended ${stu.name} (${stu.regNo}) and revoked active sessions`
          : `Reactivated ${stu.name} (${stu.regNo})`,
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update student status',
        'error',
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <AdminLayout
      title="Student Management"
      breadcrumb="Student Management"
      subtitle="Manage verified student profiles, branch filters, and platform access."
    >
      <div className="space-y-gutter-md">
        {/* Student Account Statistics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Students
            </p>
            <p className="font-headline text-headline-md mt-1 tabular-nums">{stats.total}</p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Active Accounts
            </p>
            <p className="font-headline text-headline-md mt-1 text-light-primary dark:text-dark-primary tabular-nums">
              {stats.active}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Suspended
            </p>
            <p className="font-headline text-headline-md mt-1 text-light-error dark:text-dark-error tabular-nums">
              {stats.suspended}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Branches Represented
            </p>
            <p className="font-headline text-headline-md mt-1 tabular-nums">
              {stats.branchesCount}
            </p>
          </div>
        </div>

        {/* Registered Students Table */}
        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-sm">
            <span className="font-title text-title-md">
              Registered Students ({filtered.length})
            </span>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, reg no, branch..."
                className="px-gutter-md py-1.5 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
              <select
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-gutter-sm py-1.5 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              >
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b === 'All' ? 'All Branches' : b}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'All' | 'Active' | 'Suspended')
                }
                className="px-gutter-sm py-1.5 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="px-gutter-md py-gutter-sm">Student</th>
                  <th className="px-gutter-md py-gutter-sm">Reg No.</th>
                  <th className="px-gutter-md py-gutter-sm">Branch &amp; Year</th>
                  <th className="px-gutter-md py-gutter-sm">Status</th>
                  <th className="px-gutter-md py-gutter-sm text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {studentsLoading && studentsDirectory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Loading registered students from Firestore...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      No registered students match the current filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((stu) => {
                    const isBusy = busyUid === stu.id;
                    return (
                      <tr key={stu.id}>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-title text-title-md">{stu.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {stu.email}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm">
                          {stu.regNo}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-body text-body-md">{stu.branch}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {stu.year}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                              stu.status === 'Active'
                                ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                            }`}
                          >
                            {stu.status}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleStatus(stu)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-50"
                          >
                            {isBusy
                              ? 'Updating...'
                              : stu.status === 'Active'
                              ? 'Suspend'
                              : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {hasMoreStudents && (
            <div className="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-center">
              <button
                type="button"
                disabled={loadingMoreStudents}
                onClick={() => void loadMoreStudents()}
                className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
              >
                {loadingMoreStudents ? 'Loading more students...' : 'Load More Students'}
              </button>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
