import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { auth } from '../../lib/firebase';
import { cachedFetch, setCacheEntry } from '../../lib/firestoreCache';
import { adminAnnouncementsApi } from '../../lib/superAdminApi';
import { CampusAnnouncement } from '../../types';

function formatAnnouncementDate(iso?: string): string {
  if (!iso) return 'Just now';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function AdminAnnouncementsPage() {
  const { platformSettings, applyPublicBannerLocal, showToast } = useAppState();

  const [announcements, setAnnouncements] = useState<CampusAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingItem, setEditingItem] = useState<CampusAnnouncement | null>(null);
  const [text, setText] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkHref, setLinkHref] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [saving, setSaving] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampusAnnouncement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  const getToken = useCallback(async (): Promise<string> => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Verified administrator session expired. Please sign in again.');
    }
    return token;
  }, []);

  const fetchAnnouncements = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setLoadError(null);
    try {
      const token = await getToken();
      const { announcements: items } = await cachedFetch(
        'admin:announcements',
        60_000,
        () => adminAnnouncementsApi.list(token, forceRefresh),
        { forceRefresh, persistSession: true, estimatedDocCount: 10 },
      );
      setAnnouncements(items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void fetchAnnouncements(false);
  }, [fetchAnnouncements]);

  const resetFormToNew = useCallback(() => {
    setEditingItem(null);
    setText('');
    setLinkText('');
    setLinkHref('');
    setPublishNow(true);
  }, []);

  const startEditing = (item: CampusAnnouncement) => {
    setEditingItem(item);
    setText(item.text);
    setLinkText(item.linkText);
    setLinkHref(item.linkHref);
    setPublishNow(item.status === 'Published');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => textInputRef.current?.focus(), 120);
  };

  const handleSave = async (overridePublishNow?: boolean) => {
    if (saving) return;
    const trimmedText = text.trim();
    if (!trimmedText) {
      showToast('Announcement text is required.', 'error');
      return;
    }

    const shouldPublish = overridePublishNow ?? publishNow;
    setSaving(true);
    try {
      const token = await getToken();
      if (editingItem) {
        const res = await adminAnnouncementsApi.update(token, editingItem.id, {
          action: shouldPublish ? 'publish' : 'edit',
          text: trimmedText,
          linkText: linkText.trim(),
          linkHref: linkHref.trim(),
          publishNow: shouldPublish,
        });
        setAnnouncements((prev) => {
          const next = prev.map((a) => {
            if (a.id === res.announcement.id) return res.announcement;
            return shouldPublish && a.status === 'Published'
              ? { ...a, status: 'Unpublished' as const }
              : a;
          });
          setCacheEntry('admin:announcements', { announcements: next }, true);
          return next;
        });
        if (shouldPublish) {
          applyPublicBannerLocal({
            bannerEnabled: true,
            bannerText: res.announcement.text,
            bannerLinkText: res.announcement.linkText ?? '',
            bannerLinkHref: res.announcement.linkHref ?? '',
          });
        } else if (editingItem.status === 'Published') {
          applyPublicBannerLocal({ bannerEnabled: false });
        }
        showToast(
          shouldPublish
            ? 'Announcement updated and published live'
            : 'Announcement changes saved',
          'success',
        );
      } else {
        const res = await adminAnnouncementsApi.create(token, {
          text: trimmedText,
          linkText: linkText.trim(),
          linkHref: linkHref.trim(),
          publishNow: shouldPublish,
        });
        setAnnouncements((prev) => {
          const base = shouldPublish
            ? prev.map((a) =>
                a.status === 'Published' ? { ...a, status: 'Unpublished' as const } : a,
              )
            : prev;
          const next = [res.announcement, ...base];
          setCacheEntry('admin:announcements', { announcements: next }, true);
          return next;
        });
        if (shouldPublish) {
          applyPublicBannerLocal({
            bannerEnabled: true,
            bannerText: res.announcement.text,
            bannerLinkText: res.announcement.linkText ?? '',
            bannerLinkHref: res.announcement.linkHref ?? '',
          });
        }
        showToast(
          shouldPublish
            ? 'New announcement published to public site'
            : 'Announcement saved as unpublished',
          'success',
        );
      }
      resetFormToNew();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save announcement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAction = async (
    item: CampusAnnouncement,
    action: 'publish' | 'unpublish' | 'remove',
  ) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const token = await getToken();
      const res = await adminAnnouncementsApi.update(token, item.id, { action });
      if (editingItem?.id === item.id && (action === 'unpublish' || action === 'remove')) {
        setPublishNow(false);
      }
      setAnnouncements((prev) => {
        const next = prev.map((a) => {
          if (a.id === res.announcement.id) return res.announcement;
          return action === 'publish' && a.status === 'Published'
            ? { ...a, status: 'Unpublished' as const }
            : a;
        });
        setCacheEntry('admin:announcements', { announcements: next }, true);
        return next;
      });
      if (action === 'publish') {
        applyPublicBannerLocal({
          bannerEnabled: true,
          bannerText: res.announcement.text,
          bannerLinkText: res.announcement.linkText ?? '',
          bannerLinkHref: res.announcement.linkHref ?? '',
        });
      } else if (action === 'remove') {
        applyPublicBannerLocal({
          bannerEnabled: false,
          bannerText: '',
          bannerLinkText: '',
          bannerLinkHref: '',
        });
      } else if (item.status === 'Published') {
        applyPublicBannerLocal({ bannerEnabled: false });
      }
      const message =
        action === 'publish'
          ? 'Announcement published live to public website'
          : action === 'unpublish'
            ? 'Announcement unpublished and hidden from public website'
            : 'Announcement removed from public website';
      showToast(message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update announcement.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearActiveBanner = async () => {
    if (busyId) return;
    setBusyId('__live_banner__');
    try {
      const token = await getToken();
      await adminAnnouncementsApi.clearPublic(token);
      if (editingItem) setPublishNow(false);
      setAnnouncements((prev) => {
        const next = prev.map((a) =>
          a.status === 'Published' ? { ...a, status: 'Unpublished' as const } : a,
        );
        setCacheEntry('admin:announcements', { announcements: next }, true);
        return next;
      });
      applyPublicBannerLocal({
        bannerEnabled: false,
        bannerText: '',
        bannerLinkText: '',
        bannerLinkHref: '',
      });
      showToast('Active announcement removed from public website', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove live banner.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const token = await getToken();
      await adminAnnouncementsApi.deletePermanent(token, deleteTarget.id);
      if (editingItem?.id === deleteTarget.id) {
        resetFormToNew();
      }
      setAnnouncements((prev) => {
        const next = prev.filter((item) => item.id !== deleteTarget.id);
        setCacheEntry('admin:announcements', { announcements: next }, true);
        return next;
      });
      if (
        deleteTarget.status === 'Published' ||
        platformSettings.bannerText.trim() === deleteTarget.text.trim()
      ) {
        applyPublicBannerLocal({
          bannerEnabled: false,
          bannerText: '',
          bannerLinkText: '',
          bannerLinkHref: '',
        });
      }
      showToast('Announcement permanently deleted', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to permanently delete announcement.',
        'error',
      );
    } finally {
      setDeleting(false);
    }
  };

  const activeAnnouncement = announcements.find((item) => item.status === 'Published') ?? null;
  const hasLivePublicBanner = Boolean(platformSettings.bannerEnabled && platformSettings.bannerText);
  const liveBannerText = activeAnnouncement?.text || platformSettings.bannerText;
  const liveBannerLinkText = activeAnnouncement?.linkText ?? platformSettings.bannerLinkText;

  return (
    <AdminLayout
      title="Public Announcements"
      breadcrumb="Announcements"
      subtitle="Publish, edit, unpublish, remove, and manage campus-wide notices displayed on the public top banner."
      actions={
        editingItem ? (
          <button
            type="button"
            onClick={resetFormToNew}
            className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary transition-colors"
          >
            + New Announcement
          </button>
        ) : undefined
      }
    >
      <div className="max-w-4xl space-y-gutter-lg">
        {/* Live Public Banner Status Card */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                campaign
              </span>
              <h2 className="font-title text-title-md">Current Public Website Banner</h2>
            </div>
            {hasLivePublicBanner ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-success dark:bg-dark-on-success-container" />
                Live on Public Site
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm">
                No Active Banner
              </span>
            )}
          </div>

          {hasLivePublicBanner ? (
            <>
              <div className="bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant rounded px-gutter-md py-2 text-center">
                <span className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">
                  {liveBannerText}{' '}
                </span>
                {liveBannerLinkText && (
                  <span className="font-label text-label-md text-light-primary dark:text-dark-primary underline ml-1">
                    {liveBannerLinkText}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {activeAnnouncement && (
                  <>
                    <button
                      type="button"
                      onClick={() => startEditing(activeAnnouncement)}
                      disabled={busyId !== null}
                      className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        edit
                      </span>
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickAction(activeAnnouncement, 'unpublish')}
                      disabled={busyId !== null}
                      className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        visibility_off
                      </span>
                      Unpublish
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    activeAnnouncement
                      ? void handleQuickAction(activeAnnouncement, 'remove')
                      : void handleClearActiveBanner()
                  }
                  disabled={busyId !== null}
                  className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-error/40 dark:border-dark-error/40 font-label text-label-sm text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/40 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    hide_source
                  </span>
                  Remove from Public Site
                </button>
                {activeAnnouncement && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(activeAnnouncement)}
                    disabled={busyId !== null}
                    className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded bg-light-error dark:bg-dark-error text-white font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      delete_forever
                    </span>
                    Permanently Delete
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-light-surface-container dark:bg-dark-surface-container px-gutter-md py-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No announcement banner is currently shown on the public website. Publish a new announcement below or re-publish a saved notice.
              </p>
              {platformSettings.bannerText && (
                <button
                  type="button"
                  onClick={() => void handleClearActiveBanner()}
                  disabled={busyId !== null}
                  className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error disabled:opacity-50"
                >
                  Clear Stored Banner
                </button>
              )}
            </div>
          )}
        </section>

        {/* Create / Edit Announcement Form */}
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2">
              <h2 className="font-title text-title-md">
                {editingItem ? 'Edit Announcement' : 'Publish New Announcement'}
              </h2>
              {editingItem && (
                <span className="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm">
                  Editing
                </span>
              )}
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span className="font-label text-label-md">Show on Public Site</span>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md">Announcement Text *</span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {text.length}/500
              </span>
            </div>
            <input
              ref={textInputRef}
              required
              maxLength={500}
              type="text"
              placeholder="e.g. VITopia 2026 OD applications close tomorrow at 5:00 PM IST"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Action Link Label</span>
              <input
                maxLength={100}
                type="text"
                placeholder="e.g. View Calendar"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Target Route</span>
              <input
                maxLength={300}
                type="text"
                placeholder="e.g. /calendar or https://..."
                value={linkHref}
                onChange={(e) => setLinkHref(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
              />
            </label>
          </div>

          {/* Live Banner Preview */}
          <div className="pt-2">
            <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
              Live Public Banner Preview
            </span>
            <div className="bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant rounded px-gutter-md py-2 text-center">
              <span className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">
                {text.trim() || 'Preview text will appear here once entered.'}{' '}
              </span>
              {linkText.trim() && (
                <span className="font-label text-label-md text-light-primary dark:text-dark-primary underline ml-1">
                  {linkText.trim()}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-1">
            {editingItem && (
              <button
                type="button"
                onClick={resetFormToNew}
                disabled={saving}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:opacity-50"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              disabled={saving || !text.trim()}
              onClick={() => void handleSave(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
            >
              {editingItem ? 'Save as Unpublished' : 'Save Draft'}
            </button>
            <button
              type="submit"
              disabled={saving || !text.trim()}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
            >
              {saving
                ? 'Saving...'
                : editingItem
                  ? publishNow
                    ? 'Save & Publish'
                    : 'Save Changes'
                  : publishNow
                    ? 'Publish Announcement'
                    : 'Save Announcement'}
            </button>
          </div>
        </form>

        {/* Manage Announcements List */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2">
              <h2 className="font-title text-title-md">Manage Announcements</h2>
              <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {announcements.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchAnnouncements()}
              disabled={loading}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                refresh
              </span>
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="space-y-2.5" aria-busy="true" aria-label="Loading announcements">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="h-20 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded border border-light-error/40 dark:border-dark-error/40 bg-light-error-container/30 dark:bg-dark-error-container/30 p-gutter-md flex flex-wrap items-center justify-between gap-2">
              <p className="font-body text-body-sm text-light-error dark:text-dark-error">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void fetchAnnouncements()}
                className="px-gutter-sm py-1 rounded border border-light-error/40 dark:border-dark-error/40 font-label text-label-sm text-light-error dark:text-dark-error"
              >
                Retry
              </button>
            </div>
          ) : announcements.length === 0 ? (
            <div className="rounded bg-light-surface-container dark:bg-dark-surface-container p-gutter-lg text-center space-y-1">
              <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                No announcements yet
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Use the form above to publish a campus notice immediately or save an unpublished announcement.
              </p>
            </div>
          ) : (
            <div className="space-y-gutter-sm">
              {announcements.map((item) => {
                const isPublished = item.status === 'Published';
                const isBusy = busyId === item.id;
                const isBeingEdited = editingItem?.id === item.id;

                return (
                  <article
                    key={item.id}
                    className={`rounded border p-gutter-md space-y-2.5 transition-colors ${
                      isBeingEdited
                        ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/20 dark:bg-dark-primary-container/20'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {isPublished ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm">
                              <span className="w-1.5 h-1.5 rounded-full bg-success dark:bg-dark-on-success-container" />
                              Published
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm">
                              Unpublished
                            </span>
                          )}
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Updated {formatAnnouncementDate(item.updatedAt || item.createdAt)}
                          </span>
                        </div>
                        <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface break-words">
                          {item.text}
                        </p>
                        {(item.linkText || item.linkHref) && (
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant break-all">
                            {item.linkText && (
                              <span className="font-label text-light-primary dark:text-dark-primary mr-2">
                                {item.linkText}
                              </span>
                            )}
                            {item.linkHref && (
                              <span className="font-mono text-mono-sm">{item.linkHref}</span>
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        disabled={busyId !== null}
                        className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          edit
                        </span>
                        Edit
                      </button>

                      {isPublished ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleQuickAction(item, 'unpublish')}
                            disabled={busyId !== null}
                            className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              visibility_off
                            </span>
                            {isBusy ? 'Updating...' : 'Unpublish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickAction(item, 'remove')}
                            disabled={busyId !== null}
                            className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-warning/40 dark:border-dark-on-warning-container/40 font-label text-label-sm text-light-on-warning-container dark:text-dark-on-warning-container hover:bg-light-warning-container/40 dark:hover:bg-dark-warning-container/40 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              hide_source
                            </span>
                            Remove from Site
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleQuickAction(item, 'publish')}
                          disabled={busyId !== null}
                          className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            campaign
                          </span>
                          {isBusy ? 'Publishing...' : 'Publish'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        disabled={busyId !== null}
                        className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-error/40 dark:border-dark-error/40 font-label text-label-sm text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/40 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          delete_forever
                        </span>
                        Permanently Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Permanent Deletion Confirmation Dialog */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Permanently Delete Announcement?"
        subtitle="This removes the announcement record permanently from Cloud Firestore."
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-gutter-md">
            <div className="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md space-y-1">
              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface break-words">
                &ldquo;{deleteTarget.text}&rdquo;
              </p>
              {deleteTarget.linkText && (
                <p className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                  Link: {deleteTarget.linkText} ({deleteTarget.linkHref || '/'})
                </p>
              )}
            </div>

            {deleteTarget.status === 'Published' && (
              <p className="rounded bg-light-error-container/40 dark:bg-dark-error-container/40 border border-light-error/30 dark:border-dark-error/30 px-gutter-sm py-2 font-body text-body-sm text-light-error dark:text-dark-error">
                This announcement is currently live on the public website and will disappear immediately once deleted.
              </p>
            )}

            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              This action cannot be undone. Use Unpublish instead if you may want to re-publish this notice later.
            </p>

            <div className="flex items-center justify-end gap-gutter-sm pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-error dark:bg-dark-error text-white font-label text-label-md hover:opacity-90 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  delete_forever
                </span>
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
