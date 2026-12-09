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
      'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary',
    'Closing Soon':
      'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container',
    Upcoming:
      'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant',
    'Registration Closed':
      'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
    Completed:
      'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant',
    Cancelled:
      'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full font-label whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px] leading-3.5' : 'px-gutter-sm py-0.5 text-label-sm'
      } ${styles[status]}`}
    >
      {status}
    </span>
  );
}
