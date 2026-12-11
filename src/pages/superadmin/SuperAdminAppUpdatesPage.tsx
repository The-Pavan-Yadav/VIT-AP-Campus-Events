import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { appUpdatesApi, AppReleaseUpsertPayload } from '../../lib/superAdminApi';
import { AppRelease, AppReleasePublishState, AppReleaseUpdateType } from '../../types';

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const SHA256_REGEX = /^[a-fA-F0-9]{64}$/;

interface FormState {
  versionName: string;
  versionCode: string;
  updateTitle: string;
  releaseNotes: string;
  downloadUrl: string;
  fileSize: string;
  sha256Checksum: string;
  updateType: AppReleaseUpdateType;
  reminderIntervalHours: string;
  notifyAllUsers: boolean;
}

const EMPTY_FORM: FormState = {
  versionName: '',
  versionCode: '',
  updateTitle: '',
  releaseNotes: '',
  downloadUrl: '',
  fileSize: '',
  sha256Checksum: '',
  updateType: 'Optional',
  reminderIntervalHours: '24',
  notifyAllUsers: false,
};

function formatReleaseDate(iso?: string | null): string {
  if (!iso) return 'Not published yet';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(dt);
}

function isValidHttpsApkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || /\s/.test(trimmed) || !/^https:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

type PendingConfirmation =
  | {
      kind: 'publish-mandatory-form';
      payload: AppReleaseUpsertPayload;
      editingId: string | null;
    }
  | {
      kind: 'patch-release';
      release: AppRelease;
      patch: Partial<AppReleaseUpsertPayload>;
      title: string;
      subtitle: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
    }
  | {
      kind: 'delete-draft';
      release: AppRelease;
    };

export function SuperAdminAppUpdatesPage() {
  const { showToast } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  const [releases, setReleases] = useState<AppRelease[]>([]);
  const [latestPublished, setLatestPublished] = useState<AppRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const loadReleases = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(false);
      const data = await appUpdatesApi.list(idToken);
      setReleases(data.releases ?? []);
      setLatestPublished(data.latestPublished ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Android release history.');
    } finally {
      setLoading(false);
    }
  }, [getVerifiedIdToken]);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const highestVersionCode = useMemo(
    () => releases.reduce((max, rel) => Math.max(max, Number(rel.versionCode) || 0), 0),
    [releases],
  );

  const highestPublishedVersionCode = useMemo(
    () =>
      releases
        .filter((r) => r.publishState === 'Published' && r.id !== editingId)
        .reduce((max, rel) => Math.max(max, Number(rel.versionCode) || 0), 0),
    [releases, editingId],
  );

  const editingRelease = useMemo(
    () => releases.find((r) => r.id === editingId) ?? null,
    [releases, editingId],
  );

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setErrorMsg(null);
  };

  const startEditDraft = (rel: AppRelease) => {
    if (rel.publishState === 'Published') {
      showToast('Unpublish this release first before editing its details.', 'error');
      return;
    }
    setEditingId(rel.id);
    setErrorMsg(null);
    setForm({
      versionName: rel.versionName,
      versionCode: String(rel.versionCode),
      updateTitle: rel.updateTitle,
      releaseNotes: rel.releaseNotes,
      downloadUrl: rel.downloadUrl,
      fileSize: rel.fileSize,
      sha256Checksum: rel.sha256Checksum,
      updateType: rel.updateType,
      reminderIntervalHours: String(rel.reminderIntervalHours ?? 24),
      notifyAllUsers: Boolean(rel.notifyAllUsers),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const buildValidatedPayload = (
    targetState: AppReleasePublishState,
  ): AppReleaseUpsertPayload | null => {
    setErrorMsg(null);
    const versionName = form.versionName.trim();
    const versionCode = Number(form.versionCode);
    const updateTitle = form.updateTitle.trim();
    const releaseNotes = form.releaseNotes.trim();
    const downloadUrl = form.downloadUrl.trim();
    const fileSize = form.fileSize.trim();
    const sha256Checksum = form.sha256Checksum.trim().toLowerCase();
    const reminderIntervalHours = form.reminderIntervalHours.trim()
      ? Number(form.reminderIntervalHours)
      : 24;

    if (!SEMVER_REGEX.test(versionName)) {
      setErrorMsg('Version Name must follow semantic versioning (e.g. 1.0.1).');
      return null;
    }
    if (!Number.isInteger(versionCode) || versionCode < 1) {
      setErrorMsg('Version Code must be a positive integer.');
      return null;
    }
    const duplicate = releases.find(
      (r) => r.id !== editingId && Number(r.versionCode) === versionCode,
    );
    if (duplicate) {
      setErrorMsg(
        `Version Code ${versionCode} already exists (${duplicate.versionName}). Use a unique incrementing version code.`,
      );
      return null;
    }
    if (!editingId && highestVersionCode > 0 && versionCode <= highestVersionCode) {
      setErrorMsg(
        `Version Code must be greater than the latest release (${highestVersionCode}).`,
      );
      return null;
    }
    if (
      editingId &&
      highestPublishedVersionCode > 0 &&
      versionCode <= highestPublishedVersionCode
    ) {
      setErrorMsg(
        `Version Code must be greater than the highest published release (${highestPublishedVersionCode}).`,
      );
      return null;
    }
    if (updateTitle.length < 2 || updateTitle.length > 120) {
      setErrorMsg('Update Title must be between 2 and 120 characters.');
      return null;
    }
    if (releaseNotes.length < 3) {
      setErrorMsg("Enter Release Notes / What's New (minimum 3 characters).");
      return null;
    }
    if (!isValidHttpsApkUrl(downloadUrl)) {
      setErrorMsg('Enter a valid HTTPS APK Download URL starting with https://.');
      return null;
    }
    if (fileSize.length < 2) {
      setErrorMsg('Enter APK file size (e.g. 18.4 MB).');
      return null;
    }
    if (!SHA256_REGEX.test(sha256Checksum)) {
      setErrorMsg('APK SHA-256 checksum must be exactly 64 hexadecimal characters.');
      return null;
    }
    if (!Number.isInteger(reminderIntervalHours) || reminderIntervalHours < 1 || reminderIntervalHours > 720) {
      setErrorMsg('Reminder interval must be a whole number between 1 and 720 hours.');
      return null;
    }

    return {
      versionName,
      versionCode,
      updateTitle,
      releaseNotes,
      downloadUrl,
      fileSize,
      sha256Checksum,
      updateType: form.updateType,
      reminderIntervalHours,
      notifyAllUsers: form.notifyAllUsers,
      publishState: targetState,
    };
  };

  const executeFormSave = async (
    payload: AppReleaseUpsertPayload,
    currentEditId: string | null,
  ) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(true);
      const res = currentEditId
        ? await appUpdatesApi.update(idToken, currentEditId, payload)
        : await appUpdatesApi.create(idToken, payload);

      setReleases(res.releases ?? []);
      setLatestPublished(res.latestPublished ?? null);
      resetForm();

      if (payload.publishState === 'Published') {
        const notifMsg =
          res.notificationResult?.attempted && res.notificationResult.status !== 'Failed'
            ? ' & broadcast sent'
            : '';
        showToast(
          `Published Android v${payload.versionName} (${payload.updateType})${notifMsg}`,
          'success',
        );
      } else {
        showToast(
          currentEditId
            ? `Updated draft v${payload.versionName}`
            : `Saved draft v${payload.versionName}`,
          'success',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save app update.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFormAction = (targetState: AppReleasePublishState) => {
    if (saving) return;
    const payload = buildValidatedPayload(targetState);
    if (!payload) return;

    if (targetState === 'Published' && payload.updateType === 'Mandatory') {
      setPendingConfirm({
        kind: 'publish-mandatory-form',
        payload: { ...payload, confirmedMandatory: true },
        editingId,
      });
      return;
    }

    void executeFormSave(payload, editingId);
  };

  const executeRowPatch = async (
    release: AppRelease,
    patch: Partial<AppReleaseUpsertPayload>,
    successMessage: string,
  ) => {
    setBusyRowId(release.id);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(true);
      const res = await appUpdatesApi.update(idToken, release.id, patch);
      setReleases(res.releases ?? []);
      setLatestPublished(res.latestPublished ?? null);
      showToast(successMessage, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Operation failed.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const executeDeleteDraft = async (release: AppRelease) => {
    setBusyRowId(release.id);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(true);
      const res = await appUpdatesApi.remove(idToken, release.id);
      setReleases(res.releases ?? []);
      setLatestPublished(res.latestPublished ?? null);
      if (editingId === release.id) {
        resetForm();
      }
      showToast(`Deleted draft v${release.versionName}`, 'default');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete draft release.';
      showToast(msg, 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleTogglePublish = (rel: AppRelease) => {
    if (rel.publishState === 'Published') {
      setPendingConfirm({
        kind: 'patch-release',
        release: rel,
        patch: { publishState: 'Draft' },
        title: `Unpublish v${rel.versionName}?`,
        subtitle: `Version code ${rel.versionCode}`,
        message:
          'Android clients checking /api/public/app-update will no longer see this version as live until published again.',
        confirmLabel: 'Unpublish Release',
      });
      return;
    }

    if (rel.updateType === 'Mandatory') {
      setPendingConfirm({
        kind: 'patch-release',
        release: rel,
        patch: { publishState: 'Published', confirmedMandatory: true },
        title: `Publish Mandatory Update v${rel.versionName}?`,
        subtitle: `Version code ${rel.versionCode} · Forces upgrade`,
        message:
          'Mandatory updates require Android users on older versions to update before continuing to use the app.',
        confirmLabel: 'Confirm & Publish Mandatory Update',
        danger: true,
      });
      return;
    }

    void executeRowPatch(
      rel,
      { publishState: 'Published' },
      `Published Android v${rel.versionName}`,
    );
  };

  const handleToggleMandatory = (rel: AppRelease) => {
    const nextType: AppReleaseUpdateType =
      rel.updateType === 'Mandatory' ? 'Optional' : 'Mandatory';

    if (rel.publishState === 'Published' && nextType === 'Mandatory') {
      setPendingConfirm({
        kind: 'patch-release',
        release: rel,
        patch: { updateType: 'Mandatory', confirmedMandatory: true },
        title: `Enable Mandatory Enforcement for v${rel.versionName}?`,
        subtitle: `Version code ${rel.versionCode}`,
        message:
          'Switching a live release to Mandatory will block older Android app versions until users install this update.',
        confirmLabel: 'Enable Mandatory Update',
        danger: true,
      });
      return;
    }

    void executeRowPatch(
      rel,
      { updateType: nextType },
      `Updated v${rel.versionName} to ${nextType}`,
    );
  };

  const handleConfirmDialog = () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);

    if (action.kind === 'publish-mandatory-form') {
      void executeFormSave(action.payload, action.editingId);
      return;
    }
    if (action.kind === 'patch-release') {
      const label =
        action.patch.publishState === 'Draft'
          ? `Unpublished v${action.release.versionName}`
          : action.patch.publishState === 'Published'
            ? `Published Mandatory v${action.release.versionName}`
            : `Enabled Mandatory enforcement for v${action.release.versionName}`;
      void executeRowPatch(action.release, action.patch, label);
      return;
    }
    if (action.kind === 'delete-draft') {
      void executeDeleteDraft(action.release);
    }
  };

  const publicApiEndpoint = `${window.location.origin}/api/public/app-update`;

  return (
    <SuperAdminLayout
      title="App Updates"
      breadcrumb="App Updates"
      subtitle="Manage Android APK releases, mandatory enforcement, SHA-256 verification metadata, and cached version checks."
      actions={
        <button
          type="button"
          onClick={() => void loadReleases()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
        >
          <span
            className={`material-symbols-outlined text-[15px] ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          >
            refresh
          </span>
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-gutter-lg">
        {/* Top Live Status Overview Cards */}
        <section aria-label="Latest Android release overview" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Latest Published Version
            </span>
            <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-1 tabular-nums">
              {latestPublished ? `v${latestPublished.versionName}` : 'None'}
            </p>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Version Code
            </span>
            <p className="font-headline text-headline-md text-light-primary dark:text-dark-primary mt-1 tabular-nums">
              {latestPublished ? latestPublished.versionCode : '—'}
            </p>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Release Date
            </span>
            <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface mt-1.5">
              {latestPublished ? formatReleaseDate(latestPublished.publishedAt) : 'Not published'}
            </p>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Update Type
            </span>
            <div className="mt-2">
              {latestPublished ? (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                    latestPublished.updateType === 'Mandatory'
                      ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {latestPublished.updateType}
                </span>
              ) : (
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  —
                </span>
              )}
            </div>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Publication Status
            </span>
            <div className="mt-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                  latestPublished
                    ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    latestPublished ? 'bg-success' : 'bg-light-outline dark:bg-dark-outline'
                  }`}
                />
                <span>{latestPublished ? 'Published' : 'No Live Release'}</span>
              </span>
            </div>
          </div>
        </section>

        {/* Publish New Update / Edit Draft Form + Android Endpoint Info */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <div className="lg:col-span-8 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div>
                <h2 className="font-title text-title-lg">
                  {editingRelease
                    ? `Edit Draft Release (v${editingRelease.versionName})`
                    : 'Publish New Update'}
                </h2>
                <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {highestVersionCode > 0
                    ? `Next recommended version code: ${highestVersionCode + 1} (strictly higher than ${highestVersionCode}).`
                    : 'Enter the verified APK release metadata and SHA-256 digest.'}
                </p>
              </div>
              {editingRelease && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-start gap-2"
              >
                <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5" aria-hidden="true">
                  error
                </span>
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Version Name *</span>
                <input
                  type="text"
                  value={form.versionName}
                  onChange={(e) => setForm((f) => ({ ...f, versionName: e.target.value }))}
                  placeholder="1.0.1"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Version Code *</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={form.versionCode}
                  onChange={(e) => setForm((f) => ({ ...f, versionCode: e.target.value }))}
                  placeholder={String(Math.max(1, highestVersionCode + 1))}
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Update Title *</span>
              <input
                type="text"
                value={form.updateTitle}
                onChange={(e) => setForm((f) => ({ ...f, updateTitle: e.target.value }))}
                placeholder="e.g. Faster Event Discovery & Push Notification Reliability"
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Release Notes / What&apos;s New *</span>
              <textarea
                rows={4}
                value={form.releaseNotes}
                onChange={(e) => setForm((f) => ({ ...f, releaseNotes: e.target.value }))}
                placeholder="- Improved event loading speed&#10;- Added instant OD status alert badges&#10;- Fixed minor dark-mode UI bugs"
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm">Secure HTTPS APK Download URL *</span>
                <input
                  type="url"
                  value={form.downloadUrl}
                  onChange={(e) => setForm((f) => ({ ...f, downloadUrl: e.target.value }))}
                  placeholder="https://github.com/.../releases/download/v1.0.1/app-release.apk"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">APK File Size *</span>
                <input
                  type="text"
                  value={form.fileSize}
                  onChange={(e) => setForm((f) => ({ ...f, fileSize: e.target.value }))}
                  placeholder="18.4 MB"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">APK SHA-256 Checksum (64 hex characters) *</span>
              <input
                type="text"
                value={form.sha256Checksum}
                onChange={(e) => setForm((f) => ({ ...f, sha256Checksum: e.target.value }))}
                placeholder="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm">Update Type</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['Optional', 'Mandatory'] as const).map((mode) => {
                    const active = form.updateType === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, updateType: mode }))}
                        aria-pressed={active}
                        className={`px-3 py-2 rounded border font-label text-label-md transition-colors duration-state-change ${
                          active
                            ? mode === 'Mandatory'
                              ? 'border-light-error dark:border-dark-error bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                              : 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                            : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm">Reminder Interval (Hours)</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  step={1}
                  value={form.reminderIntervalHours}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, reminderIntervalHours: e.target.value }))
                  }
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
            </div>

            <label className="flex items-start justify-between gap-3 p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low cursor-pointer">
              <div>
                <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Notify All Users via FCM
                </p>
                <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  When published, automatically broadcast a push notification announcement once to Android devices subscribed to campus announcements.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.notifyAllUsers}
                onChange={(e) => setForm((f) => ({ ...f, notifyAllUsers: e.target.checked }))}
                className="mt-1 h-4 w-4 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary"
              />
            </label>

            <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFormAction('Draft')}
                className="px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low font-label text-label-md disabled:opacity-50"
              >
                {editingRelease ? 'Update Draft' : 'Save as Draft'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFormAction('Published')}
                className="inline-flex items-center gap-1.5 px-gutter-lg py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-md disabled:opacity-50"
              >
                {saving && (
                  <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                )}
                <span>Publish Update</span>
              </button>
            </div>
          </div>

          {/* Right Panel: Endpoint Integration & Rules Summary */}
          <aside className="lg:col-span-4 space-y-gutter-md">
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-sm">
              <h2 className="font-title text-title-md">Android Version Check API</h2>
              <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Cached public endpoint returning only the latest published Android release metadata (zero drafts or admin fields exposed).
              </p>
              <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] break-all">
                GET {publicApiEndpoint}
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(publicApiEndpoint);
                  showToast('Copied version-check API URL', 'default');
                }}
                className="w-full py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary"
              >
                Copy Endpoint URL
              </button>
            </section>

            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-2">
              <h2 className="font-title text-title-md">Release Safeguards</h2>
              <ul className="space-y-1.5 font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant list-disc pl-4">
                <li>Strict monotonic &amp; unique versionCode enforcement.</li>
                <li>Server-verified HTTPS APK download URL &amp; 64-char SHA-256 checksum.</li>
                <li>Explicit confirmation required before enabling Mandatory updates.</li>
                <li>Exclusive to Super Admin UID with immutable audit log entries.</li>
              </ul>
            </section>
          </aside>
        </div>

        {/* Previous Release History Table */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-title-lg">Previous Release History</h2>
              <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {releases.length} {releases.length === 1 ? 'release' : 'releases'} recorded in Firestore (`app_releases`).
              </p>
            </div>
          </div>

          {loading ? (
            <div className="p-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading release history...
            </div>
          ) : releases.length === 0 ? (
            <div className="p-gutter-xl text-center space-y-2">
              <span className="material-symbols-outlined text-[32px] text-light-outline dark:text-dark-outline">
                smartphone
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No Android releases have been created yet. Use the form above to save a draft or publish your first release.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <th className="py-2.5 px-gutter-md">Version</th>
                    <th className="py-2.5 px-gutter-md">Title &amp; Package</th>
                    <th className="py-2.5 px-gutter-md">Type</th>
                    <th className="py-2.5 px-gutter-md">Status</th>
                    <th className="py-2.5 px-gutter-md">Release Date</th>
                    <th className="py-2.5 px-gutter-md text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-body text-body-sm">
                  {releases.map((rel) => {
                    const rowBusy = busyRowId === rel.id;
                    const isPublished = rel.publishState === 'Published';
                    const isLatestLive = latestPublished?.id === rel.id;
                    return (
                      <tr key={rel.id} className="align-top">
                        <td className="py-3 px-gutter-md whitespace-nowrap">
                          <div className="font-mono text-mono-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                            v{rel.versionName}
                          </div>
                          <div className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Code {rel.versionCode}
                            {isLatestLive && (
                              <span className="ml-1.5 text-light-primary dark:text-dark-primary">
                                · Latest
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-gutter-md min-w-[240px]">
                          <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                            {rel.updateTitle}
                          </p>
                          <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                            {rel.fileSize} · Remind every {rel.reminderIntervalHours}h
                            {rel.notificationSent ? ' · FCM Notified' : ''}
                          </p>
                          <p
                            className="font-mono text-[10px] text-light-outline dark:text-dark-outline truncate max-w-xs"
                            title={rel.sha256Checksum}
                          >
                            SHA-256: {rel.sha256Checksum.slice(0, 16)}...
                          </p>
                        </td>

                        <td className="py-3 px-gutter-md whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm ${
                              rel.updateType === 'Mandatory'
                                ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                                : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {rel.updateType}
                          </span>
                        </td>

                        <td className="py-3 px-gutter-md whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm ${
                              isPublished
                                ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                                : 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
                            }`}
                          >
                            {rel.publishState}
                          </span>
                        </td>

                        <td className="py-3 px-gutter-md whitespace-nowrap font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {formatReleaseDate(rel.publishedAt ?? rel.updatedAt)}
                        </td>

                        <td className="py-3 px-gutter-md whitespace-nowrap text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {!isPublished && (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => startEditDraft(rel)}
                                className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
                              >
                                Edit
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => handleTogglePublish(rel)}
                              className={`px-2.5 py-1 rounded border font-label text-label-sm disabled:opacity-50 ${
                                isPublished
                                  ? 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-warning dark:hover:border-dark-warning'
                                  : 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                              }`}
                            >
                              {isPublished ? 'Unpublish' : 'Publish'}
                            </button>

                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => handleToggleMandatory(rel)}
                              className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
                            >
                              {rel.updateType === 'Mandatory' ? 'Set Optional' : 'Set Mandatory'}
                            </button>

                            {!isPublished && (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() =>
                                  setPendingConfirm({
                                    kind: 'delete-draft',
                                    release: rel,
                                  })
                                }
                                className="px-2.5 py-1 rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error font-label text-label-sm hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 disabled:opacity-50"
                              >
                                Delete
                              </button>
                            )}
                          </div>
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

      {/* Confirmation Modal for Mandatory Publishing, Unpublishing, or Draft Deletion */}
      <Modal
        open={Boolean(pendingConfirm)}
        onClose={() => setPendingConfirm(null)}
        title={
          pendingConfirm?.kind === 'publish-mandatory-form'
            ? `Publish Mandatory Update v${pendingConfirm.payload.versionName}?`
            : pendingConfirm?.kind === 'patch-release'
              ? pendingConfirm.title
              : pendingConfirm?.kind === 'delete-draft'
                ? `Delete Draft v${pendingConfirm.release.versionName}?`
                : 'Confirm Action'
        }
        subtitle={
          pendingConfirm?.kind === 'publish-mandatory-form'
            ? `Version code ${pendingConfirm.payload.versionCode} · Mandatory enforcement`
            : pendingConfirm?.kind === 'patch-release'
              ? pendingConfirm.subtitle
              : pendingConfirm?.kind === 'delete-draft'
                ? `Version code ${pendingConfirm.release.versionCode}`
                : undefined
        }
      >
        <div className="space-y-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {pendingConfirm?.kind === 'publish-mandatory-form'
              ? 'Publishing a Mandatory update requires Android users on older versions to upgrade before using the app. Verify the HTTPS APK URL and SHA-256 checksum are accurate before continuing.'
              : pendingConfirm?.kind === 'patch-release'
                ? pendingConfirm.message
                : pendingConfirm?.kind === 'delete-draft'
                  ? 'This permanently removes the unpublished draft from release history. Published releases are unaffected.'
                  : ''}
          </p>

          <div className="flex justify-end gap-gutter-sm pt-2">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDialog}
              className={`px-4 py-1.5 rounded font-label text-label-md ${
                pendingConfirm?.kind === 'publish-mandatory-form' ||
                pendingConfirm?.kind === 'delete-draft' ||
                (pendingConfirm?.kind === 'patch-release' && pendingConfirm.danger)
                  ? 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error'
                  : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
              }`}
            >
              {pendingConfirm?.kind === 'publish-mandatory-form'
                ? 'Confirm & Publish Mandatory Update'
                : pendingConfirm?.kind === 'patch-release'
                  ? pendingConfirm.confirmLabel
                  : 'Delete Draft'}
            </button>
          </div>
        </div>
      </Modal>
    </SuperAdminLayout>
  );
}
