import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { EventCategory } from '../../types';

const ALL_INTERESTS: EventCategory[] = [
  'Hackathons',
  'Workshops',
  'Cultural',
  'Sports',
  'Clubs',
  'Seminars',
];

const YEAR_OPTIONS = [
  '1st Year · 2026 Batch',
  '2nd Year · 2025 Batch',
  '3rd Year · 2024 Batch',
  '4th Year · 2023 Batch',
];

export function StudentOnboardingPage() {
  const {
    user,
    studentProfile,
    needsOnboarding,
    authError,
    clearAuthError,
    completeStudentOnboarding,
    updateStudentProfile,
    signOutStudent,
  } = useStudentAuth();
  const { showToast } = useAppState();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as { from?: string } | null)?.from || '/';
  const safeFromPath =
    rawFrom.startsWith('/') &&
    !rawFrom.startsWith('//') &&
    !rawFrom.startsWith('/student/') &&
    !rawFrom.startsWith('/auth/')
      ? rawFrom
      : '/';

  const [name, setName] = useState(studentProfile?.name ?? user?.displayName ?? '');
  const [regNo, setRegNo] = useState(studentProfile?.regNo ?? '');
  const [branch, setBranch] = useState(studentProfile?.branch ?? '');
  const [year, setYear] = useState(studentProfile?.year ?? YEAR_OPTIONS[1]);
  const [interests, setInterests] = useState<EventCategory[]>(
    studentProfile?.interests ?? ['Hackathons', 'Workshops'],
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (studentProfile) {
      setName(studentProfile.name);
      setRegNo(studentProfile.regNo);
      setBranch(studentProfile.branch);
      setYear(studentProfile.year || YEAR_OPTIONS[1]);
      setInterests(studentProfile.interests);
    } else if (user?.displayName && !name) {
      setName(user.displayName);
    }
  }, [studentProfile, user]);

  const toggleInterest = (cat: EventCategory) => {
    setInterests((prev) =>
      prev.includes(cat) ? prev.filter((i) => i !== cat) : [...prev, cat],
    );
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    const ok = needsOnboarding
      ? await completeStudentOnboarding({
          name,
          regNo,
          branch,
          year,
          interests,
        })
      : await updateStudentProfile({
          name,
          regNo,
          branch,
          year,
          interests,
        });

    setSubmitting(false);
    if (ok) {
      showToast(
        needsOnboarding ? 'Student profile setup complete' : 'Student profile updated',
        'success',
      );
      navigate(needsOnboarding ? safeFromPath : '/student/profile', { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      <header className="h-12 md:h-16 px-3 md:px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-1.5 md:gap-gutter-sm min-w-0">
          <BrandLogo size="sm" rounded="rounded" className="md:hidden" />
          <BrandLogo size="md" rounded="rounded" className="hidden md:inline-flex" />
          <span className="font-title text-[13px] md:text-title-md truncate">VIT AP Campus Events</span>
        </Link>
        {needsOnboarding ? (
          <button
            type="button"
            onClick={async () => {
              await signOutStudent();
              navigate('/student/login', { replace: true });
            }}
            className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          >
            Sign Out
          </button>
        ) : (
          <Link
            to="/student/profile"
            className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          >
            ← Back to Profile
          </Link>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center p-3 md:p-gutter-lg">
        <form
          onSubmit={handleFinish}
          className="w-full max-w-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 sm:p-5 md:p-gutter-xl flex flex-col gap-3.5 md:gap-gutter-lg"
        >
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
              {needsOnboarding ? 'Student Profile Setup' : 'Update Student Profile'}
            </span>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {needsOnboarding ? "Let's get to know you." : 'Edit your student profile'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Complete your student profile details ({user?.email}) so campus clubs and OD workflows recognize your account.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-gutter-sm rounded border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <span>{authError}</span>
            </div>
          )}

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Full Name *</span>
            <input
              required
              type="text"
              autoComplete="name"
              disabled={submitting}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (authError) clearAuthError();
              }}
              placeholder="e.g. Siddharth Kulkarni"
              className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md disabled:opacity-60"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Registration Number *</span>
              <input
                required
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                disabled={submitting}
                value={regNo}
                onChange={(e) => {
                  setRegNo(e.target.value.toUpperCase());
                  if (authError) clearAuthError();
                }}
                placeholder="e.g. 24BCE0042"
                className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[16px] md:text-mono-md disabled:opacity-60"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Year of Study *</span>
              <select
                required
                disabled={submitting}
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  if (authError) clearAuthError();
                }}
                className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md disabled:opacity-60"
              >
                {YEAR_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Branch / Specialization *</span>
            <input
              required
              type="text"
              disabled={submitting}
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                if (authError) clearAuthError();
              }}
              placeholder="e.g. B.Tech CSE (AI & ML)"
              className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md disabled:opacity-60"
            />
          </label>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md">Event Interests</span>
            <div className="flex flex-wrap gap-gutter-sm">
              {ALL_INTERESTS.map((cat) => {
                const selected = interests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleInterest(cat)}
                    className={`px-gutter-md py-gutter-xs rounded-full border font-label text-label-md transition-colors duration-state-change ${
                      selected
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="submit"
              disabled={submitting}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50"
            >
              {submitting
                ? 'Saving Profile...'
                : needsOnboarding
                ? 'Finish & Explore Campus Events'
                : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
