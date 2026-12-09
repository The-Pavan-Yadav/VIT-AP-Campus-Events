import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { isAuthorizedAdmin, isAuthorizedSuperAdmin } from '../lib/authRoles';
import { auth, db } from '../lib/firebase';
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

  useEffect(() => {
    let active = true;
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      if (!active) return;

      if (!firebaseUser) {
        setUser(null);
        setIsAdmin(false);
        setAdminProfile(null);
        setLoading(false);
        return;
      }

      try {
        const tokenResult = await firebaseUser.getIdTokenResult(false);
        if (!active) return;

        const claims = tokenResult.claims as Record<string, unknown>;
        const isSuper = isAuthorizedSuperAdmin(firebaseUser.uid, claims);
        const authorized = isAuthorizedAdmin(firebaseUser.uid, claims);

        if (!authorized) {
          setUser(firebaseUser);
          setIsAdmin(false);
          setAdminProfile(null);
          setLoading(false);
          return;
        }

        if (isSuper) {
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

        // Real-time watch ensures suspension or deletion immediately revokes client access.
        unsubscribeProfile = onSnapshot(
          doc(db, 'admins', firebaseUser.uid),
          async (snap) => {
            if (!active) return;
            const data = snap.exists() ? (snap.data() as Partial<AdminAccount>) : null;
            if (!data || data.status !== 'Active') {
              setAuthError('Your administrator account is suspended or no longer active.');
              setUser(null);
              setIsAdmin(false);
              setAdminProfile(null);
              setLoading(false);
              await signOut(auth).catch(() => undefined);
              return;
            }

            const name = data.name || firebaseUser.displayName || 'Campus Administrator';
            setUser(firebaseUser);
            setIsAdmin(true);
            setAdminProfile({
              uid: firebaseUser.uid,
              id: data.id || firebaseUser.uid,
              name,
              email: data.email || firebaseUser.email || '',
              role: data.role || 'Events Moderator',
              department: data.department || 'Campus Events',
              status: data.status,
              initials: computeInitials(name, 'AD'),
              isSuperAdmin: false,
            });
            setLoading(false);
          },
          () => {
            if (!active) return;
            setUser(null);
            setIsAdmin(false);
            setAdminProfile(null);
            setLoading(false);
          },
        );
      } catch {
        if (!active) return;
        setUser(null);
        setIsAdmin(false);
        setAdminProfile(null);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      if (unsubscribeProfile) unsubscribeProfile();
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
      if (isAuthRejection || !import.meta.env.DEV) {
        throw err;
      }
      // In local Vite dev (`npm run dev` without companion `:8787`), Firebase Auth custom claims
      // and Firestore `admins/{uid}.status === 'Active'` have already verified access.
    }
  };

  const signInAdmin = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    setLoading(true);
    try {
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

      const snap = await getDoc(doc(db, 'admins', cred.user.uid));
      const data = snap.exists() ? (snap.data() as Partial<AdminAccount>) : null;
      if (!data || data.status !== 'Active') {
        await signOut(auth);
        setUser(null);
        setIsAdmin(false);
        setAdminProfile(null);
        setAuthError(
          'Your administrator account is suspended or inactive. Contact the Super Admin.',
        );
        return false;
      }

      const idToken = await cred.user.getIdToken(false);
      await recordAdminLoginAudit(idToken);

      const name = data.name || cred.user.displayName || 'Campus Administrator';
      setUser(cred.user);
      setIsAdmin(true);
      setAdminProfile({
        uid: cred.user.uid,
        id: data.id || cred.user.uid,
        name,
        email: data.email || cred.user.email || email.trim(),
        role: data.role || 'Events Moderator',
        department: data.department || 'Campus Events',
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

  const signOutAdmin = async () => {
    setAuthError(null);
    const current = auth.currentUser;
    if (current) {
      try {
        const token = await current.getIdToken(false);
        await adminSessionApi.recordLogout(token);
      } catch {
        // Proceed with Firebase signOut even if audit endpoint fails.
      }
    }
    await signOut(auth);
    setUser(null);
    setIsAdmin(false);
    setAdminProfile(null);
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
