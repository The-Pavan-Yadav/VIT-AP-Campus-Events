import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { adminNotificationsApi } from '../../lib/superAdminApi';
import { NotificationSettings } from '../../types';
import { useNotificationOverview } from '../admin/AdminNotificationsPages';

const DEFAULT_LOCAL_SETTINGS: NotificationSettings = {
  notificationsEnabled: true,
  allowAdminSending: true,
  autoNotifyNewEvent: true,
  autoNotifyClosingSoon: true,
  autoNotifyOdChange: true,
  autoNotifyClubRecruitment: true,
  autoNotifyAnnouncement: true,
  adminSendPermissionOverrides: {},
};

export function SuperAdminNotificationsPage() {
  const { admins, ensureCollectionLoaded, showToast } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();
  const { overview, loading, reload } = useNotificationOverview();

  const [form, setForm] = useState<NotificationSettings>(DEFAULT_LOCAL_SETTINGS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void ensureCollectionLoaded('admins');
  }, [ensureCollectionLoaded]);

  useEffect(() => {
    if (overview?.settings) {
      setForm({
        ...DEFAULT_LOCAL_SETTINGS,
        ...overview.settings,
        adminSendPermissionOverrides: overview.settings.adminSendPermissionOverrides ?? {},
      });
    }
  }, [overview?.settings]);

  const handleSaveSettings = async (patch?: Partial<NotificationSettings>) => {
    if (saving) return;
    setSaving(true);
    try {
      const nextPayload = patch ? { ...form, ...patch } : form;
      const idToken = await getVerifiedIdToken(true);
      const res = await adminNotificationsApi.updateSettings(idToken, nextPayload);
      setForm(res.settings);
      showToast('Notification settings & sending permissions saved', 'success');
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const setAdminOverride = (uid: string, mode: 'default' | 'allow' | 'deny') => {
    const nextMap = { ...(form.adminSendPermissionOverrides ?? {}) };
    if (mode === 'default') {
      delete nextMap[uid];
    } else {
      nextMap[uid] = mode === 'allow';
    }
    const updated = { ...form, adminSendPermissionOverrides: nextMap };
    setForm(updated);
    void handleSaveSettings({ adminSendPermissionOverrides: nextMap });
  };

  const stats = overview?.stats;

  return (
    <SuperAdminLayout
      title="Notification Management & Settings"
      breadcrumb="Notifications"
      subtitle="Monitor FCM delivery telemetry, configure automatic triggers, and govern administrator push permissions."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/super-admin/notifications/history"
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
          >
            Notification History
          </Link>
          <Link
            to="/super-admin/notifications/send"
            className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
          >
            Send Notification
          </Link>
        </div>
      }
    >
      <div className="space-y-gutter-lg">
        {/* Delivery Stats */}
        <section className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-gutter-sm">
          {[
            { label: 'Total Dispatched', val: stats?.totalSent ?? 0 },
            { label: 'Sent (24h)', val: stats?.sent24h ?? 0 },
            { label: 'Scheduled Pending', val: stats?.scheduledCount ?? 0 },
            { label: 'Topic Broadcasts', val: stats?.topicBroadcasts ?? 0 },
            { label: 'Targeted Pushes', val: stats?.targetedDispatches ?? 0 },
            { label: 'Registered Devices', val: stats?.registeredDevicesCount ?? 0 },
            { label: 'Dead Tokens Pruned', val: stats?.cleanedTokensCount ?? 0 },
          ].map((card) => (
            <div
              key={card.label}
              className="p-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {card.label}
              </p>
              <p className="font-title text-title-lg tabular-nums mt-0.5">
                {loading && !stats ? '—' : card.val}
              </p>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Global Settings & Automatic Notification Triggers */}
          <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
            <div className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-2">
              <h2 className="font-title text-title-md">Global &amp; Automatic Push Controls</h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveSettings()}
                className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>

            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {[
                {
                  key: 'notificationsEnabled' as const,
                  title: 'Master Push Notification Dispatch',
                  desc: 'Enable Firebase Cloud Messaging delivery for manual and automatic notifications.',
                },
                {
                  key: 'allowAdminSending' as const,
                  title: 'Allow Standard Admins to Send Notifications',
                  desc: 'Default sending permission for Admin CMS accounts (override per admin on the right).',
                },
                {
                  key: 'autoNotifyNewEvent' as const,
                  title: 'Auto-Notify on New Published Event',
                  desc: 'Broadcasts once per event to new_events + matching category topic (deduplicated on edits).',
                },
                {
                  key: 'autoNotifyClosingSoon' as const,
                  title: 'Auto-Notify Registration Closing Soon (< 24h)',
                  desc: 'Sends high-importance reminder once when an active event enters the final 24h registration window.',
                },
                {
                  key: 'autoNotifyOdChange' as const,
                  title: 'Auto-Notify on OD Approval / Status Update',
                  desc: 'Alerts od_updates subscribers once when OD status updates to Available or Pending.',
                },
                {
                  key: 'autoNotifyClubRecruitment' as const,
                  title: 'Auto-Notify When Club Recruitment Opens',
                  desc: 'Broadcasts to club_recruitment when a published club opens recruitment.',
                },
                {
                  key: 'autoNotifyAnnouncement' as const,
                  title: 'Auto-Notify Important Campus Announcements',
                  desc: 'Sends campus_announcements alert once when an announcement is published.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="py-3 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      {item.title}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.desc}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(form[item.key])}
                    onChange={(e) => setForm((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    className="rounded text-light-primary focus:ring-light-primary shrink-0"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Per-Admin Sending Permissions */}
          <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
            <div className="border-b border-light-outline-variant dark:border-dark-outline-variant pb-2">
              <h2 className="font-title text-title-md">Administrator Sending Permissions</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Super Admin always retains send privileges. Grant or revoke push permission per admin below.
              </p>
            </div>

            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {admins.length === 0 ? (
                <p className="py-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No administrator accounts loaded.
                </p>
              ) : (
                admins.map((adm) => {
                  const targetKey = adm.uid || adm.id;
                  const override = form.adminSendPermissionOverrides?.[targetKey];
                  const mode: 'default' | 'allow' | 'deny' =
                    override === true ? 'allow' : override === false ? 'deny' : 'default';
                  const effectiveAllowed =
                    form.notificationsEnabled &&
                    (override !== undefined ? override : form.allowAdminSending);

                  return (
                    <div
                      key={targetKey}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-md truncate">
                          {adm.name} <span className="font-mono text-[11px]">({adm.id})</span>
                        </p>
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {adm.role} · {adm.status} · Effective:{' '}
                          <strong
                            className={
                              effectiveAllowed
                                ? 'text-success dark:text-dark-on-success-container'
                                : 'text-light-error dark:text-dark-error'
                            }
                          >
                            {effectiveAllowed ? 'Can Send' : 'Blocked'}
                          </strong>
                        </p>
                      </div>
                      <select
                        value={mode}
                        disabled={saving}
                        onChange={(e) =>
                          setAdminOverride(targetKey, e.target.value as 'default' | 'allow' | 'deny')
                        }
                        className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2.5 py-1.5 font-label text-label-sm"
                      >
                        <option value="default">
                          Use Global ({form.allowAdminSending ? 'Allow' : 'Block'})
                        </option>
                        <option value="allow">Explicitly Allow</option>
                        <option value="deny">Revoke Sending</option>
                      </select>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 flex flex-wrap gap-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <Link
                to="/super-admin/notifications/send"
                className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
              >
                Send or Schedule Notification
              </Link>
              <Link
                to="/super-admin/notifications/history"
                className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
              >
                View Notification History
              </Link>
            </div>
          </section>
        </div>
      </div>
    </SuperAdminLayout>
  );
}
