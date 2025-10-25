/**
 * User role types
 */
export type UserRole = 'admin' | 'driver' | 'supervisor' | 'parent';

/**
 * User interface for basic user information
 */
export interface User {
  id: string;
  role: UserRole;
}

/**
 * Extended user profile interface with additional details
 */
export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  schoolId: string;
  active: boolean;
  pending?: boolean;
  displayName?: string;
  phoneNumber?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * User authentication state
 */
export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

/**
 * User permissions based on role
 */
export interface UserPermissions {
  canManageUsers: boolean;
  canManageTrips: boolean;
  canManageRoutes: boolean;
  canViewReports: boolean;
  canManageSchool: boolean;
  canDriveTrips: boolean;
  canSuperviseTrips: boolean;
  canViewChildTrips: boolean;
}
