import React, { useState } from 'react';
import {
  AdminPasswordFields,
  evaluatePasswordStrength,
} from '../../components/common/AdminPasswordFields';
import { Modal } from '../../components/common/Modal';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { superAdminApi } from '../../lib/superAdminApi';
import { formatFirestoreTimestamp } from '../../lib/firestoreData';
import { AdminAccount, AdminAuditLog } from '../../types';

export function SuperAdminPortalPage() {
  const {
    admins,
    adminsLoading,
    auditLogs,
    auditLogsLoading,
    platformSettings,
    updatePlatformSettings,
    showToast,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [apiLogs, setApiLogs] = useState<AdminAuditLog[] | null>(null);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  const adminNameById = new Map<string, string>();
  const adminNameByUid = new Map<string, string>();
  for (const adm of admins) {
    if (adm.name) {
      adminNameById.set(adm.id, adm.name);
      if (adm.uid) adminNameByUid.set(adm.uid, adm.name);
    }
  }

  const displayedLogs = (apiLogs ?? auditLogs)
    .map((log) => {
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
    })
    .filter((log) => {
      const q = logSearch.trim().toLowerCase();
      if (!q) return true;
      return `${log.adminName} ${log.adminId} ${log.event} ${log.targetRecord} ${log.targetIp} ${log.timestamp}`
        .toLowerCase()
        .includes(q);
    });

  const handleRefreshAuditLogs = async () => {
    if (refreshingLogs) return;
    setRefreshingLogs(true);
    try {
      const idToken = await getVerifiedIdToken(false);
      const res = await superAdminApi.listAuditLogs(idToken, 150);
      setApiLogs(
        res.logs.map((l) => ({
          ...l,
          timestamp: formatFirestoreTimestamp(l.timestamp),
        })),
      );
      showToast('Audit history refreshed from server', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to refresh audit logs', 'error');
    } finally {
      setRefreshingLogs(false);
    }
  };

  const activeCount = admins.filter((a) => a.status === 'Active').length;
  const suspendedCount = admins.filter((a) => a.status === 'Suspended').length;

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<AdminAccount['role']>('Events Moderator');
  const [formDept, setFormDept] = useState('Student Technical Council');
  const [formPassword, setFormPassword] = useState('');
  const [formConfirmPassword, setFormConfirmPassword] = useState('');

  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

  const createStrength = evaluatePasswordStrength(formPassword);
  const canSubmitCreate =
    createStrength.isValid && formPassword === formConfirmPassword;

  const resetStrength = evaluatePasswordStrength(resetPassword);
  const canSubmitReset =
    resetStrength.isValid && resetPassword === resetConfirmPassword;

  const openCreate = () => {
    setFormName('');
    setFormEmail('');
    setFormRole('Events Moderator');
    setFormDept('Student Technical Council');
    setFormPassword('');
    setFormConfirmPassword('');
    setCreateOpen(true);
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setFormPassword('');
    setFormConfirmPassword('');
  };

  const openReset = (adm: AdminAccount) => {
    setResetPassword('');
    setResetConfirmPassword('');
    setResetTarget(adm);
  };

  const closeReset = () => {
    setResetTarget(null);
    setResetPassword('');
    setResetConfirmPassword('');
  };

  const openEdit = (adm: AdminAccount) => {
    setEditTarget(adm);
    setFormName(adm.name);
    setFormEmail(adm.email);
    setFormRole(adm.role);
    setFormDept(adm.department);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitCreate || submitting) return;
    setSubmitting(true);
    try {
      const idToken = await getVerifiedIdToken(true);
      const created = await superAdminApi.createAdmin(idToken, {
        name: formName,
        email: formEmail,
        role: formRole,
        department: formDept,
        initialPassword: formPassword,
      });
      showToast(`Created admin account ${created.name} (${created.id})`, 'success');
      closeCreate();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create administrator', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !canSubmitReset || submitting) return;
    const targetUid = resetTarget.uid ?? resetTarget.id;
    setSubmitting(true);
    try {
      const idToken = await getVerifiedIdToken(true);
      await superAdminApi.resetAdminPassword(idToken, {
        id: targetUid,
        newPassword: resetPassword,
      });
      showToast(`New password assigned & sessions revoked for ${resetTarget.name}`, 'success');
      closeReset();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password reset failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || submitting) return;
    const targetUid = editTarget.uid ?? editTarget.id;
    setSubmitting(true);
    try {
      const idToken = await getVerifiedIdToken(true);
      const patch = {
        name: formName,
        email: formEmail,
        role: formRole,
        department: formDept,
      };
      await superAdminApi.updateAdmin(idToken, { id: targetUid, patch });
      showToast(`Updated administrator ${editTarget.id}`, 'success');
      setEditTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAdminStatus = async (adm: AdminAccount) => {
    const targetUid = adm.uid ?? adm.id;
    if (busyUid) return;
    setBusyUid(targetUid);
    try {
      const idToken = await getVerifiedIdToken(true);
      const nextStatus: AdminAccount['status'] =
        adm.status === 'Active' ? 'Suspended' : 'Active';
      await superAdminApi.updateAdmin(idToken, {
        id: targetUid,
        patch: { status: nextStatus },
      });
      showToast(
        nextStatus === 'Suspended'
          ? `Suspended ${adm.name} and revoked active sessions`
          : `Reactivated ${adm.name}`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || submitting) return;
    const targetUid = deleteTarget.uid ?? deleteTarget.id;
    setSubmitting(true);
    try {
      const idToken = await getVerifiedIdToken(true);
      await superAdminApi.deleteAdmin(idToken, targetUid);
      showToast(`Deleted administrator ${deleteTarget.name}`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettingToggle = async (
    patch: Partial<typeof platformSettings>,
  ) => {
    try {
      const idToken = await getVerifiedIdToken(true);
      await superAdminApi.updatePlatformSettings(idToken, patch);
      updatePlatformSettings(patch);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings', 'error');
    }
  };

  return (
    <SuperAdminLayout>
      <div className="flex flex-col gap-gutter-lg">
        {/* Administrator Management */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="p-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-headline text-headline-md">Administrator Management</h1>
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Total: {admins.length}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-mono text-[11px]">
                  Active: {activeCount}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-mono text-[11px]">
                  Suspended: {suspendedCount}
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Provision, edit, suspend, or revoke Admin CMS accounts and role boundaries.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              Create Admin Account
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="px-gutter-md py-gutter-sm">Admin ID</th>
                  <th className="px-gutter-md py-gutter-sm">Administrator</th>
                  <th className="px-gutter-md py-gutter-sm">Role</th>
                  <th className="px-gutter-md py-gutter-sm">Status</th>
                  <th className="px-gutter-md py-gutter-sm">Last Login</th>
                  <th className="px-gutter-md py-gutter-sm text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {adminsLoading && admins.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Loading administrator directory from Firestore...
                    </td>
                  </tr>
                ) : admins.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      No administrator accounts provisioned yet. Click &ldquo;Create Admin Account&rdquo; to add one.
                    </td>
                  </tr>
                ) : (
                  admins.map((adm) => {
                    const targetUid = adm.uid ?? adm.id;
                    const isBusy = busyUid === targetUid;
                    return (
                      <tr key={targetUid}>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                          {adm.id}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-title text-title-md">{adm.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {adm.email} · {adm.department}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-label text-label-md">{adm.role}</td>
                        <td className="px-gutter-md py-gutter-sm">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleAdminStatus(adm)}
                            title={adm.status === 'Active' ? 'Click to suspend account' : 'Click to reactivate account'}
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm disabled:opacity-50 ${
                              adm.status === 'Active'
                                ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                            }`}
                          >
                            {isBusy ? 'Updating...' : adm.status}
                          </button>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {adm.lastLogin}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(adm)}
                              aria-label={`Edit ${adm.name}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openReset(adm)}
                              aria-label={`Reset password for ${adm.name}`}
                              title="Reset Password"
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant"
                            >
                              <span className="material-symbols-outlined text-[16px]">key</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(adm)}
                              aria-label={`Delete ${adm.name}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Login History & Activity Logs */}
          <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
            <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-title-lg">
                  Administrator Login History &amp; Activity Logs
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Immutable backend audit trail visible exclusively to Super Admin.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter admin, action, record..."
                  className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-body-sm w-44 sm:w-52"
                />
                <button
                  type="button"
                  onClick={() => void handleRefreshAuditLogs()}
                  disabled={refreshingLogs}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline font-label text-label-sm disabled:opacity-50"
                >
                  <span
                    className={`material-symbols-outlined text-[15px] ${
                      refreshingLogs ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  >
                    refresh
                  </span>
                  <span>Refresh</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <th className="px-gutter-md py-gutter-sm">Timestamp</th>
                    <th className="px-gutter-md py-gutter-sm">Administrator</th>
                    <th className="px-gutter-md py-gutter-sm">Action</th>
                    <th className="px-gutter-md py-gutter-sm">Affected Record</th>
                    <th className="px-gutter-md py-gutter-sm">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {auditLogsLoading && displayedLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        Loading audit logs...
                      </td>
                    </tr>
                  ) : displayedLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        No matching administrative actions recorded.
                      </td>
                    </tr>
                  ) : (
                    displayedLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-gutter-md py-gutter-sm font-mono text-[11px] whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex flex-col min-w-0">
                            <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                              {log.adminName}
                            </span>
                            <span className="font-mono text-[10px] text-light-primary dark:text-dark-primary">
                              {log.adminId}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                          {log.event}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-[180px] truncate" title={log.targetRecord}>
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
          </section>

          {/* Global Platform Settings & Role Boundaries */}
          <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg">
              Global Platform Settings &amp; Role Boundaries
            </h2>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-label text-label-md">Require OD Circular Reference</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Admins must log a confirmation source before marking OD Available.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformSettings.odVerificationRequired}
                  onChange={(e) =>
                    void handleSettingToggle({ odVerificationRequired: e.target.checked })
                  }
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </label>

              <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-label text-label-md">Public Event Intake Open</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Allow student clubs to submit new events for review.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformSettings.studentSubmissionsOpen}
                  onChange={(e) =>
                    void handleSettingToggle({ studentSubmissionsOpen: e.target.checked })
                  }
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </label>

              <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-label text-label-md">Maintenance Mode Banner</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Restrict public mutations during backend cutover.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformSettings.maintenanceMode}
                  onChange={(e) =>
                    void handleSettingToggle({ maintenanceMode: e.target.checked })
                  }
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </label>
            </div>
          </section>
        </div>
      </div>

      {/* Create Admin Account Modal */}
      <Modal
        open={createOpen}
        onClose={closeCreate}
        title="Create Admin Account"
        subtitle="Provision a new moderator or OD coordinator with an initial password."
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Full Name *</span>
            <input
              required
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Ananya Deshmukh"
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Email Address *</span>
            <input
              required
              type="email"
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              placeholder="admin@vitapcampus.local"
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Role</span>
              <select
                value={formRole}
                onChange={(e) => setFormRole(e.target.value as AdminAccount['role'])}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              >
                <option>Platform Admin</option>
                <option>Events Moderator</option>
                <option>OD Coordinator</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Department / Cell</span>
              <input
                type="text"
                value={formDept}
                onChange={(e) => setFormDept(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
          </div>

          <AdminPasswordFields
            password={formPassword}
            confirmPassword={formConfirmPassword}
            onPasswordChange={setFormPassword}
            onConfirmPasswordChange={setFormConfirmPassword}
            passwordLabel="Create Password"
          />

          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Initial passwords are never displayed or stored in plaintext and will be provisioned via server-side Firebase Admin SDK when integrated.
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeCreate}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmitCreate || submitting}
              className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Provisioning...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Administrator Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Administrator"
        subtitle={editTarget?.id}
      >
        <form onSubmit={handleEdit} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Full Name *</span>
            <input
              required
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Email Address *</span>
            <input
              required
              type="email"
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Role</span>
            <select
              value={formRole}
              onChange={(e) => setFormRole(e.target.value as AdminAccount['role'])}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            >
              <option>Platform Admin</option>
              <option>Events Moderator</option>
              <option>OD Coordinator</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Department / Cell</span>
            <input
              type="text"
              value={formDept}
              onChange={(e) => setFormDept(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Admin Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={closeReset}
        title="Reset Admin Password"
        subtitle={resetTarget ? `${resetTarget.name} (${resetTarget.email})` : undefined}
      >
        <form onSubmit={handleResetPasswordSubmit} className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Assign a new password for <strong>{resetTarget?.name}</strong>. Existing passwords are never stored or displayed in plaintext; updates will execute server-side via Firebase Admin SDK.
          </p>

          <AdminPasswordFields
            password={resetPassword}
            confirmPassword={resetConfirmPassword}
            onPasswordChange={setResetPassword}
            onConfirmPasswordChange={setResetConfirmPassword}
            passwordLabel="New Password"
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeReset}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmitReset || submitting}
              className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Updating Password...' : 'Assign New Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Administrator Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Administrator"
        subtitle={deleteTarget?.id}
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md">
            Permanently remove administrator access for <strong>{deleteTarget?.name}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDeleteConfirm()}
              className="px-4 py-1.5 rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md disabled:opacity-50"
            >
              {submitting ? 'Deleting...' : 'Delete Administrator'}
            </button>
          </div>
        </div>
      </Modal>
    </SuperAdminLayout>
  );
}
