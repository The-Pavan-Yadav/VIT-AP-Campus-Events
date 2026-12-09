import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading } = useAdminAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background p-6">
        <div className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
          <span className="w-4 h-4 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin" />
          <span className="font-label text-label-md">
            Verifying Administrator credentials...
          </span>
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{
          from: location.pathname,
          unauthorized: Boolean(user && !isAdmin),
        }}
      />
    );
  }

  return <>{children}</>;
}
