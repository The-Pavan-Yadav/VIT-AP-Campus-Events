import { useAppState } from '../../context/AppStateContext';

export function ToastBanner() {
  const { toast } = useAppState();
  if (!toast) return null;

  // High-contrast semantic icon colors against the inverse surface in both light (dark toast) and dark (light toast) modes.
  const iconColor =
    toast.tone === 'error'
      ? 'text-dark-error dark:text-light-error'
      : 'text-dark-on-success-container dark:text-success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(68px+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 sm:left-auto right-4 md:right-6 max-w-[calc(100vw-2rem)] sm:max-w-md z-50 px-gutter-md py-gutter-sm rounded-md bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface border border-white/10 dark:border-black/10 shadow-lg flex items-center gap-gutter-sm transition-all duration-surface-enter"
    >
      <span
        className={`material-symbols-outlined text-[18px] shrink-0 ${iconColor}`}
        aria-hidden="true"
      >
        {toast.tone === 'error' ? 'error' : 'check_circle'}
      </span>
      <span className="font-label text-label-md leading-snug break-words">{toast.message}</span>
    </div>
  );
}
