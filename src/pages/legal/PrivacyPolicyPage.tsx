import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';

export function PrivacyPolicyPage() {
  const { platformSettings } = useAppState();

  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 md:px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1 pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
            Last Updated · December 2026
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Privacy Policy
          </h1>
        </div>

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">1. Information We Collect</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {platformSettings.privacySummary}
            </p>
          </section>

          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">2. How We Use Your Data</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Account details and saved event lists are used strictly to display relevant campus events, track registration deadlines, and deliver optional OD status updates. We never sell or share student information with third-party advertisers.
            </p>
          </section>

          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">3. Data Storage &amp; Security</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              During local frontend preview, preferences and saved bookmarks are stored locally in your browser&apos;s storage. Authenticated backend persistence will enforce least-privilege access rules upon production integration.
            </p>
          </section>

          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">4. Your Rights</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              You can update your interests, clear local preferences, or request removal of submitted event data at any time through your Student Profile or the Contact Us page.
            </p>
          </section>
        </div>
      </div>
    </PublicLayout>
  );
}
