import { EventLifecycleStatus } from '../../types';

export function LifecycleBadge({
  status,
  compact = false,
}: {
  status: EventLifecycleStatus;
  compact?: boolean;
}) {
  const styles: Record<EventLifecycleStatus, string> = {
    'Happening Today':
      'bg-light-primary-container dark:bg-dark-primary-container border-light-primary/25 dark:border-dark-primary/30 text-light-primary dark:text-dark-primary',
    'Closing Soon':
      'bg-light-warning-container/80 dark:bg-dark-warning-container/80 border-warning/25 dark:border-dark-on-warning-container/25 text-light-on-warning-container dark:text-dark-on-warning-container',
    Upcoming:
      'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'Registration Closed':
      'bg-light-error-container/80 dark:bg-dark-error-container/80 border-light-error/20 dark:border-dark-error/25 text-light-on-error-container dark:text-dark-on-error-container',
    Completed:
      'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant',
    Cancelled:
      'bg-light-error-container/80 dark:bg-dark-error-container/80 border-light-error/20 dark:border-dark-error/25 text-light-on-error-container dark:text-dark-on-error-container',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-label font-medium whitespace-nowrap shrink-0 border ${
        compact
          ? 'px-2 py-0.5 text-[10.5px] leading-[14px]'
          : 'px-2 py-0.5 text-[11.5px] leading-4'
      } ${styles[status]}`}
    >
      {status === 'Happening Today' && (
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
        />
      )}
      {status}
    </span>
  );
}
