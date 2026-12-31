import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { formatEventDateRange } from '../../lib/eventLifecycle';
import { EventCategory } from '../../types';

const CATEGORIES: EventCategory[] = [
  'Hackathons',
  'Workshops',
  'Cultural',
  'Sports',
  'Clubs',
  'Seminars',
];

export function StudentProfilePage() {
  const {
    studentProfile,
    authError,
    updateStudentProfile,
    deleteStudentAccount,
    signOutStudent,
  } = useStudentAuth();
  const { events, pastEvents, savedEventIds, toggleBookmark, showToast } = useAppState();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [savingPref, setSavingPref] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  if (!studentProfile) {
    return null;
  }

  const savedList = (() => {
    const byId = new Map<string, typeof events[number]>();
    for (const ev of [...events, ...pastEvents]) {
      if (ev.publishState === 'Published' && savedEventIds.includes(ev.id)) {
        byId.set(ev.id, ev);
      }
    }
    return Array.from(byId.values());
  })();

  const toggleInterest = async (cat: EventCategory) => {
    if (savingPref) return;
    setSavingPref(true);
    const next = studentProfile.interests.includes(cat)
      ? studentProfile.interests.filter((c) => c !== cat)
      : [...studentProfile.interests, cat];
    const ok = await updateStudentProfile({ interests: next });
    setSavingPref(false);
    if (ok) {
      showToast('Event interests synced', 'success');
    }
  };

  const handleTogglePref = async (
    patch: { odAlerts?: boolean; emailNotifications?: boolean },
  ) => {
    if (savingPref) return;
    setSavingPref(true);
    const ok = await updateStudentProfile(patch);
    setSavingPref(false);
    if (ok) {
      showToast('Notification preferences synced', 'success');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE' || deleting) return;
    setDeleting(true);
    const ok = await deleteStudentAccount();
    setDeleting(false);
    if (ok) {
      setDeleteOpen(false);
      showToast('Student account permanently deleted');
      navigate('/', { replace: true });
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-3 md:px-gutter-lg py-4 md:py-gutter-xl flex flex-col gap-3.5 md:gap-gutter-lg">
        {authError && (
          <div
            role="alert"
            className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
          >
            {authError}
          </div>
        )}

        {/* Profile Header Card */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 md:p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-gutter-md">
          <div className="flex items-center gap-3 md:gap-gutter-md min-w-0">
            <div className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary font-title text-title-lg md:text-headline-md flex items-center justify-center shrink-0">
              {studentProfile.initials}
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                <h1 className="font-headline text-title-lg md:text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                  {studentProfile.name}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-mono text-[10px] md:text-[11px]">
                  {studentProfile.regNo}
                </span>
              </div>
              <p className="font-body text-[12px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {studentProfile.email}
              </p>
              <p className="font-body text-[11px] md:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {studentProfile.branch} · {studentProfile.year}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-gutter-sm shrink-0">
            <Link
              to="/student/onboarding"
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Edit Profile
            </Link>
            <button
              type="button"
              onClick={async () => {
                await signOutStudent();
                showToast('Signed out of Student Portal');
                navigate('/', { replace: true });
              }}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error font-label text-label-md"
            >
              Sign Out
            </button>
          </div>
        </section>

        {/* Saved Events Summary */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 md:p-gutter-lg flex flex-col gap-3 md:gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Saved Events ({savedList.length})
            </h2>
            <Link
              to="/saved-events"
              className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
            >
              View all
            </Link>
          </div>

          {savedList.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No saved events yet. Explore the Discover feed to bookmark events.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              {savedList.slice(0, 3).map((ev) => (
                <div
                  key={ev.id}
                  className="p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      {ev.dateLabel || ev.isoDate ? (
                        <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
                          {formatEventDateRange(ev).label}
                        </span>
                      ) : (
                        <span />
                      )}
                      <OdBadge status={ev.odStatus} compact />
                    </div>
                    <Link
                      to={`/events/${ev.id}`}
                      className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface hover:underline line-clamp-1"
                    >
                      {ev.title}
                    </Link>
                    {ev.venue && (
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {ev.venue}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <button
                      type="button"
                      onClick={() => toggleBookmark(ev.id)}
                      className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
                    >
                      Remove
                    </button>
                    <Link
                      to={`/events/${ev.id}`}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary"
                    >
                      Details →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Event Interests */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Event Interests
          </h2>
          <div className="flex flex-wrap gap-gutter-sm">
            {CATEGORIES.map((cat) => {
              const active = studentProfile.interests.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={savingPref}
                  aria-pressed={active}
                  onClick={() => void toggleInterest(cat)}
                  className={`px-gutter-md py-gutter-xs rounded-full border font-label text-label-md transition-colors duration-state-change disabled:opacity-60 ${
                    active
                      ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
                      : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        {/* Preferences */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Preferences
          </h2>

          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-label text-label-lg">Appearance</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Switch between crisp light and obsidian dark mode.
                </p>
              </div>
              <div className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant p-0.5">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`px-3 py-1 rounded-sm font-label text-label-md ${
                    theme === 'light'
                      ? 'bg-light-secondary text-light-on-secondary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`px-3 py-1 rounded-sm font-label text-label-md ${
                    theme === 'dark'
                      ? 'bg-dark-secondary text-dark-on-secondary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Dark
                </button>
              </div>
            </div>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-label text-label-lg">OD Status Change Alerts</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Get notified when a saved event&apos;s OD clearance is confirmed.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={savingPref}
                checked={studentProfile.odAlerts}
                onChange={(e) => void handleTogglePref({ odAlerts: e.target.checked })}
                className="rounded text-light-primary focus:ring-light-primary"
              />
            </label>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-label text-label-lg">Weekly Campus Digest</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Monday summary of closing registration deadlines.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={savingPref}
                checked={studentProfile.emailNotifications}
                onChange={(e) =>
                  void handleTogglePref({ emailNotifications: e.target.checked })
                }
                className="rounded text-light-primary focus:ring-light-primary"
              />
            </label>
          </div>
        </section>

        {/* Account Security & Deletion */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-title text-title-md text-light-error dark:text-dark-error">
              Delete Student Account
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Permanently remove your student profile, registration number reservation, and authentication access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteOpen(true);
            }}
            className="px-gutter-md py-gutter-xs rounded border border-light-error dark:border-dark-error text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 font-label text-label-md shrink-0"
          >
            Delete Account
          </button>
        </section>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Student Account"
        subtitle={studentProfile.email}
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            This permanently deletes your student profile (<strong>{studentProfile.regNo}</strong>) and account. Type <span className="font-mono font-semibold">DELETE</span> to confirm.
          </p>
          <input
            type="text"
            aria-label="Type DELETE to confirm account deletion"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE"
            className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-body-md"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE' || deleting}
              onClick={() => void handleDeleteAccount()}
              className="px-4 py-1.5 rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-[#450A0A] font-label text-label-md disabled:opacity-40"
            >
              {deleting ? 'Deleting...' : 'Permanently Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </PublicLayout>
  );
}
