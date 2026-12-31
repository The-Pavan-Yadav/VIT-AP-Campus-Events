import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import {
  CLUB_RECRUITMENT_STATUSES,
  formatClubDateLabel,
  getRecruitmentBadgeClasses,
  isClubApplyAvailable,
} from '../../lib/clubHelpers';
import { CampusClub, ClubRecruitmentStatus } from '../../types';

export function AdminRecruitmentPage() {
  const { clubs, clubsLoading, updateClub, ensureCollectionLoaded, showToast } = useAppState();
  const { routeBase } = usePortalShell();

  useEffect(() => {
    void ensureCollectionLoaded('clubs');
  }, [ensureCollectionLoaded]);

  const [statusFilter, setStatusFilter] = useState<'All' | ClubRecruitmentStatus>('All');
  const [search, setSearch] = useState('');
  const [editingClub, setEditingClub] = useState<CampusClub | null>(null);

  const [formStatus, setFormStatus] = useState<ClubRecruitmentStatus>('Not Recruiting');
  const [formOpenDate, setFormOpenDate] = useState('');
  const [formDeadline, setFormDeadline] = useState('');
  const [formEligibility, setFormEligibility] = useState('');
  const [formApplyUrl, setFormApplyUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const stats = useMemo(
    () => ({
      recruitingNow: clubs.filter((c) => c.recruitmentStatus === 'Recruiting Now').length,
      openingSoon: clubs.filter((c) => c.recruitmentStatus === 'Opening Soon').length,
      closed: clubs.filter((c) => c.recruitmentStatus === 'Recruitment Closed').length,
      withApplyLink: clubs.filter((c) => isClubApplyAvailable(c)).length,
    }),
    [clubs],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (statusFilter !== 'All' && c.recruitmentStatus !== statusFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.category ?? ''} ${c.eligibility ?? ''}`.toLowerCase().includes(q);
    });
  }, [clubs, search, statusFilter]);

  const openEditor = (club: CampusClub) => {
    setEditingClub(club);
    setFormStatus(club.recruitmentStatus);
    setFormOpenDate(club.recruitmentOpenDate ?? '');
    setFormDeadline(club.recruitmentDeadline ?? '');
    setFormEligibility(club.eligibility ?? '');
    setFormApplyUrl(club.applyUrl ?? '');
  };

  const handleSaveRecruitment = async () => {
    if (!editingClub || saving) return;
    setSaving(true);
    try {
      await updateClub(editingClub.id, {
        recruitmentStatus: formStatus,
        recruitmentOpenDate: formOpenDate || undefined,
        recruitmentDeadline: formDeadline || undefined,
        eligibility: formEligibility || undefined,
        applyUrl: formApplyUrl || undefined,
      });
      setEditingClub(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update recruitment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (club: CampusClub, recruitmentStatus: ClubRecruitmentStatus) => {
    try {
      await updateClub(club.id, { recruitmentStatus });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  return (
    <AdminLayout
      title="Recruitment Management"
      breadcrumb="Recruitment Management"
      subtitle="Control club recruitment cycles, deadlines, eligibility criteria, and official application links."
      actions={
        <Link
          to={`${routeBase}/clubs/new`}
          className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            add
          </span>
          <span>Add New Club</span>
        </Link>
      }
    >
      <div className="flex flex-col gap-gutter-lg">
        {/* Recruitment KPI Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Recruiting Now
            </span>
            <p className="font-display text-display-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {stats.recruitingNow}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Opening Soon
            </span>
            <p className="font-display text-display-sm font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {stats.openingSoon}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Recruitment Closed
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1 tabular-nums">
              {stats.closed}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Live Apply Links
            </span>
            <p className="font-display text-display-sm font-bold text-light-primary dark:text-dark-primary mt-1 tabular-nums">
              {stats.withApplyLink}
            </p>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap gap-1.5">
            {(['All', ...CLUB_RECRUITMENT_STATUSES] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1 rounded-full border font-label text-label-sm ${
                  statusFilter === tab
                    ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
                    : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search club or eligibility..."
            className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm sm:w-64"
          />
        </section>

        {/* Recruitment Table */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          {clubsLoading && clubs.length === 0 ? (
            <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading recruitment directory...
            </div>
          ) : visible.length === 0 ? (
            <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No clubs match the selected recruitment filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <th className="px-gutter-md py-gutter-sm">Club</th>
                    <th className="px-gutter-sm py-gutter-sm">Status</th>
                    <th className="px-gutter-sm py-gutter-sm">Window / Deadline</th>
                    <th className="px-gutter-sm py-gutter-sm">Eligibility</th>
                    <th className="px-gutter-md py-gutter-sm text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {visible.map((club) => (
                    <tr key={club.id}>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="font-title text-title-sm">{club.name}</div>
                        {club.applyUrl && (
                          <div className="font-mono text-[10px] text-light-primary dark:text-dark-primary truncate max-w-[220px]">
                            {club.applyUrl}
                          </div>
                        )}
                      </td>
                      <td className="px-gutter-sm py-gutter-sm">
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
                        >
                          {club.recruitmentStatus}
                        </span>
                      </td>
                      <td className="px-gutter-sm py-gutter-sm font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {club.recruitmentOpenDate || club.recruitmentDeadline
                          ? `${club.recruitmentOpenDate ? formatClubDateLabel(club.recruitmentOpenDate) : '—'} → ${club.recruitmentDeadline ? formatClubDateLabel(club.recruitmentDeadline) : '—'}`
                          : '—'}
                      </td>
                      <td className="px-gutter-sm py-gutter-sm font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-[220px] truncate">
                        {club.eligibility || '—'}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex items-center justify-end gap-1.5">
                          {club.recruitmentStatus !== 'Recruiting Now' ? (
                            <button
                              type="button"
                              onClick={() => void handleQuickStatus(club, 'Recruiting Now')}
                              className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-800 font-label text-label-sm text-emerald-700 dark:text-emerald-300"
                            >
                              Open
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleQuickStatus(club, 'Recruitment Closed')}
                              className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                            >
                              Close
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditor(club)}
                            className="px-2.5 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <Modal
        open={Boolean(editingClub)}
        onClose={() => !saving && setEditingClub(null)}
        title={`Edit Recruitment · ${editingClub?.name ?? ''}`}
      >
        <div className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Recruitment Status</span>
            <select
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value as ClubRecruitmentStatus)}
              className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            >
              {CLUB_RECRUITMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Open Date (Optional)</span>
              <input
                type="date"
                value={formOpenDate}
                onChange={(e) => setFormOpenDate(e.target.value)}
                className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Deadline (Optional)</span>
              <input
                type="date"
                value={formDeadline}
                onChange={(e) => setFormDeadline(e.target.value)}
                className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Eligibility (Optional)</span>
            <input
              type="text"
              value={formEligibility}
              onChange={(e) => setFormEligibility(e.target.value)}
              placeholder="e.g. 1st & 2nd Year B.Tech students"
              className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">Official Application Link (Optional)</span>
            <input
              type="url"
              value={formApplyUrl}
              onChange={(e) => setFormApplyUrl(e.target.value)}
              placeholder="https://vitap.ac.in/clubs/.../apply"
              className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
            />
          </label>

          <div className="flex justify-end gap-gutter-sm pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditingClub(null)}
              className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveRecruitment()}
              className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm font-semibold"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
