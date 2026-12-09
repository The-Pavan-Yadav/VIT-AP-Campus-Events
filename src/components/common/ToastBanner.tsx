import { useAppState } from '../../context/AppStateContext';

export function ToastBanner() {
  const { toast } = useAppState();
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 px-gutter-md py-gutter-sm rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-md flex items-center gap-gutter-sm transition-all duration-surface-enter"
    >
      <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
        {toast.tone === 'error' ? 'error' : 'check_circle'}
      </span>
      <span className="font-label text-label-md">{toast.message}</span>
    </div>
  );
}
