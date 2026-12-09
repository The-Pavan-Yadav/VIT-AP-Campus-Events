import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageUploadDropzone } from '../../components/common/ImageUploadDropzone';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { getNowIst } from '../../lib/eventLifecycle';
import { auth } from '../../lib/firebase';
import { FALLBACK_PUBLIC_FILTER_CATEGORIES } from '../../lib/firestoreData';
import { mediaApi } from '../../lib/superAdminApi';
import { EventCategory, OdStatus } from '../../types';

export function SubmitEventPage() {
  const { submitPublicEvent, platformSettings, categories, showToast } = useAppState();
  const { isStudent, emailVerified, studentProfile } = useStudentAuth();
  const { isAdmin, adminProfile } = useAdminAuth();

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
  const [odRequested, setOdRequested] = useState<OdStatus>('not-confirmed');
  const [posterUrl, setPosterUrl] = useState('');
  const [posterPublicId, setPosterPublicId] = useState('');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!submittedBy) {
      if (studentProfile?.name) setSubmittedBy(studentProfile.name);
      else if (adminProfile?.name) setSubmittedBy(adminProfile.name);
    }
    if (!submitterEmail) {
      if (studentProfile?.email) setSubmitterEmail(studentProfile.email);
      else if (adminProfile?.email) setSubmitterEmail(adminProfile.email);
    }
  }, [studentProfile, adminProfile, submittedBy, submitterEmail]);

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
        posterUrl: posterUrl || undefined,
        posterPublicId: posterPublicId || undefined,
        description: description.trim(),
      });
      setSubmitted(true);
      setPosterUrl('');
      setPosterPublicId('');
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
        ) : !canSubmit ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">verified_user</span>
              <span className="font-title text-title-md">Verified VIT-AP Account Required</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentProfile?.status === 'Suspended'
                ? 'Your student account is currently suspended and cannot submit new campus events.'
                : 'Sign in with a verified @vitapstudent.ac.in account (and complete profile onboarding) to submit a campus event for review.'}
            </p>
            {studentProfile?.status !== 'Suspended' && (
              <Link
                to="/student/login"
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                Sign In as VIT-AP Student
              </Link>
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
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cloud Native Study Jam"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Club / School / Organizer *</span>
                <input
                  required
                  type="text"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  placeholder="e.g. GDG on Campus VIT-AP"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Your Name *</span>
                <input
                  required
                  type="text"
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="Organizer point of contact"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">VIT-AP Email *</span>
                <input
                  required
                  type="email"
                  value={submitterEmail}
                  onChange={(e) => setSubmitterEmail(e.target.value)}
                  placeholder="name@vitapstudent.ac.in"
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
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
                  value={odRequested}
                  onChange={(e) => setOdRequested(e.target.value as OdStatus)}
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
                >
                  <option value="available">OD Available (Circular Issued)</option>
                  <option value="not-confirmed">OD Not Confirmed Yet</option>
                  <option value="none">No OD (After Hours / Weekend)</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Date *</span>
                <input
                  required
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Time &amp; Venue *</span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="text"
                    value={timeLabel}
                    onChange={(e) => setTimeLabel(e.target.value)}
                    className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md"
                  />
                  <input
                    required
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="AB-1 Auditorium"
                    className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                  />
                </div>
              </label>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Event Poster (Optional)</span>
              <ImageUploadDropzone
                purpose="submission_poster"
                imageUrl={posterUrl}
                publicId={posterPublicId}
                altText={title || 'Submission poster preview'}
                title="Drag & drop event poster or browse"
                emptySubtitle="2:3 portrait, landscape, or square JPG, JPEG, PNG, or WebP"
                disabled={submitting}
                onUploaded={(asset) => {
                  setPosterUrl(asset.url);
                  setPosterPublicId(asset.publicId);
                }}
                onRemoveRequested={async (targetId) => {
                  if (targetId === posterPublicId) {
                    setPosterUrl('');
                    setPosterPublicId('');
                  }
                  if (targetId && auth.currentUser) {
                    try {
                      const token = await auth.currentUser.getIdToken();
                      await mediaApi.deleteIfUnreferenced(token, { publicId: targetId });
                    } catch {
                      // ignore
                    }
                  }
                }}
                onToast={showToast}
              />
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Event Summary &amp; Registration Link *</span>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe eligibility, schedule highlights, and paste the official registration URL..."
                className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            {errorMsg && (
              <p className="font-body text-body-sm text-error" role="alert">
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
