/**
 * CLI tool to inspect (dry-run by default) or execute Cloudinary poster cleanup
 * for completed VIT-AP Campus Events.
 *
 * Usage:
 *   node scripts/cleanup-completed-posters.mjs            # Dry-run report only (no writes/deletions)
 *   node scripts/cleanup-completed-posters.mjs --execute  # Perform cleanup & archive in Firestore/Cloudinary
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { loadServerEnvFile } from '../server/cloudinaryService.mjs';
import { cleanupCompletedEventPosters } from '../server/posterCleanupService.mjs';

loadServerEnvFile();

function initFirebaseAdmin() {
  if (getApps().length > 0) return;

  const rawJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  if (rawJson && rawJson.trim()) {
    const parsed = JSON.parse(rawJson.trim());
    if (typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    initializeApp({ credential: cert(parsed), projectId: 'vit-ap-campus-events' });
    return;
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath || !fs.existsSync(path.resolve(credPath))) {
    throw new Error(
      'Missing Firebase Admin credentials (set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS).',
    );
  }
  const sa = JSON.parse(fs.readFileSync(path.resolve(credPath), 'utf8'));
  initializeApp({ credential: cert(sa), projectId: 'vit-ap-campus-events' });
}

async function main() {
  const execute = process.argv.includes('--execute');
  initFirebaseAdmin();
  const db = getFirestore();
  const report = await cleanupCompletedEventPosters(db, { dryRun: !execute });
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
