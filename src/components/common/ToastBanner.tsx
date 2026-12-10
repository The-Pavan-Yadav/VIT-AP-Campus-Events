import { useAppState } from '../../context/AppStateContext';

export function ToastBanner() {
  const { toast } = useAppState();
  if (!toast) return null;

  const iconColor =
    toast.tone === 'error'
      ? 'text-light-error dark:text-dark-error'
      : 'text-light-primary dark:text-dark-primary';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 md:bottom-6 left-4 sm:left-auto right-4 md:right-6 max-w-[calc(100vw-2rem)] sm:max-w-md z-50 px-gutter-md py-gutter-sm rounded-md bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-lg flex items-center gap-gutter-sm transition-all duration-surface-enter"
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
