import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { clampAutoplaySeconds } from '../../lib/featuredEvents';
import { superAdminApi } from '../../lib/superAdminApi';

export function SuperAdminHomepageSettingsPage() {
  const {
    platformSettings,
    featuredConfig,
    orderedFeaturedEvents,
    events,
    ensureCollectionLoaded,
    updatePlatformSettings,
    updateFeaturedAutoplayInterval,
    showToast,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  useEffect(() => {
    void ensureCollectionLoaded('settings');
  }, [ensureCollectionLoaded]);

  const [bannerEnabled, setBannerEnabled] = useState(platformSettings.bannerEnabled);
  const [bannerText, setBannerText] = useState(platformSettings.bannerText);
  const [bannerLinkText, setBannerLinkText] = useState(platformSettings.bannerLinkText);
  const [bannerLinkHref, setBannerLinkHref] = useState(platformSettings.bannerLinkHref);
  const [autoplaySec, setAutoplaySec] = useState(featuredConfig.featuredAutoplayIntervalSec);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBannerEnabled(platformSettings.bannerEnabled);
    setBannerText(platformSettings.bannerText);
    setBannerLinkText(platformSettings.bannerLinkText);
    setBannerLinkHref(platformSettings.bannerLinkHref);
  }, [
    platformSettings.bannerEnabled,
    platformSettings.bannerText,
    platformSettings.bannerLinkText,
    platformSettings.bannerLinkHref,
  ]);

  useEffect(() => {
    setAutoplaySec(featuredConfig.featuredAutoplayIntervalSec);
  }, [featuredConfig.featuredAutoplayIntervalSec]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const patch = {
        bannerEnabled,
        bannerText: bannerText.trim(),
        bannerLinkText: bannerLinkText.trim(),
        bannerLinkHref: bannerLinkHref.trim() || '/',
      };
      const idToken = await getVerifiedIdToken(false);
      await superAdminApi.updatePlatformSettings(idToken, patch);
      await updatePlatformSettings(patch, { syncRemote: false });
      await updateFeaturedAutoplayInterval(clampAutoplaySeconds(autoplaySec));
      showToast('Homepage configuration saved & synced', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save homepage settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SuperAdminLayout
      title="Homepage Settings"
      breadcrumb="Homepage Settings"
      subtitle="Control the public landing banner, featured carousel autoplay cadence, and discovery sections."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md"
        >
          <div className="pb-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-title text-title-lg">Public Homepage Banner &amp; Carousel</h2>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="font-label text-label-md">Enable Public Top Announcement Banner</p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Display a site-wide campus announcement ribbon above the student discovery feed.
              </p>
            </div>
            <input
              type="checkbox"
              checked={bannerEnabled}
              onChange={(e) => setBannerEnabled(e.target.checked)}
              className="rounded text-light-primary focus:ring-light-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Banner Headline Text</span>
            <input
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              placeholder="e.g. VITAPP National Hackathon registrations close Friday at 5:00 PM IST"
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Banner Action Label</span>
              <input
                type="text"
                value={bannerLinkText}
                onChange={(e) => setBannerLinkText(e.target.value)}
                placeholder="e.g. View Event"
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Banner Target Route / URL</span>
              <input
                type="text"
                value={bannerLinkHref}
                onChange={(e) => setBannerLinkHref(e.target.value)}
                placeholder="/calendar or https://..."
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 max-w-xs">
            <span className="font-label text-label-md">Featured Carousel Autoplay Interval (2–30s)</span>
            <input
              type="number"
              min={2}
              max={30}
              value={autoplaySec}
              onChange={(e) => setAutoplaySec(clampAutoplaySeconds(Number(e.target.value)))}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Homepage Settings'}
            </button>
          </div>
        </form>

        <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <h2 className="font-title text-title-lg">Live Homepage Snapshot</h2>
          <div className="space-y-3 text-body-sm">
            <div className="flex items-center justify-between py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Featured Carousel Slides
              </span>
              <span className="font-mono font-semibold">{orderedFeaturedEvents.length}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Published Public Events
              </span>
              <span className="font-mono font-semibold">
                {events.filter((e) => e.publishState === 'Published').length}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Autoplay Timing
              </span>
              <span className="font-mono font-semibold">{featuredConfig.featuredAutoplayIntervalSec}s</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link
              to="/super-admin/featured-events"
              className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary"
            >
              Order Featured Events →
            </Link>
            <Link
              to="/super-admin/announcements"
              className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary"
            >
              Manage Announcements →
            </Link>
          </div>
        </section>
      </div>
    </SuperAdminLayout>
  );
}

export function SuperAdminGlobalSettingsPage() {
  const {
    platformSettings,
    categories,
    ensureCollectionLoaded,
    updatePlatformSettings,
    toggleCategory,
    addCategory,
    showToast,
  } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();

  useEffect(() => {
    void ensureCollectionLoaded('settings');
  }, [ensureCollectionLoaded]);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [savingFlag, setSavingFlag] = useState(false);

  const handleFlagChange = async (patch: Partial<typeof platformSettings>) => {
    if (savingFlag) return;
    setSavingFlag(true);
    try {
      const idToken = await getVerifiedIdToken(false);
      await superAdminApi.updatePlatformSettings(idToken, patch);
      await updatePlatformSettings(patch, { syncRemote: false });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update setting', 'error');
    } finally {
      setSavingFlag(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await addCategory(catName, catDesc);
    setCatName('');
    setCatDesc('');
  };

  return (
    <SuperAdminLayout
      title="Global Settings"
      breadcrumb="Global Settings"
      subtitle="Authoritative governance flags, role boundaries, and event taxonomy across the platform."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <h2 className="font-title text-title-lg">Platform Governance Controls</h2>
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-label text-label-md">Maintenance Mode</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Enable global maintenance banner across public and student routes.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={savingFlag}
                checked={platformSettings.maintenanceMode}
                onChange={(e) => void handleFlagChange({ maintenanceMode: e.target.checked })}
                className="rounded text-light-primary focus:ring-light-primary"
              />
            </label>
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-label text-label-md">Student Event Submissions Open</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Allow verified VIT-AP student clubs to submit new events for review.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={savingFlag}
                checked={platformSettings.studentSubmissionsOpen}
                onChange={(e) =>
                  void handleFlagChange({ studentSubmissionsOpen: e.target.checked })
                }
                className="rounded text-light-primary focus:ring-light-primary"
              />
            </label>
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-label text-label-md">OD Circular Verification Required</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Admins must provide OD authority/source before marking OD Available.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={savingFlag}
                checked={platformSettings.odVerificationRequired}
                onChange={(e) =>
                  void handleFlagChange({ odVerificationRequired: e.target.checked })
                }
                className="rounded text-light-primary focus:ring-light-primary"
              />
            </label>
          </div>
        </section>

        <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <h2 className="font-title text-title-lg">Event Categories ({categories.length})</h2>
          <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="New category name"
              className="flex-1 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            />
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short description"
              className="flex-1 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm shrink-0"
            >
              Add
            </button>
          </form>
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant max-h-64 overflow-y-auto">
            {categories.map((cat) => (
              <div key={cat.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-label-md truncate">{cat.name}</p>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {cat.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleCategory(cat.id)}
                  className={`px-2 py-0.5 rounded font-label text-[11px] shrink-0 ${
                    cat.enabled
                      ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {cat.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </SuperAdminLayout>
  );
}
