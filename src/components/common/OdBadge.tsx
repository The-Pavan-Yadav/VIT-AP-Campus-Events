import { OdStatus } from '../../types';

interface OdBadgeProps {
  status: OdStatus;
  compact?: boolean;
  overlay?: boolean;
}

export function OdBadge({ status, compact = false, overlay = false }: OdBadgeProps) {
  if (status === 'available') {
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-full font-label whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px] leading-3.5' : 'px-gutter-sm py-0.5 text-label-sm'
        } ${
          overlay
            ? 'bg-light-success-container/95 dark:bg-dark-success-container/95 text-light-on-success-container dark:text-dark-on-success-container'
            : 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
        }`}
      >
        <span
          className={`material-symbols-outlined ${compact ? 'text-[11px]' : 'text-[13px]'}`}
          aria-hidden="true"
        >
          verified_user
        </span>
        OD Available
      </span>
    );
  }

  if (status === 'pending') {
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-full font-label whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px] leading-3.5' : 'px-gutter-sm py-0.5 text-label-sm'
        } ${
          overlay
            ? 'bg-light-warning-container/95 dark:bg-dark-warning-container/95 text-light-on-warning-container dark:text-dark-on-warning-container'
            : 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
        }`}
      >
        <span
          className={`material-symbols-outlined ${compact ? 'text-[11px]' : 'text-[13px]'}`}
          aria-hidden="true"
        >
          schedule
        </span>
        OD Pending
      </span>
    );
  }

  if (status === 'not-confirmed') {
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-full font-label whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px] leading-3.5' : 'px-gutter-sm py-0.5 text-label-sm'
        } ${
          overlay
            ? 'bg-light-surface/90 dark:bg-dark-surface/90 border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
            : 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
        }`}
      >
        <span
          className={`material-symbols-outlined ${compact ? 'text-[11px]' : 'text-[13px]'}`}
          aria-hidden="true"
        >
          schedule
        </span>
        {compact ? 'Not Confirmed' : 'OD Not Confirmed'}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-label whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-gutter-sm py-0.5 text-label-sm'
      } ${
        overlay
          ? 'bg-light-surface/90 dark:bg-dark-surface/90 text-light-on-surface-variant dark:text-dark-on-surface-variant'
          : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
      }`}
    >
      No OD
    </span>
  );
}
