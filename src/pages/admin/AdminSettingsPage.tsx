import { useEffect } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminSettingsPage() {
  const { platformSettings, updatePlatformSettings, ensureCollectionLoaded } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('settings');
  }, [ensureCollectionLoaded]);

  return (
    <AdminLayout
      title="Platform Settings & Firebase"
      breadcrumb="Settings"
      subtitle="Configure moderation defaults, OD circular rules, and upcoming Firebase integration readiness."
    >
      <div className="max-w-4xl space-y-gutter-lg">
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          <label className="py-gutter-sm flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="font-label text-label-md">
                Require Explicit Admin Approval for Student Submissions
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Submitted events remain in the Event Submissions queue until approved by a moderator.
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.studentSubmissionsOpen}
              onChange={(e) =>
                updatePlatformSettings({ studentSubmissionsOpen: e.target.checked })
              }
              className="rounded text-light-primary focus:ring-light-primary"
            />
          </label>

          <label className="py-gutter-sm flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="font-label text-label-md">
                Require OD Circular Reference on OD-Enabled Events
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Enforce circular citation metadata when marking an event OD Available.
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.odVerificationRequired}
              onChange={(e) =>
                updatePlatformSettings({ odVerificationRequired: e.target.checked })
              }
              className="rounded text-light-primary focus:ring-light-primary"
            />
          </label>

          <label className="py-gutter-sm flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="font-label text-label-md">Maintenance Mode Banner</p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Temporarily flag maintenance status during Firestore cutover.
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.maintenanceMode}
              onChange={(e) =>
                updatePlatformSettings({ maintenanceMode: e.target.checked })
              }
              className="rounded text-light-primary focus:ring-light-primary"
            />
          </label>
        </section>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-sm">
          <h2 className="font-title text-title-md">Backend Infrastructure Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            {[
              { label: 'Firebase Auth', state: 'Live Connected (3 Roles)' },
              { label: 'Cloud Firestore', state: 'Live Real-Time Sync' },
              { label: 'Poster Uploads', state: 'Cloudinary Ready (Next Phase)' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
              >
                <p className="font-label text-label-sm">{item.label}</p>
                <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {item.state}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
