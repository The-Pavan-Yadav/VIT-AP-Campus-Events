import { useState } from 'react';
import { useAppState } from '../../context/AppStateContext';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { superAdminApi } from '../../lib/superAdminApi';
import { MaintenanceMode, PlatformSettings } from '../../types';
import { MaintenanceConfirmModal } from './MaintenanceConfirmModal';
import { ToggleSwitch } from './ToggleSwitch';

interface GlobalGovernanceFlagsProps {
  /** Optional busy-state callback for parent sections. */
  disabled?: boolean;
}

/**
 * Single authoritative Global Governance Flags control group shared identically
 * between Super Admin Dashboard and Global Settings.
 *
 * Contains EXACTLY three controls:
 * 1. Public Event Intake Open
 * 2. Maintenance Banner (mutually exclusive with Full-Screen)
 * 3. Full-Screen Maintenance Mode (requires confirmation dialog before enabling)
 */
export function GlobalGovernanceFlags({ disabled = false }: GlobalGovernanceFlagsProps) {
  const { platformSettings, updatePlatformSettings, showToast } = useAppState();
  const { getVerifiedIdToken } = useSuperAdminAuth();
  const [busyKey, setBusyKey] = useState<'intake' | 'banner' | 'fullscreen' | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isBusy = disabled || busyKey !== null;

  const commitPatch = async (
    key: 'intake' | 'banner' | 'fullscreen',
    patch: Partial<PlatformSettings>,
    successMsg: string,
  ) => {
    setBusyKey(key);
    try {
      const idToken = await getVerifiedIdToken(false);
      await superAdminApi.updatePlatformSettings(idToken, patch);
      await updatePlatformSettings(patch, { syncRemote: false });
      showToast(successMsg, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to update governance setting',
        'error',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMaintenanceSwitch = (target: MaintenanceMode, enabled: boolean) => {
    if (target === 'fullscreen' && enabled) {
      setConfirmOpen(true);
      return;
    }
    const nextMode: MaintenanceMode = enabled ? target : 'off';
    const message =
      nextMode === 'banner'
        ? 'Maintenance banner enabled'
        : 'Maintenance mode disabled';
    void commitPatch(target === 'fullscreen' ? 'fullscreen' : 'banner', { maintenanceMode: nextMode }, message);
  };

  const handleConfirmFullscreen = async () => {
    await commitPatch(
      'fullscreen',
      { maintenanceMode: 'fullscreen' },
      'Full-Screen Maintenance Mode enabled',
    );
    setConfirmOpen(false);
  };

  return (
    <>
      <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
        {/* 1. Public Event Intake Open */}
        <div className="py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="gov-flag-intake"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface cursor-pointer block"
            >
              Public Event Intake Open
            </label>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Allow verified VIT-AP student clubs to submit events.
            </p>
          </div>
          <ToggleSwitch
            id="gov-flag-intake"
            checked={platformSettings.studentSubmissionsOpen}
            disabled={isBusy}
            label="Public Event Intake Open"
            onChange={(next) =>
              void commitPatch(
                'intake',
                { studentSubmissionsOpen: next },
                next ? 'Public event intake opened' : 'Public event intake paused',
              )
            }
          />
        </div>

        {/* 2. Maintenance Banner */}
        <div className="py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="gov-flag-banner"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface cursor-pointer block"
            >
              Maintenance Banner
            </label>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Display a maintenance notice while keeping the website accessible.
            </p>
          </div>
          <ToggleSwitch
            id="gov-flag-banner"
            checked={platformSettings.maintenanceMode === 'banner'}
            disabled={isBusy}
            label="Maintenance Banner"
            onChange={(next) => handleMaintenanceSwitch('banner', next)}
          />
        </div>

        {/* 3. Full-Screen Maintenance Mode */}
        <div className="py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="gov-flag-fullscreen"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface cursor-pointer block"
            >
              Full-Screen Maintenance Mode
            </label>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Temporarily restrict public website access during maintenance.
            </p>
          </div>
          <ToggleSwitch
            id="gov-flag-fullscreen"
            checked={platformSettings.maintenanceMode === 'fullscreen'}
            disabled={isBusy}
            label="Full-Screen Maintenance Mode"
            onChange={(next) => handleMaintenanceSwitch('fullscreen', next)}
          />
        </div>
      </div>

      <MaintenanceConfirmModal
        open={confirmOpen}
        busy={busyKey === 'fullscreen'}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmFullscreen()}
      />
    </>
  );
}
