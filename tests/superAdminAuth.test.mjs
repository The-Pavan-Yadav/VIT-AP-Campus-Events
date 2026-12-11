import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLOWED_ADMIN_JOB_TITLES,
  assertAdminClaims,
  assertStudentClaims,
  assertSuperAdminClaims,
  AUTHORIZED_SUPER_ADMIN_UID,
  extractBearerToken,
  isStrongAdminPassword,
  isValidRegNo,
  isValidStudentEmail,
  normalizeRegNo,
} from '../server/superAdminAuthGuard.mjs';

const VALID_UID = 'UIrYD9I1iVdDxjgzsP04vUi8i1M2';

test('AUTHORIZED_SUPER_ADMIN_UID matches the pinned Super Admin Firebase UID', () => {
  assert.equal(AUTHORIZED_SUPER_ADMIN_UID, VALID_UID);
});

test('extractBearerToken extracts Bearer tokens and rejects malformed headers', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('bearer token-123'), 'token-123');
  assert.equal(extractBearerToken('Basic xyz'), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('assertSuperAdminClaims accepts ONLY authorized UID with super_admin custom claims', () => {
  const decoded = assertSuperAdminClaims({
    uid: VALID_UID,
    role: 'super_admin',
    super_admin: true,
  });
  assert.equal(decoded.uid, VALID_UID);
});

test('assertSuperAdminClaims rejects normal admins and students', () => {
  assert.throws(
    () =>
      assertSuperAdminClaims({
        uid: 'admin-uid-999',
        role: 'admin',
        admin: true,
      }),
    (err) => err.statusCode === 403,
  );

  assert.throws(
    () =>
      assertSuperAdminClaims({
        uid: 'student-uid-111',
        role: 'student',
      }),
    (err) => err.statusCode === 403,
  );
});

test('assertSuperAdminClaims rejects wrong UID even if claims contain super_admin', () => {
  assert.throws(
    () =>
      assertSuperAdminClaims({
        uid: 'impostor-uid-000',
        role: 'super_admin',
        super_admin: true,
      }),
    (err) => err.statusCode === 403,
  );
});

test('assertSuperAdminClaims rejects authorized UID when super_admin claim is missing', () => {
  assert.throws(
    () =>
      assertSuperAdminClaims({
        uid: VALID_UID,
        role: 'admin',
        super_admin: false,
      }),
    (err) => err.statusCode === 403,
  );
});

test('assertAdminClaims allows valid admin or authorized super_admin and rejects students', () => {
  const adm = assertAdminClaims({
    uid: 'admin-uid-1',
    role: 'admin',
    admin: true,
    super_admin: false,
  });
  assert.equal(adm.isSuper, false);

  const sup = assertAdminClaims({
    uid: VALID_UID,
    role: 'super_admin',
    super_admin: true,
    admin: false,
  });
  assert.equal(sup.isSuper, true);

  assert.throws(
    () =>
      assertAdminClaims({
        uid: 'student-uid-1',
        role: 'student',
      }),
    (err) => err.statusCode === 403,
  );
});

test('isStrongAdminPassword enforces 12+ chars with mixed character classes', () => {
  assert.equal(isStrongAdminPassword('Short1!'), false);
  assert.equal(isStrongAdminPassword('alllowercase12!'), false);
  assert.equal(isStrongAdminPassword('ValidAdminPass#2026'), true);
});

test('ALLOWED_ADMIN_JOB_TITLES excludes authorization roles', () => {
  assert.equal(ALLOWED_ADMIN_JOB_TITLES.includes('super_admin'), false);
  assert.equal(ALLOWED_ADMIN_JOB_TITLES.includes('Platform Admin'), true);
});

test('isValidStudentEmail accepts personal and college emails and rejects invalid formats', () => {
  assert.equal(isValidStudentEmail('pavan.24bce0042@vitapstudent.ac.in'), true);
  assert.equal(isValidStudentEmail('PAVAN.24BCE0042@VITAPSTUDENT.AC.IN'), true);
  assert.equal(isValidStudentEmail('user@gmail.com'), true);
  assert.equal(isValidStudentEmail('user@vitap.ac.in'), true);
  assert.equal(isValidStudentEmail('missing-domain@'), false);
  assert.equal(isValidStudentEmail('invalid-email'), false);
  assert.equal(isValidStudentEmail(''), false);
});

test('normalizeRegNo and isValidRegNo validate VIT-AP registration formats', () => {
  assert.equal(normalizeRegNo(' 24bce0042 '), '24BCE0042');
  assert.equal(isValidRegNo('24bce0042'), true);
  assert.equal(isValidRegNo('123'), false);
});

test('assertStudentClaims allows verified personal & college non-admin users while blocking unverified and privileged accounts', () => {
  const collegeDecoded = assertStudentClaims({
    uid: 'stu-123',
    email: 'aarav.24bce0001@vitapstudent.ac.in',
    email_verified: true,
    role: 'student',
  });
  assert.equal(collegeDecoded.uid, 'stu-123');

  const personalDecoded = assertStudentClaims({
    uid: 'stu-456',
    email: 'aarav@gmail.com',
    email_verified: true,
    role: 'student',
  });
  assert.equal(personalDecoded.uid, 'stu-456');

  assert.throws(
    () =>
      assertStudentClaims({
        uid: 'stu-123',
        email: 'aarav@gmail.com',
        email_verified: false,
      }),
    (err) => err.statusCode === 403,
  );

  assert.throws(
    () =>
      assertStudentClaims({
        uid: 'stu-123',
        email: '',
        email_verified: true,
      }),
    (err) => err.statusCode === 403,
  );

  assert.throws(
    () =>
      assertStudentClaims({
        uid: 'admin-123',
        email: 'admin.24bce0001@vitapstudent.ac.in',
        email_verified: true,
        role: 'admin',
        admin: true,
      }),
    (err) => err.statusCode === 403,
  );
});
