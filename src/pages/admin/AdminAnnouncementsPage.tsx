import React, { useEffect, useState } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminAnnouncementsPage() {
  const { platformSettings, updatePlatformSettings } = useAppState();
  const [bannerEnabled, setBannerEnabled] = useState(platformSettings.bannerEnabled);
  const [bannerText, setBannerText] = useState(platformSettings.bannerText);
  const [bannerLinkText, setBannerLinkText] = useState(platformSettings.bannerLinkText);
  const [bannerLinkHref, setBannerLinkHref] = useState(platformSettings.bannerLinkHref);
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

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updatePlatformSettings({
        bannerEnabled,
        bannerText,
        bannerLinkText,
        bannerLinkHref,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Public Announcements"
      breadcrumb="Announcements"
      subtitle="Publish campus-wide notices and OD circulars to the public top banner."
    >
      <div className="max-w-4xl space-y-gutter-lg">
        <form
          onSubmit={handlePublish}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md"
        >
          <div className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-title text-title-md">Banner Configuration</h2>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bannerEnabled}
                onChange={(e) => setBannerEnabled(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span className="font-label text-label-md">Show on Public Site</span>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Announcement Text *</span>
            <input
              required
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Action Link Label</span>
              <input
                type="text"
                value={bannerLinkText}
                onChange={(e) => setBannerLinkText(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Target Route</span>
              <input
                type="text"
                value={bannerLinkHref}
                onChange={(e) => setBannerLinkHref(e.target.value)}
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
                {bannerText}{' '}
              </span>
              {bannerLinkText && (
                <span className="font-label text-label-md text-light-primary dark:text-dark-primary underline ml-1">
                  {bannerLinkText}
                </span>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
            >
              {saving ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
