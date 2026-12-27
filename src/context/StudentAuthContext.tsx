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
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  isAuthorizedAdmin,
  isAuthorizedSuperAdmin,
  isValidStudentEmail,
} from '../lib/authRoles';
import { auth, db } from '../lib/firebase';
import { cachedFetch, invalidateCache } from '../lib/firestoreCache';
import {
  buildStudentActionCodeSettings,
  getPendingChangeEmailTarget,
  markVerificationEmailSent,
  setPendingChangeEmailTarget,
} from '../lib/studentAuthActions';
import {
  authEmailApi,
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
  changeVerificationEmail: (
    newEmail: string,
  ) => Promise<'sent' | 'requires-recent-login' | 'error'>;
  checkVerificationSilently: () => Promise<'ok' | 'onboarding' | 'pending' | 'signed-out'>;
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
      return 'Enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/user-disabled':
      return 'This student account has been suspended. Contact Student Welfare or an administrator.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email under another sign-in method.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/requires-recent-login':
      return 'For security, sign in again before changing your email address.';
    case 'auth/operation-not-allowed':
      return 'Direct email change is disabled by Firebase until your initial email is verified. Sign out to register with a different email.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication.';
    default:
      return err instanceof Error ? err.message : 'Student authentication failed.';
  }
}

function fetchStudentProfileCached(uid: string, forceRefresh = false) {
  return cachedFetch(
    `auth:student_profile:${uid}`,
    5 * 60_000,
    async () => {
      const snap = await getDoc(doc(db, 'students', uid));
      return {
        exists: snap.exists(),
        id: snap.id,
        data: snap.exists() ? (snap.data() as Partial<StudentProfileData>) : undefined,
      };
    },
    { forceRefresh, persistSession: true },
  );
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
  const registerInFlightRef = useRef(false);
  const verificationReloadInFlightRef = useRef<Promise<'ok' | 'onboarding' | 'pending' | 'signed-out'> | null>(null);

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
          !isValidStudentEmail(firebaseUser.email)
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

        if (!isValidStudentEmail(firebaseUser.email)) {
          const onPrivilegedRoute =
            typeof window !== 'undefined' &&
            (window.location.pathname.startsWith('/admin') ||
              window.location.pathname.startsWith('/super-admin'));
          if (!onPrivilegedRoute) {
            await signOut(auth).catch(() => undefined);
            if (!active) return;
            setAuthError('Access requires a valid email address.');
          }
          setUser(null);
          setIsStudent(false);
          setEmailVerified(false);
          setNeedsOnboarding(false);
          setStudentProfile(null);
          setLoading(false);
          return;
        }

        const wasUnverified = !firebaseUser.emailVerified;
        if (wasUnverified) {
          try {
            await firebaseUser.reload();
          } catch {
            // Ignore transient reload network failures; page monitors will retry cleanly.
          }
          if (!active) return;
        }

        if (!firebaseUser.emailVerified) {
          const pendingTarget = getPendingChangeEmailTarget(firebaseUser.uid);
          setUser(firebaseUser);
          setIsStudent(true);
          setEmailVerified(false);
          setNeedsOnboarding(false);
          setStudentProfile(null);
          setVerificationPendingEmail(pendingTarget || firebaseUser.email);
          setLoading(false);
          return;
        }

        if (wasUnverified) {
          await firebaseUser.getIdToken(true).catch(() => undefined);
        }
        setPendingChangeEmailTarget(firebaseUser.uid, null);
        setVerificationPendingEmail(null);

        // Fetch student profile via deduplicated 5-minute TTL cache (0 permanent onSnapshot listeners)
        const result = await fetchStudentProfileCached(firebaseUser.uid);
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
        prompt: 'select_account',
      });
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithPopup(auth, provider);
      const isNewUser = Boolean(getAdditionalUserInfo(cred)?.isNewUser);

      if (!isValidStudentEmail(cred.user.email)) {
        if (isNewUser) {
          await deleteUser(cred.user).catch(() => undefined);
        } else {
          await signOut(auth).catch(() => undefined);
        }
        setAuthError(
          'Please sign in with a Google account that has a valid email address.',
        );
        return 'error';
      }

      const tokenResult = await cred.user.getIdTokenResult(false);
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
        const actionSettings = buildStudentActionCodeSettings(
          undefined,
          '/student/verify-email?verified=1',
        );
        try {
          const token = await cred.user.getIdToken(false);
          const customRes = await authEmailApi.sendVerification(token);
          if (customRes.data.fallbackToFirebase || customRes.status >= 500) {
            await sendEmailVerification(cred.user, actionSettings).catch(() => undefined);
          }
        } catch {
          await sendEmailVerification(cred.user, actionSettings).catch(() => undefined);
        }
        setVerificationPendingEmail(cred.user.email);
        setAuthError('Verify your email address before continuing.');
        return 'error';
      }

      const result = await fetchStudentProfileCached(cred.user.uid);
      if (!result.exists || !result.data) {
        return 'onboarding';
      }
      if (result.data.status === 'Suspended') {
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

    if (!isValidStudentEmail(trimmedEmail)) {
      setAuthError('Enter a valid email address.');
      return 'error';
    }

    setLoading(true);
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      if (!cred.user.emailVerified) {
        await cred.user.reload();
      }
      const tokenResult = await cred.user.getIdTokenResult(false);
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
        const pendingTarget = getPendingChangeEmailTarget(cred.user.uid);
        setVerificationPendingEmail(pendingTarget || cred.user.email || trimmedEmail);
        return 'unverified';
      }

      const result = await fetchStudentProfileCached(cred.user.uid);
      if (!result.exists || !result.data) {
        return 'onboarding';
      }
      if (result.data.status === 'Suspended') {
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
    if (registerInFlightRef.current) {
      return 'error';
    }
    setAuthError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setAuthError('Enter your full name (at least 2 characters).');
      return 'error';
    }
    if (!isValidStudentEmail(trimmedEmail)) {
      setAuthError('Enter a valid email address.');
      return 'error';
    }
    if (password.length < 8) {
      setAuthError('Use a strong password with at least 8 characters.');
      return 'error';
    }

    registerInFlightRef.current = true;
    setLoading(true);
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      await updateProfile(cred.user, { displayName: trimmedName });
      const actionSettings = buildStudentActionCodeSettings(undefined, '/student/verify-email?verified=1');
      let deliveredViaCustom = false;
      try {
        const idToken = await cred.user.getIdToken(true);
        const customRes = await authEmailApi.sendVerification(idToken);
        if (customRes.status === 200 && customRes.data.ok && customRes.data.sent) {
          deliveredViaCustom = true;
        }
      } catch {
        deliveredViaCustom = false;
      }
      if (!deliveredViaCustom) {
        await sendEmailVerification(cred.user, actionSettings);
      }
      markVerificationEmailSent(cred.user.uid);
      markVerificationEmailSent(trimmedEmail);
      setPendingChangeEmailTarget(cred.user.uid, null);
      setVerificationPendingEmail(trimmedEmail);
      return 'verify-sent';
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return 'error';
    } finally {
      registerInFlightRef.current = false;
      setLoading(false);
    }
  };

  const resendVerificationEmail = async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Session expired. Sign in again so we can resend your verification link.');
      return false;
    }
    try {
      const actionSettings = buildStudentActionCodeSettings(undefined, '/student/verify-email?verified=1');
      const pendingTarget = getPendingChangeEmailTarget(current.uid);
      if (pendingTarget && pendingTarget !== (current.email ?? '').trim().toLowerCase()) {
        await verifyBeforeUpdateEmail(current, pendingTarget, actionSettings);
        markVerificationEmailSent(current.uid);
        markVerificationEmailSent(pendingTarget);
      } else {
        let shouldFallback = true;
        try {
          const idToken = await current.getIdToken(false);
          const customRes = await authEmailApi.sendVerification(idToken);
          if (customRes.status === 429) {
            setAuthError(
              customRes.data.error ||
                'Please wait a moment before requesting another verification email.',
            );
            return false;
          }
          if (customRes.status === 200 && customRes.data.ok) {
            shouldFallback = false;
          }
        } catch {
          shouldFallback = true;
        }
        if (shouldFallback) {
          await sendEmailVerification(current, actionSettings);
        }
        markVerificationEmailSent(current.uid);
        if (current.email) markVerificationEmailSent(current.email);
      }
      return true;
    } catch (err) {
      setAuthError(mapStudentAuthError(err));
      return false;
    }
  };

  const changeVerificationEmail = async (
    newEmail: string,
  ): Promise<'sent' | 'requires-recent-login' | 'error'> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Session expired. Please sign in again.');
      return 'error';
    }
    const trimmed = newEmail.trim().toLowerCase();
    if (!isValidStudentEmail(trimmed)) {
      setAuthError('Enter a valid email address.');
      return 'error';
    }
    const activeAddress = (
      getPendingChangeEmailTarget(current.uid) ||
      current.email ||
      ''
    )
      .trim()
      .toLowerCase();
    if (trimmed === activeAddress) {
      setAuthError('Enter a different email address from your current one.');
      return 'error';
    }

    try {
      const actionSettings = buildStudentActionCodeSettings(undefined, '/student/verify-email?verified=1');
      await verifyBeforeUpdateEmail(current, trimmed, actionSettings);
      setPendingChangeEmailTarget(current.uid, trimmed);
      setVerificationPendingEmail(trimmed);
      markVerificationEmailSent(current.uid);
      markVerificationEmailSent(trimmed);
      return 'sent';
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      setAuthError(mapStudentAuthError(err));
      return code === 'auth/requires-recent-login' ? 'requires-recent-login' : 'error';
    }
  };

  const checkVerificationSilently = useCallback(async (): Promise<
    'ok' | 'onboarding' | 'pending' | 'signed-out'
  > => {
    if (verificationReloadInFlightRef.current) {
      return verificationReloadInFlightRef.current;
    }
    const runner = (async (): Promise<'ok' | 'onboarding' | 'pending' | 'signed-out'> => {
      const current = auth.currentUser;
      if (!current) {
        return 'signed-out';
      }
      try {
        // Pure Firebase Authentication check: zero Firestore queries while waiting.
        await current.reload();
        if (!current.emailVerified) {
          return 'pending';
        }
        await current.getIdToken(true);
        setPendingChangeEmailTarget(current.uid, null);
        setUser(current);
        setIsStudent(true);
        setEmailVerified(true);
        setVerificationPendingEmail(null);

        const result = await fetchStudentProfileCached(current.uid);
        if (!result.exists || !result.data) {
          setNeedsOnboarding(true);
          return 'onboarding';
        }
        const data = result.data;
        if (data.status === 'Suspended') {
          invalidateCache('auth:student_profile:');
          setAuthError(
            'Your student account has been suspended. Contact Student Welfare or an administrator.',
          );
          await signOut(auth).catch(() => undefined);
          return 'signed-out';
        }
        const name = data.name || current.displayName || 'VIT-AP Student';
        setNeedsOnboarding(false);
        setStudentProfile({
          id: data.id || result.id,
          name,
          initials: data.initials || computeInitials(name),
          email: data.email || current.email || '',
          regNo: data.regNo || '',
          branch: data.branch || '',
          year: data.year || '',
          interests: Array.isArray(data.interests) ? (data.interests as EventCategory[]) : [],
          emailNotifications: data.emailNotifications ?? true,
          odAlerts: data.odAlerts ?? true,
          status: 'Active',
          savedCount: typeof data.savedCount === 'number' ? data.savedCount : 0,
          savedEventIds: Array.isArray(data.savedEventIds) ? data.savedEventIds.map(String) : [],
        });
        return 'ok';
      } catch {
        return auth.currentUser ? 'pending' : 'signed-out';
      }
    })();

    verificationReloadInFlightRef.current = runner;
    try {
      return await runner;
    } finally {
      verificationReloadInFlightRef.current = null;
    }
  }, []);

  // Automatically recheck email verification on tab return from ANY page while unverified
  useEffect(() => {
    if (!user || !isStudent || emailVerified) return;
    let lastCheckedAt = 0;
    const onReturnToTab = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCheckedAt < 2000) return;
      lastCheckedAt = now;
      void checkVerificationSilently();
    };
    window.addEventListener('focus', onReturnToTab);
    document.addEventListener('visibilitychange', onReturnToTab);
    return () => {
      window.removeEventListener('focus', onReturnToTab);
      document.removeEventListener('visibilitychange', onReturnToTab);
    };
  }, [checkVerificationSilently, emailVerified, isStudent, user]);

  const sendStudentPasswordReset = async (email: string): Promise<boolean> => {
    setAuthError(null);
    const trimmed = email.trim().toLowerCase();
    if (!isValidStudentEmail(trimmed)) {
      setAuthError('Enter a valid email address to reset your password.');
      return false;
    }
    try {
      let shouldFallback = true;
      try {
        const customRes = await authEmailApi.sendPasswordReset(trimmed);
        if (customRes.status === 429) {
          setAuthError(
            customRes.data.error ||
              'Too many password reset requests. Please try again later.',
          );
          return false;
        }
        if (customRes.status === 200 && customRes.data.ok) {
          shouldFallback = false;
        } else if (!customRes.data.fallbackToFirebase && customRes.status === 400) {
          setAuthError(customRes.data.error || 'Enter a valid email address to reset your password.');
          return false;
        }
      } catch {
        shouldFallback = true;
      }
      if (shouldFallback) {
        await sendPasswordResetEmail(
          auth,
          trimmed,
          buildStudentActionCodeSettings(undefined, '/student/login'),
        );
      }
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
    if (Object.keys(patch).length === 0) {
      return true;
    }
    const current = auth.currentUser;
    if (!current) {
      setAuthError('Sign in to update your profile.');
      return false;
    }
    try {
      const idToken = await current.getIdToken(false);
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
    const uid = auth.currentUser?.uid;
    if (uid) setPendingChangeEmailTarget(uid, null);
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
        changeVerificationEmail,
        checkVerificationSilently,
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
