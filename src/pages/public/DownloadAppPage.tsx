import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useTheme } from '../../context/ThemeContext';
import { cachedFetch } from '../../lib/firestoreCache';
import { publicMetricsApi } from '../../lib/superAdminApi';
import { PublicAppUpdateResponse } from '../../types';

type PreviewScreenKey = 'discover' | 'od' | 'alerts' | 'saved';

interface RevealBlockProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

function RevealBlock({ children, className = '', delayMs = 0 }: RevealBlockProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        typeof IntersectionObserver === 'undefined')
    ) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      } ${className}`}
    >
      {children}
    </div>
  );
}

function formatReleaseDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(dt);
}

function extractDownloadHost(url: string | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

const APP_FEATURES = [
  {
    key: 'discover' as const,
    icon: 'explore',
    title: 'Event Discovery',
    description:
      'Browse hackathons, technical workshops, cultural fests, and club openings in one unified feed.',
  },
  {
    key: 'od' as const,
    icon: 'verified',
    title: 'Clear OD Information',
    description:
      'Spot On Duty eligibility upfront with clear Available, No OD, and Not Confirmed indicators on every event.',
  },
  {
    key: 'alerts' as const,
    icon: 'notifications_active',
    title: 'Instant Notifications',
    description:
      'Receive real-time campus push alerts for newly published events, OD updates, and closing deadlines.',
  },
  {
    key: 'saved' as const,
    icon: 'bookmark_added',
    title: 'Saved Events Sync',
    description:
      'Bookmark events on web or mobile and access your personal shortlist seamlessly across devices.',
  },
  {
    key: 'saved' as const,
    icon: 'cloud_done',
    title: 'Offline Browsing',
    description:
      'View cached schedules, venues, and saved events even inside academic blocks with weak signal.',
  },
  {
    key: 'saved' as const,
    icon: 'system_update',
    title: 'Automatic Updates',
    description:
      'Built-in integrity checks surface new signed releases directly inside the app with one tap.',
  },
];

const PREVIEW_TABS: Array<{ key: PreviewScreenKey; label: string; icon: string }> = [
  { key: 'discover', label: 'Discover', icon: 'explore' },
  { key: 'od', label: 'OD Status', icon: 'verified' },
  { key: 'alerts', label: 'Alerts', icon: 'notifications' },
  { key: 'saved', label: 'Saved', icon: 'bookmark' },
];

export function DownloadAppPage() {
  const { theme } = useTheme();
  const { events, showToast } = useAppState();

  const [releaseState, setReleaseState] = useState<PublicAppUpdateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeScreen, setActiveScreen] = useState<PreviewScreenKey>('discover');
  const [checksumOpen, setChecksumOpen] = useState(false);

  const loadLatestRelease = async (forceRefresh = false) => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await cachedFetch<PublicAppUpdateResponse>(
        'public:app_update',
        5 * 60_000,
        () => publicMetricsApi.fetchPublicAppUpdate(forceRefresh),
        { forceRefresh, persistSession: true },
      );
      setReleaseState(data);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : 'Unable to check the latest Android release right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLatestRelease(false);
  }, []);

  const latestRelease =
    releaseState?.updateAvailable && releaseState.latestRelease
      ? releaseState.latestRelease
      : null;

  const hasValidDownload = Boolean(
    latestRelease &&
      typeof latestRelease.downloadUrl === 'string' &&
      latestRelease.downloadUrl.startsWith('https://'),
  );

  const publishedDateLabel = formatReleaseDate(latestRelease?.publishedAt);
  const downloadHost = extractDownloadHost(latestRelease?.downloadUrl);
  const appLogoSrc = theme === 'dark' ? '/assets/logo-dark.png' : '/assets/logo-light.png';

  const sampleEvents = useMemo(() => events.slice(0, 3), [events]);
  const primaryPreviewEvent = sampleEvents[0];

  const handleCopyChecksum = async () => {
    if (!latestRelease?.sha256Checksum) return;
    try {
      await navigator.clipboard.writeText(latestRelease.sha256Checksum);
      showToast('SHA-256 checksum copied to clipboard', 'success');
    } catch {
      showToast('Select and copy the checksum manually', 'default');
    }
  };

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-gutter-lg pt-10 pb-12 sm:pt-14 sm:pb-16 md:pt-20 md:pb-20 text-center flex flex-col items-center">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] p-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[0_12px_32px_-12px_rgba(24,24,27,0.18)] dark:shadow-[0_16px_40px_-14px_rgba(0,0,0,0.65)] mb-6">
            <img
              src={appLogoSrc}
              alt="VIT AP Campus Events Android App"
              className="w-full h-full rounded-[18px] object-cover"
            />
          </div>

          <span className="font-mono text-[11px] sm:text-mono-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary mb-3">
            YOUR CAMPUS. ONE APP.
          </span>

          <h1 className="font-display text-[32px] leading-[1.1] sm:text-[44px] md:text-[52px] tracking-[-0.03em] font-semibold text-light-on-surface dark:text-dark-on-surface max-w-2xl">
            Campus life, at your fingertips.
          </h1>

          <p className="mt-4 font-body text-body-md sm:text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xl leading-relaxed">
            Discover cultural events, tech fests, hackathons, workshops and campus opportunities — all in one place.
          </p>

          {/* Primary Download CTA */}
          <div className="mt-8 flex flex-col items-center gap-3 w-full max-w-md">
            {loading ? (
              <div className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg">
                <span className="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                <span>Checking latest release...</span>
              </div>
            ) : fetchError ? (
              <div className="flex flex-col items-center gap-2.5">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-light-error/30 dark:border-dark-error/30 bg-light-error-container/50 dark:bg-dark-error-container/30 font-body text-body-sm text-light-error dark:text-dark-error">
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    cloud_off
                  </span>
                  <span>{fetchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadLatestRelease(true)}
                  className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>Retry</span>
                </button>
              </div>
            ) : hasValidDownload && latestRelease ? (
              <>
                <a
                  href={latestRelease.downloadUrl}
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-burgundy-soft dark:hover:opacity-95 transition-all duration-state-change shadow-sm active:scale-[0.99]"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    android
                  </span>
                  <span>Download for Android</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    download
                  </span>
                </a>

                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="text-light-on-surface dark:text-dark-on-surface font-medium">
                    v{latestRelease.versionName}
                  </span>
                  {latestRelease.fileSize && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{latestRelease.fileSize}</span>
                    </>
                  )}
                  {publishedDateLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{publishedDateLabel}</span>
                    </>
                  )}
                  {latestRelease.mandatory && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-warning font-medium">Recommended Update</span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <span
                  aria-disabled="true"
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    android
                  </span>
                  <span>Android App · Coming Soon</span>
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                  The first signed Android APK release is currently being finalized.{' '}
                  <Link
                    to="/"
                    className="text-light-primary dark:text-dark-primary underline underline-offset-2 hover:opacity-80"
                  >
                    Browse events on the web
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hasValidDownload && latestRelease?.releaseNotes && (
              <a
                href="#release-notes"
                className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
              >
                Release Notes
              </a>
            )}
            <a
              href="#showcase"
              className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              App Preview
            </a>
            <a
              href="#security"
              className="hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              SHA-256 &amp; Install Guide
            </a>
          </div>
        </div>
      </section>

      {/* App Showcase Section */}
      <section
        id="showcase"
        className="max-w-6xl mx-auto px-4 sm:px-6 md:px-gutter-lg py-12 sm:py-16 md:py-20"
      >
        <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Android Phone Frame Showcase */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[300px] rounded-[40px] p-2.5 bg-zinc-900 dark:bg-zinc-800 border border-zinc-700/80 shadow-[0_24px_64px_-24px_rgba(24,24,27,0.38)] dark:shadow-[0_28px_64px_-20px_rgba(0,0,0,0.8)]">
              <div className="rounded-[32px] overflow-hidden bg-light-background dark:bg-dark-background border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col h-[540px]">
                {/* Android Status Bar + Punch-Hole */}
                <div className="px-5 pt-2.5 pb-1.5 flex items-center justify-between text-[11px] font-mono text-light-on-surface dark:text-dark-on-surface shrink-0">
                  <span>9:41</span>
                  <span
                    className="w-3 h-3 rounded-full bg-zinc-900 dark:bg-black border border-zinc-700"
                    aria-hidden="true"
                  />
                  <span className="flex items-center gap-1 text-[10px]">
                    <span>5G</span>
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      battery_full
                    </span>
                  </span>
                </div>

                {/* App Header Bar */}
                <div className="px-3.5 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={appLogoSrc}
                      alt=""
                      className="w-5 h-5 rounded object-cover shrink-0"
                    />
                    <span className="font-title text-[12px] text-light-on-surface dark:text-dark-on-surface truncate">
                      VIT AP Campus Events
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                    notifications_none
                  </span>
                </div>

                {/* Dynamic Screen Body */}
                <div className="flex-1 overflow-hidden p-3 flex flex-col gap-2.5">
                  {activeScreen === 'discover' && (
                    <>
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        {['All', 'Hackathons', 'Workshops', 'Cultural'].map((chip, idx) => (
                          <span
                            key={chip}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-label whitespace-nowrap ${
                              idx === 0
                                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                                : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {chip}
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-col gap-2">
                        {(sampleEvents.length > 0
                          ? sampleEvents
                          : [
                              {
                                id: 'preview-1',
                                title: 'VITopia Technical Hackathon',
                                dateLabel: 'Mar 18 · AB-1 Auditorium',
                                category: 'Hackathons',
                                odStatus: 'available',
                                posterUrl: '',
                              },
                              {
                                id: 'preview-2',
                                title: 'Android Compose Architecture Lab',
                                dateLabel: 'Mar 21 · CB-204',
                                category: 'Workshops',
                                odStatus: 'not-confirmed',
                                posterUrl: '',
                              },
                              {
                                id: 'preview-3',
                                title: 'Campus Cultural Auditions',
                                dateLabel: 'Mar 24 · Amphitheatre',
                                category: 'Cultural',
                                odStatus: 'none',
                                posterUrl: '',
                              },
                            ]
                        ).map((ev) => (
                          <div
                            key={ev.id}
                            className="p-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center gap-2.5"
                          >
                            <div className="w-11 h-14 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 overflow-hidden shrink-0 flex items-center justify-center">
                              {'posterUrl' in ev && ev.posterUrl ? (
                                <img
                                  src={ev.posterUrl}
                                  alt={ev.title}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                                  event
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1 mb-0.5">
                                <span className="font-mono text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                  {ev.category || 'Campus Event'}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-label shrink-0 ${
                                    ev.odStatus === 'available'
                                      ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                                      : ev.odStatus === 'none'
                                      ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                      : 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
                                  }`}
                                >
                                  {ev.odStatus === 'available'
                                    ? 'OD Available'
                                    : ev.odStatus === 'none'
                                    ? 'No OD'
                                    : 'OD Not Confirmed'}
                                </span>
                              </div>
                              <p className="font-title text-[12px] leading-tight text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                                {ev.title}
                              </p>
                              <p className="font-body text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate mt-0.5">
                                {ev.dateLabel || ('venue' in ev && ev.venue ? ev.venue : 'VIT-AP Campus')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {activeScreen === 'od' && (
                    <div className="flex flex-col gap-2.5 h-full">
                      <div className="p-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {primaryPreviewEvent?.category || 'Technical Event'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[10px]">
                            OD Available
                          </span>
                        </div>
                        <h3 className="font-title text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                          {primaryPreviewEvent?.title || 'VIT-AP National Hackathon'}
                        </h3>
                        <div className="grid grid-cols-2 gap-2 pt-1 text-[10px]">
                          <div className="p-2 rounded bg-light-surface-container dark:bg-dark-surface-container">
                            <span className="block font-mono text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Venue
                            </span>
                            <span className="font-label text-light-on-surface dark:text-dark-on-surface truncate block">
                              {primaryPreviewEvent?.venue || 'AB-1 Auditorium'}
                            </span>
                          </div>
                          <div className="p-2 rounded bg-light-surface-container dark:bg-dark-surface-container">
                            <span className="block font-mono text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              OD Policy
                            </span>
                            <span className="font-label text-success block">OD Confirmed</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-1.5">
                        <span className="font-label text-[11px] text-light-on-surface dark:text-dark-on-surface">
                          Standardized 3-State OD Clarity
                        </span>
                        {[
                          { label: 'OD Available', tone: 'text-success', desc: 'On Duty eligible for registered participants.' },
                          { label: 'No OD', tone: 'text-light-on-surface-variant dark:text-dark-on-surface-variant', desc: 'Event does not include academic OD.' },
                          { label: 'OD Not Confirmed', tone: 'text-warning', desc: 'Awaiting organizer confirmation.' },
                        ].map((item) => (
                          <div key={item.label} className="py-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 first:border-t-0">
                            <span className={`font-label text-[10px] ${item.tone}`}>{item.label}</span>
                            <p className="font-body text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {item.desc}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="mt-auto">
                        <div className="w-full h-9 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-label text-[11px] gap-1.5">
                          <span>Register on Official Portal</span>
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            open_in_new
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeScreen === 'alerts' && (
                    <div className="flex flex-col gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Live Push Channels
                      </span>
                      {[
                        {
                          tag: 'New Event',
                          title: primaryPreviewEvent?.title || 'Campus Workshop Published',
                          body: 'Tap to inspect schedule, registration link, and OD eligibility.',
                          time: 'Just now',
                        },
                        {
                          tag: 'Closing Soon',
                          title: 'Registrations close within 24 hrs',
                          body: 'Don’t miss the official deadline — register from the event screen.',
                          time: '12m ago',
                        },
                        {
                          tag: 'OD Update',
                          title: 'On Duty status confirmed',
                          body: 'Organizers updated OD status to OD Available.',
                          time: '1h ago',
                        },
                        {
                          tag: 'Clubs',
                          title: 'Club Recruitment Open',
                          body: 'Student technical & cultural chapters are accepting applications.',
                          time: 'Today',
                        },
                      ].map((notif) => (
                        <div
                          key={notif.tag}
                          className="p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-0.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[9px] text-light-primary dark:text-dark-primary">
                              {notif.tag}
                            </span>
                            <span className="font-mono text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {notif.time}
                            </span>
                          </div>
                          <p className="font-label text-[11px] text-light-on-surface dark:text-dark-on-surface">
                            {notif.title}
                          </p>
                          <p className="font-body text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                            {notif.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeScreen === 'saved' && (
                    <div className="flex flex-col gap-2.5 h-full">
                      <div className="p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[16px] text-success" aria-hidden="true">
                            offline_pin
                          </span>
                          <div>
                            <p className="font-label text-[11px] text-light-on-surface dark:text-dark-on-surface">
                              Offline Cache Active
                            </p>
                            <p className="font-body text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Events &amp; bookmarks readable offline
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container/60 dark:bg-dark-primary-container/40 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-label text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">
                            In-App Update Verifier
                          </p>
                          <p className="font-mono text-[9px] text-light-primary dark:text-dark-primary truncate">
                            {latestRelease
                              ? `Synced to v${latestRelease.versionName} · SHA-256 verified`
                              : 'Checks signed releases automatically'}
                          </p>
                        </div>
                        <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                          system_update
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-1.5">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Synced Shortlist
                        </span>
                        {(sampleEvents.length > 0 ? sampleEvents.slice(0, 2) : [{ id: 's1', title: 'Saved Campus Workshop', dateLabel: 'Synced across devices' }]).map((ev) => (
                          <div key={ev.id} className="flex items-center justify-between gap-2 py-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 first:border-t-0">
                            <span className="font-label text-[11px] text-light-on-surface dark:text-dark-on-surface truncate">
                              {ev.title}
                            </span>
                            <span className="material-symbols-outlined material-symbols-filled text-[14px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                              bookmark
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Android App Bottom Navigation */}
                <div className="h-12 px-2 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface grid grid-cols-4 shrink-0">
                  {PREVIEW_TABS.map((tab) => {
                    const active = activeScreen === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveScreen(tab.key)}
                        className={`flex flex-col items-center justify-center gap-0.5 text-[9px] font-label transition-colors duration-state-change ${
                          active
                            ? 'text-light-primary dark:text-dark-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[16px] ${
                            active ? 'material-symbols-filled' : ''
                          }`}
                          aria-hidden="true"
                        >
                          {tab.icon}
                        </span>
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Interactive Preview Switcher Pills */}
            <div
              role="tablist"
              aria-label="Preview application screens"
              className="mt-5 inline-flex items-center gap-1 p-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface"
            >
              {PREVIEW_TABS.map((tab) => {
                const active = activeScreen === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveScreen(tab.key)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Editorial Features Grid */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                Built for Android
              </span>
              <h2 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Fast, quiet, and built around your semester.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xl">
                Designed natively for VIT-AP students to check upcoming events, confirm OD eligibility, and get instant reminders without digging through chat threads.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {APP_FEATURES.map((feat) => (
                <button
                  key={feat.title}
                  type="button"
                  onClick={() => setActiveScreen(feat.key)}
                  className="text-left p-4 sm:p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change flex flex-col gap-2 group"
                >
                  <div className="w-8 h-8 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {feat.icon}
                    </span>
                  </div>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors duration-state-change">
                    {feat.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {feat.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </RevealBlock>
      </section>

      {/* Latest Release Notes (shown whenever a release is published) */}
      {hasValidDownload && latestRelease && (
        <section
          id="release-notes"
          className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-dim/50 dark:bg-dark-surface/40"
        >
          <RevealBlock className="max-w-4xl mx-auto px-4 sm:px-6 md:px-gutter-lg py-10 sm:py-12">
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-5 sm:p-7 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div>
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                    Latest Release Notes
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-0.5">
                    {latestRelease.title || `Version ${latestRelease.versionName}`}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface">
                    v{latestRelease.versionName} (Build {latestRelease.versionCode})
                  </span>
                  {latestRelease.fileSize && (
                    <span className="px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container">
                      {latestRelease.fileSize}
                    </span>
                  )}
                </div>
              </div>

              <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line leading-relaxed">
                {latestRelease.releaseNotes || 'Bug fixes, performance enhancements, and stability improvements.'}
              </div>
            </div>
          </RevealBlock>
        </section>
      )}

      {/* Secure Download, Integrity Verification & Installation */}
      <section
        id="security"
        className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background"
      >
        <RevealBlock className="max-w-6xl mx-auto px-4 sm:px-6 md:px-gutter-lg py-12 sm:py-16 flex flex-col gap-8">
          <div className="flex flex-col gap-2 max-w-2xl">
            <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
              Security &amp; Verification
            </span>
            <h2 className="font-headline text-headline-lg-mobile sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Verified distribution, straight from our release pipeline.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Card: Signing, Hosting, SHA-256 */}
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-5 sm:p-6 flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-md bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    verified_user
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Digitally Signed APK
                  </h3>
                  <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    Every release is cryptographically signed before publication. Android automatically validates the developer certificate on initial install and every update.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <div className="w-9 h-9 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    lock
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Secure GitHub Releases Delivery
                  </h3>
                  <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    Downloads are served directly over HTTPS{downloadHost ? ` (${downloadHost})` : ' via GitHub Releases'} with zero third-party installers, mirrors, or ad-supported wrappers.
                  </p>
                </div>
              </div>

              {/* Expandable SHA-256 Checksum */}
              <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  aria-expanded={checksumOpen}
                  onClick={() => setChecksumOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change"
                >
                  <span className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      fingerprint
                    </span>
                    <span>SHA-256 Checksum Verification</span>
                  </span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {checksumOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {checksumOpen && (
                  <div className="mt-3 p-3.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                    {latestRelease?.sha256Checksum ? (
                      <>
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Expected SHA-256 digest for v{latestRelease.versionName}:
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <code className="font-mono text-[11px] sm:text-mono-sm text-light-on-surface dark:text-dark-on-surface break-all">
                            {latestRelease.sha256Checksum}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyChecksum()}
                            aria-label="Copy SHA-256 checksum"
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              content_copy
                            </span>
                            <span>Copy</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        The SHA-256 digest is extracted directly from each APK binary and appears automatically once a release is published.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Card: Installation Steps & Legal Independence */}
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-4">
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Install on Android in three steps
                </h3>
                <ol className="flex flex-col gap-3.5">
                  {[
                    {
                      step: '01',
                      title: 'Download the APK',
                      detail: 'Tap "Download for Android" above to fetch the verified release directly onto your phone.',
                    },
                    {
                      step: '02',
                      title: 'Allow browser install permission',
                      detail: 'If Android prompts for permission to install unknown apps from your browser, enable it once in Settings.',
                    },
                    {
                      step: '03',
                      title: 'Open & install',
                      detail: 'Tap Install on the APK prompt. Future updates verify automatically inside the app.',
                    },
                  ].map((item) => (
                    <li key={item.step} className="flex items-start gap-3">
                      <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary pt-0.5 shrink-0">
                        {item.step}
                      </span>
                      <div>
                        <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          {item.title}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  VIT AP Campus Events is an <span className="text-light-on-surface dark:text-dark-on-surface font-medium">independent student-developed platform</span> for campus event discovery and is not an official portal of VIT-AP University.
                </p>
                <div className="flex flex-wrap items-center gap-4 font-label text-label-sm">
                  <Link
                    to="/privacy-policy"
                    className="text-light-primary dark:text-dark-primary hover:underline underline-offset-2"
                  >
                    Privacy Policy
                  </Link>
                  <Link
                    to="/terms-and-conditions"
                    className="text-light-primary dark:text-dark-primary hover:underline underline-offset-2"
                  >
                    Terms &amp; Conditions
                  </Link>
                  <Link
                    to="/report-issue"
                    className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    Report an Issue
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </RevealBlock>
      </section>
    </PublicLayout>
  );
}
