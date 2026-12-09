import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';

export function TermsPage() {
  const { platformSettings } = useAppState();

  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 md:px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1 pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
            Effective · December 2026
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Terms and Conditions
          </h1>
        </div>

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">1. Independent Platform</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {platformSettings.termsSummary}
            </p>
          </section>

          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">2. Event Accuracy &amp; Registration</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Event timings, venues, fee structures, and On Duty (OD) statuses are curated from organizer submissions and official campus notices. Students should verify final circular eligibility directly with event coordinators prior to attendance.
            </p>
          </section>

          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">3. Acceptable Use</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Organizers must submit accurate, non-misleading event listings. Spam submissions, unauthorized scraping, or impersonation of university clubs or faculty offices will result in submission rejection and account suspension.
            </p>
          </section>
        </div>
      </div>
    </PublicLayout>
  );
}
