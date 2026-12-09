export const AUTHORIZED_SUPER_ADMIN_UID = 'UIrYD9I1iVdDxjgzsP04vUi8i1M2';

export const ALLOWED_ADMIN_JOB_TITLES = [
  'Platform Admin',
  'Events Moderator',
  'OD Coordinator',
];

export function extractBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function assertSuperAdminClaims(decodedToken) {
  if (!decodedToken || typeof decodedToken !== 'object') {
    const err = new Error('Unauthorized: Missing decoded Firebase ID token.');
    err.statusCode = 401;
    throw err;
  }

  if (decodedToken.uid !== AUTHORIZED_SUPER_ADMIN_UID) {
    const err = new Error(
      'Forbidden: Account UID is not the authorized Super Admin.',
    );
    err.statusCode = 403;
    throw err;
  }

  if (decodedToken.role !== 'super_admin' || decodedToken.super_admin !== true) {
    const err = new Error(
      'Forbidden: Verified "super_admin" custom claim is required.',
    );
    err.statusCode = 403;
    throw err;
  }

  return decodedToken;
}

export function assertAdminClaims(decodedToken) {
  if (!decodedToken || typeof decodedToken !== 'object') {
    const err = new Error('Unauthorized: Missing decoded Firebase ID token.');
    err.statusCode = 401;
    throw err;
  }

  const isSuper =
    decodedToken.uid === AUTHORIZED_SUPER_ADMIN_UID &&
    decodedToken.role === 'super_admin' &&
    decodedToken.super_admin === true;

  const isAdmin =
    decodedToken.role === 'admin' &&
    decodedToken.admin === true &&
    decodedToken.super_admin !== true;

  if (!isSuper && !isAdmin) {
    const err = new Error(
      'Forbidden: Verified "admin" or "super_admin" custom claim is required.',
    );
    err.statusCode = 403;
    throw err;
  }

  return { decodedToken, isSuper };
}

export const STUDENT_EMAIL_DOMAIN = '@vitapstudent.ac.in';

export function isVitapStudentEmail(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  return /^[^\s@]+@vitapstudent\.ac\.in$/.test(trimmed);
}

export function normalizeRegNo(regNo) {
  if (typeof regNo !== 'string') return '';
  return regNo.trim().toUpperCase();
}

export function isValidRegNo(regNo) {
  const normalized = normalizeRegNo(regNo);
  return /^[A-Z0-9]{6,20}$/.test(normalized);
}

export function assertStudentClaims(decodedToken) {
  if (!decodedToken || typeof decodedToken !== 'object') {
    const err = new Error('Unauthorized: Missing decoded Firebase ID token.');
    err.statusCode = 401;
    throw err;
  }

  const isPrivileged =
    decodedToken.uid === AUTHORIZED_SUPER_ADMIN_UID ||
    decodedToken.role === 'super_admin' ||
    decodedToken.super_admin === true ||
    decodedToken.role === 'admin' ||
    decodedToken.admin === true;

  if (isPrivileged) {
    const err = new Error(
      'Forbidden: Administrator accounts cannot use student profile endpoints.',
    );
    err.statusCode = 403;
    throw err;
  }

  if (!isVitapStudentEmail(decodedToken.email)) {
    const err = new Error(
      'Forbidden: Only @vitapstudent.ac.in student accounts are permitted.',
    );
    err.statusCode = 403;
    throw err;
  }

  if (decodedToken.email_verified !== true) {
    const err = new Error(
      'Forbidden: Please verify your @vitapstudent.ac.in email address first.',
    );
    err.statusCode = 403;
    throw err;
  }

  return decodedToken;
}

export function isStrongAdminPassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= 12 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}
