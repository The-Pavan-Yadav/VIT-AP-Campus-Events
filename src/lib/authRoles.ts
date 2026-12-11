import type { User } from 'firebase/auth';

/**
 * Exact three-role authorization model for VIT AP Campus Events.
 * Roles are authoritative only via server-assigned Firebase Auth custom claims.
 */
export const USER_ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  STUDENT: 'student',
} as const;

/**
 * Single authorized Super Admin Firebase UID.
 */
export const AUTHORIZED_SUPER_ADMIN_UID = 'UIrYD9I1iVdDxjgzsP04vUi8i1M2';

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export interface FirebaseRoleClaims {
  role?: UserRole;
  super_admin?: boolean;
  admin?: boolean;
  student?: boolean;
}

export interface ResolvedAuthIdentity {
  uid: string;
  email: string | null;
  role: UserRole;
  claims: FirebaseRoleClaims;
}

export const PORTAL_ACCESS_BY_ROLE: Record<
  UserRole,
  { defaultHome: string; allowedPortals: Array<'student' | 'admin' | 'super_admin'> }
> = {
  [USER_ROLES.SUPER_ADMIN]: {
    defaultHome: '/super-admin',
    allowedPortals: ['super_admin', 'admin', 'student'],
  },
  [USER_ROLES.ADMIN]: {
    defaultHome: '/admin',
    allowedPortals: ['admin', 'student'],
  },
  [USER_ROLES.STUDENT]: {
    defaultHome: '/',
    allowedPortals: ['student'],
  },
};

export function extractRoleFromClaims(
  claims: Record<string, unknown>,
  uid?: string,
): UserRole {
  const hasSuperAdminClaim =
    claims.role === USER_ROLES.SUPER_ADMIN || claims.super_admin === true;

  // Enforce strictly ONE authorized Super Admin account when UID is provided.
  if (hasSuperAdminClaim && (!uid || uid === AUTHORIZED_SUPER_ADMIN_UID)) {
    return USER_ROLES.SUPER_ADMIN;
  }
  if (claims.role === USER_ROLES.ADMIN || claims.admin === true) {
    return USER_ROLES.ADMIN;
  }
  return USER_ROLES.STUDENT;
}

export function isAuthorizedSuperAdmin(
  uid: string | null | undefined,
  claims: Record<string, unknown> | null | undefined,
): boolean {
  if (!uid || !claims) return false;
  if (uid !== AUTHORIZED_SUPER_ADMIN_UID) return false;
  return claims.role === USER_ROLES.SUPER_ADMIN && claims.super_admin === true;
}

export function isAuthorizedAdmin(
  uid: string | null | undefined,
  claims: Record<string, unknown> | null | undefined,
): boolean {
  if (!uid || !claims) return false;
  if (isAuthorizedSuperAdmin(uid, claims)) return true;
  return (
    claims.role === USER_ROLES.ADMIN &&
    claims.admin === true &&
    claims.super_admin !== true
  );
}

/**
 * Resolves the authenticated user's authoritative role from Firebase ID token custom claims.
 * Pass `forceRefresh = true` after role changes or initial onboarding.
 */
export async function resolveUserRole(
  user: User,
  forceRefresh = false,
): Promise<ResolvedAuthIdentity> {
  const tokenResult = await user.getIdTokenResult(forceRefresh);
  const rawClaims = tokenResult.claims as Record<string, unknown>;
  const role = extractRoleFromClaims(rawClaims, user.uid);

  return {
    uid: user.uid,
    email: user.email,
    role,
    claims: {
      role,
      super_admin: isAuthorizedSuperAdmin(user.uid, rawClaims),
      admin: role === USER_ROLES.ADMIN || isAuthorizedSuperAdmin(user.uid, rawClaims),
      student: true,
    },
  };
}

export function isValidStudentEmail(email: string | null | undefined): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function normalizeRegNo(regNo: string): string {
  return regNo.trim().toUpperCase();
}

export function isValidRegNo(regNo: string): boolean {
  return /^[A-Z0-9]{6,20}$/.test(normalizeRegNo(regNo));
}

export function hasRequiredRole(
  userRole: UserRole | null | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  if (!userRole) return false;
  return allowedRoles.includes(userRole);
}
