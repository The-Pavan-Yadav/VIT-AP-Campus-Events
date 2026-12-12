import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { superAdminApi } from '../../lib/superAdminApi';
import { AdminAccount } from '../../types';
import {
  AdminPasswordFields,
  evaluatePasswordStrength,
} from '../common/AdminPasswordFields';
import { Modal } from '../common/Modal';

export function CreateAdminAccountForm({
  onCreated,
  onCancel,
}: {
  onCreated?: () => void;
  onCancel?: () => void;
}) {
  const { showToast, applyAdminCreatedLocal } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<AdminAccount['role']>('Events Moderator');
  const [formDept, setFormDept] = useState('Student Technical Council');
  const [formPassword, setFormPassword] = useState('');
  const [formConfirmPassword, setFormConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const createStrength = evaluatePasswordStrength(formPassword);
  const canSubmit = createStrength.isValid && formPassword === formConfirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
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
      applyAdminCreatedLocal({
        uid: created.uid,
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        department: created.department,
        status: created.status,
        lastLogin: created.lastLogin,
      });
      setFormName('');
      setFormEmail('');
      setFormRole('Events Moderator');
      setFormDept('Student Technical Council');
      setFormPassword('');
      setFormConfirmPassword('');
      onCreated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create administrator', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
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
            placeholder="admin@vitap.ac.in"
            className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
          />
        </label>
      </div>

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
        Initial passwords are provisioned directly via Firebase Admin SDK and are never stored or displayed in plaintext.
      </p>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {submitting ? 'Provisioning...' : 'Create Account'}
        </button>
      </div>
    </form>
  );
}

export function AdminDirectoryPanel({
  mode = 'all',
}: {
  mode?: 'all' | 'suspended';
}) {
  const {
    admins,
    adminsLoading,
    hasMoreAdmins,
    loadingMoreAdmins,
    loadMoreAdmins,
    ensureCollectionLoaded,
    showToast,
    applyAdminPatchedLocal,
    applyAdminDeletedLocal,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  useEffect(() => {
    void ensureCollectionLoaded('admins');
  }, [ensureCollectionLoaded]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | AdminAccount['role']>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<AdminAccount['role']>('Events Moderator');
  const [formDept, setFormDept] = useState('Student Technical Council');

  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

  const resetStrength = evaluatePasswordStrength(resetPassword);
  const canSubmitReset = resetStrength.isValid && resetPassword === resetConfirmPassword;

  const activeCount = admins.filter((a) => a.status === 'Active').length;
  const suspendedCount = admins.filter((a) => a.status === 'Suspended').length;

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter((adm) => {
      if (mode === 'suspended' && adm.status !== 'Suspended') return false;
      if (roleFilter !== 'All' && adm.role !== roleFilter) return false;
      if (q && !`${adm.id} ${adm.name} ${adm.email} ${adm.department} ${adm.role}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [admins, mode, roleFilter, search]);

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
      await superAdminApi.updateAdmin(idToken, {
        id: targetUid,
        patch: {
          name: formName,
          email: formEmail,
          role: formRole,
          department: formDept,
        },
      });
      showToast(`Updated administrator ${editTarget.id}`, 'success');
      applyAdminPatchedLocal(targetUid, {
        name: formName.trim(),
        email: formEmail.trim().toLowerCase(),
        role: formRole,
        department: formDept.trim(),
      });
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
      applyAdminPatchedLocal(targetUid, { status: nextStatus });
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
      applyAdminDeletedLocal(targetUid);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="p-gutter-md sm:p-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-title text-title-lg">
                {mode === 'suspended' ? 'Suspended Administrators' : 'All Administrators'}
              </h2>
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
              {mode === 'suspended'
                ? 'Accounts with revoked Firebase refresh tokens and blocked CMS access.'
                : 'Provision, edit, reset passwords, suspend, or remove campus administrators.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, ID..."
              className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-body-sm w-48"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'All' | AdminAccount['role'])}
              className="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-body-sm"
            >
              <option value="All">All Roles</option>
              <option value="Platform Admin">Platform Admin</option>
              <option value="Events Moderator">Events Moderator</option>
              <option value="OD Coordinator">OD Coordinator</option>
            </select>
            {mode === 'all' ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  person_add
                </span>
                Create Admin Account
              </button>
            ) : (
              <Link
                to="/super-admin/admins"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
              >
                View All ({admins.length})
              </Link>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
                    Loading administrator directory...
                  </td>
                </tr>
              ) : filteredAdmins.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    {mode === 'suspended'
                      ? 'No suspended administrator accounts.'
                      : 'No matching administrator accounts found.'}
                  </td>
                </tr>
              ) : (
                filteredAdmins.map((adm) => {
                  const targetUid = adm.uid ?? adm.id;
                  const isBusy = busyUid === targetUid;
                  return (
                    <tr key={targetUid}>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-primary dark:text-dark-primary whitespace-nowrap">
                        {adm.id}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="font-title text-title-md">{adm.name}</div>
                        <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {adm.email} · {adm.department}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md whitespace-nowrap">
                        {adm.role}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full font-label text-label-sm ${
                            adm.status === 'Active'
                              ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                              : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                          }`}
                        >
                          {adm.status}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                        {adm.lastLogin}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEdit(adm)}
                            className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-outline dark:hover:border-dark-outline disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openReset(adm)}
                            className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-outline dark:hover:border-dark-outline disabled:opacity-50"
                          >
                            Reset Password
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleAdminStatus(adm)}
                            className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-warning disabled:opacity-50"
                          >
                            {isBusy ? 'Saving...' : adm.status === 'Active' ? 'Suspend' : 'Reactivate'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(adm)}
                            aria-label={`Delete ${adm.name}`}
                            className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error disabled:opacity-50"
                          >
                            Delete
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
        {hasMoreAdmins && (
          <div className="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-center">
            <button
              type="button"
              disabled={loadingMoreAdmins}
              onClick={() => void loadMoreAdmins()}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-primary dark:text-dark-primary disabled:opacity-50"
            >
              {loadingMoreAdmins ? 'Loading more administrators...' : 'Load More Administrators'}
            </button>
          </div>
        )}
      </section>

      {/* Create Admin Account Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Admin Account"
        subtitle="Provision a new moderator or OD coordinator with an initial password."
      >
        <CreateAdminAccountForm
          onCreated={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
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
              className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-40"
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Administrator Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={closeReset}
        title="Reset Administrator Password"
        subtitle={resetTarget ? `${resetTarget.name} (${resetTarget.email})` : undefined}
      >
        <form onSubmit={handleResetPasswordSubmit} className="flex flex-col gap-gutter-md">
          <AdminPasswordFields
            password={resetPassword}
            confirmPassword={resetConfirmPassword}
            onPasswordChange={setResetPassword}
            onConfirmPasswordChange={setResetConfirmPassword}
            passwordLabel="New Password"
          />
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Assigning a new password immediately invalidates existing administrator refresh tokens and signs them out.
          </p>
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
              {submitting ? 'Updating...' : 'Assign New Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Administrator Account?"
        subtitle={
          deleteTarget ? `${deleteTarget.name} (${deleteTarget.email})` : undefined
        }
      >
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-md">
          This revokes all CMS access for {deleteTarget?.name} and removes their Firebase Auth account and profile. Audit logs remain preserved.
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
            className="px-4 py-1.5 rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md disabled:opacity-40"
          >
            {submitting ? 'Deleting...' : 'Delete Account'}
          </button>
        </div>
      </Modal>
    </>
  );
}
