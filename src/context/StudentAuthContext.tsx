import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  isAuthorizedAdmin,
  isAuthorizedSuperAdmin,
  isVitapStudentEmail,
} from '../lib/authRoles';
import { auth, db } from '../lib/firebase';
import { cachedFetch, invalidateCache } from '../lib/firestoreCache';
import {
  studentApi,
  StudentOnboardingPayload,
  StudentProfilePatchPayload,
} from '../lib/superAdminApi';
import { EventCategory, StudentProfileData } from '../types';

interface StudentAuthContextValue {
  user: User | null;
  isStudent: boolean;
  emailVerified: boolean;
  needsOnboarding: boolean;
  studentProfile: StudentProfileData | null;
  loading: boolean;
  authError: string | null;
  verificationPendingEmail: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<'ok' | 'onboarding' | 'error'>;
  signInWithEmail: (
    email: string,
    password: string,
  ) => Promise<'ok' | 'onboarding' | 'unverified' | 'error'>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
  ) => Promise<'verify-sent' | 'error'>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<'ok' | 'onboarding' | 'pending' | 'error'>;
  sendStudentPasswordReset: (email: string) => Promise<boolean>;
  completeStudentOnboarding: (payload: StudentOnboardingPayload) => Promise<boolean>;
  updateStudentProfile: (patch: StudentProfilePatchPayload) => Promise<boolean>;
  updateLocalSavedEventIds: (savedIds: string[]) => void;
  deleteStudentAccount: () => Promise<boolean>;
  signOutStudent: () => Promise<void>;
}

const StudentAuthContext = createContext<StudentAuthContextValue | undefined>(undefined);

function computeInitials(name: string, fallback = 'ST'): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function mapStudentAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid @vitapstudent.ac.in email address.';
    case 'auth/email-already-in-use':
      return 'An account with this @vitapstudent.ac.in email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/user-disabled':
      return 'This student account has been suspended. Contact Student Welfare or an administrator.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid VIT-AP email or password.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email under another sign-in method.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication.';
    default:
      return err instanceof Error ? err.message : 'Student authentication failed.';
  }
}

export function StudentAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isStudent, setIsStudent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [studentProfile, setStudentProfile] = useState<StudentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verificationPendingEmail, setVerificationPendingEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;

      if (!firebaseUser) {
        invalidateCache('auth:student_profile:');
        setUser(null);
        setIsStudent(false);
        setEmailVerified(false);
        setNeedsOnboarding(false);
        setStudentProfile(null);
        setLoading(false);
        return;
      }

      try {
        let tokenResult = await firebaseUser.getIdTokenResult(false);
        if (!active) return;

        let claims = tokenResult.claims as Record<string, unknown>;
        if (
          !isAuthorizedSuperAdmin(firebaseUser.uid, claims) &&
          !isAuthorizedAdmin(firebaseUser.uid, claims) &&
          !isVitapStudentEmail(firebaseUser.email)
        ) {
          // Force-refresh claims once before assuming non-student so recently promoted
          // or cached Admin/Super Admin sessions are never mistakenly signed out.
          try {
            tokenResult = await firebaseUser.getIdTokenResult(true);
            claims = tokenResult.claims as Record<string, unknown>;
          } catch {
            // Ignore transient refresh failure; avoid terminating another portal's session.
          }
          if (!active) return;
        }

        if (
          isAuthorizedSuperAdmin(firebaseUser.uid, claims) ||
          isAuthorizedAdmin(firebaseUser.uid, claims)
        ) {
          // Privileged accounts keep their Admin/Super Admin session untouched.
          setUser(null);
          setIsStudent(false);
          setEmailVerified(false);
          setNeedsOnboarding(false);
          setStudentProfile(null);
          setLoading(false);
          return;
        }

        if (!isVitapStudentEmail(firebaseUser.email)) {
          const onPrivilegedRoute =
            typeof window !== 'undefined' &&
            (window.location.pathname.startsWith('/admin') ||
              window.location.pathname.startsWith('/super-admin'));
          if (!onPrivilegedRoute) {
            await signOut(auth).catch(() => undefined);
            if (!active) return;
            setAuthError('Access restricted to @vitapstudent.ac.in student accounts.');
          }
          setUser(null);
          setIsStudent(false);
          setEmailVerified(false);
          setNeedsOnboarding(false);
          setStudentProfile(null);
          setLoading(false);
          return;
        }

        if (!firebaseUser.emailVerified) {
          setUser(firebaseUser);
          setIsStudent(true);
          setEmailVerified(false);
          setNeedsOnboarding(false);
          setStudentProfile(null);
          setVerificationPendingEmail(firebaseUser.email);
          setLoading(false);
          return;
        }

        setVerificationPendingEmail(null);

        // Fetch student profile via deduplicated 5-minute TTL cache (0 permanent onSnapshot listeners)
        const result = await cachedFetch(
          `auth:student_profile:${firebaseUser.uid}`,
          5 * 60_000,
          async () => {
            const snap = await getDoc(doc(db, 'students', firebaseUser.uid));
            return {
              exists: snap.exists(),
              id: snap.id,
              data: snap.exists() ? (snap.data() as Partial<StudentProfileData>) : undefined,
            };
          },
          { persistSession: true },
        );
        if (!active) return;

        if (!result.exists || !result.data) {
          setUser(firebaseUser);
          setIsStudent(true);
          setEmailVerified(true);
          setNeedsOnboarding(true);
          setStudentProfile(null);
          setLoading(false);
          return;
        }

        const data = result.data;
        if (data.status === 'Suspended') {
          invalidateCache('auth:student_profile:');
          setAuthError(
            'Your student account has been suspended. Contact Student Welfare or an administrator.',
          );
          setUser(null);
          setIsStudent(false);
          setEmailVerified(false);
          setNeedsOnboarding(false);
          setStudentProfile(null);
          setLoading(false);
          await signOut(auth).catch(() => undefined);
          return;
        }

        const name = data.name || firebaseUser.displayName || 'VIT-AP Student';
        setUser(firebaseUser);
        setIsStudent(true);
        setEmailVerified(true);
        setNeedsOnboarding(false);
        setStudentProfile({
          id: data.id || result.id,
          name,
          initials: data.initials || computeInitials(name),
          email: data.email || firebaseUser.email || '',
          regNo: data.regNo || '',
          branch: data.branch || '',
          year: data.year || '',
          interests: Array.isArray(data.interests)
            ? (data.interests as EventCategory[])
            : [],
          emailNotifications: data.emailNotifications ?? true,
          odAlerts: data.odAlerts ?? true,
          status: 'Active',
          savedCount: typeof data.savedCount === 'number' ? data.savedCount : 0,
          savedEventIds: Array.isArray(data.savedEventIds)
            ? data.savedEventIds.map(String)
            : [],
        });
        setLoading(false);
      } catch {
        if (!active) return;
        setUser(null);
        setIsStudent(false);
        setEmailVerified(false);
        setNeedsOnboarding(false);
        setStudentProfile(null);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  const clearAuthError = () => setAuthError(null);

  const signInWithGoogle = async (): Promise<'ok' | 'onboarding' | 'error'> => {
    setAuthError(null);
    setVerificationPendingEmail(null);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({
        hd: 'vitapstudent.ac.in',
        prompt: 'select_account',
      });
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithPopup(auth, provider);
      const isNewUser = Boolean(getAdditionalUserInfo(cred)?.isNewUser);

      if (!isVitapStudentEmail(cred.user.email)) {
        if (isNewUser) {
          await deleteUser(cred.user).catch(() => undefined);
        } else {
          await signOut(auth).catch(() => undefined);
        }
        setAuthError(
          'Only VIT-AP student Google accounts ending in @vitapstudent.ac.in are allowed.',
        );
        return 'error';
      }

      const tokenResult = await cred.user.getIdTokenResult(true);
      const claims = tokenResult.claims as Record<string, unknown>;
      if (
        isAuthorizedSuperAdmin(cred.user.uid, claims) ||
        isAuthorizedAdmin(cred.user.uid, claims)
      ) {
        await signOut(auth).catch(() => undefined);
        setAuthError('Administrator accounts must sign in via the Admin Portal.');
        return 'error';
      }

      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => undefined);
        setVerificationPendingEmail(cred.user.email);
        setAuthError('Verify your @vitapstudent.ac.in email address before continuing.');
        return 'error';
      }

      const snap = await getDoc(doc(db, 'students', cred.user.uid));
      if (!snap.exists()) {
        return 'onboarding';
      }
      if (snap.data().status === 'Suspended') {
        await signOut(auth).catch(() => undefined);
        setAuthError(
          'Your student account has been suspended. Contact Student Welfare or an administrator.',
        );
        return 'error';
      }
      return 'ok';
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return 'error';
    } finally {
      setLoading(false);
    }
  };

  const signInWithEmail = async (
    email: string,
    password: string,
  ): Promise<'ok' | 'onboarding' | 'unverified' | 'error'> => {
    setAuthError(null);
    setVerificationPendingEmail(null);
    const trimmedEmail = email.trim().toLowerCase();

    if (!isVitapStudentEmail(trimmedEmail)) {
      setAuthError('Only VIT-AP student email addresses ending in @vitapstudent.ac.in are allowed.');
      return 'error';
    }

    setLoading(true);
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await cred.user.reload();
      const tokenResult = await cred.user.getIdTokenResult(true);
      const claims = tokenResult.claims as Record<string, unknown>;

      if (
        isAuthorizedSuperAdmin(cred.user.uid, claims) ||
        isAuthorizedAdmin(cred.user.uid, claims)
      ) {
        await signOut(auth).catch(() => undefined);
        setAuthError('Administrator accounts must sign in via the Admin Portal.');
        return 'error';
      }

      if (!cred.user.emailVerified) {
        setVerificationPendingEmail(cred.user.email ?? trimmedEmail);
        setAuthError(
          'Your @vitapstudent.ac.in email is not verified yet. Check your inbox or resend the verification link.',
        );
        return 'unverified';
      }

      const snap = await getDoc(doc(db, 'students', cred.user.uid));
      if (!snap.exists()) {
        return 'onboarding';
      }
      if (snap.data().status === 'Suspended') {
        await signOut(auth).catch(() => undefined);
        setAuthError(
          'Your student account has been suspended. Contact Student Welfare or an administrator.',
        );
        return 'error';
      }
      return 'ok';
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return 'error';
    } finally {
      setLoading(false);
    }
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
  ): Promise<'verify-sent' | 'error'> => {
    setAuthError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setAuthError('Enter your full name (at least 2 characters).');
      return 'error';
    }
    if (!isVitapStudentEmail(trimmedEmail)) {
      setAuthError(
        'Registration is restricted strictly to VIT-AP student emails ending in @vitapstudent.ac.in.',
      );
      return 'error';
    }
    if (password.length < 8) {
      setAuthError('Use a strong password with at least 8 characters.');
      return 'error';
    }

    setLoading(true);
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      await updateProfile(cred.user, { displayName: trimmedName });
      await sendEmailVerification(cred.user);
      setVerificationPendingEmail(trimmedEmail);
      return 'verify-sent';
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return 'error';
    } finally {
      setLoading(false);
    }
  };

  const resendVerificationEmail = async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Sign in first so we can resend your verification link.');
      return false;
    }
    try {
      await sendEmailVerification(current);
      return true;
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return false;
    }
  };

  const refreshVerificationStatus = async (): Promise<
    'ok' | 'onboarding' | 'pending' | 'error'
  > => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Session expired. Please sign in again.');
      return 'error';
    }
    try {
      await current.reload();
      await current.getIdToken(true);
      if (!current.emailVerified) {
        setAuthError('Email is still unverified. Open the link sent to your VIT-AP inbox first.');
        return 'pending';
      }
      setEmailVerified(true);
      setVerificationPendingEmail(null);
      const snap = await getDoc(doc(db, 'students', current.uid));
      if (!snap.exists()) {
        setNeedsOnboarding(true);
        return 'onboarding';
      }
      return 'ok';
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return 'error';
    }
  };

  const sendStudentPasswordReset = async (email: string): Promise<boolean> => {
    setAuthError(null);
    const trimmed = email.trim().toLowerCase();
    if (!isVitapStudentEmail(trimmed)) {
      setAuthError('Enter your @vitapstudent.ac.in email address to reset your password.');
      return false;
    }
    try {
      await sendPasswordResetEmail(auth, trimmed);
      return true;
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return false;
    }
  };

  const completeStudentOnboarding = async (
    payload: StudentOnboardingPayload,
  ): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Sign in before completing profile onboarding.');
      return false;
    }
    try {
      await current.reload();
      const idToken = await current.getIdToken(true);
      const { profile } = await studentApi.completeOnboarding(idToken, payload);
      await current.getIdToken(true);
      setStudentProfile(profile);
      invalidateCache('auth:student_profile:');
      setNeedsOnboarding(false);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not save onboarding profile.');
      return false;
    }
  };

  const updateStudentProfile = async (
    patch: StudentProfilePatchPayload,
  ): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Sign in to update your profile.');
      return false;
    }
    try {
      const idToken = await current.getIdToken(true);
      const { profile } = await studentApi.updateProfile(idToken, patch);
      setStudentProfile(profile);
      invalidateCache('auth:student_profile:');
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Profile update failed.');
      return false;
    }
  };

  const deleteStudentAccount = async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Sign in to delete your account.');
      return false;
    }
    try {
      const idToken = await current.getIdToken(true);
      await studentApi.deleteAccount(idToken);
      invalidateCache('auth:student_profile:');
      await signOut(auth).catch(() => undefined);
      setUser(null);
      setIsStudent(false);
      setEmailVerified(false);
      setNeedsOnboarding(false);
      setStudentProfile(null);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Account deletion failed.');
      return false;
    }
  };

  const updateLocalSavedEventIds = (savedIds: string[]) => {
    setStudentProfile((prev) =>
      prev
        ? { ...prev, savedEventIds: savedIds, savedCount: savedIds.length }
        : prev,
    );
    invalidateCache('auth:student_profile:');
  };

  const signOutStudent = async () => {
    setAuthError(null);
    setVerificationPendingEmail(null);
    invalidateCache('auth:student_profile:');
    await signOut(auth);
    setUser(null);
    setIsStudent(false);
    setEmailVerified(false);
    setNeedsOnboarding(false);
    setStudentProfile(null);
  };

  return (
    <StudentAuthContext.Provider
      value={{
        user,
        isStudent,
        emailVerified,
        needsOnboarding,
        studentProfile,
        loading,
        authError,
        verificationPendingEmail,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        refreshVerificationStatus,
        sendStudentPasswordReset,
        completeStudentOnboarding,
        updateStudentProfile,
        updateLocalSavedEventIds,
        deleteStudentAccount,
        signOutStudent,
      }}
    >
      {children}
    </StudentAuthContext.Provider>
  );
}

export function useStudentAuth() {
  const ctx = useContext(StudentAuthContext);
  if (!ctx) throw new Error('useStudentAuth must be used within StudentAuthProvider');
  return ctx;
}
