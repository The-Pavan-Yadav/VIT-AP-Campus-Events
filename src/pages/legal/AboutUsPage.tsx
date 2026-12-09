import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';

export function AboutUsPage() {
  const { platformSettings } = useAppState();
  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 md:px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm pb-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
            About VIT AP Campus Events
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Everything happening on campus. One place.
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {platformSettings.aboutSummary ||
              'Built for VIT-AP University students to discover workshops, hackathons, cultural showcases, and verified On Duty (OD) details without digging through dozens of WhatsApp groups.'}
          </p>
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Why we built this
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            Every semester, clubs, chapters, and schools across VIT-AP host dozens of high-impact technical labs, hackathons, sports selections, and cultural auditions. Important registration deadlines and OD circular updates often get buried across scattered messaging threads. VIT AP Campus Events brings every verified schedule, venue, prize pool, and OD status into one calm, searchable feed.
          </p>
        </section>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Independence notice
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            VIT AP Campus Events is an independent student-built platform and is not an official university portal of VIT-AP University. Official academic circulars, attendance approvals, and OD authorizations remain governed solely by respective school deans and faculty coordinators.
          </p>
        </section>

        <section className="bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h2 className="font-title text-title-lg text-light-on-primary-container dark:text-dark-on-primary-container">
              Organizing a campus event?
            </h2>
            <p className="font-body text-body-md text-light-on-primary-container/80 dark:text-dark-on-primary-container/80">
              Submit your club or chapter event to reach students across every block.
            </p>
          </div>
          <Link
            to="/submit-event"
            className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shrink-0 text-center"
          >
            Submit an Event
          </Link>
        </section>
      </div>
    </PublicLayout>
  );
}
