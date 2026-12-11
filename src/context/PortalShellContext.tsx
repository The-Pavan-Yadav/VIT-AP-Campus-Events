import React, { createContext, useContext } from 'react';

export interface ShellHeaderMeta {
  title?: string;
  breadcrumb?: string;
  subtitle?: string;
}

export interface PortalShellContextValue {
  shellMode?: 'none' | 'admin' | 'super-admin';
  isSuperAdminShell: boolean;
  routeBase: '/admin' | '/super-admin';
  setHeaderMeta?: (meta: ShellHeaderMeta) => void;
  actionsSlot?: HTMLElement | null;
}

const PortalShellContext = createContext<PortalShellContextValue>({
  shellMode: 'none',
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
