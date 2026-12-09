import { useState } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminLogsPage() {
  const { auditLogs } = useAppState();
  const [search, setSearch] = useState('');

  const filtered = auditLogs.filter((log) =>
    `${log.adminId} ${log.event} ${log.targetIp}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <AdminLayout
      title="Activity Logs"
      breadcrumb="Activity Logs"
      subtitle="Immutable audit trail of administrative actions across events, OD approvals, and moderation."
      actions={
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter logs..."
          className="px-gutter-sm py-1.5 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
        />
      }
    >
      <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                <th className="px-gutter-md py-gutter-sm font-label text-label-sm">Timestamp</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-sm">Admin</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-sm">Action</th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-sm">Target / IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {filtered.map((log) => (
                <tr key={log.id}>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    {log.adminId}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                    {log.event}
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {log.targetIp}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}
