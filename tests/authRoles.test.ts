import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTHORIZED_SUPER_ADMIN_UID,
  extractRoleFromClaims,
  hasRequiredRole,
  isAuthorizedAdmin,
  isAuthorizedSuperAdmin,
  isValidRegNo,
  isVitapStudentEmail,
  normalizeRegNo,
  USER_ROLES,
} from '../src/lib/authRoles.ts';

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

test('student email and regNo validators enforce @vitapstudent.ac.in and clean formatting', () => {
  assert.equal(isVitapStudentEmail('student.24bce0001@vitapstudent.ac.in'), true);
  assert.equal(isVitapStudentEmail('student@vitap.ac.in'), false);
  assert.equal(isVitapStudentEmail('student@gmail.com'), false);
  assert.equal(normalizeRegNo(' 24bce0001 '), '24BCE0001');
  assert.equal(isValidRegNo('24bce0001'), true);
  assert.equal(isValidRegNo('bad!'), false);
});
