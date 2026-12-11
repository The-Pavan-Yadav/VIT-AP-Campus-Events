import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import { auth } from '../../lib/firebase';
import {
  adminNotificationsApi,
  NotificationOverviewResponse,
  SendNotificationPayload,
} from '../../lib/superAdminApi';
import {
  FcmChannelId,
  FcmTargetAudience,
  NotificationLogItem,
  ScheduledNotificationItem,
} from '../../types';

const CHANNEL_OPTIONS: Array<{
  id: FcmChannelId;
  label: string;
  description: string;
  defaultAudience: FcmTargetAudience;
  icon: string;
}> = [
  {
    id: 'new_events',
    label: 'New Events',
    description: 'Broadcast new campus events to general & category subscribers.',
    defaultAudience: 'topic_new_events',
    icon: 'event',
  },
  {
    id: 'registration_reminders',
    label: 'Registration Reminders',
    description: 'High-importance deadline reminders for closing registrations.',
    defaultAudience: 'topic_reminders',
    icon: 'alarm',
  },
  {
    id: 'od_updates',
    label: 'OD Updates',
    description: 'High-importance On-Duty circular approvals & slot announcements.',
    defaultAudience: 'topic_od',
    icon: 'verified_user',
  },
  {
    id: 'club_recruitment',
    label: 'Club Recruitment',
    description: 'Notify students when campus clubs & chapters open recruitment.',
    defaultAudience: 'topic_club_recruitment',
    icon: 'groups',
  },
  {
    id: 'campus_announcements',
    label: 'Campus Announcements',
    description: 'Campus-wide notices, schedule advisories, and urgent alerts.',
    defaultAudience: 'topic_all',
    icon: 'campaign',
  },
];

const AUDIENCE_OPTIONS: Array<{
  id: FcmTargetAudience;
  label: string;
  mode: 'topic' | 'private';
  hint: string;
}> = [
  {
    id: 'topic_all',
    label: 'All Campus Announcement Subscribers (FCM Topic)',
    mode: 'topic',
    hint: 'Broadcasts to topic campus_announcements (1 FCM call, 0 per-user DB reads).',
  },
  {
    id: 'topic_new_events',
    label: 'New Event Subscribers (FCM Topic)',
    mode: 'topic',
    hint: 'Broadcasts to topic new_events.',
  },
  {
    id: 'topic_category',
    label: 'Specific Event Category Subscribers (FCM Topic)',
    mode: 'topic',
    hint: 'Broadcasts to category_<slug> (hackathons, technical, workshops, cultural, sports, seminars).',
  },
  {
    id: 'topic_od',
    label: 'OD Alert Subscribers (FCM Topic)',
    mode: 'topic',
    hint: 'Broadcasts to topic od_updates.',
  },
  {
    id: 'topic_club_recruitment',
    label: 'Club Recruitment Subscribers (FCM Topic)',
    mode: 'topic',
    hint: 'Broadcasts to topic club_recruitment.',
  },
  {
    id: 'topic_reminders',
    label: 'Registration Reminder Subscribers (FCM Topic)',
    mode: 'topic',
    hint: 'Broadcasts to topic registration_reminders.',
  },
  {
    id: 'targeted_event_savers',
    label: 'Students Who Saved Linked Event (Device Tokens)',
    mode: 'private',
    hint: 'Dispatches via authorized FCM device tokens for active students who bookmarked the event.',
  },
  {
    id: 'targeted_branch_year',
    label: 'Branch / Year Cohort (Device Tokens)',
    mode: 'private',
    hint: 'Dispatches via authorized FCM device tokens filtered by branch & study year.',
  },
  {
    id: 'targeted_uids',
    label: 'Selected Individual Students (Device Tokens)',
    mode: 'private',
    hint: 'Dispatches exclusively to verified device tokens of chosen students (no UID topics).',
  },
];

const CATEGORY_TOPICS = [
  { slug: 'category_hackathons', label: 'Hackathons' },
  { slug: 'category_workshops', label: 'Workshops' },
  { slug: 'category_technical', label: 'Technical Events' },
  { slug: 'category_cultural', label: 'Cultural Events' },
  { slug: 'category_sports', label: 'Sports' },
  { slug: 'category_design', label: 'Design' },
  { slug: 'category_seminars', label: 'Seminars' },
];

function formatIstPreview(val?: string): string {
  if (!val) return '—';
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return val;
  return `${parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })} IST`;
}

function getDefaultIstScheduleInput(): string {
  const istNow = new Date(Date.now() + 5.5 * 3600_000 + 3600_000);
  return istNow.toISOString().slice(0, 16);
}

export function useNotificationOverview() {
  const [overview, setOverview] = useState<NotificationOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => '');
    if (!token) {
      setError('Verified administrator session required.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await adminNotificationsApi.getOverview(token);
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return { overview, loading, error, reload: loadOverview };
}

function NotificationComposerView({ mode }: { mode: 'create' | 'send' }) {
  const navigate = useNavigate();
  const { routeBase } = usePortalShell();
  const { events, clubs, studentsDirectory, ensureCollectionLoaded, showToast } = useAppState();
  const { overview, loading: overviewLoading, reload } = useNotificationOverview();

  const [channelId, setChannelId] = useState<FcmChannelId>(
    mode === 'send' ? 'campus_announcements' : 'new_events',
  );
  const [targetAudience, setTargetAudience] = useState<FcmTargetAudience>(
    mode === 'send' ? 'topic_all' : 'topic_new_events',
  );
  const [categorySlug, setCategorySlug] = useState('category_hackathons');
  const [linkMode, setLinkMode] = useState<'none' | 'event' | 'club'>('event');
  const [eventId, setEventId] = useState('');
  const [clubId, setClubId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [critical, setCritical] = useState(false);

  const [targetBranchesText, setTargetBranchesText] = useState('');
  const [targetYearsText, setTargetYearsText] = useState('');
  const [selectedStudentUids, setSelectedStudentUids] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  const [deliveryMode, setDeliveryMode] = useState<'now' | 'schedule'>(
    mode === 'create' ? 'schedule' : 'now',
  );
  const [scheduledAtIst, setScheduledAtIst] = useState(getDefaultIstScheduleInput);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [draftKey, setDraftKey] = useState(() => `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    if (linkMode === 'club') {
      void ensureCollectionLoaded('clubs');
    }
    if (targetAudience === 'targeted_uids' || targetAudience === 'targeted_branch_year') {
      void ensureCollectionLoaded('students');
    }
  }, [ensureCollectionLoaded, linkMode, targetAudience]);

  const publishedEvents = useMemo(
    () => events.filter((e) => e.publishState === 'Published'),
    [events],
  );
  const publishedClubs = useMemo(
    () => clubs.filter((c) => c.publishState === 'Published'),
    [clubs],
  );

  const selectedEvent = useMemo(
    () => publishedEvents.find((e) => e.id === eventId) ?? null,
    [eventId, publishedEvents],
  );
  const selectedClub = useMemo(
    () => publishedClubs.find((c) => c.id === clubId) ?? null,
    [clubId, publishedClubs],
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return studentsDirectory
      .filter((s) => s.status === 'Active')
      .filter((s) =>
        !q ? true : `${s.name} ${s.regNo} ${s.branch} ${s.email}`.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [studentSearch, studentsDirectory]);

  const handleChannelChange = (nextChannel: FcmChannelId) => {
    setChannelId(nextChannel);
    const cfg = CHANNEL_OPTIONS.find((c) => c.id === nextChannel);
    if (cfg) {
      setTargetAudience(cfg.defaultAudience);
    }
    if (nextChannel === 'od_updates' || nextChannel === 'registration_reminders') {
      setCritical(true);
    }
    if (nextChannel === 'club_recruitment') {
      setLinkMode('club');
    } else if (nextChannel === 'campus_announcements') {
      setLinkMode('none');
    } else {
      setLinkMode('event');
    }
  };

  const handleSelectEvent = (nextId: string) => {
    setEventId(nextId);
    const ev = publishedEvents.find((e) => e.id === nextId);
    if (!ev) return;
    if (ev.posterUrl && ev.posterUrl.startsWith('https://')) {
      setImageUrl(ev.posterUrl);
    }
    if (!title.trim()) {
      setTitle(
        channelId === 'od_updates'
          ? `OD Update: ${ev.title}`.slice(0, 120)
          : channelId === 'registration_reminders'
            ? `Reminder: ${ev.title}`.slice(0, 120)
            : `New Event: ${ev.title}`.slice(0, 120),
      );
    }
    if (!body.trim()) {
      const parts = [ev.dateLabel, ev.venue, ev.odStatus === 'available' ? 'OD Available' : ''].filter(
        Boolean,
      );
      setBody(parts.join(' · ') || 'Open Event Details to view schedule and registration info.');
    }
    if (!badgeText.trim() && ev.odStatus === 'available') {
      setBadgeText('OD Available');
    }
  };

  const handleSelectClub = (nextId: string) => {
    setClubId(nextId);
    const club = publishedClubs.find((c) => c.id === nextId);
    if (!club) return;
    if (!title.trim()) {
      setTitle(`${club.name} Recruitment Update`.slice(0, 120));
    }
    if (!body.trim()) {
      setBody(
        club.recruitmentDeadline
          ? `Applications close ${club.recruitmentDeadline}. Open Club Details to apply.`
          : 'Open Club Details to view eligibility and recruitment instructions.',
      );
    }
    if (!badgeText.trim() && club.recruitmentStatus === 'Recruiting Now') {
      setBadgeText('Recruiting Now');
    }
  };

  const activeAudienceMeta = AUDIENCE_OPTIONS.find((a) => a.id === targetAudience);
  const canSend = overview?.canSend ?? true;

  const validateBeforeConfirm = (): string | null => {
    if (!canSend) {
      return 'Push notification dispatch is currently disabled for your account by Super Admin.';
    }
    if (title.trim().length < 2) return 'Enter a notification title (min 2 characters).';
    if (body.trim().length < 3) return 'Enter a notification message (min 3 characters).';
    if (targetAudience === 'targeted_event_savers' && !eventId) {
      return 'Select a linked event to notify students who saved it.';
    }
    if (targetAudience === 'targeted_uids' && selectedStudentUids.length === 0) {
      return 'Select at least one verified active student.';
    }
    if (deliveryMode === 'schedule' && !scheduledAtIst.trim()) {
      return 'Choose a future IST date and time for scheduling.';
    }
    return null;
  };

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    const token = await auth.currentUser?.getIdToken(true);
    if (!token) {
      showToast('Administrator authentication expired. Please sign in again.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload: SendNotificationPayload = {
        title: title.trim(),
        body: body.trim(),
        channelId,
        targetAudience,
        categorySlug: targetAudience === 'topic_category' ? categorySlug : undefined,
        targetType:
          linkMode === 'event' && eventId
            ? 'event'
            : linkMode === 'club' && clubId
              ? 'club'
              : channelId === 'campus_announcements'
                ? 'announcement'
                : 'general',
        eventId: linkMode === 'event' ? eventId : '',
        clubId: linkMode === 'club' ? clubId : '',
        badgeText: badgeText.trim(),
        imageUrl: imageUrl.trim(),
        critical,
        targetBranches: targetBranchesText
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
        targetYears: targetYearsText
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
        targetUids: targetAudience === 'targeted_uids' ? selectedStudentUids : [],
        scheduledAtIst: deliveryMode === 'schedule' ? scheduledAtIst : '',
        idempotencyKey: deliveryMode === 'now' ? draftKey : undefined,
      };

      const res = await adminNotificationsApi.send(token, payload);
      setConfirmOpen(false);
      setDraftKey(`draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

      if (res.scheduled) {
        showToast(`Notification scheduled for ${formatIstPreview(res.scheduled.scheduledAtIso)}`, 'success');
        navigate(`${routeBase}/notifications/scheduled`);
      } else if (res.deduplicated) {
        showToast('Duplicate dispatch prevented cleanly.', 'default');
      } else if (res.log) {
        const deliveryInfo =
          res.log.deliveryMode === 'topic'
            ? `topic "${res.log.targetLabel}"`
            : `${res.log.successCount}/${res.log.targetedCount} device(s)`;
        showToast(`Notification sent via ${deliveryInfo}`, res.log.status === 'Failed' ? 'error' : 'success');
        navigate(`${routeBase}/notifications/history`);
      }
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process notification', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout
      title={mode === 'create' ? 'Create Notification' : 'Send Push Notification'}
      breadcrumb={mode === 'create' ? 'Create Notification' : 'Send Notification'}
      subtitle="Compose Android FCM notifications aligned with channel preferences, IST scheduling, and idempotent dispatch."
      actions={
        <div className="flex items-center gap-2">
          <Link
            to={`${routeBase}/notifications/scheduled`}
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
          >
            Scheduled ({overview?.stats.scheduledCount ?? 0})
          </Link>
          <Link
            to={`${routeBase}/notifications/history`}
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
          >
            History ({overview?.stats.totalSent ?? 0})
          </Link>
        </div>
      }
    >
      {!overviewLoading && !canSend && (
        <div className="mb-gutter-md px-gutter-md py-3 rounded-md border border-light-warning dark:border-dark-warning bg-light-warning-container/40 dark:bg-dark-warning-container/25 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
          Push notification sending is currently disabled for your account or globally by the Super Admin.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <div>
            <p className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
              Notification Channel &amp; Type
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CHANNEL_OPTIONS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleChannelChange(ch.id)}
                  className={`p-2.5 rounded border text-left transition-colors duration-state-change ${
                    channelId === ch.id
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/35 dark:bg-dark-primary-container/25'
                      : 'border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                  }`}
                >
                  <div className="flex items-center gap-2 font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                      {ch.icon}
                    </span>
                    <span>{ch.label}</span>
                  </div>
                  <p className="mt-0.5 font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {ch.description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Target Audience
              </label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value as FcmTargetAudience)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {targetAudience === 'topic_category' ? (
              <div>
                <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                  Category Topic
                </label>
                <select
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
                >
                  {CATEGORY_TOPICS.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label} ({c.slug})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                  Deep-Link Target Type
                </label>
                <select
                  value={linkMode}
                  onChange={(e) => setLinkMode(e.target.value as 'none' | 'event' | 'club')}
                  className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
                >
                  <option value="event">Linked Event (opens Event Details)</option>
                  <option value="club">Linked Club (opens Club Details)</option>
                  <option value="none">Announcement / General (Notification Centre)</option>
                </select>
              </div>
            )}
          </div>

          {activeAudienceMeta && (
            <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-2 rounded">
              {activeAudienceMeta.hint}
            </p>
          )}

          {linkMode === 'event' && (
            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Linked Event
              </label>
              <select
                value={eventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
              >
                <option value="">-- Select a published event --</option>
                {publishedEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} {ev.dateLabel ? `(${ev.dateLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {linkMode === 'club' && (
            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Linked Club
              </label>
              <select
                value={clubId}
                onChange={(e) => handleSelectClub(e.target.value)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
              >
                <option value="">-- Select a published club --</option>
                {publishedClubs.map((club) => (
                  <option key={club.id} value={club.id}>
                    {club.name} ({club.recruitmentStatus})
                  </option>
                ))}
              </select>
            </div>
          )}

          {targetAudience === 'targeted_branch_year' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant">
              <div>
                <label className="block font-label text-label-sm mb-1">
                  Branches (comma-separated, blank = all)
                </label>
                <input
                  type="text"
                  value={targetBranchesText}
                  onChange={(e) => setTargetBranchesText(e.target.value)}
                  placeholder="CSE, CSE AI & ML, ECE"
                  className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">
                  Years (comma-separated, blank = all)
                </label>
                <input
                  type="text"
                  value={targetYearsText}
                  onChange={(e) => setTargetYearsText(e.target.value)}
                  placeholder="2nd Year, 3rd Year"
                  className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
                />
              </div>
            </div>
          )}

          {targetAudience === 'targeted_uids' && (
            <div className="p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-label text-label-sm">
                  Select Verified Active Students ({selectedStudentUids.length} selected)
                </label>
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Filter by name or regNo..."
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-2.5 py-1 font-body text-body-sm"
                />
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 border border-light-outline-variant dark:border-dark-outline-variant rounded">
                {filteredStudents.map((stu) => {
                  const checked = selectedStudentUids.includes(stu.id);
                  return (
                    <label
                      key={stu.id}
                      className="flex items-center justify-between px-3 py-1.5 text-body-sm cursor-pointer hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
                    >
                      <span className="truncate">
                        <strong className="font-medium">{stu.name}</strong> ·{' '}
                        <span className="font-mono text-[11px]">{stu.regNo}</span> ({stu.branch})
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedStudentUids((prev) =>
                            e.target.checked
                              ? [...prev, stu.id]
                              : prev.filter((id) => id !== stu.id),
                          );
                        }}
                        className="rounded text-light-primary focus:ring-light-primary"
                      />
                    </label>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <p className="p-3 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No active students matched your filter.
                  </p>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Notification Title *
            </label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. OD Approved: VITopia Hackathon"
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-md"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Message Body *
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Concise message shown in Android notification tray & Notification Centre..."
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Badge Label (Android Card Pill)
              </label>
              <input
                type="text"
                maxLength={48}
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="e.g. OD Approved, Closing Soon"
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Rich Media Image URL (https://)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Auto-filled from linked event poster"
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={critical}
                onChange={(e) => setCritical(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span className="font-label text-label-sm">
                Mark High Priority / Critical (bypasses quiet-hours suppression)
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('now')}
                className={`px-3 py-1.5 rounded font-label text-label-sm border ${
                  deliveryMode === 'now'
                    ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/40 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary'
                    : 'border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                Send Immediately
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('schedule')}
                className={`px-3 py-1.5 rounded font-label text-label-sm border ${
                  deliveryMode === 'schedule'
                    ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/40 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary'
                    : 'border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                Schedule (IST)
              </button>
            </div>
          </div>

          {deliveryMode === 'schedule' && (
            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Scheduled Dispatch Date &amp; Time (IST +05:30)
              </label>
              <input
                type="datetime-local"
                value={scheduledAtIst}
                onChange={(e) => setScheduledAtIst(e.target.value)}
                className="w-full sm:w-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-mono text-body-sm"
              />
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={!canSend || submitting}
              onClick={() => {
                const errMsg = validateBeforeConfirm();
                if (errMsg) {
                  showToast(errMsg, 'error');
                  return;
                }
                setConfirmOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {deliveryMode === 'schedule' ? 'schedule_send' : 'send'}
              </span>
              <span>
                {deliveryMode === 'schedule' ? 'Review & Schedule' : 'Preview & Send Push'}
              </span>
            </button>
          </div>
        </div>

        {/* Live Android FCM Preview */}
        <aside className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md">Android Tray &amp; Contract Preview</h2>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high">
              {channelId}
            </span>
          </div>

          <div className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="inline-flex items-center gap-1.5 font-label">
                <span className="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary">
                  notifications_active
                </span>
                VIT-AP Campus Events · now
              </span>
              {badgeText.trim() && (
                <span className="px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary font-label text-[10px]">
                  {badgeText.trim()}
                </span>
              )}
            </div>
            <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              {title.trim() || 'Notification title appears here'}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
              {body.trim() || 'Notification message preview shown to subscribed students.'}
            </p>
            {imageUrl.trim() && (
              <img
                src={imageUrl.trim()}
                alt="Notification banner preview"
                className="w-full max-h-40 object-contain rounded border border-light-outline-variant dark:border-dark-outline-variant"
              />
            )}
          </div>

          <div className="text-[12px] font-mono space-y-1 text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded">
            <p>Channel: {channelId}</p>
            <p>Audience: {targetAudience}</p>
            <p>
              Deep Link:{' '}
              {linkMode === 'event' && selectedEvent
                ? `Event -> ${selectedEvent.title}`
                : linkMode === 'club' && selectedClub
                  ? `Club -> ${selectedClub.name}`
                  : 'Notification Centre'}
            </p>
            <p>Priority: {critical ? 'HIGH (Critical)' : 'NORMAL'}</p>
            <p>
              Delivery: {deliveryMode === 'schedule' ? `${scheduledAtIst} IST` : 'Immediate'}
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title={deliveryMode === 'schedule' ? 'Confirm Scheduled Notification' : 'Confirm Push Broadcast'}
      >
        <div className="space-y-gutter-md">
          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
            {deliveryMode === 'schedule'
              ? `Schedule this notification for ${scheduledAtIst} IST?`
              : 'Dispatch this Firebase Cloud Messaging notification now?'}
          </p>
          <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low space-y-1 font-body text-body-sm">
            <p>
              <strong>Title:</strong> {title.trim()}
            </p>
            <p>
              <strong>Channel:</strong> {channelId}
            </p>
            <p>
              <strong>Audience:</strong> {activeAudienceMeta?.label}
            </p>
            {critical && (
              <p className="text-light-warning dark:text-dark-warning font-label">
                Critical High-Priority Alert Enabled
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
              className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmSubmit()}
              className="px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
            >
              {submitting
                ? 'Processing...'
                : deliveryMode === 'schedule'
                  ? 'Confirm Schedule'
                  : 'Confirm & Send Now'}
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}

export function AdminCreateNotificationPage() {
  return <NotificationComposerView mode="create" />;
}

export function AdminSendNotificationPage() {
  return <NotificationComposerView mode="send" />;
}

export function AdminScheduledNotificationsPage() {
  const { routeBase } = usePortalShell();
  const { showToast } = useAppState();
  const { overview, loading, error, reload } = useNotificationOverview();

  const [editTarget, setEditTarget] = useState<ScheduledNotificationItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editScheduleIst, setEditScheduleIst] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduledNotificationItem | null>(null);

  const scheduled = overview?.scheduled ?? [];

  const handleOpenEdit = (item: ScheduledNotificationItem) => {
    setEditTarget(item);
    setEditTitle(item.title);
    setEditBody(item.body);
    setEditScheduleIst(item.scheduledAtIst || item.scheduledAtIso.slice(0, 16));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || busyId) return;
    const token = await auth.currentUser?.getIdToken(true);
    if (!token) return;
    setBusyId(editTarget.id);
    try {
      await adminNotificationsApi.updateScheduled(token, editTarget.id, {
        title: editTitle.trim(),
        body: editBody.trim(),
        scheduledAtIst: editScheduleIst.trim(),
      });
      setEditTarget(null);
      showToast('Scheduled notification updated', 'success');
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update schedule', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendNow = async (item: ScheduledNotificationItem) => {
    if (busyId) return;
    const token = await auth.currentUser?.getIdToken(true);
    if (!token) return;
    setBusyId(item.id);
    try {
      await adminNotificationsApi.sendScheduledNow(token, item.id);
      showToast(`Dispatched "${item.title}"`, 'success');
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send now', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || busyId) return;
    const token = await auth.currentUser?.getIdToken(true);
    if (!token) return;
    setBusyId(deleteTarget.id);
    try {
      await adminNotificationsApi.deleteScheduled(token, deleteTarget.id);
      setDeleteTarget(null);
      showToast('Scheduled notification cancelled', 'success');
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete schedule', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Scheduled Notifications (IST)"
      breadcrumb="Scheduled Notifications"
      subtitle="Queued push broadcasts triggered automatically via IST cron and scheduled-sync cycles."
      actions={
        <Link
          to={`${routeBase}/notifications/new`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-[16px]">notification_add</span>
          <span>Create Scheduled</span>
        </Link>
      }
    >
      {error && (
        <p className="mb-4 font-body text-body-sm text-light-error dark:text-dark-error">{error}</p>
      )}
      <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
        {loading && scheduled.length === 0 ? (
          <div className="p-6 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Loading scheduled notifications...
          </div>
        ) : scheduled.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No scheduled notifications queued.
          </div>
        ) : (
          scheduled.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-[10px] ${
                      item.status === 'Scheduled'
                        ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                        : item.status === 'Sent'
                          ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                          : 'bg-light-error-container dark:bg-dark-error-container text-light-error dark:text-dark-error'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatIstPreview(item.scheduledAtIso)}
                  </span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high">
                    {item.channelId}
                  </span>
                </div>
                <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {item.title}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {item.body}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.status === 'Scheduled' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === item.id || !(overview?.canSend ?? true)}
                      onClick={() => void handleSendNow(item)}
                      className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
                    >
                      Send Now
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleOpenEdit(item)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                    >
                      Reschedule
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => setDeleteTarget(item)}
                  className="px-3 py-1.5 rounded border border-light-error/40 text-light-error dark:text-dark-error font-label text-label-sm"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Reschedule Notification">
        <form onSubmit={handleSaveEdit} className="space-y-gutter-md">
          <div>
            <label className="block font-label text-label-sm mb-1">Title</label>
            <input
              type="text"
              required
              maxLength={120}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
            />
          </div>
          <div>
            <label className="block font-label text-label-sm mb-1">Message</label>
            <textarea
              rows={3}
              required
              maxLength={600}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-body text-body-sm"
            />
          </div>
          <div>
            <label className="block font-label text-label-sm mb-1">New Scheduled Time (IST)</label>
            <input
              type="datetime-local"
              required
              value={editScheduleIst}
              onChange={(e) => setEditScheduleIst(e.target.value)}
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-mono text-body-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busyId)}
              className="px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Scheduled Notification"
      >
        <div className="space-y-gutter-md">
          <p className="font-body text-body-md">
            Cancel &amp; remove scheduled notification <strong>{deleteTarget?.title}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              Keep
            </button>
            <button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleDelete()}
              className="px-4 py-2 rounded bg-light-error text-white font-label text-label-sm"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}

export function AdminNotificationHistoryPage() {
  const { routeBase, isSuperAdminShell } = usePortalShell();
  const { showToast } = useAppState();
  const { overview, loading, error, reload } = useNotificationOverview();

  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | FcmChannelId>('all');
  const [deleteTarget, setDeleteTarget] = useState<NotificationLogItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const history = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (overview?.history ?? []).filter((item) => {
      if (channelFilter !== 'all' && item.channelId !== channelFilter) return false;
      if (!q) return true;
      return `${item.title} ${item.body} ${item.targetLabel} ${item.sentByName ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [channelFilter, overview?.history, search]);

  const handleDeleteLog = async () => {
    if (!deleteTarget || deleting) return;
    const token = await auth.currentUser?.getIdToken(true);
    if (!token) return;
    setDeleting(true);
    try {
      await adminNotificationsApi.deleteHistory(token, deleteTarget.id);
      setDeleteTarget(null);
      showToast('Notification history record removed', 'success');
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete record', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleRetryLog = async (item: NotificationLogItem) => {
    if (retryingId) return;
    const token = await auth.currentUser?.getIdToken(true);
    if (!token) return;
    setRetryingId(item.id);
    try {
      const res = await adminNotificationsApi.retryHistory(token, item.id);
      showToast(
        res.log.status === 'Sent'
          ? `Retry succeeded for "${item.title}"`
          : `Retry status: ${res.log.status}`,
        res.log.status === 'Failed' ? 'error' : 'success',
      );
      void reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to retry delivery', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <AdminLayout
      title="Notification Delivery History"
      breadcrumb="Notification History"
      subtitle="Audit trail of manual, scheduled, and automated FCM dispatches without exposing device tokens."
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void reload()}
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
          >
            Refresh
          </button>
          <Link
            to={`${routeBase}/notifications/send`}
            className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
          >
            Send Notification
          </Link>
        </div>
      }
    >
      {overview?.stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-sm mb-gutter-md">
          <div className="p-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Dispatches
            </p>
            <p className="font-title text-title-lg tabular-nums">{overview.stats.totalSent}</p>
          </div>
          <div className="p-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Last 24 Hours
            </p>
            <p className="font-title text-title-lg tabular-nums">{overview.stats.sent24h}</p>
          </div>
          <div className="p-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Topic Broadcasts
            </p>
            <p className="font-title text-title-lg tabular-nums">{overview.stats.topicBroadcasts}</p>
          </div>
          <div className="p-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Targeted Dispatches
            </p>
            <p className="font-title text-title-lg tabular-nums">{overview.stats.targetedDispatches}</p>
          </div>
          <div className="p-3 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Active Devices
            </p>
            <p className="font-title text-title-lg tabular-nums">
              {overview.stats.registeredDevicesCount}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-gutter-sm mb-gutter-md">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notifications, targets, or sender..."
          className="flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 font-body text-body-sm"
        />
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value as 'all' | FcmChannelId)}
          className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 font-body text-body-sm"
        >
          <option value="all">All Channels</option>
          {CHANNEL_OPTIONS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="mb-4 font-body text-body-sm text-light-error dark:text-dark-error">{error}</p>
      )}

      <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
        {loading && history.length === 0 ? (
          <div className="p-6 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Loading notification delivery history...
          </div>
        ) : history.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No notification deliveries recorded yet.
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-[10px] ${
                      item.status === 'Sent'
                        ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
                        : item.status === 'Partial'
                          ? 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
                          : 'bg-light-error-container dark:bg-dark-error-container text-light-error dark:text-dark-error'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high">
                    {item.deliveryMode === 'topic' ? `Topic: ${item.targetLabel}` : item.targetLabel}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatIstPreview(item.sentAt)}
                  </span>
                </div>
                <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {item.title}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {item.body}
                </p>
                <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Delivered: {item.successCount}/{item.targetedCount} · Channel: {item.channelId}
                  {item.cleanedTokensCount > 0
                    ? ` · Pruned ${item.cleanedTokensCount} dead token(s)`
                    : ''}
                  {item.sentByName ? ` · By ${item.sentByName}` : ''}
                </p>
                {item.errorSummary && (
                  <p className="font-body text-[11px] text-light-error dark:text-dark-error">
                    {item.errorSummary}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
                {(item.status === 'Failed' || item.status === 'Partial') &&
                  (overview?.canSend ?? true) && (
                    <button
                      type="button"
                      disabled={retryingId === item.id}
                      onClick={() => void handleRetryLog(item)}
                      className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
                    >
                      {retryingId === item.id ? 'Retrying...' : 'Retry Delivery'}
                    </button>
                  )}
                {isSuperAdminShell && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="px-3 py-1.5 rounded border border-light-error/40 text-light-error dark:text-dark-error font-label text-label-sm"
                  >
                    Delete Log
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Notification Log"
      >
        <div className="space-y-gutter-md">
          <p className="font-body text-body-md">
            Permanently remove delivery log <strong>{deleteTarget?.title}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteLog()}
              className="px-4 py-2 rounded bg-light-error text-white font-label text-label-sm"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
