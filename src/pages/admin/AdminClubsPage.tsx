import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import {
  CLUB_CATEGORIES,
  CLUB_RECRUITMENT_STATUSES,
  formatClubDateLabel,
  getRecruitmentBadgeClasses,
} from '../../lib/clubHelpers';
import { CampusClub, ClubRecruitmentStatus } from '../../types';

const PAGE_SIZE = 25;

export function AdminClubsPage() {
  const {
    clubs,
    clubsLoading,
    clubsError,
    hasMoreClubs,
    loadingMoreClubs,
    loadMoreClubs,
    ensureCollectionLoaded,
    updateClub,
    deleteClub,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('clubs');
  }, [ensureCollectionLoaded]);
  const { routeBase } = usePortalShell();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [recruitmentFilter, setRecruitmentFilter] = useState<'All' | ClubRecruitmentStatus>('All');
  const [publishFilter, setPublishFilter] = useState<'All' | 'Published' | 'Draft'>('All');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampusClub | null>(null);

  const stats = useMemo(
    () => ({
      total: clubs.length,
      published: clubs.filter((c) => c.publishState === 'Published').length,
      recruitingNow: clubs.filter((c) => c.recruitmentStatus === 'Recruiting Now').length,
      openingSoon: clubs.filter((c) => c.recruitmentStatus === 'Opening Soon').length,
    }),
    [clubs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (categoryFilter !== 'All' && (c.category ?? '') !== categoryFilter) return false;
      if (recruitmentFilter !== 'All' && c.recruitmentStatus !== recruitmentFilter) return false;
      if (publishFilter !== 'All' && c.publishState !== publishFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.category ?? ''} ${c.facultyCoordinator ?? ''} ${c.studentCoordinator ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [clubs, search, categoryFilter, recruitmentFilter, publishFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, recruitmentFilter, publishFilter]);

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('All');
    setRecruitmentFilter('All');
    setPublishFilter('All');
  };

  const handleTogglePublish = async (club: CampusClub) => {
    if (busyId) return;
    setBusyId(club.id);
    try {
      await updateClub(club.id, {
        publishState: club.publishState === 'Published' ? 'Draft' : 'Published',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Club Management"
      breadcrumb="Club Management"
      subtitle="Manage student clubs, recruitment cycles, and text-only directory profiles."
      actions={
        <div className="flex items-center gap-gutter-sm">
          <Link
            to={`${routeBase}/clubs/recruitment`}
            className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              badge
            </span>
            <span>Recruitment</span>
          </Link>
          <Link
            to={`${routeBase}/clubs/new`}
            className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              add
            </span>
            <span>Add New Club</span>
          </Link>
        </div>
      }
    >
      <div className="flex flex-col gap-gutter-lg">
        {/* KPI Row */}
        <section
          aria-label="Club summary statistics"
          className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
        >
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Clubs
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1 tabular-nums">
              {stats.total}
            </p>
          </div>
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Published Clubs
            </span>
            <p className="font-display text-display-sm font-bold text-light-on-surface dark:text-dark-on-surface mt-1 tabular-nums">
              {stats.published}
            </p>
          </div>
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
        </section>

        {/* Filters */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-sm">
          <div className="relative flex-1 min-w-[200px]">
            <span
              className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="club-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clubs by name, category, or coordinator..."
              className="w-full h-9 pl-9 pr-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 px-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              <option value="All">All Categories</option>
              {CLUB_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by recruitment status"
              value={recruitmentFilter}
              onChange={(e) =>
                setRecruitmentFilter(e.target.value as 'All' | ClubRecruitmentStatus)
              }
              className="h-9 px-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              <option value="All">All Recruitment</option>
              {CLUB_RECRUITMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by publish state"
              value={publishFilter}
              onChange={(e) => setPublishFilter(e.target.value as 'All' | 'Published' | 'Draft')}
              className="h-9 px-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              <option value="All">All States</option>
              <option value="Published">Published</option>
              <option value="Draft">Draft</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              className="h-9 px-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              Reset
            </button>
          </div>
        </section>

        {/* Directory Table & Mobile List */}
        {clubsLoading && clubs.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Loading clubs directory...
          </div>
        ) : clubsError && clubs.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-error/40 dark:border-dark-error/40 rounded-md p-gutter-xl text-center font-body text-body-md text-light-error dark:text-dark-error">
            {clubsError}
          </div>
        ) : visible.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <p className="font-title text-title-md">No clubs match your current filters</p>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {clubs.length === 0
                ? 'Click "+ Add New Club" to create the first club profile.'
                : 'Try adjusting your search or filter selections.'}
            </p>
            {clubs.length > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <section className="hidden md:block bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th className="px-gutter-md py-gutter-sm">Club Name</th>
                      <th className="px-gutter-sm py-gutter-sm">Category</th>
                      <th className="px-gutter-sm py-gutter-sm">Recruitment Status</th>
                      <th className="px-gutter-sm py-gutter-sm">Deadline</th>
                      <th className="px-gutter-sm py-gutter-sm">Published</th>
                      <th className="px-gutter-md py-gutter-sm text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {visible.map((club) => (
                      <tr key={club.id}>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                            {club.name}
                          </div>
                          {club.facultyCoordinator && (
                            <div className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {club.facultyCoordinator}
                            </div>
                          )}
                        </td>
                        <td className="px-gutter-sm py-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {club.category || '—'}
                        </td>
                        <td className="px-gutter-sm py-gutter-sm">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
                          >
                            {club.recruitmentStatus}
                          </span>
                        </td>
                        <td className="px-gutter-sm py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {club.recruitmentDeadline ? formatClubDateLabel(club.recruitmentDeadline) : '—'}
                        </td>
                        <td className="px-gutter-sm py-gutter-sm">
                          <button
                            type="button"
                            disabled={busyId === club.id}
                            onClick={() => void handleTogglePublish(club)}
                            className={`px-2 py-0.5 rounded-full font-label text-[11px] border ${
                              club.publishState === 'Published'
                                ? 'border-emerald-300 dark:border-emerald-800 bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                                : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {club.publishState}
                          </button>
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/clubs/${club.id}`}
                              aria-label={`View ${club.name}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant"
                            >
                              <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                            </Link>
                            <Link
                              to={`${routeBase}/clubs/${club.id}/edit`}
                              aria-label={`Edit ${club.name}`}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </Link>
                            <button
                              type="button"
                              aria-label={`Delete ${club.name}`}
                              onClick={() => setDeleteTarget(club)}
                              className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Mobile List */}
            <section className="md:hidden flex flex-col gap-gutter-sm">
              {visible.map((club) => (
                <article
                  key={`m_${club.id}`}
                  className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-title text-title-md truncate">{club.name}</h3>
                      <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {club.category || 'Uncategorized'} · {club.publishState}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full font-label text-[10px] ${getRecruitmentBadgeClasses(club.recruitmentStatus)}`}
                    >
                      {club.recruitmentStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <Link
                      to={`${routeBase}/clubs/${club.id}/edit`}
                      className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(club)}
                      className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error font-label text-label-sm"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </section>

            {(totalPages > 1 || hasMoreClubs) && (
              <nav className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} clubs
                </span>

                <div className="flex items-center gap-2">
                  {totalPages > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-40"
                      >
                        Next
                      </button>
                    </>
                  )}
                  {hasMoreClubs && (
                    <button
                      type="button"
                      disabled={loadingMoreClubs}
                      onClick={() => void loadMoreClubs()}
                      className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary disabled:opacity-50"
                    >
                      {loadingMoreClubs ? 'Loading...' : 'Load More from DB'}
                    </button>
                  )}
                </div>
              </nav>
            )}
          </>
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Club"
        subtitle="Remove this club profile permanently."
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md">
            Are you sure you want to delete <strong>{deleteTarget?.name}</strong>?
          </p>
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (deleteTarget) await deleteClub(deleteTarget.id);
                setDeleteTarget(null);
              }}
              className="px-gutter-md py-gutter-xs rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md"
            >
              Delete Club
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
