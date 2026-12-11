import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTHORIZED_SUPER_ADMIN_UID,
  extractRoleFromClaims,
  hasRequiredRole,
  isAuthorizedAdmin,
  isAuthorizedSuperAdmin,
  isValidRegNo,
  isValidStudentEmail,
  normalizeRegNo,
  USER_ROLES,
} from '../src/lib/authRoles.ts';
import {
  evaluateAdminProfileSnapshot,
  isPermanentAuthError,
  isTransientFirestoreError,
  shouldRefreshIdToken,
} from '../src/lib/authSession.ts';

test('isAuthorizedSuperAdmin allows strictly UIrYD9I1iVdDxjgzsP04vUi8i1M2 with super_admin claim', () => {
  assert.equal(
    isAuthorizedSuperAdmin(AUTHORIZED_SUPER_ADMIN_UID, {
      role: 'super_admin',
      super_admin: true,
    }),
    true,
  );
});

test('isAuthorizedSuperAdmin blocks students, normal admins, missing flags, and wrong UIDs', () => {
  assert.equal(
    isAuthorizedSuperAdmin('student-1', { role: 'student' }),
    false,
  );
  assert.equal(
    isAuthorizedSuperAdmin('admin-1', { role: 'admin', admin: true }),
    false,
  );
  assert.equal(
    isAuthorizedSuperAdmin('other-uid', { role: 'super_admin', super_admin: true }),
    false,
  );
  assert.equal(
    isAuthorizedSuperAdmin(AUTHORIZED_SUPER_ADMIN_UID, { role: 'super_admin', super_admin: false }),
    false,
  );
  assert.equal(isAuthorizedSuperAdmin(null, { role: 'super_admin', super_admin: true }), false);
});

test('extractRoleFromClaims enforces 3-role model and rejects super_admin for non-authorized UID', () => {
  assert.equal(
    extractRoleFromClaims({ role: 'super_admin', super_admin: true }, AUTHORIZED_SUPER_ADMIN_UID),
    USER_ROLES.SUPER_ADMIN,
  );
  assert.equal(
    extractRoleFromClaims({ role: 'super_admin', super_admin: true }, 'rogue-uid'),
    USER_ROLES.STUDENT,
  );
  assert.equal(extractRoleFromClaims({ role: 'admin', admin: true }, 'admin-1'), USER_ROLES.ADMIN);
  assert.equal(extractRoleFromClaims({}, 'student-1'), USER_ROLES.STUDENT);
});

test('hasRequiredRole restricts Super Admin portal strictly to super_admin', () => {
  assert.equal(hasRequiredRole(USER_ROLES.SUPER_ADMIN, [USER_ROLES.SUPER_ADMIN]), true);
  assert.equal(hasRequiredRole(USER_ROLES.ADMIN, [USER_ROLES.SUPER_ADMIN]), false);
  assert.equal(hasRequiredRole(USER_ROLES.STUDENT, [USER_ROLES.SUPER_ADMIN]), false);
  assert.equal(hasRequiredRole(null, [USER_ROLES.SUPER_ADMIN]), false);
});

test('isAuthorizedAdmin allows active admin or super_admin and rejects students', () => {
  assert.equal(
    isAuthorizedAdmin('adm-uid', { role: 'admin', admin: true, super_admin: false }),
    true,
  );
  assert.equal(
    isAuthorizedAdmin(AUTHORIZED_SUPER_ADMIN_UID, { role: 'super_admin', super_admin: true }),
    true,
  );
  assert.equal(
    isAuthorizedAdmin('stu-uid', { role: 'student' }),
    false,
  );
  assert.equal(isAuthorizedAdmin('adm-uid', { role: 'admin', admin: false }), false);
});

test('student email and regNo validators support personal and college emails and clean formatting', () => {
  assert.equal(isValidStudentEmail('student.24bce0001@vitapstudent.ac.in'), true);
  assert.equal(isValidStudentEmail('student@vitap.ac.in'), true);
  assert.equal(isValidStudentEmail('student@gmail.com'), true);
  assert.equal(isValidStudentEmail('not-an-email'), false);
  assert.equal(isValidStudentEmail(''), false);
  assert.equal(normalizeRegNo(' 24bce0001 '), '24BCE0001');
  assert.equal(isValidRegNo('24bce0001'), true);
  assert.equal(isValidRegNo('bad!'), false);
});

test('isPermanentAuthError separates revoked/disabled errors from network errors', () => {
  assert.equal(isPermanentAuthError({ code: 'auth/user-disabled' }), true);
  assert.equal(isPermanentAuthError({ code: 'auth/user-token-expired' }), true);
  assert.equal(isPermanentAuthError({ code: 'auth/invalid-user-token' }), true);
  assert.equal(isPermanentAuthError({ code: 'auth/network-request-failed' }), false);
  assert.equal(isPermanentAuthError({ code: 'auth/too-many-requests' }), false);
  assert.equal(isPermanentAuthError(new Error('offline')), false);
});

test('isTransientFirestoreError treats unavailable and resource-exhausted as transient', () => {
  assert.equal(isTransientFirestoreError({ code: 'unavailable' }), true);
  assert.equal(isTransientFirestoreError({ code: 'resource-exhausted' }), true);
  assert.equal(isTransientFirestoreError({ code: 'deadline-exceeded' }), true);
  assert.equal(isTransientFirestoreError({ code: 'permission-denied' }), false);
  assert.equal(isTransientFirestoreError({ code: 'unauthenticated' }), false);
});

test('shouldRefreshIdToken triggers refresh only when token is near or past expiry', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  const validLong = new Date(now + 45 * 60 * 1000).toUTCString();
  const nearExpiry = new Date(now + 4 * 60 * 1000).toUTCString();
  const expired = new Date(now - 60 * 1000).toUTCString();
  assert.equal(shouldRefreshIdToken({ expirationTime: validLong }, now), false);
  assert.equal(shouldRefreshIdToken({ expirationTime: nearExpiry }, now), true);
  assert.equal(shouldRefreshIdToken({ expirationTime: expired }, now), true);
  assert.equal(shouldRefreshIdToken(null, now), true);
});

test('evaluateAdminProfileSnapshot ignores offline cache misses and revokes only confirmed inactive/deleted', () => {
  assert.deepEqual(evaluateAdminProfileSnapshot(true, false, 'Active'), { revoked: false });
  assert.deepEqual(evaluateAdminProfileSnapshot(false, true, undefined), { revoked: false });
  assert.equal(evaluateAdminProfileSnapshot(false, false, undefined).revoked, true);
  assert.equal(evaluateAdminProfileSnapshot(true, false, 'Suspended').revoked, true);
});
