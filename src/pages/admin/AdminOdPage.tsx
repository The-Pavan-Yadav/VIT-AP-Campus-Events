import React, { useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { CampusEvent, OdStatus } from '../../types';

export function AdminOdPage() {
  const { events, eventsLoading, updateEventOdStatus, showToast } = useAppState();
  const [editing, setEditing] = useState<CampusEvent | null>(null);
  const [odStatus, setOdStatus] = useState<OdStatus>('available');
  const [authority, setAuthority] = useState('');
  const [source, setSource] = useState('');
  const [saving, setSaving] = useState(false);

  const openEditor = (ev: CampusEvent) => {
    setEditing(ev);
    setOdStatus(ev.odStatus);
    setAuthority(ev.odAuthority ?? '');
    setSource(ev.odConfirmationSource ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateEventOdStatus(editing.id, odStatus, authority, source);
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
      subtitle="Verify academic circular references and update public OD status badges."
    >
      <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Event</th>
                <th className="px-gutter-md py-gutter-sm">OD Status</th>
                <th className="px-gutter-md py-gutter-sm">Approval Authority</th>
                <th className="px-gutter-md py-gutter-sm">Time Slots</th>
                <th className="px-gutter-md py-gutter-sm">Confirmation Source</th>
                <th className="px-gutter-md py-gutter-sm text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {eventsLoading && events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Loading campus events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                    {ev.odAuthority || '—'}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">
                    {ev.odTimeSlots || [ev.dateLabel, ev.timeLabel].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {ev.odConfirmationSource ?? 'Pending'}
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
              <option value="available">OD Available</option>
              <option value="not-confirmed">OD Not Confirmed</option>
              <option value="none">No OD</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Approval Authority</span>
            <input
              type="text"
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Circular / Confirmation Source</span>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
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
              {saving ? 'Saving...' : 'Save OD Verification'}
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
