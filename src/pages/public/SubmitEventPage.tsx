import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { getNowIst, isValidIsoCalendarDate } from '../../lib/eventLifecycle';
import { auth } from '../../lib/firebase';
import { FALLBACK_PUBLIC_FILTER_CATEGORIES } from '../../lib/firestoreData';
import { EventCategory, OdStatus } from '../../types';

const AUTH_TIMEOUT_MS = 10_000;

export function SubmitEventPage() {
  const { submitPublicEvent, platformSettings, categories, ensureCollectionLoaded } =
    useAppState();
  const {
    user,
    isStudent,
    emailVerified,
    needsOnboarding,
    studentProfile,
    loading: studentAuthLoading,
    authError: studentAuthError,
    retryStudentAuth,
  } = useStudentAuth();
  const { isAdmin, adminProfile, loading: adminAuthLoading } = useAdminAuth();
  const authLoading = studentAuthLoading || adminAuthLoading;
  const [authTimedOut, setAuthTimedOut] = useState(false);
  const [retryingAuth, setRetryingAuth] = useState(false);

  useEffect(() => {
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded]);

  useEffect(() => {
    if (!authLoading) {
      setAuthTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setAuthTimedOut(true);
    }, AUTH_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [authLoading]);

  const handleRetryAuth = async () => {
    setRetryingAuth(true);
    setAuthTimedOut(false);
    try {
      await retryStudentAuth();
    } finally {
      setRetryingAuth(false);
    }
  };

  const canSubmit =
    isAdmin ||
    (isStudent &&
      emailVerified &&
      Boolean(studentProfile) &&
      studentProfile?.status !== 'Suspended');

  const categoryOptions = useMemo(() => {
    const enabled = categories.filter((c) => c.enabled).map((c) => c.name);
    return enabled.length > 0 ? enabled : FALLBACK_PUBLIC_FILTER_CATEGORIES;
  }, [categories]);

  const [title, setTitle] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [submittedBy, setSubmittedBy] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [category, setCategory] = useState<EventCategory>('Workshops');
  const [dateLabel, setDateLabel] = useState(() => getNowIst().todayIso);
  const [timeLabel, setTimeLabel] = useState('15:00');
  const [venue, setVenue] = useState('');
  const [odRequested, setOdRequested] = useState<OdStatus>('none');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const prefilledNameRef = useRef(false);
  const prefilledEmailRef = useRef(false);

  useEffect(() => {
    if (!prefilledNameRef.current) {
      const nextName = studentProfile?.name || adminProfile?.name || '';
      if (nextName) {
        prefilledNameRef.current = true;
        setSubmittedBy(nextName);
      }
    }
    if (!prefilledEmailRef.current) {
      const nextEmail = studentProfile?.email || adminProfile?.email || '';
      if (nextEmail) {
        prefilledEmailRef.current = true;
        setSubmitterEmail(nextEmail);
      }
    }
  }, [studentProfile, adminProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (title.trim().length < 3) {
      setErrorMsg('Event title must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg('Please include at least 10 characters in the event summary.');
      return;
    }
    const trimmedDate = dateLabel.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate) && !isValidIsoCalendarDate(trimmedDate)) {
      setErrorMsg('Enter a valid event date (YYYY-MM-DD).');
      return;
    }
    setSubmitting(true);
    try {
      await submitPublicEvent({
        title: title.trim(),
        organizer: organizer.trim(),
        submittedBy: submittedBy.trim(),
        submitterEmail: submitterEmail.trim(),
        category,
        dateLabel: dateLabel.trim(),
        timeLabel: timeLabel.trim(),
        venue: venue.trim(),
        odRequested,
        description: description.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to submit event. Please verify your session and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-3 md:px-gutter-lg py-4 md:py-gutter-xl flex flex-col gap-3.5 md:gap-gutter-lg">
        <div className="flex flex-col gap-0.5 md:gap-1 pb-3 md:pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-[10px] md:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
            Club &amp; Organizer Intake
          </span>
          <h1 className="font-headline text-[20px] leading-7 md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Submit an Event
          </h1>
          <p className="font-body text-[13px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Share your club workshop, hackathon, seminar, or cultural night for moderator verification.
          </p>
        </div>

        {!platformSettings.studentSubmissionsOpen ? (
          <div className="bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container rounded-md p-gutter-lg font-body text-body-md">
            Public event submissions are currently paused by platform administrators.
          </div>
        ) : authLoading && authTimedOut ? (
          <div
            role="alert"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl min-h-[196px] flex flex-col items-start gap-3 md:gap-gutter-md"
          >
            <div className="flex items-center gap-2 text-light-error dark:text-dark-error">
              <span className="material-symbols-outlined text-[20px]">wifi_off</span>
              <span className="font-title text-title-md">Unable to Verify Your Session</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentAuthError ||
                'Verifying your account took longer than expected. Please check your connection and try again.'}
            </p>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                disabled={retryingAuth}
                onClick={() => void handleRetryAuth()}
                className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-60"
              >
                {retryingAuth ? 'Retrying...' : 'Retry'}
              </button>
              <Link
                to="/"
                className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Back to Discover
              </Link>
            </div>
          </div>
        ) : authLoading ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl min-h-[196px] flex flex-col justify-center gap-3" aria-busy="true">
            <div className="h-5 w-56 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-full max-w-md rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            <div className="h-10 w-44 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none mt-1" />
          </div>
        ) : !isAdmin && !user && !(studentAuthError && auth.currentUser) ? (
          <Navigate to="/student/login" replace state={{ from: '/submit-event' }} />
        ) : !isAdmin && isStudent && !emailVerified ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl min-h-[196px] flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">mark_email_unread</span>
              <span className="font-title text-title-md">Email Verification Required</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Please verify your email address before submitting a campus event for moderator review.
            </p>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Link
                to="/student/verify-email"
                state={{ from: '/submit-event' }}
                className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                Verify Email
              </Link>
              <Link
                to="/"
                className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Back to Discover
              </Link>
            </div>
          </div>
        ) : !isAdmin && isStudent && emailVerified && (needsOnboarding || (!studentProfile && !studentAuthError)) ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl min-h-[196px] flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">badge</span>
              <span className="font-title text-title-md">Complete Your Student Profile</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Finish your one-time student profile onboarding to submit campus events for review.
            </p>
            <Link
              to="/student/onboarding"
              state={{ from: '/submit-event' }}
              className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Complete Profile Setup
            </Link>
          </div>
        ) : !canSubmit ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl min-h-[196px] flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">verified_user</span>
              <span className="font-title text-title-md">
                {studentAuthError && studentProfile?.status !== 'Suspended'
                  ? 'Unable to Load Student Profile'
                  : 'Verified Student Account Required'}
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentProfile?.status === 'Suspended'
                ? 'Your student account is currently suspended and cannot submit new campus events.'
                : studentAuthError ||
                  'Sign in with a verified student account (and complete profile onboarding) to submit a campus event for review.'}
            </p>
            {studentProfile?.status !== 'Suspended' && (
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {studentAuthError ? (
                  <button
                    type="button"
                    disabled={retryingAuth}
                    onClick={() => void handleRetryAuth()}
                    className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-60"
                  >
                    {retryingAuth ? 'Retrying...' : 'Retry'}
                  </button>
                ) : (
                  <Link
                    to="/student/login"
                    state={{ from: '/submit-event' }}
                    className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                  >
                    Sign In to Continue
                  </Link>
                )}
              </div>
            )}
          </div>
        ) : submitted ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-md">
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              Submitted to Admin Queue
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your submission is now visible inside the Admin Event Submissions queue for verification before appearing on the public feed.
            </p>
            <div className="flex flex-wrap gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setTitle('');
                  setDescription('');
                }}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                Submit Another Event
              </button>
              <Link
                to="/"
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Back to Discover
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 sm:p-5 md:p-gutter-lg flex flex-col gap-3 md:gap-gutter-md"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Event Title *</span>
                <input
                  required
                  type="text"
                  autoComplete="off"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cloud Native Study Jam"
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Club / School / Organizer *</span>
                <input
                  required
                  type="text"
                  autoComplete="organization"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  placeholder="e.g. GDG on Campus VIT-AP"
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Your Name *</span>
                <input
                  required
                  type="text"
                  autoComplete="name"
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="Organizer point of contact"
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Email Address *</span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={submitterEmail}
                  onChange={(e) => setSubmitterEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">On Duty (OD) Status</span>
                <select
                  value={odRequested === 'available' ? 'available' : 'none'}
                  onChange={(e) => setOdRequested(e.target.value as OdStatus)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                >
                  <option value="none">No OD</option>
                  <option value="available">OD Available</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Date *</span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[16px] md:text-mono-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Time *</span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={timeLabel}
                  onChange={(e) => setTimeLabel(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[16px] md:text-mono-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs md:col-span-2">
                <span className="font-label text-label-md">Venue *</span>
                <input
                  required
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="AB-1 Auditorium"
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Event Summary &amp; Registration Link *</span>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe eligibility, schedule highlights, and paste the official registration URL..."
                className="scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            {errorMsg && (
              <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
              <Link
                to="/"
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Event for Review'}
              </button>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
