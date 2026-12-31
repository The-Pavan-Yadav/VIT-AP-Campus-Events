import { useEffect, useRef, useState } from 'react';
import { BrandLogo } from '../common/BrandLogo';
import {
  DEFAULT_MAINTENANCE_DESCRIPTION,
  DEFAULT_MAINTENANCE_HEADING,
  DEFAULT_MAINTENANCE_STATUS_LABEL,
  DEFAULT_MAINTENANCE_SUPPORTING_TEXT,
  formatExpectedBackIst,
  MaintenanceConfig,
} from '../../lib/maintenanceConfig';
import { useTheme } from '../../context/ThemeContext';
import { MaintenanceIllustration } from './MaintenanceIllustration';

interface FullScreenMaintenancePageProps {
  config: Partial<MaintenanceConfig>;
  onRetry?: () => Promise<MaintenanceConfig | null>;
  checking?: boolean;
  /** Optional explicit theme override used only in Super Admin preview. */
  forcedTheme?: 'light' | 'dark';
  /** True inside Super Admin preview overlay — avoids real network checks or root viewport lock. */
  previewMode?: boolean;
  /** True when rendered inside a narrow mobile preview frame. */
  mobileFrame?: boolean;
}

const RETRY_COOLDOWN_MS = 4000;

export function FullScreenMaintenancePage({
  config,
  onRetry,
  checking = false,
  forcedTheme,
  previewMode = false,
  mobileFrame = false,
}: FullScreenMaintenancePageProps) {
  const { theme, toggleTheme } = useTheme();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [coolingDown, setCoolingDown] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const cooldownRef = useRef<number | null>(null);

  const isDark = forcedTheme ? forcedTheme === 'dark' : theme === 'dark';

  // Periodically check clock once per minute only if an estimate is set so expired estimates hide automatically.
  useEffect(() => {
    if (!config.maintenanceExpectedBackAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [config.maintenanceExpectedBackAt]);

  useEffect(() => {
    return () => {
      if (cooldownRef.current !== null) {
        window.clearTimeout(cooldownRef.current);
      }
    };
  }, []);

  const heading = (config.maintenanceHeading ?? '').trim() || DEFAULT_MAINTENANCE_HEADING;
  const description =
    (config.maintenanceDescription ?? '').trim() || DEFAULT_MAINTENANCE_DESCRIPTION;
  const etaText = formatExpectedBackIst(config.maintenanceExpectedBackAt, nowMs);

  const busy = checking || localBusy;

  const handleRetry = async () => {
    if (busy || coolingDown) return;
    setFeedback(null);

    if (previewMode || !onRetry) {
      setLocalBusy(true);
      window.setTimeout(() => {
        setLocalBusy(false);
        setFeedback('Preview mode — live status revalidation is simulated.');
      }, 450);
      return;
    }

    setLocalBusy(true);
    try {
      const result = await onRetry();
      if (result === null) {
        setFeedback('Unable to check status right now. Please try again in a moment.');
      } else if (result.maintenanceMode === 'fullscreen') {
        setFeedback('Maintenance is still in progress. Please check back shortly.');
      }
    } catch {
      setFeedback('Unable to check status right now. Please try again in a moment.');
    } finally {
      setLocalBusy(false);
      setCoolingDown(true);
      cooldownRef.current = window.setTimeout(() => {
        setCoolingDown(false);
      }, RETRY_COOLDOWN_MS);
    }
  };

  // Explicit color tokens allow crisp light/dark previews independent of <html> class.
  const bgStyle = isDark
    ? {
        backgroundColor: '#121214',
        backgroundImage:
          'radial-gradient(60% 45% at 50% 34%, rgba(124, 29, 46, 0.14) 0%, rgba(18, 18, 20, 0) 72%)',
      }
    : {
        backgroundColor: '#FAF9F6',
        backgroundImage:
          'radial-gradient(60% 45% at 50% 34%, rgba(124, 29, 46, 0.045) 0%, rgba(250, 249, 246, 0) 72%)',
      };

  const textPrimary = isDark ? 'text-[#F4F4F5]' : 'text-[#18181B]';
  const textSecondary = isDark ? 'text-[#A1A1AA]' : 'text-[#52525B]';
  const textMuted = isDark ? 'text-[#71717A]' : 'text-[#71717A]';
  const statusPillClass = isDark
    ? 'bg-[#2A1419]/80 border-[#4A2029] text-[#E26B78]'
    : 'bg-[#F8EEF0] border-[#E8D2D7] text-[#7C1D2E]';
  const etaPillClass = isDark
    ? 'bg-[#18181B] border-[#27272A] text-[#D4D4D8]'
    : 'bg-white border-[#E5E2DA] text-[#3F3F46] shadow-[0_1px_2px_rgba(24,24,27,0.03)]';
  const retryBtnClass = isDark
    ? 'bg-[#E26B78] text-[#2A060D] hover:bg-[#EA818C] shadow-[0_1px_2px_rgba(0,0,0,0.4)]'
    : 'bg-[#7C1D2E] text-white hover:bg-[#6B1827] shadow-[0_2px_8px_rgba(124,29,46,0.18)]';
  const themeBtnClass = isDark
    ? 'border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
    : 'border-[#E5E2DA] bg-white text-[#52525B] hover:text-[#18181B] hover:border-[#CFCAC0]';

  return (
    <div
      style={bgStyle}
      className={`${
        previewMode ? 'min-h-full' : 'min-h-[100dvh]'
      } w-full flex flex-col overflow-x-clip ${textPrimary}`}
    >
      {/* Minimal brand header — no navigation clutter */}
      <header
        className={`w-full shrink-0 pt-[env(safe-area-inset-top)] ${
          mobileFrame ? 'px-5 py-4' : 'px-5 sm:px-8 py-5 sm:py-6'
        }`}
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <BrandLogo
              size="md"
              rounded="rounded-[8px]"
              className={`w-8 h-8 shrink-0 ${
                isDark ? 'border-white/15' : 'border-black/10'
              } shadow-[0_1px_2px_rgba(0,0,0,0.04)]`}
            />
            <span
              className={`font-title text-[14.5px] sm:text-[15px] font-semibold tracking-[-0.02em] truncate ${textPrimary}`}
            >
              VIT AP Campus Events
            </span>
          </div>

          {!forcedTheme && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C1D2E]/50 ${themeBtnClass}`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Calm, centered editorial composition — no outer generic card */}
      <main
        className={`flex-1 flex flex-col items-center justify-center text-center ${
          mobileFrame
            ? 'px-5 pt-2 pb-10'
            : 'px-5 sm:px-8 pt-2 pb-12 sm:pb-16 pb-[max(2.5rem,env(safe-area-inset-bottom))]'
        }`}
      >
        <div className="w-full max-w-[520px] mx-auto flex flex-col items-center">
          {/* Art-directed animated calendar illustration */}
          <div className={mobileFrame ? 'w-[225px] mb-2.5' : 'w-[236px] sm:w-[278px] mb-3 sm:mb-3.5'}>
            <MaintenanceIllustration dark={isDark} />
          </div>

          {/* Refined status label */}
          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border font-mono text-[11px] font-medium tracking-[0.08em] uppercase ${
              mobileFrame ? 'mb-4' : 'mb-4 sm:mb-5'
            } ${statusPillClass}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isDark ? 'bg-[#E26B78]' : 'bg-[#7C1D2E]'
              }`}
              aria-hidden="true"
            />
            <span>{DEFAULT_MAINTENANCE_STATUS_LABEL}</span>
          </div>

          {/* Display heading */}
          <h1
            className={`font-display font-semibold tracking-[-0.03em] text-balance break-words max-w-[16ch] ${
              mobileFrame
                ? 'text-[31px] leading-[1.12] mb-3.5'
                : 'text-[32px] sm:text-[42px] md:text-[46px] leading-[1.1] mb-3.5 sm:mb-4'
            } ${textPrimary}`}
          >
            {heading}
          </h1>

          {/* Reassuring description */}
          <p
            className={`font-body text-balance break-words max-w-[44ch] ${
              mobileFrame
                ? 'text-[14.5px] leading-[1.6]'
                : 'text-[15px] sm:text-[16px] leading-[1.62]'
            } ${textSecondary}`}
          >
            {description}
          </p>

          {/* Optional IST restoration estimate (hidden when unset or expired) */}
          {etaText && (
            <div
              className={`mt-5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border font-label text-[12.5px] sm:text-[13px] font-medium ${etaPillClass}`}
            >
              <span
                className={`material-symbols-outlined text-[15px] shrink-0 ${
                  isDark ? 'text-[#E26B78]' : 'text-[#7C1D2E]'
                }`}
                aria-hidden="true"
              >
                schedule
              </span>
              <span>{etaText}</span>
            </div>
          )}

          {/* Primary action */}
          <div className="mt-7 sm:mt-8 flex flex-col items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => void handleRetry()}
              disabled={busy || coolingDown}
              className={`inline-flex items-center justify-center gap-2 h-11 min-w-[152px] px-6 rounded-[10px] font-label text-[14px] font-medium tracking-[-0.01em] transition-[background-color,opacity,transform,box-shadow] duration-150 active:scale-[0.98] disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                isDark
                  ? 'focus-visible:ring-[#E26B78] focus-visible:ring-offset-[#121214]'
                  : 'focus-visible:ring-[#7C1D2E] focus-visible:ring-offset-[#FAF9F6]'
              } ${retryBtnClass}`}
            >
              <span
                className={`material-symbols-outlined text-[17px] ${busy ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
              <span>{busy ? 'Checking...' : 'Try Again'}</span>
            </button>

            <div aria-live="polite" className="min-h-[18px] flex items-center justify-center">
              {feedback ? (
                <p
                  className={`font-body text-[12.5px] leading-[1.45] max-w-[40ch] ${
                    isDark ? 'text-[#D4D4D8]' : 'text-[#52525B]'
                  }`}
                >
                  {feedback}
                </p>
              ) : (
                <p className={`font-body text-[12.5px] leading-[1.45] ${textMuted}`}>
                  {DEFAULT_MAINTENANCE_SUPPORTING_TEXT}
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
