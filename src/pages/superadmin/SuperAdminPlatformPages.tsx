import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { GlobalGovernanceFlags } from '../../components/superadmin/GlobalGovernanceFlags';
import { MaintenanceConfirmModal } from '../../components/superadmin/MaintenanceConfirmModal';
import { MaintenancePreviewOverlay } from '../../components/superadmin/MaintenancePreviewOverlay';
import { ToggleSwitch } from '../../components/superadmin/ToggleSwitch';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { clampAutoplaySeconds } from '../../lib/featuredEvents';
import {
  DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  DEFAULT_MAINTENANCE_DESCRIPTION,
  DEFAULT_MAINTENANCE_HEADING,
  formatExpectedBackIst,
  isoToIstDateTimeLocal,
  istDateTimeLocalToIso,
  MAINTENANCE_LIMITS,
} from '../../lib/maintenanceConfig';
import { superAdminApi } from '../../lib/superAdminApi';
import { MaintenanceMode } from '../../types';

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
  const [bannerMessage, setBannerMessage] = useState(
    platformSettings.maintenanceBannerMessage || DEFAULT_MAINTENANCE_BANNER_MESSAGE,
  );
  const [maintHeading, setMaintHeading] = useState(
    platformSettings.maintenanceHeading || DEFAULT_MAINTENANCE_HEADING,
  );
  const [maintDescription, setMaintDescription] = useState(
    platformSettings.maintenanceDescription || DEFAULT_MAINTENANCE_DESCRIPTION,
  );
  const [expectedBackLocal, setExpectedBackLocal] = useState(() =>
    isoToIstDateTimeLocal(platformSettings.maintenanceExpectedBackAt),
  );
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const [confirmFullscreenOpen, setConfirmFullscreenOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'banner' | 'fullscreen' | null>(null);

  useEffect(() => {
    setBannerMessage(
      platformSettings.maintenanceBannerMessage || DEFAULT_MAINTENANCE_BANNER_MESSAGE,
    );
    setMaintHeading(platformSettings.maintenanceHeading || DEFAULT_MAINTENANCE_HEADING);
    setMaintDescription(
      platformSettings.maintenanceDescription || DEFAULT_MAINTENANCE_DESCRIPTION,
    );
    setExpectedBackLocal(isoToIstDateTimeLocal(platformSettings.maintenanceExpectedBackAt));
  }, [
    platformSettings.maintenanceBannerMessage,
    platformSettings.maintenanceHeading,
    platformSettings.maintenanceDescription,
    platformSettings.maintenanceExpectedBackAt,
  ]);

  const handleModeChange = async (nextMode: MaintenanceMode) => {
    if (savingMode) return;
    setSavingMode(true);
    try {
      const idToken = await getVerifiedIdToken(false);
      await superAdminApi.updatePlatformSettings(idToken, { maintenanceMode: nextMode });
      await updatePlatformSettings({ maintenanceMode: nextMode }, { syncRemote: false });
      showToast(
        nextMode === 'fullscreen'
          ? 'Full-Screen Maintenance Mode enabled'
          : nextMode === 'banner'
            ? 'Maintenance banner enabled'
            : 'Maintenance mode disabled',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update maintenance mode', 'error');
    } finally {
      setSavingMode(false);
    }
  };

  const handleSaveMaintenanceContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMaintenance) return;
    const expectedIso = istDateTimeLocalToIso(expectedBackLocal);
    if (expectedBackLocal.trim() && !expectedIso) {
      showToast('Please enter a valid restoration date and time.', 'error');
      return;
    }

    const patch = {
      maintenanceBannerMessage:
        bannerMessage.trim().slice(0, MAINTENANCE_LIMITS.bannerMessage) ||
        DEFAULT_MAINTENANCE_BANNER_MESSAGE,
      maintenanceHeading:
        maintHeading.trim().slice(0, MAINTENANCE_LIMITS.heading) || DEFAULT_MAINTENANCE_HEADING,
      maintenanceDescription:
        maintDescription.trim().slice(0, MAINTENANCE_LIMITS.description) ||
        DEFAULT_MAINTENANCE_DESCRIPTION,
      maintenanceExpectedBackAt: expectedIso,
    };

    const unchanged =
      patch.maintenanceBannerMessage === platformSettings.maintenanceBannerMessage &&
      patch.maintenanceHeading === platformSettings.maintenanceHeading &&
      patch.maintenanceDescription === platformSettings.maintenanceDescription &&
      patch.maintenanceExpectedBackAt === platformSettings.maintenanceExpectedBackAt;

    if (unchanged) {
      showToast('No maintenance content changes to save');
      return;
    }

    setSavingMaintenance(true);
    try {
      const idToken = await getVerifiedIdToken(false);
      await superAdminApi.updatePlatformSettings(idToken, patch);
      await updatePlatformSettings(patch, { syncRemote: false });
      showToast('Maintenance settings saved', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save maintenance settings',
        'error',
      );
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await addCategory(catName, catDesc);
    setCatName('');
    setCatDesc('');
  };

  const previewConfig = {
    maintenanceMode: platformSettings.maintenanceMode,
    maintenanceBannerMessage: bannerMessage.trim() || DEFAULT_MAINTENANCE_BANNER_MESSAGE,
    maintenanceHeading: maintHeading.trim() || DEFAULT_MAINTENANCE_HEADING,
    maintenanceDescription: maintDescription.trim() || DEFAULT_MAINTENANCE_DESCRIPTION,
    maintenanceExpectedBackAt: istDateTimeLocalToIso(expectedBackLocal),
  };

  const formattedEtaPreview = formatExpectedBackIst(previewConfig.maintenanceExpectedBackAt);
  const etaIsPast = Boolean(
    previewConfig.maintenanceExpectedBackAt &&
      Date.parse(previewConfig.maintenanceExpectedBackAt) <= Date.now(),
  );

  return (
    <SuperAdminLayout
      title="Global Settings"
      breadcrumb="Global Settings"
      subtitle="Authoritative governance flags, maintenance experiences, and event taxonomy across the platform."
    >
      <div className="space-y-gutter-lg">
        {platformSettings.maintenanceMode === 'fullscreen' && (
          <div
            role="status"
            className="rounded-md border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container dark:bg-dark-primary-container px-gutter-md py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                aria-hidden="true"
              />
              <span className="font-label text-label-md text-light-on-primary-container dark:text-dark-on-primary-container">
                Full-Screen Maintenance Active
              </span>
            </div>
            <button
              type="button"
              disabled={savingMode}
              onClick={() => void handleModeChange('off')}
              className="px-3 py-1.5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
            >
              {savingMode ? 'Disabling...' : 'Disable Maintenance'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
            <h2 className="font-title text-title-lg">Global Governance Flags</h2>
            <GlobalGovernanceFlags disabled={savingMode} />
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

        {/* Maintenance Configuration */}
        <form
          onSubmit={handleSaveMaintenanceContent}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <h2 className="font-title text-title-lg">Maintenance Configuration</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Customize both mutually exclusive maintenance experiences and preview changes safely without affecting visitors.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
              Mode: {platformSettings.maintenanceMode}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            {/* Maintenance Banner Settings */}
            <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-title text-title-md">Maintenance Banner</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Slim informational strip above the public header.
                  </p>
                </div>
                <ToggleSwitch
                  checked={platformSettings.maintenanceMode === 'banner'}
                  disabled={savingMode}
                  label="Enable Maintenance Banner"
                  onChange={(enabled) => void handleModeChange(enabled ? 'banner' : 'off')}
                />
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md">Announcement Message</span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {bannerMessage.length}/{MAINTENANCE_LIMITS.bannerMessage}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={MAINTENANCE_LIMITS.bannerMessage}
                  value={bannerMessage}
                  onChange={(e) => setBannerMessage(e.target.value)}
                  className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-auto pt-1">
                <button
                  type="button"
                  onClick={() => setBannerMessage(DEFAULT_MAINTENANCE_BANNER_MESSAGE)}
                  className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface underline underline-offset-2"
                >
                  Restore default message
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('banner')}
                  className="h-8 px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    visibility
                  </span>
                  <span>Preview Maintenance Banner</span>
                </button>
              </div>
            </div>

            {/* Full-Screen Maintenance Settings */}
            <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-title text-title-md">Full-Screen Maintenance</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Restricts public routes while keeping admin portals open.
                  </p>
                </div>
                <ToggleSwitch
                  checked={platformSettings.maintenanceMode === 'fullscreen'}
                  disabled={savingMode}
                  label="Enable Full-Screen Maintenance Mode"
                  onChange={(enabled) => {
                    if (enabled) setConfirmFullscreenOpen(true);
                    else void handleModeChange('off');
                  }}
                />
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md">Main Heading</span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {maintHeading.length}/{MAINTENANCE_LIMITS.heading}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={MAINTENANCE_LIMITS.heading}
                  value={maintHeading}
                  onChange={(e) => setMaintHeading(e.target.value)}
                  className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md">Description</span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {maintDescription.length}/{MAINTENANCE_LIMITS.description}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={MAINTENANCE_LIMITS.description}
                  value={maintDescription}
                  onChange={(e) => setMaintDescription(e.target.value)}
                  className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="maint-expected-back" className="font-label text-label-md">
                    Expected Restoration Time (IST, optional)
                  </label>
                  {expectedBackLocal && (
                    <button
                      type="button"
                      onClick={() => setExpectedBackLocal('')}
                      className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="maint-expected-back"
                  type="datetime-local"
                  value={expectedBackLocal}
                  onChange={(e) => setExpectedBackLocal(e.target.value)}
                  className="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm font-mono focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
                {formattedEtaPreview && (
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Displayed as: <span className="font-medium text-light-on-surface dark:text-dark-on-surface">{formattedEtaPreview}</span>
                  </p>
                )}
                {etaIsPast && (
                  <p className="font-body text-[12px] text-warning dark:text-dark-on-warning-container">
                    This time has passed — the estimate will stay hidden until updated. Maintenance stays active until disabled manually.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-auto pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMaintHeading(DEFAULT_MAINTENANCE_HEADING);
                    setMaintDescription(DEFAULT_MAINTENANCE_DESCRIPTION);
                    setExpectedBackLocal('');
                  }}
                  className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface underline underline-offset-2"
                >
                  Restore default content
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('fullscreen')}
                  className="h-8 px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    visibility
                  </span>
                  <span>Preview Full-Screen Maintenance</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingMaintenance}
              className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
            >
              {savingMaintenance ? 'Saving...' : 'Save Maintenance Content'}
            </button>
          </div>
        </form>
      </div>

      <MaintenanceConfirmModal
        open={confirmFullscreenOpen}
        busy={savingMode}
        onCancel={() => setConfirmFullscreenOpen(false)}
        onConfirm={async () => {
          await handleModeChange('fullscreen');
          setConfirmFullscreenOpen(false);
        }}
      />

      <MaintenancePreviewOverlay
        mode={previewMode}
        config={previewConfig}
        onClose={() => setPreviewMode(null)}
      />
    </SuperAdminLayout>
  );
}
