import {
  browserLocalPersistence,
  onIdTokenChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AUTHORIZED_SUPER_ADMIN_UID, isAuthorizedSuperAdmin } from '../lib/authRoles';
import { isPermanentAuthError, shouldRefreshIdToken } from '../lib/authSession';
import { auth, authPersistenceReady } from '../lib/firebase';
import { invalidatePrivilegedCaches, setCacheActiveUid } from '../lib/firestoreCache';
import { adminSessionApi } from '../lib/superAdminApi';

interface SuperAdminAuthContextValue {
  user: User | null;
  isSuperAdmin: boolean;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInSuperAdmin: (email: string, password: string) => Promise<boolean>;
  signOutSuperAdmin: () => Promise<void>;
  getVerifiedIdToken: (forceRefresh?: boolean) => Promise<string>;
}

const SuperAdminAuthContext = createContext<SuperAdminAuthContextValue | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address for Login ID.';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid Login ID or Password.';
    case 'auth/too-many-requests':
      return 'Too many failed sign-in attempts. Wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Authentication. Check your connection.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export function SuperAdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const signingOutRef = useRef(false);
  const signOutPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let active = true;

    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (!active) return;

      if (!firebaseUser) {
        signingOutRef.current = false;
        invalidatePrivilegedCaches();
        setCacheActiveUid(null);
        setUser(null);
        setIsSuperAdmin(false);
        setLoading(false);
        return;
      }

      if (signingOutRef.current) {
        return;
      }

      try {
        await authPersistenceReady;
        let tokenResult = await firebaseUser.getIdTokenResult(false);
        const initialClaims = tokenResult.claims as Record<string, unknown>;
        if (
          isAuthorizedSuperAdmin(firebaseUser.uid, initialClaims) &&
          shouldRefreshIdToken(tokenResult)
        ) {
          try {
            tokenResult = await firebaseUser.getIdTokenResult(true);
          } catch (refreshErr) {
            if (isPermanentAuthError(refreshErr)) {
              throw refreshErr;
            }
          }
        }
        if (!active) return;

        const authorized = isAuthorizedSuperAdmin(
          firebaseUser.uid,
          tokenResult.claims as Record<string, unknown>,
        );

        if (authorized) {
          setCacheActiveUid(firebaseUser.uid);
        } else {
          invalidatePrivilegedCaches();
          setCacheActiveUid(null);
        }
        setUser(firebaseUser);
        setIsSuperAdmin(authorized);
      } catch (err) {
        if (!active) return;
        if (isPermanentAuthError(err)) {
          await signOut(auth).catch(() => undefined);
          setUser(null);
          setIsSuperAdmin(false);
          setAuthError('Your Super Admin session expired or was revoked. Sign in again.');
        }
      } finally {
        if (active) setLoading(false);
      }
    });

    const refreshSessionIfNeeded = async () => {
      const current = auth.currentUser;
      if (!current || !active) return;
      try {
        const cached = await current.getIdTokenResult(false);
        if (!shouldRefreshIdToken(cached)) return;
        const fresh = await current.getIdTokenResult(true);
        if (!active) return;
        const authorized = isAuthorizedSuperAdmin(
          current.uid,
          fresh.claims as Record<string, unknown>,
        );
        if (!authorized) {
          invalidatePrivilegedCaches();
          setCacheActiveUid(null);
        }
        setIsSuperAdmin(authorized);
      } catch (err) {
        if (isPermanentAuthError(err) && active) {
          await signOut(auth).catch(() => undefined);
          setUser(null);
          setIsSuperAdmin(false);
          setAuthError('Your Super Admin session expired or was revoked. Sign in again.');
        }
      }
    };

    const refreshTimer = window.setInterval(() => {
      void refreshSessionIfNeeded();
    }, 10 * 60 * 1000);

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        void refreshSessionIfNeeded();
      }
    };
    window.addEventListener('online', handleVisibilityOrOnline);
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener('online', handleVisibilityOrOnline);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      unsubscribe();
    };
  }, []);

  const clearAuthError = () => setAuthError(null);

  const signInSuperAdmin = async (email: string, password: string): Promise<boolean> => {
    signingOutRef.current = false;
    setAuthError(null);
    setLoading(true);
    try {
      await authPersistenceReady;
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const tokenResult = await cred.user.getIdTokenResult(true);
      const authorized = isAuthorizedSuperAdmin(
        cred.user.uid,
        tokenResult.claims as Record<string, unknown>,
      );

      if (!authorized) {
        await signOut(auth);
        setUser(null);
        setIsSuperAdmin(false);
        setAuthError(
          cred.user.uid !== AUTHORIZED_SUPER_ADMIN_UID
            ? 'Access denied. Only the single authorized Super Admin account may access this portal.'
            : 'Access denied. The "super_admin" custom claim has not been assigned to this account yet.',
        );
        return false;
      }

      setCacheActiveUid(cred.user.uid);
      setUser(cred.user);
      setIsSuperAdmin(true);
      return true;
    } catch (err) {
      setUser(null);
      setIsSuperAdmin(false);
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const signOutSuperAdmin = async (): Promise<void> => {
    if (signOutPromiseRef.current) {
      return signOutPromiseRef.current;
    }

    const promise = (async () => {
      signingOutRef.current = true;
      const current = auth.currentUser;

      // Record logout audit asynchronously without blocking UI teardown or redirect.
      if (current) {
        void current
          .getIdToken(false)
          .then((token) => adminSessionApi.recordLogout(token))
          .catch(() => undefined);
      }

      invalidatePrivilegedCaches();
      setCacheActiveUid(null);
      setAuthError(null);
      setUser(null);
      setIsSuperAdmin(false);
      setLoading(false);

      await Promise.race([
        signOut(auth).catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    })().finally(() => {
      signOutPromiseRef.current = null;
    });

    signOutPromiseRef.current = promise;
    return promise;
  };

  const getVerifiedIdToken = async (forceRefresh = true): Promise<string> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('Authentication required: No active Super Admin session.');
    }
    const tokenResult = await current.getIdTokenResult(forceRefresh);
    if (
      !isAuthorizedSuperAdmin(
        current.uid,
        tokenResult.claims as Record<string, unknown>,
      )
    ) {
      throw new Error('Forbidden: Verified "super_admin" custom claim required.');
    }
    return current.getIdToken(false);
  };

  return (
    <SuperAdminAuthContext.Provider
      value={{
        user,
        isSuperAdmin,
        loading,
        authError,
        clearAuthError,
        signInSuperAdmin,
        signOutSuperAdmin,
        getVerifiedIdToken,
      }}
    >
      {children}
    </SuperAdminAuthContext.Provider>
  );
}

export function useSuperAdminAuth() {
  const ctx = useContext(SuperAdminAuthContext);
  if (!ctx) {
    throw new Error('useSuperAdminAuth must be used within SuperAdminAuthProvider');
  }
  return ctx;
}
