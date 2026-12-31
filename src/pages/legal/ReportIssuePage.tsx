import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ImageUploadDropzone } from '../../components/common/ImageUploadDropzone';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';
import { auth } from '../../lib/firebase';
import { mediaApi } from '../../lib/superAdminApi';

const AUTH_TIMEOUT_MS = 10_000;

export function ReportIssuePage() {
  const { events, reportIssue, showToast } = useAppState();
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
  const [params] = useSearchParams();
  const returnPath = `/report-issue${params.get('event') ? `?event=${encodeURIComponent(params.get('event')!)}` : ''}`;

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

  const canReport =
    isAdmin ||
    (isStudent &&
      emailVerified &&
      Boolean(studentProfile) &&
      studentProfile?.status !== 'Suspended');

  const publishedEvents = events.filter((e) => e.publishState === 'Published');
  const [eventTitle, setEventTitle] = useState(
    params.get('event') ?? publishedEvents[0]?.title ?? 'General Platform',
  );
  const [issueType, setIssueType] = useState('Broken Registration Link');
  const [reportedBy, setReportedBy] = useState('');
  const [description, setDescription] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [screenshotPublicId, setScreenshotPublicId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!reportedBy) {
      if (studentProfile?.regNo) setReportedBy(studentProfile.regNo);
      else if (adminProfile?.name) setReportedBy(adminProfile.name);
    }
  }, [studentProfile, adminProfile, reportedBy]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (description.trim().length < 5) {
      setErrorMsg('Please describe the issue in at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await reportIssue({
        eventTitle,
        issueType,
        reportedBy: reportedBy.trim() || studentProfile?.name || 'VIT-AP Student',
        description: description.trim(),
        screenshotUrl: screenshotUrl || undefined,
        screenshotPublicId: screenshotPublicId || undefined,
      });
      setSubmitted(true);
      setScreenshotUrl('');
      setScreenshotPublicId('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to submit issue report. Please check your session.',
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
            Moderation &amp; Quality
          </span>
          <h1 className="font-headline text-[20px] leading-7 md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Report an Issue
          </h1>
          <p className="font-body text-[13px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Flag broken registration forms, outdated venues, or incorrect OD statuses.
          </p>
        </div>

        {authLoading && authTimedOut ? (
          <div
            role="alert"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md"
          >
            <div className="flex items-center gap-2 text-light-error dark:text-dark-error">
              <span className="material-symbols-outlined text-[20px]">wifi_off</span>
              <span className="font-title text-title-md">Unable to Verify Your Session</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentAuthError ||
                'Verifying your account took longer than expected. Please check your connection and try again.'}
            </p>
            <div className="flex flex-wrap gap-gutter-sm">
              <button
                type="button"
                disabled={retryingAuth}
                onClick={() => void handleRetryAuth()}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-60"
              >
                {retryingAuth ? 'Retrying...' : 'Retry'}
              </button>
              <Link
                to="/contact-us"
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Contact Us
              </Link>
            </div>
          </div>
        ) : authLoading ? (
          <div
            aria-busy="true"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl min-h-[180px] flex flex-col justify-center gap-3"
          >
            <div className="h-5 w-56 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-full max-w-md rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
            <div className="h-10 w-40 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none mt-1" />
          </div>
        ) : !isAdmin && user && isStudent && !emailVerified ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">mark_email_unread</span>
              <span className="font-title text-title-md">Email Verification Required</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Please verify your email address before submitting an issue report.
            </p>
            <div className="flex flex-wrap gap-gutter-sm">
              <Link
                to="/student/verify-email"
                state={{ from: returnPath }}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                Verify Email
              </Link>
              <Link
                to="/contact-us"
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Contact Us
              </Link>
            </div>
          </div>
        ) : !isAdmin && user && isStudent && emailVerified && (needsOnboarding || (!studentProfile && !studentAuthError)) ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">badge</span>
              <span className="font-title text-title-md">Complete Your Student Profile</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Finish your one-time student profile onboarding to submit issue reports.
            </p>
            <Link
              to="/student/onboarding"
              state={{ from: returnPath }}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Complete Profile Setup
            </Link>
          </div>
        ) : !isAdmin && !user && studentAuthError && auth.currentUser ? (
          <div
            role="alert"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md"
          >
            <div className="flex items-center gap-2 text-light-error dark:text-dark-error">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <span className="font-title text-title-md">Unable to Load Student Profile</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentAuthError}
            </p>
            <button
              type="button"
              disabled={retryingAuth}
              onClick={() => void handleRetryAuth()}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-60"
            >
              {retryingAuth ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        ) : !canReport ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-4 md:p-gutter-xl flex flex-col items-start gap-3 md:gap-gutter-md">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[20px]">verified_user</span>
              <span className="font-title text-title-md">Verified Student Sign-In Required</span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentProfile?.status === 'Suspended'
                ? 'Your student account is suspended and cannot submit issue reports.'
                : 'Sign in with a verified student account to flag broken registration links or OD discrepancies. For general inquiries, use Contact Us.'}
            </p>
            {params.get('event') && (
              <p className="px-3 py-1.5 rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-body text-[13px] text-light-on-surface dark:text-dark-on-surface">
                Selected event: <strong className="font-semibold">{params.get('event')}</strong>
              </p>
            )}
            <div className="flex flex-wrap gap-gutter-sm">
              {studentProfile?.status !== 'Suspended' && (
                <Link
                  to="/student/login"
                  state={{ from: returnPath }}
                  className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  Student Sign In
                </Link>
              )}
              <Link
                to="/contact-us"
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Contact Us
              </Link>
            </div>
          </div>
        ) : submitted ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl flex flex-col items-start gap-gutter-md">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-md">
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              Issue Logged
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Thank you—moderators can now review this report inside Admin Reported Issues.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setDescription('');
              }}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Report Another Issue
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 sm:p-5 md:p-gutter-lg flex flex-col gap-3 md:gap-gutter-md"
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Affected Event</span>
              <select
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
              >
                {publishedEvents.map((ev) => (
                  <option key={ev.id} value={ev.title}>
                    {ev.title}
                  </option>
                ))}
                <option value="General Platform">General Platform / UI Bug</option>
              </select>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Issue Type</span>
                <select
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
                >
                  <option>Broken Registration Link</option>
                  <option>Incorrect Venue / Room</option>
                  <option>OD Status Clarification</option>
                  <option>Outdated Schedule / Deadline</option>
                  <option>Accessibility / Display Bug</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Registration No. (Optional)</span>
                <input
                  type="text"
                  autoCapitalize="characters"
                  value={reportedBy}
                  onChange={(e) => setReportedBy(e.target.value)}
                  placeholder="e.g. 24BCE7142"
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[16px] md:text-mono-md"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Details *</span>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what looks wrong or what failed..."
                className="scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
              />
            </label>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">
                Private Screenshot Attachment (Optional · Admin-only visibility)
              </span>
              <ImageUploadDropzone
                purpose="issue_screenshot"
                isPrivateAsset
                imageUrl={screenshotUrl}
                publicId={screenshotPublicId}
                altText="Private issue screenshot attachment"
                title="Drag & drop screenshot or browse"
                emptySubtitle="Stored privately · accessible only to verified Admin moderators"
                disabled={submitting}
                onUploaded={(asset) => {
                  setScreenshotUrl(asset.url);
                  setScreenshotPublicId(asset.publicId);
                }}
                onRemoveRequested={async (targetId) => {
                  if (targetId === screenshotPublicId) {
                    setScreenshotUrl('');
                    setScreenshotPublicId('');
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

            {errorMsg && (
              <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Issue Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
