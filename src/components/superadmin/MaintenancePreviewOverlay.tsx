import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { useModalFocusTrap } from '../../hooks/useFocusTrap';
import { MaintenanceConfig } from '../../lib/maintenanceConfig';
import { BrandLogo } from '../common/BrandLogo';
import { FullScreenMaintenancePage } from '../maintenance/FullScreenMaintenancePage';
import { MaintenanceBanner } from '../maintenance/MaintenanceBanner';

interface MaintenancePreviewOverlayProps {
  mode: 'banner' | 'fullscreen' | null;
  config: MaintenanceConfig;
  onClose: () => void;
}

/**
 * Isolated Super Admin preview experience for both Maintenance Banner and
 * Full-Screen Maintenance Mode. Operates entirely in local state with zero
 * database writes, zero URL bypass params, and zero impact on live visitors.
 */
export function MaintenancePreviewOverlay({
  mode,
  config,
  onClose,
}: MaintenancePreviewOverlayProps) {
  const { theme } = useTheme();
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>(theme);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (mode) setPreviewTheme(theme);
  }, [mode, theme]);

  useModalFocusTrap({
    open: Boolean(mode),
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onClose,
    portaled: true,
  });

  if (!mode || typeof document === 'undefined') return null;

  const isDark = previewTheme === 'dark';
  const isMobile = viewport === 'mobile';

  const node = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'banner'
          ? 'Preview Maintenance Banner'
          : 'Preview Full-Screen Maintenance Page'
      }
      className="fixed inset-0 z-[70] flex flex-col bg-[#0F0F12]/95 text-[#F4F4F5] focus:outline-none"
    >
      {/* Preview Toolbar */}
      <div className="shrink-0 px-3 sm:px-5 py-2.5 bg-[#18181B] border-b border-[#27272A] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#3B121B] border border-[#5B202D] font-mono text-[10px] uppercase tracking-wider text-[#F4A1AE] shrink-0">
            Preview Only
          </span>
          <span className="font-label text-[13px] font-medium text-[#F4F4F5] truncate">
            {mode === 'banner' ? 'Maintenance Banner' : 'Full-Screen Maintenance'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Viewport Switcher */}
          <div
            role="group"
            aria-label="Preview viewport size"
            className="inline-flex rounded-md border border-[#2F2F35] bg-[#121214] p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewport === 'desktop'}
              onClick={() => setViewport('desktop')}
              className={`px-2.5 py-1 rounded-[4px] font-label text-[12px] inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E26B78] ${
                viewport === 'desktop'
                  ? 'bg-[#27272A] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
              <span>Desktop</span>
            </button>
            <button
              type="button"
              aria-pressed={viewport === 'mobile'}
              onClick={() => setViewport('mobile')}
              className={`px-2.5 py-1 rounded-[4px] font-label text-[12px] inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E26B78] ${
                viewport === 'mobile'
                  ? 'bg-[#27272A] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                smartphone
              </span>
              <span>Mobile</span>
            </button>
          </div>

          {/* Theme Switcher */}
          <div
            role="group"
            aria-label="Preview color theme"
            className="inline-flex rounded-md border border-[#2F2F35] bg-[#121214] p-0.5"
          >
            <button
              type="button"
              aria-pressed={previewTheme === 'light'}
              onClick={() => setPreviewTheme('light')}
              className={`px-2.5 py-1 rounded-[4px] font-label text-[12px] inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E26B78] ${
                previewTheme === 'light'
                  ? 'bg-[#27272A] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                light_mode
              </span>
              <span>Light</span>
            </button>
            <button
              type="button"
              aria-pressed={previewTheme === 'dark'}
              onClick={() => setPreviewTheme('dark')}
              className={`px-2.5 py-1 rounded-[4px] font-label text-[12px] inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E26B78] ${
                previewTheme === 'dark'
                  ? 'bg-[#27272A] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                dark_mode
              </span>
              <span>Dark</span>
            </button>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-md bg-white text-[#18181B] hover:bg-[#E4E4E7] font-label text-[12px] font-medium inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E26B78]"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              close
            </span>
            <span>Exit Preview</span>
          </button>
        </div>
      </div>

      {/* Preview Canvas */}
      <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6 flex items-start justify-center">
        <div
          className={`w-full overflow-hidden shadow-2xl border border-[#2D2D33] transition-[max-width] duration-200 ${
            isMobile
              ? 'max-w-[390px] rounded-[24px] min-h-[720px]'
              : 'max-w-[1366px] rounded-[12px] min-h-[680px]'
          } ${isDark ? 'bg-[#121214] text-[#F4F4F5]' : 'bg-[#FAF9F6] text-[#18181B]'}`}
        >
          {mode === 'fullscreen' ? (
            <FullScreenMaintenancePage
              config={config}
              forcedTheme={previewTheme}
              previewMode
              mobileFrame={isMobile}
            />
          ) : (
            <div className="flex flex-col min-h-[680px]">
              <MaintenanceBanner
                message={config.maintenanceBannerMessage}
                forcedTheme={previewTheme}
              />
              {/* Simulated public header & homepage hero skeleton (matches live site rhythm) */}
              <div
                className={`h-[60px] px-4 sm:px-6 border-b flex items-center justify-between gap-3 ${
                  isDark
                    ? 'bg-[#18181B] border-[#27272A]'
                    : 'bg-white border-[#E5E2DA]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BrandLogo
                    size="md"
                    rounded="rounded-[7px]"
                    className={`w-7 h-7 sm:w-8 sm:h-8 ${
                      isDark ? 'border-white/15' : 'border-black/10'
                    }`}
                  />
                  <span className="font-title text-[14px] sm:text-[15px] font-semibold tracking-[-0.02em] truncate">
                    {isMobile ? 'VIT AP Events' : 'VIT AP Campus Events'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-[7px] font-label text-[11.5px] font-medium ${
                      isDark
                        ? 'bg-[#4C101B] text-[#FFDADB]'
                        : 'bg-[#FDF2F4] text-[#7C1D2E] border border-[#7C1D2E]/20'
                    }`}
                  >
                    {isMobile ? 'Get App' : 'Get the App'}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-[7px] font-label text-[11.5px] border ${
                      isDark
                        ? 'bg-[#18181B] border-[#27272A] text-[#F4F4F5]'
                        : 'bg-white border-[#E5E2DA] text-[#18181B]'
                    }`}
                  >
                    Log in
                  </span>
                </div>
              </div>

              <div className="flex-1 p-5 sm:p-8 space-y-6">
                <div className="space-y-2 max-w-xl">
                  <span
                    className={`font-mono text-[10.5px] tracking-[0.08em] uppercase ${
                      isDark ? 'text-[#E26B78]' : 'text-[#7C1D2E]'
                    }`}
                  >
                    VIT-AP University · Campus Event Discovery
                  </span>
                  <h3 className="font-display text-[26px] sm:text-[34px] font-semibold tracking-[-0.02em] leading-tight">
                    Your campus. Your opportunities.
                  </h3>
                  <p
                    className={`font-body text-[13.5px] sm:text-[14.5px] ${
                      isDark ? 'text-[#A1A1AA]' : 'text-[#52525B]'
                    }`}
                  >
                    All discovery, search, calendar, clubs, registration, and login features remain
                    completely accessible while this banner is enabled.
                  </p>
                </div>

                <div
                  className={`grid gap-4 ${
                    isMobile ? 'grid-cols-2' : 'grid-cols-4'
                  }`}
                >
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl border p-3 space-y-2.5 ${
                        isDark
                          ? 'bg-[#18181B] border-[#27272A]'
                          : 'bg-white border-[#E5E2DA]'
                      }`}
                    >
                      <div
                        className={`aspect-[4/5] rounded-lg ${
                          isDark ? 'bg-[#222227]' : 'bg-[#F3F1EC]'
                        }`}
                      />
                      <div
                        className={`h-3 w-2/3 rounded ${
                          isDark ? 'bg-[#27272A]' : 'bg-[#E7E4DD]'
                        }`}
                      />
                      <div
                        className={`h-2.5 w-1/2 rounded ${
                          isDark ? 'bg-[#1F1F23]' : 'bg-[#F3F1EC]'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(node, document.body);
}
