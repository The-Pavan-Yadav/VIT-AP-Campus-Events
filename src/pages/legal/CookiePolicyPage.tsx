import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';

export function CookiePolicyPage() {
  const { platformSettings, showToast } = useAppState();

  const handleReset = () => {
    try {
      localStorage.removeItem('vitap-theme');
      showToast('Theme preferences cleared', 'success');
    } catch {
      showToast('Unable to access browser storage', 'error');
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 md:px-gutter-lg py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1 pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
            Storage &amp; Preferences
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Cookie Policy
          </h1>
        </div>

        <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">1. Essential Storage Only</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {platformSettings.cookieSummary ||
                'VIT AP Campus Events uses minimal browser storage strictly to remember your light/dark theme and authenticated Firebase session continuity.'}
            </p>
          </section>

          <section className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg">2. Zero Advertising Trackers</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              We do not load third-party ad pixels, cross-site behavioral trackers, or marketing analytics cookies.
            </p>
          </section>

          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-lg">3. Managing Preferences</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              You may clear all locally stored preferences and bookmarks at any time below.
            </p>
            <div>
              <button
                type="button"
                onClick={handleReset}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:border-light-outline dark:hover:border-dark-outline"
              >
                Clear Local Preferences
              </button>
            </div>
          </section>
        </div>
      </div>
    </PublicLayout>
  );
}
