import { useCallback, useEffect, useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { cachedFetch, invalidateCache, setCacheEntry } from '../../lib/firestoreCache';
import {
  appUpdatesApi,
  AppReleasePublishPayload,
  AppReleaseUpsertPayload,
} from '../../lib/superAdminApi';
import { AppRelease, AppReleaseUpdateType } from '../../types';

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function formatReleaseDate(iso?: string | null): string {
  if (!iso) return '—';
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

function ToggleSwitch({
  checked,
  onChange,
  label,
  tone = 'primary',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  tone?: 'primary' | 'danger';
}) {
  const activeBg =
    tone === 'danger'
      ? 'bg-light-error dark:bg-dark-error'
      : 'bg-light-primary dark:bg-dark-primary';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 w-full px-3.5 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-outline dark:hover:border-dark-outline transition-colors text-left"
    >
      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
        {label}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? activeBg : 'bg-light-outline/40 dark:bg-dark-outline/50'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
            checked ? 'translate-x-4 ml-0.5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}

type PendingConfirmation =
  | {
      kind: 'publish-mandatory';
      payload: AppReleasePublishPayload;
    }
  | {
      kind: 'patch-release';
      release: AppRelease;
      patch: Partial<AppReleaseUpsertPayload>;
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
    }
  | {
      kind: 'delete-release';
      release: AppRelease;
    };

export function SuperAdminAppUpdatesPage() {
  const { showToast } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  const [releases, setReleases] = useState<AppRelease[]>([]);
  const [latestPublished, setLatestPublished] = useState<AppRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [versionName, setVersionName] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [mandatory, setMandatory] = useState(false);
  const [notifyAllUsers, setNotifyAllUsers] = useState(true);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const loadReleases = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(false);
      const data = await cachedFetch(
        'super_admin:app_updates',
        60_000,
        () => appUpdatesApi.list(idToken, forceRefresh),
        { forceRefresh, persistSession: true, estimatedDocCount: 10 },
      );
      setReleases(data.releases ?? []);
      setLatestPublished(data.latestPublished ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load app updates.');
    } finally {
      setLoading(false);
    }
  }, [getVerifiedIdToken]);

  useEffect(() => {
    void loadReleases(false);
  }, [loadReleases]);

  const executePublish = async (payload: AppReleasePublishPayload) => {
    setPublishing(true);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(false);
      const res = await appUpdatesApi.create(idToken, payload);
      const nextReleases = res.releases ?? [];
      const nextLatest = res.latestPublished ?? null;
      setReleases(nextReleases);
      setLatestPublished(nextLatest);
      setCacheEntry('super_admin:app_updates', { releases: nextReleases, latestPublished: nextLatest });
      invalidateCache('public:app_update');
      setVersionName('');
      setReleaseNotes('');
      setDownloadUrl('');
      setMandatory(false);
      setNotifyAllUsers(true);
      showToast(`Published v${payload.versionName}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'APK verification or publication failed.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handlePublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    setErrorMsg(null);

    const cleanVersion = versionName.trim();
    const cleanNotes = releaseNotes.trim();
    const cleanUrl = downloadUrl.trim();

    if (!SEMVER_REGEX.test(cleanVersion)) {
      setErrorMsg('Enter a valid Version Name (e.g. 1.0.1).');
      return;
    }
    if (cleanNotes.length < 3) {
      setErrorMsg("Enter What's New / Release Notes.");
      return;
    }
    if (!isValidHttpsApkUrl(cleanUrl)) {
      setErrorMsg('Enter a valid HTTPS APK Download Link.');
      return;
    }

    const payload: AppReleasePublishPayload = {
      versionName: cleanVersion,
      releaseNotes: cleanNotes,
      downloadUrl: cleanUrl,
      mandatory,
      notifyAllUsers,
    };

    if (mandatory) {
      setPendingConfirm({
        kind: 'publish-mandatory',
        payload: { ...payload, confirmedMandatory: true },
      });
      return;
    }

    void executePublish(payload);
  };

  const executeRowPatch = async (
    release: AppRelease,
    patch: Partial<AppReleaseUpsertPayload>,
    successMsg: string,
  ) => {
    setBusyRowId(release.id);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(false);
      const res = await appUpdatesApi.update(idToken, release.id, patch);
      const nextReleases = res.releases ?? [];
      const nextLatest = res.latestPublished ?? null;
      setReleases(nextReleases);
      setLatestPublished(nextLatest);
      setCacheEntry('super_admin:app_updates', { releases: nextReleases, latestPublished: nextLatest });
      invalidateCache('public:app_update');
      showToast(successMsg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update release.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const executeRowDelete = async (release: AppRelease) => {
    setBusyRowId(release.id);
    setErrorMsg(null);
    try {
      const idToken = await getVerifiedIdToken(false);
      const res = await appUpdatesApi.remove(idToken, release.id);
      const nextReleases = res.releases ?? [];
      const nextLatest = res.latestPublished ?? null;
      setReleases(nextReleases);
      setLatestPublished(nextLatest);
      setCacheEntry('super_admin:app_updates', { releases: nextReleases, latestPublished: nextLatest });
      invalidateCache('public:app_update');
      showToast(`Removed v${release.versionName}`, 'default');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to remove release.';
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
        message: 'Android users will stop receiving this version as an active update.',
        confirmLabel: 'Unpublish',
      });
      return;
    }

    if (rel.updateType === 'Mandatory') {
      setPendingConfirm({
        kind: 'patch-release',
        release: rel,
        patch: { publishState: 'Published', confirmedMandatory: true },
        title: `Publish Mandatory Update v${rel.versionName}?`,
        message: 'Users on older versions will be required to update before using the app.',
        confirmLabel: 'Publish Mandatory Update',
        danger: true,
      });
      return;
    }

    void executeRowPatch(rel, { publishState: 'Published' }, `Published v${rel.versionName}`);
  };

  const handleToggleMandatory = (rel: AppRelease) => {
    const nextType: AppReleaseUpdateType =
      rel.updateType === 'Mandatory' ? 'Optional' : 'Mandatory';

    if (rel.publishState === 'Published' && nextType === 'Mandatory') {
      setPendingConfirm({
        kind: 'patch-release',
        release: rel,
        patch: { updateType: 'Mandatory', confirmedMandatory: true },
        title: `Make v${rel.versionName} Mandatory?`,
        message: 'Users on older versions will be required to update before using the app.',
        confirmLabel: 'Make Mandatory',
        danger: true,
      });
      return;
    }

    void executeRowPatch(rel, { updateType: nextType }, `Updated v${rel.versionName} to ${nextType}`);
  };

  const handleConfirm = () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);

    if (action.kind === 'publish-mandatory') {
      void executePublish(action.payload);
      return;
    }
    if (action.kind === 'patch-release') {
      const msg =
        action.patch.publishState === 'Draft'
          ? `Unpublished v${action.release.versionName}`
          : action.patch.publishState === 'Published'
            ? `Published v${action.release.versionName}`
            : `Updated v${action.release.versionName} to Mandatory`;
      void executeRowPatch(action.release, action.patch, msg);
      return;
    }
    if (action.kind === 'delete-release') {
      void executeRowDelete(action.release);
    }
  };

  return (
    <SuperAdminLayout title="App Updates" breadcrumb="App Updates">
      <div className="max-w-4xl space-y-gutter-lg">
        {/* Compact Status Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Latest Version
            </span>
            <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-0.5 tabular-nums">
              {latestPublished ? `v${latestPublished.versionName}` : '—'}
            </p>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Status
            </span>
            <div className="mt-1.5">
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
                <span>{latestPublished ? 'Live' : 'No Release'}</span>
              </span>
            </div>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Update Type
            </span>
            <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface mt-1">
              {latestPublished ? latestPublished.updateType : '—'}
            </p>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Released
            </span>
            <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface mt-1.5">
              {latestPublished ? formatReleaseDate(latestPublished.publishedAt) : '—'}
            </p>
          </div>
        </section>

        {/* Simplified Publish New Update Form */}
        <form
          onSubmit={handlePublishSubmit}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md"
        >
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Publish New Update
          </h2>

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
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Version Name
              </span>
              <input
                type="text"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="1.0.1"
                disabled={publishing}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                APK Download Link
              </span>
              <input
                type="url"
                value={downloadUrl}
                onChange={(e) => setDownloadUrl(e.target.value)}
                placeholder="https://..."
                disabled={publishing}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              What&apos;s New / Release Notes
            </span>
            <textarea
              rows={4}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="Summarize improvements, fixes, and new features..."
              disabled={publishing}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <ToggleSwitch
              checked={mandatory}
              onChange={setMandatory}
              label="Mandatory Update"
              tone="danger"
            />
            <ToggleSwitch
              checked={notifyAllUsers}
              onChange={setNotifyAllUsers}
              label="Notify All Users"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={publishing}
              className="inline-flex items-center gap-2 px-gutter-lg py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-md disabled:opacity-50"
            >
              {publishing && (
                <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
              )}
              <span>{publishing ? 'Verifying APK & Publishing...' : 'Publish Update'}</span>
            </button>
          </div>
        </form>

        {/* Compact Release History */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-md py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Release History ({releases.length})
            </h2>
            <button
              type="button"
              onClick={() => void loadReleases()}
              disabled={loading}
              aria-label="Refresh release history"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
            </button>
          </div>

          {loading ? (
            <div className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading...
            </div>
          ) : releases.length === 0 ? (
            <div className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No releases published yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <th className="py-2.5 px-gutter-md">Version</th>
                    <th className="py-2.5 px-gutter-md">Release Notes</th>
                    <th className="py-2.5 px-gutter-md">Type</th>
                    <th className="py-2.5 px-gutter-md">Status</th>
                    <th className="py-2.5 px-gutter-md">Date</th>
                    <th className="py-2.5 px-gutter-md text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-body text-body-sm">
                  {releases.map((rel) => {
                    const rowBusy = busyRowId === rel.id;
                    const isPublished = rel.publishState === 'Published';
                    return (
                      <tr key={rel.id} className="align-top">
                        <td className="py-3 px-gutter-md whitespace-nowrap">
                          <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            v{rel.versionName}
                          </div>
                          <div className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Code {rel.versionCode} · {rel.fileSize}
                          </div>
                        </td>

                        <td className="py-3 px-gutter-md max-w-xs">
                          <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2 whitespace-pre-line">
                            {rel.releaseNotes}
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
                            {isPublished ? 'Published' : 'Unpublished'}
                          </span>
                        </td>

                        <td className="py-3 px-gutter-md whitespace-nowrap text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {formatReleaseDate(rel.publishedAt ?? rel.updatedAt)}
                        </td>

                        <td className="py-3 px-gutter-md whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => handleTogglePublish(rel)}
                              className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
                            >
                              {isPublished ? 'Unpublish' : 'Publish'}
                            </button>

                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => handleToggleMandatory(rel)}
                              className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
                            >
                              {rel.updateType === 'Mandatory' ? 'Optional' : 'Mandatory'}
                            </button>

                            {!isPublished && (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() =>
                                  setPendingConfirm({ kind: 'delete-release', release: rel })
                                }
                                aria-label={`Delete v${rel.versionName}`}
                                className="p-1 rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 disabled:opacity-50"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  delete
                                </span>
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

      <Modal
        open={Boolean(pendingConfirm)}
        onClose={() => setPendingConfirm(null)}
        title={
          pendingConfirm?.kind === 'publish-mandatory'
            ? `Publish Mandatory Update v${pendingConfirm.payload.versionName}?`
            : pendingConfirm?.kind === 'patch-release'
              ? pendingConfirm.title
              : pendingConfirm?.kind === 'delete-release'
                ? `Delete v${pendingConfirm.release.versionName}?`
                : 'Confirm'
        }
      >
        <div className="space-y-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {pendingConfirm?.kind === 'publish-mandatory'
              ? 'Users on older app versions will be required to update before using the app.'
              : pendingConfirm?.kind === 'patch-release'
                ? pendingConfirm.message
                : pendingConfirm?.kind === 'delete-release'
                  ? 'This removes the unpublished release from release history.'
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
              onClick={handleConfirm}
              className={`px-4 py-1.5 rounded font-label text-label-md ${
                pendingConfirm?.kind === 'publish-mandatory' ||
                pendingConfirm?.kind === 'delete-release' ||
                (pendingConfirm?.kind === 'patch-release' && pendingConfirm.danger)
                  ? 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error'
                  : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
              }`}
            >
              {pendingConfirm?.kind === 'publish-mandatory'
                ? 'Publish Mandatory Update'
                : pendingConfirm?.kind === 'patch-release'
                  ? pendingConfirm.confirmLabel
                  : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </SuperAdminLayout>
  );
}
