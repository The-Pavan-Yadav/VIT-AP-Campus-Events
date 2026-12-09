import { FirebaseApp, FirebaseOptions, getApp, getApps, initializeApp } from 'firebase/app';
import { Analytics, getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import { Auth, browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  Firestore,
  getDoc,
  getFirestore,
} from 'firebase/firestore';

/**
 * Centralized Firebase configuration for VIT AP Campus Events.
 * Note: Firebase Storage is intentionally not initialized here;
 * Cloudinary will be used separately for poster/image uploads.
 */
const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

function validateFirebaseConfig(config: FirebaseOptions): void {
  const required: Array<keyof FirebaseOptions> = [
    'apiKey',
    'authDomain',
    'projectId',
    'messagingSenderId',
    'appId',
  ];
  const missing = required.filter((key) => !config[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing Firebase environment variables for: ${missing.join(', ')}. Check .env.local.`,
    );
  }
}

validateFirebaseConfig(firebaseConfig);

export const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

let emulatorsConnected = false;
if (
  !emulatorsConnected &&
  typeof window !== 'undefined' &&
  import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true'
) {
  emulatorsConnected = true;
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export const authPersistenceReady: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, browserLocalPersistence).catch(() => undefined)
    : Promise.resolve();

let analyticsPromise: Promise<Analytics | null> | null = null;

export function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined' || !firebaseConfig.measurementId) {
    return Promise.resolve(null);
  }
  if (!analyticsPromise) {
    analyticsPromise = isAnalyticsSupported()
      .then((supported) => (supported ? getAnalytics(app) : null))
      .catch(() => null);
  }
  return analyticsPromise;
}

export interface FirebaseConnectivityReport {
  initialized: boolean;
  projectId: string | undefined;
  authReady: boolean;
  firestoreReachable: boolean;
  firestoreDetail: string;
}

/**
 * Verifies Firebase app initialization, Auth readiness, and Cloud Firestore
 * network connectivity without relaxing or bypassing Firestore security rules.
 */
export async function verifyFirebaseConnectivity(): Promise<FirebaseConnectivityReport> {
  let authReady = false;
  let firestoreReachable = false;
  let firestoreDetail = 'not-checked';

  try {
    await auth.authStateReady();
    authReady = true;
  } catch (err) {
    firestoreDetail = err instanceof Error ? err.message : 'auth-init-error';
  }

  try {
    await getDoc(doc(db, '_connectivity_check', 'ping'));
    firestoreReachable = true;
    firestoreDetail = 'connected (read succeeded)';
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : 'unknown';
    if (code === 'permission-denied') {
      // Security rules rejected an unauthenticated probe, confirming live Firestore connectivity.
      firestoreReachable = true;
      firestoreDetail = 'connected (enforced by Firestore security rules: permission-denied)';
    } else {
      firestoreDetail = `error (${code})`;
    }
  }

  return {
    initialized: Boolean(app && auth && db),
    projectId: app.options.projectId,
    authReady,
    firestoreReachable,
    firestoreDetail,
  };
}
