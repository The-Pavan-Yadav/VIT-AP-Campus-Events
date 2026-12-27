import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND_LOGO_HERO_SRC, BRAND_LOGO_SRC } from '../../components/common/BrandLogo';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { getThumbnailCloudinaryUrl } from '../../lib/cloudinaryUrl';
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
  const [visible, setVisible] = useState(true);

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
    setVisible(true);
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-opacity duration-300 ease-out motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-100'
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
    mobileDesc: 'Fests, hackathons & clubs in one clean feed.',
    description:
      'Browse hackathons, technical workshops, cultural fests, and club openings in one unified feed.',
  },
  {
    key: 'od' as const,
    icon: 'verified',
    title: 'OD Information',
    mobileDesc: 'Clear Available, No OD & Not Confirmed tags.',
    description:
      'Spot On Duty eligibility upfront with clear Available, No OD, and Not Confirmed indicators on every event.',
  },
  {
    key: 'alerts' as const,
    icon: 'notifications_active',
    title: 'Instant Alerts',
    mobileDesc: 'Live pushes for launches, OD & deadlines.',
    description:
      'Receive real-time campus push alerts for newly published events, OD updates, and closing deadlines.',
  },
  {
    key: 'saved' as const,
    icon: 'bookmark_added',
    title: 'Saved Events',
    mobileDesc: 'Shortlist synced seamlessly across devices.',
    description:
      'Bookmark events on web or mobile and access your personal shortlist seamlessly across devices.',
  },
  {
    key: 'saved' as const,
    icon: 'cloud_done',
    title: 'Offline Browsing',
    mobileDesc: 'Cached schedules & venues without signal.',
    description:
      'View cached schedules, venues, and saved events even inside academic blocks with weak signal.',
  },
  {
    key: 'saved' as const,
    icon: 'system_update',
    title: 'Auto Updates',
    mobileDesc: 'Signed in-app release integrity checks.',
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

interface PhoneScreenContentProps {
  screen: PreviewScreenKey;
  appLogoSrc: string;
  sampleEvents: Array<{
    id: string;
    title: string;
    dateLabel?: string;
    venue?: string;
    category?: string;
    odStatus?: string;
    posterUrl?: string;
  }>;
  latestVersionName?: string;
  compact?: boolean;
  onSelectTab?: (tab: PreviewScreenKey) => void;
}

function AndroidDeviceMockup({
  screen,
  appLogoSrc,
  sampleEvents,
  latestVersionName,
  compact = false,
  onSelectTab,
}: PhoneScreenContentProps) {
  const primaryEvent = sampleEvents[0];
  const previewList =
    sampleEvents.length > 0
      ? sampleEvents.slice(0, compact ? 2 : 3)
      : [
          {
            id: 'preview-1',
            title: 'VITopia Technical Hackathon',
            dateLabel: 'AB-1 Auditorium',
            category: 'Hackathons',
            odStatus: 'available',
            posterUrl: '',
          },
          {
            id: 'preview-2',
            title: 'Android Compose Lab',
            dateLabel: 'CB-204 Lab',
            category: 'Workshops',
            odStatus: 'not-confirmed',
            posterUrl: '',
          },
          ...(compact
            ? []
            : [
                {
                  id: 'preview-3',
                  title: 'Campus Cultural Auditions',
                  dateLabel: 'Amphitheatre',
                  category: 'Cultural',
                  odStatus: 'none',
                  posterUrl: '',
                },
              ]),
        ];

  return (
    <div
      className={
        compact
          ? 'w-full rounded-[28px] p-2 bg-zinc-900 dark:bg-zinc-800 border border-zinc-700/80 shadow-[0_14px_34px_-14px_rgba(24,24,27,0.3)] dark:shadow-[0_18px_36px_-14px_rgba(0,0,0,0.75)]'
          : 'w-full max-w-[300px] rounded-[40px] p-2.5 bg-zinc-900 dark:bg-zinc-800 border border-zinc-700/80 shadow-[0_24px_64px_-24px_rgba(24,24,27,0.38)] dark:shadow-[0_28px_64px_-20px_rgba(0,0,0,0.8)]'
      }
    >
      <div
        className={`overflow-hidden bg-light-background dark:bg-dark-background border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col ${
          compact ? 'rounded-[22px] h-[346px]' : 'rounded-[32px] h-[540px]'
        }`}
      >
        {/* Android Status Bar + Punch-Hole */}
        <div
          className={`flex items-center justify-between font-mono text-light-on-surface dark:text-dark-on-surface shrink-0 ${
            compact ? 'px-4 pt-2 pb-1 text-[10px]' : 'px-5 pt-2.5 pb-1.5 text-[11px]'
          }`}
        >
          <span>9:41</span>
          <span
            className={`rounded-full bg-zinc-900 dark:bg-black border border-zinc-700 ${
              compact ? 'w-2.5 h-2.5' : 'w-3 h-3'
            }`}
            aria-hidden="true"
          />
          <span className="flex items-center gap-1 text-[10px]">
            <span>5G</span>
            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
              battery_full
            </span>
          </span>
        </div>

        {/* App Top Header */}
        <div
          className={`border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center justify-between shrink-0 ${
            compact ? 'px-3 py-1.5' : 'px-3.5 py-2'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <img
              src={appLogoSrc}
              alt=""
              width={16}
              height={16}
              className="w-4 h-4 rounded object-contain bg-[#F8F7F4] border border-black/10 dark:border-white/15 shrink-0"
            />
            <span
              className={`font-title text-light-on-surface dark:text-dark-on-surface truncate ${
                compact ? 'text-[11px]' : 'text-[12px]'
              }`}
            >
              VIT AP Campus Events
            </span>
          </div>
          <span
            className="material-symbols-outlined text-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
            aria-hidden="true"
          >
            notifications_none
          </span>
        </div>

        {/* Screen Content */}
        <div className={`flex-1 overflow-hidden flex flex-col ${compact ? 'p-2.5 gap-2' : 'p-3 gap-2.5'}`}>
          {screen === 'discover' && (
            <>
              <div className="flex items-center gap-1 overflow-hidden">
                {['All', 'Hackathons', 'Workshops', 'Cultural'].map((chip, idx) => (
                  <span
                    key={chip}
                    className={`px-2 py-0.5 rounded-full text-[9px] font-label whitespace-nowrap ${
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
                {previewList.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center gap-2"
                  >
                    <div
                      className={`rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 overflow-hidden shrink-0 flex items-center justify-center ${
                        compact ? 'w-9 h-12' : 'w-11 h-14'
                      }`}
                    >
                      {ev.posterUrl ? (
                        <img
                          src={getThumbnailCloudinaryUrl(ev.posterUrl, 120)}
                          alt=""
                          width={44}
                          height={56}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span
                          className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                          aria-hidden="true"
                        >
                          event
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-mono text-[8.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {ev.category || 'Campus'}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[8.5px] font-label shrink-0 ${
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
                      <p className="font-title text-[11px] leading-tight text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                        {ev.title}
                      </p>
                      <p className="font-body text-[9.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate mt-0.5">
                        {ev.dateLabel || ev.venue || 'VIT-AP Campus'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {screen === 'od' && (
            <div className="flex flex-col gap-2 h-full">
              <div className="p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {primaryEvent?.category || 'Technical Event'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[9px] shrink-0">
                    OD Available
                  </span>
                </div>
                <p className="font-title text-[12px] leading-snug text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                  {primaryEvent?.title || 'VIT-AP National Hackathon'}
                </p>
                <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[9.5px]">
                  <div className="p-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container">
                    <span className="block font-mono text-[8.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Venue
                    </span>
                    <span className="font-label text-light-on-surface dark:text-dark-on-surface truncate block">
                      {primaryEvent?.venue || 'AB-1 Auditorium'}
                    </span>
                  </div>
                  <div className="p-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container">
                    <span className="block font-mono text-[8.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      OD Policy
                    </span>
                    <span className="font-label font-medium text-light-on-success-container dark:text-dark-on-success-container block">Confirmed</span>
                  </div>
                </div>
              </div>

              {!compact && (
                <div className="p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-1">
                  <span className="font-label text-[10.5px] text-light-on-surface dark:text-dark-on-surface">
                    3-State OD Clarity
                  </span>
                  {[
                    { label: 'OD Available', tone: 'text-success', desc: 'On Duty eligible for registered participants.' },
                    { label: 'No OD', tone: 'text-light-on-surface-variant dark:text-dark-on-surface-variant', desc: 'Event does not include academic OD.' },
                    { label: 'OD Not Confirmed', tone: 'text-warning', desc: 'Awaiting organizer confirmation.' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="py-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 first:border-t-0"
                    >
                      <span className={`font-label text-[9.5px] ${item.tone}`}>{item.label}</span>
                      <p className="font-body text-[9.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-auto">
                <div className="w-full h-8 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-label text-[10.5px] gap-1">
                  <span>Register on Official Portal</span>
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    open_in_new
                  </span>
                </div>
              </div>
            </div>
          )}

          {screen === 'alerts' && (
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[9px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live Push Channels
              </span>
              {[
                {
                  tag: 'New Event',
                  title: primaryEvent?.title || 'Campus Workshop Published',
                  body: 'Tap to inspect schedule, link, and OD eligibility.',
                  time: 'Now',
                },
                {
                  tag: 'Closing Soon',
                  title: 'Registrations close in 24 hrs',
                  body: 'Register before the official deadline passes.',
                  time: '12m',
                },
                ...(compact
                  ? []
                  : [
                      {
                        tag: 'OD Update',
                        title: 'On Duty status confirmed',
                        body: 'Organizers updated OD status to OD Available.',
                        time: '1h',
                      },
                      {
                        tag: 'Clubs',
                        title: 'Club Recruitment Open',
                        body: 'Student technical & cultural chapters are hiring.',
                        time: 'Today',
                      },
                    ]),
              ].map((notif) => (
                <div
                  key={notif.tag}
                  className="p-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[8.5px] text-light-primary dark:text-dark-primary">
                      {notif.tag}
                    </span>
                    <span className="font-mono text-[8.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {notif.time}
                    </span>
                  </div>
                  <p className="font-label text-[10.5px] text-light-on-surface dark:text-dark-on-surface truncate">
                    {notif.title}
                  </p>
                  <p className="font-body text-[9.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug line-clamp-2">
                    {notif.body}
                  </p>
                </div>
              ))}
            </div>
          )}

          {screen === 'saved' && (
            <div className="flex flex-col gap-2 h-full">
              <div className="p-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[15px] text-success shrink-0" aria-hidden="true">
                  offline_pin
                </span>
                <div className="min-w-0">
                  <p className="font-label text-[10.5px] text-light-on-surface dark:text-dark-on-surface">
                    Offline Cache Active
                  </p>
                  <p className="font-body text-[9px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    Schedules readable without signal
                  </p>
                </div>
              </div>

              <div className="p-2 rounded-lg border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container/60 dark:bg-dark-primary-container/40 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-[10.5px] text-light-on-primary-container dark:text-dark-on-primary-container">
                    Auto Update Verifier
                  </p>
                  <p className="font-mono text-[8.5px] text-light-primary dark:text-dark-primary truncate">
                    {latestVersionName
                      ? `v${latestVersionName} · SHA-256 verified`
                      : 'Checks signed releases automatically'}
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary shrink-0"
                  aria-hidden="true"
                >
                  system_update
                </span>
              </div>

              <div className="p-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col gap-1">
                <span className="font-mono text-[8.5px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Synced Shortlist
                </span>
                {(sampleEvents.length > 0
                  ? sampleEvents.slice(0, 2)
                  : [{ id: 's1', title: 'Saved Campus Workshop' }]
                ).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 py-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 first:border-t-0"
                  >
                    <span className="font-label text-[10.5px] text-light-on-surface dark:text-dark-on-surface truncate">
                      {ev.title}
                    </span>
                    <span
                      className="material-symbols-outlined material-symbols-filled text-[13px] text-light-primary dark:text-dark-primary shrink-0"
                      aria-hidden="true"
                    >
                      bookmark
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Navigation Bar */}
        <div
          className={`px-2 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface grid grid-cols-4 shrink-0 ${
            compact ? 'h-10' : 'h-12'
          }`}
        >
          {PREVIEW_TABS.map((tab) => {
            const active = screen === tab.key;
            return onSelectTab ? (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectTab(tab.key)}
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
            ) : (
              <div
                key={tab.key}
                className={`flex flex-col items-center justify-center gap-0.5 text-[8.5px] font-label ${
                  active
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[14px] ${
                    active ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function DownloadAppPage() {
  const { events, showToast } = useAppState();

  const [releaseState, setReleaseState] = useState<PublicAppUpdateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeScreen, setActiveScreen] = useState<PreviewScreenKey>('discover');
  const [mobileCarouselIdx, setMobileCarouselIdx] = useState(0);
  const [checksumOpen, setChecksumOpen] = useState(false);
  const [releaseNotesOpenMobile, setReleaseNotesOpenMobile] = useState(false);
  const [installStepsOpenMobile, setInstallStepsOpenMobile] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);

  const heroCtaRef = useRef<HTMLDivElement | null>(null);
  const mobileCarouselRef = useRef<HTMLDivElement | null>(null);

  const loadLatestRelease = async (forceRefresh = false) => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await cachedFetch<PublicAppUpdateResponse>(
        'public:app_update',
        60_000,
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

  useEffect(() => {
    const el = heroCtaRef.current;
    if (!el || !hasValidDownload || typeof IntersectionObserver === 'undefined') {
      setShowStickyCta(false);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowStickyCta(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasValidDownload]);

  const publishedDateLabel = formatReleaseDate(latestRelease?.publishedAt);
  const downloadHost = extractDownloadHost(latestRelease?.downloadUrl);
  const appLogoSrc = BRAND_LOGO_SRC;

  const sampleEvents = useMemo(() => events.slice(0, 3), [events]);

  const handleCopyChecksum = async () => {
    if (!latestRelease?.sha256Checksum) return;
    try {
      await navigator.clipboard.writeText(latestRelease.sha256Checksum);
      showToast('SHA-256 checksum copied to clipboard', 'success');
    } catch {
      showToast('Select and copy the checksum manually', 'default');
    }
  };

  const handleMobileCarouselScroll = () => {
    const el = mobileCarouselRef.current;
    if (!el) return;
    const itemWidth = 240 + 12;
    const idx = Math.max(
      0,
      Math.min(PREVIEW_TABS.length - 1, Math.round(el.scrollLeft / itemWidth)),
    );
    setMobileCarouselIdx(idx);
  };

  const scrollToPreviewCard = (tabKey: PreviewScreenKey) => {
    setActiveScreen(tabKey);
    const idx = PREVIEW_TABS.findIndex((t) => t.key === tabKey);
    if (idx >= 0) {
      setMobileCarouselIdx(idx);
      const container = mobileCarouselRef.current;
      if (container) {
        const cardEl = container.children[idx] as HTMLElement | undefined;
        cardEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  };

  return (
    <PublicLayout>
      {/* Hero Section: Mobile-compact above-the-fold without sacrificing generous desktop scale */}
      <section className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-gutter-lg pt-5 pb-6 sm:pt-12 sm:pb-14 md:pt-20 md:pb-20 text-center flex flex-col items-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-[18px] sm:rounded-[22px] p-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[0_10px_28px_-10px_rgba(24,24,27,0.18)] dark:shadow-[0_16px_40px_-14px_rgba(0,0,0,0.65)] mb-3.5 sm:mb-5 md:mb-6">
            <img
              src={BRAND_LOGO_HERO_SRC}
              alt="VIT AP Campus Events Android App"
              width={192}
              height={192}
              fetchPriority="high"
              decoding="async"
              className="w-full h-full rounded-[14px] sm:rounded-[18px] object-contain bg-[#F8F7F4]"
            />
          </div>

          <span className="font-mono text-[10px] sm:text-mono-sm uppercase tracking-[0.16em] sm:tracking-[0.18em] text-light-primary dark:text-dark-primary mb-2 sm:mb-3">
            YOUR CAMPUS. ONE APP.
          </span>

          <h1 className="font-display text-[25px] leading-[1.14] sm:text-[40px] md:text-[52px] md:leading-[1.08] tracking-[-0.025em] md:tracking-[-0.03em] font-semibold text-light-on-surface dark:text-dark-on-surface max-w-[330px] sm:max-w-2xl">
            Campus life, at your fingertips.
          </h1>

          <p className="mt-2.5 sm:mt-4 font-body text-[13px] leading-[1.45] sm:text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-[340px] sm:max-w-xl">
            Discover cultural events, tech fests, hackathons, workshops and campus opportunities — all in one place.
          </p>

          {/* Primary Download CTA + Release & Security Summary */}
          <div
            ref={heroCtaRef}
            className="mt-5 sm:mt-8 flex flex-col items-center gap-2.5 sm:gap-3 w-full max-w-sm sm:max-w-md min-h-[146px] sm:min-h-[156px]"
          >
            {loading ? (
              <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-11 sm:h-12 px-6 sm:px-7 rounded-xl md:rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md sm:text-label-lg">
                <span className="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                <span>Checking latest release...</span>
              </div>
            ) : fetchError ? (
              <div className="flex flex-col items-center gap-2.5 w-full">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-light-error/30 dark:border-dark-error/30 bg-light-error-container/50 dark:bg-dark-error-container/30 font-body text-body-sm text-light-error dark:text-dark-error">
                  <span className="material-symbols-outlined text-[17px] shrink-0" aria-hidden="true">
                    cloud_off
                  </span>
                  <span>{fetchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadLatestRelease(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl md:rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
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
                  download={`VIT-AP-Campus-Events-v${latestRelease.versionName}.apk`}
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-6 sm:px-7 rounded-xl md:rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-burgundy-soft dark:hover:opacity-95 transition-all duration-state-change shadow-sm active:scale-[0.99]"
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    android
                  </span>
                  <span>Download for Android</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    download
                  </span>
                </a>

                <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono text-[11px] sm:text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="text-light-on-surface dark:text-dark-on-surface font-medium">
                    v{latestRelease.versionName}
                  </span>
                  {latestRelease.fileSize && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{latestRelease.fileSize}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>Android 8.0+</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-light-on-success-container dark:text-dark-on-success-container font-medium">
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      verified_user
                    </span>
                    <span>Signed APK</span>
                  </span>
                  {publishedDateLabel && (
                    <span className="hidden sm:inline">· {publishedDateLabel}</span>
                  )}
                  {latestRelease.mandatory && (
                    <span className="w-full sm:w-auto text-center text-light-on-warning-container dark:text-dark-on-warning-container font-medium">
                      <span className="hidden sm:inline">· </span>Recommended Update
                    </span>
                  )}
                </div>

                <p className="mt-1 font-body text-[11.5px] sm:text-[12px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                  Your browser may display a standard security warning when downloading apps outside Google Play. This application is digitally signed and securely distributed through GitHub Releases.
                </p>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2.5 w-full">
                <span
                  aria-disabled="true"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-6 sm:px-7 rounded-xl md:rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md sm:text-label-lg cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    android
                  </span>
                  <span>Android App · Coming Soon</span>
                </span>
                <p className="font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                  Signed APK release is being finalized.{' '}
                  <Link
                    to="/"
                    className="text-light-primary dark:text-dark-primary underline underline-offset-2 hover:opacity-80"
                  >
                    Browse events on web
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 sm:mt-6 flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-5 gap-y-1.5 font-label text-[12px] sm:text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hasValidDownload && latestRelease?.releaseNotes && (
              <a
                href="#release-notes"
                className="inline-flex items-center py-2 -my-1 hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
              >
                Release Notes
              </a>
            )}
            <a
              href="#showcase"
              className="inline-flex items-center py-2 -my-1 hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              App Preview
            </a>
            <a
              href="#security"
              className="inline-flex items-center py-2 -my-1 hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            >
              Security &amp; Install
            </a>
          </div>
        </div>
      </section>

      {/* App Showcase Section */}
      <section
        id="showcase"
        className="max-w-6xl mx-auto px-4 sm:px-6 md:px-gutter-lg py-7 sm:py-12 md:py-20"
      >
        <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-12 items-center">
          {/* Desktop / Tablet Large Interactive Device Frame */}
          <div className="hidden lg:flex lg:col-span-5 flex-col items-center">
            <AndroidDeviceMockup
              screen={activeScreen}
              appLogoSrc={appLogoSrc}
              sampleEvents={sampleEvents}
              latestVersionName={latestRelease?.versionName}
              onSelectTab={setActiveScreen}
            />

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

          {/* Mobile / Tablet Compact Horizontally Swipeable Phone Cards */}
          <div className="lg:hidden flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] sm:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                App Preview · Swipe
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {PREVIEW_TABS[mobileCarouselIdx]?.label} ({mobileCarouselIdx + 1}/{PREVIEW_TABS.length})
              </span>
            </div>

            <div
              ref={mobileCarouselRef}
              onScroll={handleMobileCarouselScroll}
              className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-3 -mx-4 px-4 pb-1 scroll-smooth"
            >
              {PREVIEW_TABS.map((tab) => (
                <div
                  key={tab.key}
                  className="w-[238px] sm:w-[258px] shrink-0 snap-center flex flex-col items-center gap-2"
                >
                  <AndroidDeviceMockup
                    screen={tab.key}
                    appLogoSrc={appLogoSrc}
                    sampleEvents={sampleEvents}
                    latestVersionName={latestRelease?.versionName}
                    compact
                  />
                  <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {tab.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-1 pt-0.5" role="group" aria-label="Select app preview slide">
              {PREVIEW_TABS.map((tab, i) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-label={`Show ${tab.label} preview`}
                  aria-current={mobileCarouselIdx === i ? 'true' : undefined}
                  onClick={() => scrollToPreviewCard(tab.key)}
                  className="inline-flex items-center justify-center py-2.5 px-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-state-change ${
                      mobileCarouselIdx === i
                        ? 'w-5 bg-light-primary dark:bg-dark-primary'
                        : 'w-1.5 bg-light-outline-variant dark:bg-dark-outline-variant'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Features Grid: Clean 2-Column Mobile Grid + Refined Desktop Grid */}
          <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-6">
            <div className="flex flex-col gap-1.5 sm:gap-2">
              <span className="font-mono text-[10px] sm:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                Built for Android
              </span>
              <h2 className="font-headline text-[20px] leading-[1.2] sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Fast, quiet, and built around your semester.
              </h2>
              <p className="font-body text-[13px] sm:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xl">
                Designed natively for VIT-AP students to check events, confirm OD eligibility, and get instant reminders.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {APP_FEATURES.map((feat) => (
                <button
                  key={feat.title}
                  type="button"
                  onClick={() => scrollToPreviewCard(feat.key)}
                  className="text-left p-3 sm:p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change flex flex-col gap-1.5 sm:gap-2 group"
                >
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[16px] sm:text-[18px]" aria-hidden="true">
                      {feat.icon}
                    </span>
                  </div>
                  <h3 className="font-title text-[13px] leading-snug sm:text-title-md text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors duration-state-change">
                    {feat.title}
                  </h3>
                  <p className="sm:hidden font-body text-[11px] leading-[1.4] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {feat.mobileDesc}
                  </p>
                  <p className="hidden sm:block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {feat.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </RevealBlock>
      </section>

      {/* Latest Release Notes (Collapsible on Mobile, Expanded on Desktop) */}
      {hasValidDownload && latestRelease && (
        <section
          id="release-notes"
          className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-dim/50 dark:bg-dark-surface/40"
        >
          <RevealBlock className="max-w-4xl mx-auto px-4 sm:px-6 md:px-gutter-lg py-6 sm:py-10 md:py-12">
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 sm:p-6 md:p-7 flex flex-col gap-3 sm:gap-4">
              {/* Mobile Collapsible Header */}
              <button
                type="button"
                aria-expanded={releaseNotesOpenMobile}
                onClick={() => setReleaseNotesOpenMobile((v) => !v)}
                className="md:hidden w-full flex items-center justify-between gap-3 text-left"
              >
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-light-primary dark:text-dark-primary block">
                    Release Notes · v{latestRelease.versionName}
                  </span>
                  <span className="font-title text-[15px] text-light-on-surface dark:text-dark-on-surface block truncate">
                    {latestRelease.title || `What's new in v${latestRelease.versionName}`}
                  </span>
                </div>
                <span
                  className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                  aria-hidden="true"
                >
                  {releaseNotesOpenMobile ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {/* Desktop Static Header */}
              <div className="hidden md:flex items-center justify-between gap-2 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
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

              <div
                className={`${
                  releaseNotesOpenMobile ? 'block pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant md:border-t-0 md:pt-0' : 'hidden md:block'
                } font-body text-[13px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line leading-relaxed`}
              >
                {latestRelease.releaseNotes || 'Bug fixes, performance enhancements, and stability improvements.'}
              </div>
            </div>
          </RevealBlock>
        </section>
      )}

      {/* Secure Download, Integrity Verification & Collapsible Mobile Installation */}
      <section
        id="security"
        className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background"
      >
        <RevealBlock className="max-w-6xl mx-auto px-4 sm:px-6 md:px-gutter-lg py-7 sm:py-12 md:py-16 flex flex-col gap-5 sm:gap-8">
          <div className="flex flex-col gap-1 sm:gap-2 max-w-2xl">
            <span className="font-mono text-[10px] sm:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
              Security &amp; Verification
            </span>
            <h2 className="font-headline text-[20px] leading-[1.2] sm:text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Verified distribution, straight from our release pipeline.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* Left Card: Signing, Hosting, Expandable SHA-256 */}
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[17px] sm:text-[18px]" aria-hidden="true">
                    verified_user
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-[14px] sm:text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Digitally Signed APK
                  </h3>
                  <p className="mt-0.5 sm:mt-1 font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    Cryptographically signed before release so Android validates package integrity on install and every update.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-3.5 sm:pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[17px] sm:text-[18px]" aria-hidden="true">
                    lock
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-[14px] sm:text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Secure GitHub Releases Delivery
                  </h3>
                  <p className="mt-0.5 sm:mt-1 font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    Served directly over HTTPS{downloadHost ? ` (${downloadHost})` : ' via GitHub Releases'} with zero third-party installers or mirrors.
                  </p>
                </div>
              </div>

              {/* Expandable SHA-256 Checksum */}
              <div className="pt-3.5 sm:pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  aria-expanded={checksumOpen}
                  onClick={() => setChecksumOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left font-label text-[13px] sm:text-label-md text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change"
                >
                  <span className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[17px] sm:text-[18px]" aria-hidden="true">
                      fingerprint
                    </span>
                    <span>SHA-256 Checksum Verification</span>
                  </span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {checksumOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {checksumOpen && (
                  <div className="mt-3 p-3 sm:p-3.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                    {latestRelease?.sha256Checksum ? (
                      <>
                        <p className="font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Expected SHA-256 digest for v{latestRelease.versionName}:
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <code className="font-mono text-[10.5px] sm:text-mono-sm text-light-on-surface dark:text-dark-on-surface break-all">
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
                      <p className="font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        The SHA-256 digest is extracted directly from each APK binary and appears automatically once a release is published.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Card: Collapsible Mobile Install Instructions + Legal */}
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-6">
              <div className="flex flex-col gap-3 sm:gap-4">
                <button
                  type="button"
                  aria-expanded={installStepsOpenMobile}
                  onClick={() => setInstallStepsOpenMobile((v) => !v)}
                  className="md:hidden w-full flex items-center justify-between gap-2 text-left font-label text-[13px] text-light-on-surface dark:text-dark-on-surface"
                >
                  <span className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      install_mobile
                    </span>
                    <span>Android Installation Guide (3 Steps)</span>
                  </span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {installStepsOpenMobile ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                <h3 className="hidden md:block font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Install on Android in three steps
                </h3>

                <ol
                  className={`${
                    installStepsOpenMobile ? 'flex' : 'hidden md:flex'
                  } flex-col gap-3 sm:gap-3.5`}
                >
                  {[
                    {
                      step: '01',
                      title: 'Download the APK',
                      detail: hasValidDownload
                        ? 'Tap "Download for Android" above to fetch the verified release onto your phone.'
                        : 'Once published, download the verified APK release directly from this page.',
                    },
                    {
                      step: '02',
                      title: 'Allow browser install permission',
                      detail: 'If Android prompts to allow installing unknown apps from your browser, enable it once in Settings.',
                    },
                    {
                      step: '03',
                      title: 'Open & install',
                      detail: 'Tap Install on the APK prompt. Future updates verify automatically inside the app.',
                    },
                  ].map((item) => (
                    <li key={item.step} className="flex items-start gap-2.5 sm:gap-3">
                      <span className="font-mono text-[11px] sm:text-mono-sm text-light-primary dark:text-dark-primary pt-0.5 shrink-0">
                        {item.step}
                      </span>
                      <div>
                        <p className="font-label text-[12.5px] sm:text-label-md text-light-on-surface dark:text-dark-on-surface">
                          {item.title}
                        </p>
                        <p className="font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-3.5 sm:pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                <p className="font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  VIT AP Campus Events is an{' '}
                  <span className="text-light-on-surface dark:text-dark-on-surface font-medium">
                    independent student-developed platform
                  </span>{' '}
                  for campus event discovery and is not an official portal of VIT-AP University.
                </p>
                <div className="flex flex-wrap items-center gap-4 font-label text-[12px] sm:text-label-sm">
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

          {hasValidDownload && showStickyCta && <div className="h-14 md:hidden" aria-hidden="true" />}
        </RevealBlock>
      </section>

      {/* Mobile Sticky Bottom One-Tap Download Bar (only after main CTA scrolls out & release exists) */}
      {hasValidDownload && latestRelease && showStickyCta && (
        <div
          style={{
            bottom: 'calc(52px + env(safe-area-inset-bottom, 0px))',
          }}
          className="md:hidden fixed inset-x-0 z-30 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-[0_-8px_24px_-8px_rgba(24,24,27,0.14)] dark:shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.6)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={appLogoSrc}
              alt=""
              className="w-8 h-8 rounded-lg object-contain bg-[#F8F7F4] shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
            />
            <div className="min-w-0">
              <p className="font-title text-[12.5px] leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                VIT AP Campus Events
              </p>
              <p className="font-mono text-[10.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                v{latestRelease.versionName}
                {latestRelease.fileSize ? ` · ${latestRelease.fileSize}` : ''}
              </p>
            </div>
          </div>

          <a
            href={latestRelease.downloadUrl}
            download={`VIT-AP-Campus-Events-v${latestRelease.versionName}.apk`}
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] whitespace-nowrap active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              download
            </span>
            <span>Download APK</span>
          </a>
        </div>
      )}
    </PublicLayout>
  );
}
