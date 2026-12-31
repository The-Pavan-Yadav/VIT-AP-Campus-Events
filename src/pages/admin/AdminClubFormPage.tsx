import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import {
  CLUB_CATEGORIES,
  CLUB_RECRUITMENT_STATUSES,
  getRecruitmentBadgeClasses,
} from '../../lib/clubHelpers';
import { ClubRecruitmentStatus } from '../../types';

export function AdminClubFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { clubs, addClub, updateClub, loadClubById, showToast } = useAppState();
  const { routeBase } = usePortalShell();

  const existingInMemory = id ? clubs.find((c) => c.id === id) : undefined;
  const [fetchedExisting, setFetchedExisting] = useState<typeof existingInMemory>(undefined);
  const existing = existingInMemory ?? (fetchedExisting?.id === id ? fetchedExisting : undefined);
  const isEdit = Boolean(id);

  useEffect(() => {
    if (!id || existingInMemory) return;
    let active = true;
    void loadClubById(id).then((club) => {
      if (active && club) setFetchedExisting(club);
    });
    return () => {
      active = false;
    };
  }, [existingInMemory, id, loadClubById]);

  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [shortDescription, setShortDescription] = useState(existing?.shortDescription ?? '');
  const [detailedDescription, setDetailedDescription] = useState(
    existing?.detailedDescription ?? '',
  );
  const [activities, setActivities] = useState(existing?.activities ?? '');
  const [featured, setFeatured] = useState(Boolean(existing?.featured));

  const [facultyCoordinator, setFacultyCoordinator] = useState(
    existing?.facultyCoordinator ?? '',
  );
  const [studentCoordinator, setStudentCoordinator] = useState(
    existing?.studentCoordinator ?? '',
  );
  const [officialEmail, setOfficialEmail] = useState(existing?.officialEmail ?? '');
  const [contactNumber, setContactNumber] = useState(existing?.contactNumber ?? '');
  const [instagramUrl, setInstagramUrl] = useState(existing?.instagramUrl ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(existing?.linkedinUrl ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(existing?.websiteUrl ?? '');

  const [recruitmentStatus, setRecruitmentStatus] = useState<ClubRecruitmentStatus>(
    existing?.recruitmentStatus ?? 'Not Recruiting',
  );
  const [recruitmentOpenDate, setRecruitmentOpenDate] = useState(
    existing?.recruitmentOpenDate ?? '',
  );
  const [recruitmentDeadline, setRecruitmentDeadline] = useState(
    existing?.recruitmentDeadline ?? '',
  );
  const [eligibility, setEligibility] = useState(existing?.eligibility ?? '');
  const [selectionProcess, setSelectionProcess] = useState(existing?.selectionProcess ?? '');
  const [recruitmentInstructions, setRecruitmentInstructions] = useState(
    existing?.recruitmentInstructions ?? '',
  );
  const [applyUrl, setApplyUrl] = useState(existing?.applyUrl ?? '');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setCategory(existing.category ?? '');
    setShortDescription(existing.shortDescription ?? '');
    setDetailedDescription(existing.detailedDescription ?? '');
    setActivities(existing.activities ?? '');
    setFeatured(Boolean(existing.featured));
    setFacultyCoordinator(existing.facultyCoordinator ?? '');
    setStudentCoordinator(existing.studentCoordinator ?? '');
    setOfficialEmail(existing.officialEmail ?? '');
    setContactNumber(existing.contactNumber ?? '');
    setInstagramUrl(existing.instagramUrl ?? '');
    setLinkedinUrl(existing.linkedinUrl ?? '');
    setWebsiteUrl(existing.websiteUrl ?? '');
    setRecruitmentStatus(existing.recruitmentStatus ?? 'Not Recruiting');
    setRecruitmentOpenDate(existing.recruitmentOpenDate ?? '');
    setRecruitmentDeadline(existing.recruitmentDeadline ?? '');
    setEligibility(existing.eligibility ?? '');
    setSelectionProcess(existing.selectionProcess ?? '');
    setRecruitmentInstructions(existing.recruitmentInstructions ?? '');
    setApplyUrl(existing.applyUrl ?? '');
  }, [existing]);

  const handleSave = async (publishState: 'Published' | 'Draft') => {
    setErrorMsg('');
    if (!name.trim()) {
      setErrorMsg('Please enter the official club name.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        category: category || undefined,
        shortDescription: shortDescription || undefined,
        detailedDescription: detailedDescription || undefined,
        activities: activities || undefined,
        featured,
        facultyCoordinator: facultyCoordinator || undefined,
        studentCoordinator: studentCoordinator || undefined,
        officialEmail: officialEmail || undefined,
        contactNumber: contactNumber || undefined,
        instagramUrl: instagramUrl || undefined,
        linkedinUrl: linkedinUrl || undefined,
        websiteUrl: websiteUrl || undefined,
        recruitmentStatus,
        recruitmentOpenDate: recruitmentOpenDate || undefined,
        recruitmentDeadline: recruitmentDeadline || undefined,
        eligibility: eligibility || undefined,
        selectionProcess: selectionProcess || undefined,
        recruitmentInstructions: recruitmentInstructions || undefined,
        applyUrl: applyUrl || undefined,
        publishState,
      };
      if (isEdit && id) {
        await updateClub(id, payload);
      } else {
        await addClub(payload);
      }
      navigate(`${routeBase}/clubs`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save club profile.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title={isEdit ? 'Edit Club' : 'Add New Club'}
      breadcrumb={isEdit ? 'Edit Club' : 'Add New Club'}
      subtitle="Text-only club profile. Only Club Name is mandatory; all other fields are optional."
      actions={
        <Link
          to={`${routeBase}/clubs`}
          className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
        >
          ← Back to Clubs
        </Link>
      }
    >
      <form
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          void handleSave('Published');
        }}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start"
      >
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          {/* 1. Basic Information */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              Basic Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">
                  Club Name <span className="text-light-error dark:text-dark-error">*</span>
                </span>
                <input
                  id="club-name"
                  name="clubName"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. IEEE Computer Society"
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Category (Optional)</span>
                <select
                  id="club-category"
                  name="clubCategory"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                >
                  <option value="">Unspecified (Optional)</option>
                  {CLUB_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label htmlFor="club-short-desc" className="font-label text-label-sm">
                  Short Summary (Optional)
                </label>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {shortDescription.length} / 160
                </span>
              </div>
              <input
                id="club-short-desc"
                name="shortDesc"
                type="text"
                maxLength={160}
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="One-line summary shown on the public Clubs directory card."
                className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Detailed Description (Optional)</span>
              <textarea
                id="club-detailed-desc"
                name="detailedDesc"
                rows={3}
                value={detailedDescription}
                onChange={(e) => setDetailedDescription(e.target.value)}
                placeholder="Full overview of the club's mission, community focus, and student impact at VIT-AP."
                className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">
                Activities, Objectives &amp; Achievements (Optional)
              </span>
              <textarea
                id="club-activities"
                name="activities"
                rows={3}
                value={activities}
                onChange={(e) => setActivities(e.target.value)}
                placeholder="List weekly sessions, flagship events, and achievements (one per line)."
                className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                id="club-featured"
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="rounded accent-light-primary dark:accent-dark-primary"
              />
              <span className="font-label text-label-sm">Mark as Featured Club</span>
            </label>
          </section>

          {/* 2. Coordinators & Contact Links */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              Coordinators &amp; Contact Links (All Optional)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Faculty Coordinator</span>
                <input
                  id="faculty-coordinator"
                  type="text"
                  value={facultyCoordinator}
                  onChange={(e) => setFacultyCoordinator(e.target.value)}
                  placeholder="e.g. Dr. K. Venkata Rao (SCOPE)"
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Student Coordinators</span>
                <input
                  id="student-coordinator"
                  type="text"
                  value={studentCoordinator}
                  onChange={(e) => setStudentCoordinator(e.target.value)}
                  placeholder="e.g. Rohan Verma · Ananya Nair"
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Official Email</span>
                <input
                  id="official-email"
                  type="email"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  placeholder="e.g. ieeecs@vitap.ac.in"
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Contact Number</span>
                <input
                  id="contact-number"
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="e.g. +91 98480 11223"
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Instagram URL</span>
                <input
                  id="link-instagram"
                  type="url"
                  value={instagramUrl}
                  onChange={(e) => setInstagramUrl(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">LinkedIn URL</span>
                <input
                  id="link-linkedin"
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/company/..."
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Official Website</span>
                <input
                  id="link-website"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://vitap.ac.in/..."
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
                />
              </label>
            </div>
          </section>

          {/* 3. Recruitment Information */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
              Recruitment Information (Optional)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Recruitment Status</span>
                <select
                  id="recruitment-status"
                  value={recruitmentStatus}
                  onChange={(e) => setRecruitmentStatus(e.target.value as ClubRecruitmentStatus)}
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                >
                  {CLUB_RECRUITMENT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Open Date</span>
                <input
                  id="rec-open-date"
                  type="date"
                  value={recruitmentOpenDate}
                  onChange={(e) => setRecruitmentOpenDate(e.target.value)}
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Application Deadline</span>
                <input
                  id="rec-deadline"
                  type="date"
                  value={recruitmentDeadline}
                  onChange={(e) => setRecruitmentDeadline(e.target.value)}
                  className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Eligibility</span>
              <input
                id="rec-eligibility"
                type="text"
                value={eligibility}
                onChange={(e) => setEligibility(e.target.value)}
                placeholder="e.g. All B.Tech (CSE, ECE, IT) & M.Tech · 1st, 2nd & 3rd Year"
                className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Selection Process</span>
              <textarea
                id="rec-process"
                rows={2}
                value={selectionProcess}
                onChange={(e) => setSelectionProcess(e.target.value)}
                placeholder="e.g. 1. Online form & portfolio review · 2. Domain task · 3. Peer interview"
                className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Application Instructions</span>
              <textarea
                id="rec-instructions"
                rows={2}
                value={recruitmentInstructions}
                onChange={(e) => setRecruitmentInstructions(e.target.value)}
                placeholder="Apply using your registered email address or submit the form below."
                className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Official Application Link</span>
              <input
                id="rec-apply-url"
                type="url"
                value={applyUrl}
                onChange={(e) => setApplyUrl(e.target.value)}
                placeholder="https://vitap.ac.in/clubs/.../apply"
                className="h-9 px-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm"
              />
            </label>
          </section>
        </div>

        {/* Sidebar: Publishing Controls */}
        <aside className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md lg:sticky lg:top-20">
          <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-title text-title-lg">Publishing Controls</h2>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-label text-[11px]">
              {existing?.publishState ?? 'New'}
            </span>
          </div>

          <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5 font-body text-body-sm">
            <div className="flex justify-between gap-2">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Format
              </span>
              <span className="font-mono text-mono-sm">Text-Only (No Media)</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Recruitment
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-label text-[10px] ${getRecruitmentBadgeClasses(recruitmentStatus)}`}
              >
                {recruitmentStatus}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEdit ? 'Save & Publish Club' : 'Publish Club'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('Draft')}
              className="w-full h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-50"
            >
              Save as Draft
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="w-full h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
            >
              Preview Card
            </button>
          </div>
        </aside>
      </form>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={name.trim() || 'Untitled Club'}
        subtitle={category || 'Campus Club'}
      >
        <div className="flex flex-col gap-gutter-sm font-body text-body-sm">
          <p>{shortDescription || 'No short summary entered.'}</p>
          <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant space-y-1">
            {facultyCoordinator && (
              <div>
                <strong>Faculty:</strong> {facultyCoordinator}
              </div>
            )}
            {studentCoordinator && (
              <div>
                <strong>Student:</strong> {studentCoordinator}
              </div>
            )}
            {officialEmail && (
              <div>
                <strong>Email:</strong> <span className="font-mono">{officialEmail}</span>
              </div>
            )}
            <div>
              <strong>Recruitment:</strong> {recruitmentStatus}
            </div>
            {eligibility && (
              <div>
                <strong>Eligibility:</strong> {eligibility}
              </div>
            )}
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Close Preview
            </button>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
