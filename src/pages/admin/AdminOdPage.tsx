import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { CampusEvent, OdStatus } from '../../types';

export function AdminOdPage() {
  const {
    events,
    eventsLoading,
    hasMoreEvents,
    loadingMoreEvents,
    loadMoreEvents,
    ensureCollectionLoaded,
    updateEventOdStatus,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('events');
  }, [ensureCollectionLoaded]);
  const [editing, setEditing] = useState<CampusEvent | null>(null);
  const [odStatus, setOdStatus] = useState<OdStatus>('not-confirmed');
  const [saving, setSaving] = useState(false);

  const openEditor = (ev: CampusEvent) => {
    setEditing(ev);
    setOdStatus(ev.odStatus);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateEventOdStatus(editing.id, odStatus);
      setEditing(null);
    } catch {
      showToast('Failed to update OD status', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="On Duty (OD) Management"
      subtitle="Update public On Duty badges (OD Available, OD Not Confirmed, or No OD) for campus events."
    >
      <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Event</th>
                <th className="px-gutter-md py-gutter-sm">OD Status</th>
                <th className="px-gutter-md py-gutter-sm">Event Schedule</th>
                <th className="px-gutter-md py-gutter-sm text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {eventsLoading && events.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Loading campus events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No events available for OD management yet.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-gutter-md py-gutter-sm">
                    <div className="font-title text-title-md">{ev.title}</div>
                    {ev.organizer && (
                      <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {ev.organizer}
                      </div>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <OdBadge status={ev.odStatus} compact />
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">
                    {[ev.dateLabel, ev.timeLabel].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right">
                    <button
                      type="button"
                      onClick={() => openEditor(ev)}
                      className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-outline dark:hover:border-dark-outline"
                    >
                      Update OD
                    </button>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
        {hasMoreEvents && (
          <div className="px-gutter-md py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50">
            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Showing {events.length} active {events.length === 1 ? 'event' : 'events'}
            </span>
            <button
              type="button"
              disabled={loadingMoreEvents}
              onClick={() => void loadMoreEvents()}
              className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
            >
              {loadingMoreEvents ? 'Loading...' : 'Load More Events'}
            </button>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Update OD · ${editing?.title ?? ''}`}
        subtitle="Changes immediately update OD badges on Public Homepage, Mobile, Calendar, and Event Details."
      >
        <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">OD Status</span>
            <select
              value={odStatus}
              onChange={(e) => setOdStatus(e.target.value as OdStatus)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            >
              <option value="not-confirmed">OD Not Confirmed (Default)</option>
              <option value="available">OD Available</option>
              <option value="none">No OD</option>
            </select>
          </label>

          <div className="flex justify-end gap-gutter-sm pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save OD Status'}
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
