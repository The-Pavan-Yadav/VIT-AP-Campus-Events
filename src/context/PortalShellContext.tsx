import React, { createContext, useContext } from 'react';

interface PortalShellContextValue {
  isSuperAdminShell: boolean;
  routeBase: '/admin' | '/super-admin';
}

const PortalShellContext = createContext<PortalShellContextValue>({
  isSuperAdminShell: false,
  routeBase: '/admin',
});

export function PortalShellProvider({
  value,
  children,
}: {
  value: PortalShellContextValue;
  children: React.ReactNode;
}) {
  return (
    <PortalShellContext.Provider value={value}>
      {children}
    </PortalShellContext.Provider>
  );
}

export function usePortalShell(): PortalShellContextValue {
  return useContext(PortalShellContext);
}
