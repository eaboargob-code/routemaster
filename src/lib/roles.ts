/**
 * Enhanced Role Management System
 * 
 * Comprehensive role checking and permission management with super admin support.
 * Provides utilities for role hierarchy, permission checking, and access control.
 */

import { featureFlags } from '@/config/featureFlags';
import type { 
  EnhancedUserRole, 
  EnhancedUserProfile, 
  EnhancedUserPermissions,
  RoleHierarchy,
  RequiredRole,
  AuthUser 
} from '@/types/shared/user';

// Role hierarchy for permission checking
export const ROLE_HIERARCHY: RoleHierarchy = {
  superadmin: 5,
  admin: 4,
  supervisor: 3,
  driver: 2,
  parent: 1,
};

/**
 * Check if user is super admin
 */
export const isSuperAdmin = (user: AuthUser | EnhancedUserProfile | null): boolean => {
  if (!user || !featureFlags.superAdmin) return false;
  
  // Check custom claims for Firebase Auth users
  if ('customClaims' in user && user.customClaims) {
    return user.customClaims.role === 'superadmin' || user.customClaims.superadmin === true;
  }
  
  // Check role property for profile users
  if ('role' in user) {
    return user.role === 'superadmin';
  }
  
  return false;
};

/**
 * Check if user can access super admin features
 */
export const canAccessSuperAdmin = (user: AuthUser | EnhancedUserProfile | null): boolean => {
  return isSuperAdmin(user) && featureFlags.superAdmin;
};

/**
 * Check if user can perform super admin write operations
 */
export const canPerformSuperAdminWrites = (user: AuthUser | EnhancedUserProfile | null): boolean => {
  return canAccessSuperAdmin(user) && featureFlags.superAdminWrites;
};

/**
 * Get user role with fallback
 */
export const getUserRole = (user: AuthUser | EnhancedUserProfile | null): EnhancedUserRole | null => {
  if (!user) return null;
  
  // Check custom claims first
  if ('customClaims' in user && user.customClaims?.role) {
    return user.customClaims.role as EnhancedUserRole;
  }
  
  // Check role property
  if ('role' in user) {
    return user.role;
  }
  
  return null;
};

/**
 * Check if user has required role or higher
 */
export const hasRole = (user: AuthUser | EnhancedUserProfile | null, requiredRole: RequiredRole): boolean => {
  const userRole = getUserRole(user);
  if (!userRole) return false;
  
  const userLevel = ROLE_HIERARCHY[userRole];
  const requiredLevel = ROLE_HIERARCHY[requiredRole];
  
  return userLevel >= requiredLevel;
};

/**
 * Check if user has any of the specified roles
 */
export const hasAnyRole = (user: AuthUser | EnhancedUserProfile | null, roles: RequiredRole[]): boolean => {
  return roles.some(role => hasRole(user, role));
};

/**
 * Check if user has all of the specified roles (user role must be equal or higher than all)
 */
export const hasAllRoles = (user: AuthUser | EnhancedUserProfile | null, roles: RequiredRole[]): boolean => {
  if (roles.length === 0) return true;
  const highestRequiredRole = roles.reduce((highest, role) => 
    ROLE_HIERARCHY[role] > ROLE_HIERARCHY[highest] ? role : highest
  );
  return hasRole(user, highestRequiredRole);
};

/**
 * Get default permissions for a role
 */
export const getDefaultPermissions = (role: EnhancedUserRole): EnhancedUserPermissions => {
  const basePermissions: EnhancedUserPermissions = {
    canManageUsers: false,
    canManageTrips: false,
    canManageRoutes: false,
    canViewReports: false,
    canManageSchool: false,
    canDriveTrips: false,
    canSuperviseTrips: false,
    canUseBulkOperations: false,
    canAccessOfflineMode: false,
    canViewAnalytics: false,
    canManageNotifications: false,
    canExportData: false,
  };

  switch (role) {
    case 'superadmin':
      return {
        ...basePermissions,
        canManageUsers: true,
        canManageTrips: true,
        canManageRoutes: true,
        canViewReports: true,
        canManageSchool: true,
        canUseBulkOperations: true,
        canViewAnalytics: true,
        canManageNotifications: true,
        canExportData: true,
        canAccessSuperAdmin: true,
        canManageAllSchools: true,
        canViewGlobalMetrics: true,
        canManageSystem: true,
      };
      
    case 'admin':
      return {
        ...basePermissions,
        canManageUsers: true,
        canManageTrips: true,
        canManageRoutes: true,
        canViewReports: true,
        canManageSchool: true,
        canUseBulkOperations: featureFlags.bulkOperations,
        canViewAnalytics: true,
        canManageNotifications: true,
        canExportData: true,
      };
      
    case 'supervisor':
      return {
        ...basePermissions,
        canManageTrips: true,
        canSuperviseTrips: true,
        canViewReports: true,
        canViewAnalytics: true,
      };
      
    case 'driver':
      return {
        ...basePermissions,
        canDriveTrips: true,
        canAccessOfflineMode: featureFlags.offlineMode,
      };
      
    case 'parent':
      return {
        ...basePermissions,
        // Parents have minimal permissions by default
      };
      
    default:
      return basePermissions;
  }
};

/**
 * Check if user has specific permission
 */
export const hasPermission = (
  user: EnhancedUserProfile | null, 
  permission: keyof EnhancedUserPermissions
): boolean => {
  if (!user) return false;
  
  // Super admin has all permissions when feature is enabled
  if (isSuperAdmin(user) && featureFlags.superAdmin) {
    return true;
  }
  
  // Check user's specific permissions
  if (user.permissions) {
    return user.permissions[permission] === true;
  }
  
  // Fallback to default role permissions
  const defaultPermissions = getDefaultPermissions(user.role);
  return defaultPermissions[permission] === true;
};

/**
 * Check if user can access a specific resource
 */
export const canAccessResource = (
  user: EnhancedUserProfile | null,
  resource: string,
  action: 'read' | 'write' | 'delete' = 'read'
): boolean => {
  if (!user) return false;
  
  // Super admin can access everything
  if (canAccessSuperAdmin(user)) {
    return action === 'write' ? canPerformSuperAdminWrites(user) : true;
  }
  
  // Resource-specific access control
  switch (resource) {
    case 'users':
      return action === 'read' ? hasRole(user, 'supervisor') : hasPermission(user, 'canManageUsers');
      
    case 'trips':
      return action === 'read' ? hasRole(user, 'driver') : hasPermission(user, 'canManageTrips');
      
    case 'routes':
      return action === 'read' ? hasRole(user, 'driver') : hasPermission(user, 'canManageRoutes');
      
    case 'reports':
      return hasPermission(user, 'canViewReports');
      
    case 'school':
      return action === 'read' ? hasRole(user, 'driver') : hasPermission(user, 'canManageSchool');
      
    case 'analytics':
      return hasPermission(user, 'canViewAnalytics');
      
    default:
      return false;
  }
};

/**
 * Determine whether the current user can supervise a specific trip.
 * Centralizes gating logic used across driver and route pages.
 */
export const canSuperviseTrip = (
  profile: any,
  trip?: { supervisorId?: string; allowDriverAsSupervisor?: boolean; driverSupervisionLocked?: boolean },
  userId?: string
): boolean => {
  if (!profile || !trip || !userId) return false;
  if (trip.supervisorId === userId) return true;
  if (trip.driverSupervisionLocked === true) {
    return profile.supervisorMode === true && trip.allowDriverAsSupervisor === true;
  }
  // When not locked and user is driver, require BOTH:
  // - Driver has turned ON supervisor mode (explicit consent)
  // - Admin has allowed driver supervision for the trip
  // This prevents supervisory UI (board/drop, QR) from appearing when the toggle is OFF
  // even if the trip allows driver supervision.
  return profile.supervisorMode === true && trip.allowDriverAsSupervisor === true;
};

/**
 * Get user's effective permissions (combining role defaults and custom permissions)
 */
export const getEffectivePermissions = (user: EnhancedUserProfile | null): EnhancedUserPermissions => {
  if (!user) return getDefaultPermissions('parent');
  
  const defaultPermissions = getDefaultPermissions(user.role);
  
  // Merge with user's custom permissions
  if (user.permissions) {
    return { ...defaultPermissions, ...user.permissions };
  }
  
  return defaultPermissions;
};

/**
 * Utility for role-based component rendering
 */
export const withRole = <T>(
  user: EnhancedUserProfile | null,
  requiredRole: RequiredRole,
  component: T,
  fallback: T | null = null
): T | null => {
  return hasRole(user, requiredRole) ? component : fallback;
};

/**
 * Utility for permission-based component rendering
 */
export const withPermission = <T>(
  user: EnhancedUserProfile | null,
  permission: keyof EnhancedUserPermissions,
  component: T,
  fallback: T | null = null
): T | null => {
  return hasPermission(user, permission) ? component : fallback;
};
