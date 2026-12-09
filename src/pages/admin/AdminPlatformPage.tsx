import React, { useState } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminPlatformPage() {
  const { platformSettings, updatePlatformSettings } = useAppState();
  const [bannerEnabled, setBannerEnabled] = useState(platformSettings.bannerEnabled);
  const [bannerText, setBannerText] = useState(platformSettings.bannerText);
  const [bannerLinkText, setBannerLinkText] = useState(platformSettings.bannerLinkText);
  const [studentSubmissionsOpen, setStudentSubmissionsOpen] = useState(
    platformSettings.studentSubmissionsOpen,
  );
  const [privacySummary, setPrivacySummary] = useState(platformSettings.privacySummary);
  const [termsSummary, setTermsSummary] = useState(platformSettings.termsSummary);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updatePlatformSettings({
      bannerEnabled,
      bannerText,
      bannerLinkText,
      studentSubmissionsOpen,
      privacySummary,
      termsSummary,
    });
  };

  return (
    <AdminLayout
      title="Legal & Platform Management"
      subtitle="Control the public announcement banner, submission intake, and published legal summaries."
    >
      <form onSubmit={handleSave} className="max-w-4xl flex flex-col gap-gutter-lg">
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-lg">Public Announcement Banner</h2>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bannerEnabled}
                onChange={(e) => setBannerEnabled(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span className="font-label text-label-md">Enabled</span>
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Banner Message</span>
            <input
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Call-to-Action Label</span>
            <input
              type="text"
              value={bannerLinkText}
              onChange={(e) => setBannerLinkText(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
        </section>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg">Submission &amp; Legal Copy</h2>

          <label className="flex items-center justify-between py-2 cursor-pointer">
            <div>
              <p className="font-label text-label-md">Accept Public Event Submissions</p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Allow clubs and organizers to submit events at /submit-event.
              </p>
            </div>
            <input
              type="checkbox"
              checked={studentSubmissionsOpen}
              onChange={(e) => setStudentSubmissionsOpen(e.target.checked)}
              className="rounded text-light-primary focus:ring-light-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Privacy Policy Summary</span>
            <textarea
              rows={3}
              value={privacySummary}
              onChange={(e) => setPrivacySummary(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Terms &amp; Independence Notice</span>
            <textarea
              rows={3}
              value={termsSummary}
              onChange={(e) => setTermsSummary(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
            >
              Save Platform Settings
            </button>
          </div>
        </section>
      </form>
    </AdminLayout>
  );
}
