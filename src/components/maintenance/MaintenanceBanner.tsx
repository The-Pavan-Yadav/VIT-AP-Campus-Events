import { DEFAULT_MAINTENANCE_BANNER_MESSAGE } from '../../lib/maintenanceConfig';
import './maintenance.css';

interface MaintenanceBannerProps {
  message?: string;
  /** Optional explicit theme override used only inside Super Admin preview mode. */
  forcedTheme?: 'light' | 'dark';
}

function MaintenanceIcon({ className }: { className: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 flex-none w-4 h-4 ${className}`}
    >
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

/**
 * Slim, calm, non-intrusive system maintenance announcement strip rendered
 * immediately above the public website header. Never shown inside Admin CMS
 * or Super Admin portals.
 */
export function MaintenanceBanner({ message, forcedTheme }: MaintenanceBannerProps) {
  const displayMessage = (message ?? '').trim() || DEFAULT_MAINTENANCE_BANNER_MESSAGE;

  const surfaceClass =
    forcedTheme === 'dark'
      ? 'bg-[#231B0E] border-[#42321A] text-[#FCD385]'
      : forcedTheme === 'light'
        ? 'bg-[#FFF7E6] border-[#F3DFB5] text-[#854D0E]'
        : 'bg-[#FFF7E6] dark:bg-[#231B0E] border-[#F3DFB5] dark:border-[#42321A] text-[#854D0E] dark:text-[#FCD385]';

  const iconClass =
    forcedTheme === 'dark'
      ? 'text-[#FBBF24]'
      : forcedTheme === 'light'
        ? 'text-[#A16207]'
        : 'text-[#A16207] dark:text-[#FBBF24]';

  return (
    <div
      role="status"
      aria-live="polite"
      data-maintenance-banner="true"
      className={`maint-banner-enter w-full border-b pt-[env(safe-area-inset-top)] ${surfaceClass}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-[9px] flex items-center justify-center">
        <div className="inline-flex items-center justify-center gap-2 max-w-full">
          <MaintenanceIcon className={iconClass} />
          <p className="font-body text-[12.5px] sm:text-[13px] font-medium leading-[1.4] tracking-[-0.005em] text-center text-balance break-words">
            {displayMessage}
          </p>
        </div>
      </div>
    </div>
  );
}
