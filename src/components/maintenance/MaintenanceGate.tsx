import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { isMaintenanceExemptPath } from '../../lib/maintenanceConfig';
import { FullScreenMaintenancePage } from './FullScreenMaintenancePage';

/**
 * Intercepts public & student-facing routes when Full-Screen Maintenance Mode
 * is active, keeping the requested URL intact so normal navigation resumes
 * immediately once maintenance ends.
 *
 * Exempt routes (Admin CMS, Super Admin Portal, login pages, and Firebase auth
 * action callbacks) are never blocked.
 */
export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const {
    platformSettings,
    maintenanceResolved,
    maintenanceChecking,
    refreshMaintenanceConfig,
  } = useAppState();

  if (isMaintenanceExemptPath(pathname)) {
    return <>{children}</>;
  }

  // Prevent normal homepage from briefly flashing before initial maintenance status resolves.
  if (!maintenanceResolved) {
    return (
      <div
        aria-busy="true"
        className="min-h-[100dvh] w-full bg-light-background dark:bg-dark-background"
      />
    );
  }

  if (platformSettings.maintenanceMode === 'fullscreen') {
    return (
      <FullScreenMaintenancePage
        config={platformSettings}
        checking={maintenanceChecking}
        onRetry={() => refreshMaintenanceConfig({ bypassCache: true })}
      />
    );
  }

  return <>{children}</>;
}
