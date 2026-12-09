/**
 * Trusted server-side Firebase Admin SDK bootstrap script.
 *
 * Assigns the `super_admin` custom claim strictly to the single authorized
 * Super Admin Firebase UID (`UIrYD9I1iVdDxjgzsP04vUi8i1M2`) and verifies
 * that no other Firebase Auth user holds `super_admin` privileges.
 *
 * Usage (PowerShell):
 *   $env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\serviceAccountKey.json"
 *   npm install firebase-admin --no-save
 *   node scripts/bootstrap-super-admin.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const AUTHORIZED_SUPER_ADMIN_UID = 'UIrYD9I1iVdDxjgzsP04vUi8i1M2';
const EXPECTED_PROJECT_ID = 'vit-ap-campus-events';

function loadServiceAccount() {
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath) {
    throw new Error(
      'GOOGLE_APPLICATION_CREDENTIALS environment variable is not set. Point it to your Firebase service account JSON file.',
    );
  }
  const resolved = path.resolve(credPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Service account file not found at: ${resolved}`);
  }
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  if (parsed.project_id && parsed.project_id !== EXPECTED_PROJECT_ID) {
    throw new Error(
      `Service account project_id "${parsed.project_id}" does not match expected "${EXPECTED_PROJECT_ID}".`,
    );
  }
  return parsed;
}

async function run() {
  const serviceAccount = loadServiceAccount();
  initializeApp({
    credential: cert(serviceAccount),
    projectId: EXPECTED_PROJECT_ID,
  });

  const adminAuth = getAuth();

  // 1. Confirm target user exists in Firebase Auth.
  const targetUser = await adminAuth.getUser(AUTHORIZED_SUPER_ADMIN_UID);
  console.log(
    `Found target account: uid=${targetUser.uid}, email=${targetUser.email ?? '(none)'}`,
  );

  // 2. Enforce strictly ONE Super Admin across the entire Firebase Auth directory.
  const enforceSingle = process.argv.includes('--revoke-others');
  let pageToken;
  const rogueSuperAdmins = [];

  do {
    const list = await adminAuth.listUsers(1000, pageToken);
    for (const userRecord of list.users) {
      if (userRecord.uid === AUTHORIZED_SUPER_ADMIN_UID) continue;
      const claims = userRecord.customClaims ?? {};
      if (claims.role === 'super_admin' || claims.super_admin === true) {
        rogueSuperAdmins.push(userRecord.uid);
        if (enforceSingle) {
          await adminAuth.setCustomUserClaims(userRecord.uid, {
            role: 'student',
            super_admin: false,
          });
          await adminAuth.revokeRefreshTokens(userRecord.uid);
          console.log(`Revoked unauthorized super_admin claim from uid=${userRecord.uid}`);
        }
      }
    }
    pageToken = list.pageToken;
  } while (pageToken);

  if (rogueSuperAdmins.length > 0 && !enforceSingle) {
    throw new Error(
      `Aborted: Found other user(s) with super_admin claim (${rogueSuperAdmins.join(', ')}). Re-run with --revoke-others to enforce a single Super Admin.`,
    );
  }

  // 3. Assign authoritative custom claims and revoke refresh tokens so new claims take effect immediately.
  await adminAuth.setCustomUserClaims(AUTHORIZED_SUPER_ADMIN_UID, {
    role: 'super_admin',
    super_admin: true,
    admin: false,
  });
  await adminAuth.revokeRefreshTokens(AUTHORIZED_SUPER_ADMIN_UID);

  // 4. Verify persisted claims.
  const updated = await adminAuth.getUser(AUTHORIZED_SUPER_ADMIN_UID);
  console.log('Successfully assigned Super Admin custom claims:', updated.customClaims);
  console.log(
    'Note: Sign out and sign back in on the client so Firebase Auth issues a fresh ID token with the new claims.',
  );
}

run().catch((err) => {
  console.error('[Bootstrap Error]', err instanceof Error ? err.message : err);
  process.exit(1);
});
