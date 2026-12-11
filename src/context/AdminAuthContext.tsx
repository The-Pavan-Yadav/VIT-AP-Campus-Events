import {
  browserLocalPersistence,
  onIdTokenChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { isAuthorizedAdmin, isAuthorizedSuperAdmin } from '../lib/authRoles';
import {
  evaluateAdminProfileSnapshot,
  isPermanentAuthError,
  isTransientFirestoreError,
  shouldRefreshIdToken,
} from '../lib/authSession';
import { auth, authPersistenceReady, db } from '../lib/firebase';
import { adminSessionApi } from '../lib/superAdminApi';
import { AdminAccount } from '../types';

export interface ActiveAdminProfile {
  uid: string;
  id: string;
  name: string;
  email: string;
  role: AdminAccount['role'] | 'Super Admin';
  department: string;
  status: 'Active' | 'Suspended';
  initials: string;
  isSuperAdmin: boolean;
}

interface AdminAuthContextValue {
  user: User | null;
  isAdmin: boolean;
  adminProfile: ActiveAdminProfile | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInAdmin: (email: string, password: string) => Promise<boolean>;
  signOutAdmin: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

function computeInitials(name: string, fallback = 'AD'): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function mapFirebaseAdminAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid administrator email address.';
    case 'auth/user-disabled':
      return 'This administrator account has been suspended or disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid administrator email or password.';
    case 'auth/too-many-requests':
      return 'Too many failed sign-in attempts. Wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Authentication.';
    default:
      return err instanceof Error ? err.message : 'Administrator authentication failed.';
  }
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminProfile, setAdminProfile] = useState<ActiveAdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const adminProfileRef = useRef<ActiveAdminProfile | null>(null);
  adminProfileRef.current = adminProfile;
  const clearProfileListenerRef = useRef<() => void>(() => undefined);
  const signingOutRef = useRef(false);
  const signOutPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribeProfile: (() => void) | null = null;
    let watchedUid: string | null = null;

    const clearProfileListener = () => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      watchedUid = null;
    };
    clearProfileListenerRef.current = clearProfileListener;

    const revokeSession = async (message: string) => {
      clearProfileListener();
      if (!active) return;
      setAuthError(message);
      setUser(null);
      setIsAdmin(false);
      setAdminProfile(null);
      setLoading(false);
      await signOut(auth).catch(() => undefined);
    };

    const unsubscribeAuth = onIdTokenChanged(auth, async (firebaseUser) => {
      if (!active) return;

      if (!firebaseUser) {
        signingOutRef.current = false;
        clearProfileListener();
        setUser(null);
        setIsAdmin(false);
        setAdminProfile(null);
        setLoading(false);
        return;
      }

      if (signingOutRef.current) {
        return;
      }

      try {
        await authPersistenceReady;
        let tokenResult = await firebaseUser.getIdTokenResult(false);
        let claims = tokenResult.claims as Record<string, unknown>;
        if (!isAuthorizedAdmin(firebaseUser.uid, claims) || shouldRefreshIdToken(tokenResult)) {
          try {
            tokenResult = await firebaseUser.getIdTokenResult(true);
            claims = tokenResult.claims as Record<string, unknown>;
          } catch (refreshErr) {
            if (isPermanentAuthError(refreshErr)) {
              throw refreshErr;
            }
            // Keep cached tokenResult when offline/transient network failure occurs.
          }
        }
        if (!active) return;

        const isSuper = isAuthorizedSuperAdmin(firebaseUser.uid, claims);
        const authorized = isAuthorizedAdmin(firebaseUser.uid, claims);

        if (!authorized) {
          clearProfileListener();
          setUser(firebaseUser);
          setIsAdmin(false);
          setAdminProfile(null);
          setLoading(false);
          return;
        }

        if (isSuper) {
          clearProfileListener();
          const displayName = firebaseUser.displayName || 'Super Admin';
          setUser(firebaseUser);
          setIsAdmin(true);
          setAdminProfile({
            uid: firebaseUser.uid,
            id: 'SUPER-ADMIN',
            name: displayName,
            email: firebaseUser.email ?? '',
            role: 'Super Admin',
            department: 'Platform Governance',
            status: 'Active',
            initials: computeInitials(displayName, 'SA'),
            isSuperAdmin: true,
          });
          setLoading(false);
          return;
        }

        // Keep existing authenticated user active during token refreshes for the same UID.
        setUser(firebaseUser);
        setIsAdmin(true);

        if (watchedUid === firebaseUser.uid && unsubscribeProfile) {
          setLoading(false);
          return;
        }

        clearProfileListener();
        watchedUid = firebaseUser.uid;

        // Real-time watch ensures confirmed suspension or deletion revokes access
        // without terminating sessions on transient Firestore errors or cache misses.
        unsubscribeProfile = onSnapshot(
          doc(db, 'admins', firebaseUser.uid),
          async (snap) => {
            if (!active) return;
            const data = snap.exists() ? (snap.data() as Partial<AdminAccount>) : undefined;
            const verdict = evaluateAdminProfileSnapshot(
              snap.exists(),
              snap.metadata.fromCache,
              data?.status,
            );
            if (verdict.revoked) {
              await revokeSession(
                verdict.reason ?? 'Your administrator account is suspended or no longer active.',
              );
              return;
            }
            if (!snap.exists()) {
              // Stale cache miss while offline/syncing: keep session alive and await server snapshot.
              if (!adminProfileRef.current) {
                const fallbackName = firebaseUser.displayName || 'Campus Administrator';
                setAdminProfile({
                  uid: firebaseUser.uid,
                  id: firebaseUser.uid,
                  name: fallbackName,
                  email: firebaseUser.email || '',
                  role: 'Events Moderator',
                  department: 'Campus Events',
                  status: 'Active',
                  initials: computeInitials(fallbackName, 'AD'),
                  isSuperAdmin: false,
                });
              }
              setLoading(false);
              return;
            }

            const name = data?.name || firebaseUser.displayName || 'Campus Administrator';
            setUser(firebaseUser);
            setIsAdmin(true);
            setAdminProfile({
              uid: firebaseUser.uid,
              id: data?.id || firebaseUser.uid,
              name,
              email: data?.email || firebaseUser.email || '',
              role: data?.role || 'Events Moderator',
              department: data?.department || 'Campus Events',
              status: 'Active',
              initials: computeInitials(name, 'AD'),
              isSuperAdmin: false,
            });
            setLoading(false);
          },
          async (firestoreErr) => {
            if (!active) return;
            if (!isTransientFirestoreError(firestoreErr)) {
              try {
                const freshToken = await firebaseUser.getIdTokenResult(true);
                if (!active) return;
                if (
                  !isAuthorizedAdmin(
                    firebaseUser.uid,
                    freshToken.claims as Record<string, unknown>,
                  )
                ) {
                  await revokeSession('Your administrator access has been revoked.');
                  return;
                }
              } catch (tokenErr) {
                if (isPermanentAuthError(tokenErr)) {
                  await revokeSession('Your administrator session expired or was revoked.');
                  return;
                }
              }
            }

            // Preserve verified Firebase Auth session on transient Firestore errors (e.g. unavailable/quota).
            if (!adminProfileRef.current) {
              const fallbackName = firebaseUser.displayName || 'Campus Administrator';
              setAdminProfile({
                uid: firebaseUser.uid,
                id: firebaseUser.uid,
                name: fallbackName,
                email: firebaseUser.email || '',
                role: 'Events Moderator',
                department: 'Campus Events',
                status: 'Active',
                initials: computeInitials(fallbackName, 'AD'),
                isSuperAdmin: false,
              });
            }
            setUser(firebaseUser);
            setIsAdmin(true);
            setLoading(false);
          },
        );
      } catch (err) {
        if (!active) return;
        if (isPermanentAuthError(err)) {
          await revokeSession('Your administrator session expired or was revoked. Sign in again.');
          return;
        }
        // Transient network error reading token: preserve current session state and stop loading spinner.
        setLoading(false);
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
        if (!isAuthorizedAdmin(current.uid, fresh.claims as Record<string, unknown>)) {
          await revokeSession('Your administrator access is no longer authorized.');
        }
      } catch (err) {
        if (isPermanentAuthError(err)) {
          await revokeSession('Your administrator session expired or was revoked. Sign in again.');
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
      clearProfileListener();
      unsubscribeAuth();
    };
  }, []);

  const clearAuthError = () => setAuthError(null);

  const recordAdminLoginAudit = async (idToken: string): Promise<void> => {
    try {
      await adminSessionApi.recordLogin(idToken);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isAuthRejection =
        msg.includes('401') ||
        msg.includes('403') ||
        msg.toLowerCase().includes('forbidden') ||
        msg.toLowerCase().includes('unauthorized');
      if (isAuthRejection) {
        throw err;
      }
      // Transient backend/network/quota failures must not terminate an authenticated session.
    }
  };

  const signInAdmin = async (email: string, password: string): Promise<boolean> => {
    signingOutRef.current = false;
    setAuthError(null);
    setLoading(true);
    try {
      await authPersistenceReady;
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const tokenResult = await cred.user.getIdTokenResult(true);
      const claims = tokenResult.claims as Record<string, unknown>;
      const isSuper = isAuthorizedSuperAdmin(cred.user.uid, claims);
      const authorized = isAuthorizedAdmin(cred.user.uid, claims);

      if (!authorized) {
        await signOut(auth);
        setUser(null);
        setIsAdmin(false);
        setAdminProfile(null);
        setAuthError(
          'Access denied. Only active, authorized campus administrators may sign in here.',
        );
        return false;
      }

      if (isSuper) {
        const idToken = await cred.user.getIdToken(false);
        await recordAdminLoginAudit(idToken);
        const displayName = cred.user.displayName || 'Super Admin';
        setUser(cred.user);
        setIsAdmin(true);
        setAdminProfile({
          uid: cred.user.uid,
          id: 'SUPER-ADMIN',
          name: displayName,
          email: cred.user.email ?? email.trim(),
          role: 'Super Admin',
          department: 'Platform Governance',
          status: 'Active',
          initials: computeInitials(displayName, 'SA'),
          isSuperAdmin: true,
        });
        return true;
      }

      let data: Partial<AdminAccount> | null = null;
      const readAdminProfileWithTokenSync = async () => {
        try {
          return await getDoc(doc(db, 'admins', cred.user.uid));
        } catch (err) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code === 'permission-denied') {
            await cred.user.getIdToken(true);
            await new Promise((r) => window.setTimeout(r, 250));
            return await getDoc(doc(db, 'admins', cred.user.uid));
          }
          throw err;
        }
      };

      try {
        const snap = await readAdminProfileWithTokenSync();
        if (!snap.exists()) {
          if (!snap.metadata.fromCache) {
            await signOut(auth);
            setUser(null);
            setIsAdmin(false);
            setAdminProfile(null);
            setAuthError(
              'Your administrator account is suspended or inactive. Contact the Super Admin.',
            );
            return false;
          }
        } else {
          data = snap.data() as Partial<AdminAccount>;
          if (data.status !== 'Active') {
            await signOut(auth);
            setUser(null);
            setIsAdmin(false);
            setAdminProfile(null);
            setAuthError(
              'Your administrator account is suspended or inactive. Contact the Super Admin.',
            );
            return false;
          }
        }
      } catch (profileErr) {
        if (!isTransientFirestoreError(profileErr)) {
          throw profileErr;
        }
      }

      const idToken = await cred.user.getIdToken(false);
      await recordAdminLoginAudit(idToken);

      const name = data?.name || cred.user.displayName || 'Campus Administrator';
      setUser(cred.user);
      setIsAdmin(true);
      setAdminProfile({
        uid: cred.user.uid,
        id: data?.id || cred.user.uid,
        name,
        email: data?.email || cred.user.email || email.trim(),
        role: data?.role || 'Events Moderator',
        department: data?.department || 'Campus Events',
        status: 'Active',
        initials: computeInitials(name, 'AD'),
        isSuperAdmin: false,
      });
      return true;
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      setUser(null);
      setIsAdmin(false);
      setAdminProfile(null);
      setAuthError(mapFirebaseAdminAuthError(err));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const signOutAdmin = async (): Promise<void> => {
    if (signOutPromiseRef.current) {
      return signOutPromiseRef.current;
    }

    const promise = (async () => {
      signingOutRef.current = true;
      const current = auth.currentUser;

      // Dispatch audit log asynchronously so logout UI and Firebase signOut never wait on network/Firestore.
      if (current) {
        void current
          .getIdToken(false)
          .then((token) => adminSessionApi.recordLogout(token))
          .catch(() => undefined);
      }

      // Immediately terminate active Firestore profile watchers and clear React state.
      clearProfileListenerRef.current();
      setAuthError(null);
      setUser(null);
      setIsAdmin(false);
      setAdminProfile(null);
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

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        isAdmin,
        adminProfile,
        loading,
        authError,
        clearAuthError,
        signInAdmin,
        signOutAdmin,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
