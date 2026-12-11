import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

type LegalTab = 'Privacy Policy' | 'Terms & Conditions' | 'Cookie Policy' | 'About Us';

export function AdminLegalPage() {
  const { platformSettings, updatePlatformSettings, ensureCollectionLoaded, showToast } =
    useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('settings');
  }, [ensureCollectionLoaded]);
  const [activeDoc, setActiveDoc] = useState<LegalTab>('Privacy Policy');
  const [privacySummary, setPrivacySummary] = useState(platformSettings.privacySummary);
  const [termsSummary, setTermsSummary] = useState(platformSettings.termsSummary);
  const [cookieNote, setCookieNote] = useState(platformSettings.cookieSummary ?? '');
  const [aboutNote, setAboutNote] = useState(platformSettings.aboutSummary ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPrivacySummary(platformSettings.privacySummary);
    setTermsSummary(platformSettings.termsSummary);
    setCookieNote(platformSettings.cookieSummary ?? '');
    setAboutNote(platformSettings.aboutSummary ?? '');
  }, [
    platformSettings.privacySummary,
    platformSettings.termsSummary,
    platformSettings.cookieSummary,
    platformSettings.aboutSummary,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updatePlatformSettings({
        privacySummary,
        termsSummary,
        cookieSummary: cookieNote,
        aboutSummary: aboutNote,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save legal page', 'error');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: LegalTab; route: string }[] = [
    { id: 'Privacy Policy', route: '/privacy-policy' },
    { id: 'Terms & Conditions', route: '/terms-and-conditions' },
    { id: 'Cookie Policy', route: '/cookie-policy' },
    { id: 'About Us', route: '/about' },
  ];

  const currentRoute = tabs.find((t) => t.id === activeDoc)?.route ?? '/privacy-policy';

  return (
    <AdminLayout
      title="Legal & Platform Pages"
      breadcrumb="Legal Pages"
      subtitle="Edit Privacy Policy, Terms & Conditions, Cookie Policy, and About Us copy."
      actions={
        <Link
          to={currentRoute}
          className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm"
        >
          Preview Public Page
        </Link>
      }
    >
      <div className="max-w-4xl space-y-gutter-md">
        <div className="flex flex-wrap gap-gutter-xs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveDoc(tab.id)}
              className={`px-gutter-sm py-1.5 rounded font-label text-label-sm border transition-colors duration-state-change ${
                activeDoc === tab.id
                  ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
                  : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {tab.id}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSave}
          className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md"
        >
          <div className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-title text-title-md">{activeDoc}</h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {currentRoute}
            </span>
          </div>

          {activeDoc === 'Privacy Policy' && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Policy Summary</span>
              <textarea
                rows={5}
                value={privacySummary}
                onChange={(e) => setPrivacySummary(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
          )}

          {activeDoc === 'Terms & Conditions' && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Terms &amp; Independence Notice</span>
              <textarea
                rows={5}
                value={termsSummary}
                onChange={(e) => setTermsSummary(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
          )}

          {activeDoc === 'Cookie Policy' && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Storage Disclosure</span>
              <textarea
                rows={5}
                value={cookieNote}
                onChange={(e) => setCookieNote(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
          )}

          {activeDoc === 'About Us' && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">Platform Mission Summary</span>
              <textarea
                rows={5}
                value={aboutNote}
                onChange={(e) => setAboutNote(e.target.value)}
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
              />
            </label>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Save {activeDoc}
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
