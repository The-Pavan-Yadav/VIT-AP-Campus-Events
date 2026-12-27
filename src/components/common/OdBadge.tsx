import { OdStatus } from '../../types';

interface OdBadgeProps {
  status: OdStatus;
  compact?: boolean;
  overlay?: boolean;
}

export function OdBadge({ status, compact = false, overlay = false }: OdBadgeProps) {
  const sizeClass = compact
    ? 'px-2 py-0.5 text-[10.5px] leading-[14px]'
    : 'px-2 py-0.5 text-[11.5px] leading-4';
  const iconSize = compact ? 'text-[11.5px]' : 'text-[13px]';

  if (status === 'available') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full font-label font-medium whitespace-nowrap shrink-0 border ${sizeClass} ${
          overlay
            ? 'bg-light-success-container/95 dark:bg-dark-success-container/95 border-success/25 dark:border-dark-on-success-container/25 text-light-on-success-container dark:text-dark-on-success-container'
            : 'bg-light-success-container/80 dark:bg-dark-success-container/80 border-success/20 dark:border-dark-on-success-container/20 text-light-on-success-container dark:text-dark-on-success-container'
        }`}
      >
        <span className={`material-symbols-outlined ${iconSize}`} aria-hidden="true">
          verified_user
        </span>
        OD Available
      </span>
    );
  }

  if (status === 'none') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full font-label font-medium whitespace-nowrap shrink-0 border ${sizeClass} ${
          overlay
            ? 'bg-light-surface/95 dark:bg-dark-surface/95 border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
            : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
        }`}
      >
        No OD
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-label font-medium whitespace-nowrap shrink-0 border ${sizeClass} ${
        overlay
          ? 'bg-light-surface/95 dark:bg-dark-surface/95 border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
          : 'bg-light-warning-container/80 dark:bg-dark-warning-container/80 border-warning/25 dark:border-dark-on-warning-container/25 text-light-on-warning-container dark:text-dark-on-warning-container'
      }`}
    >
      <span className={`material-symbols-outlined ${iconSize}`} aria-hidden="true">
        schedule
      </span>
      {compact ? 'Not Confirmed' : 'OD Not Confirmed'}
    </span>
  );
}
