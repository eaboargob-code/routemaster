/**
 * Enhanced User Types for RouteMASTER
 * 
 * Extended user types that include super admin functionality and enhanced permissions.
 * These types build upon the existing user types while adding new capabilities.
 */

// Re-export existing types for backward compatibility
export type { UserRole, User, UserProfile, AuthUser, UserPermissions } from '../user';

// Enhanced user role with super admin
export type EnhancedUserRole = 'admin' | 'driver' | 'supervisor' | 'parent' | 'superadmin';

// Super Admin specific interface
export interface SuperAdminProfile {
  uid: string;
  email: string;
  role: 'superadmin';
  displayName?: string;
  permissions: SuperAdminPermissions;
  accessLevel: 'read' | 'write' | 'full';
  createdAt: Date;
  lastActive: Date;
  createdBy: string;
}

export interface SuperAdminPermissions {
  canAccessAllSchools: boolean;
  canManageSchools: boolean;
  canViewGlobalMetrics: boolean;
  canManageUsers: boolean;
  canViewAuditLogs: boolean;
  canManageSystem: boolean;
  canExportData: boolean;
  canManageFeatureFlags: boolean;
}

// Enhanced user profile with super admin support
export interface EnhancedUserProfile {
  uid: string;
  email: string;
  role: EnhancedUserRole;
  schoolId?: string; // Optional for super admin
  active: boolean;
  pending?: boolean;
  displayName?: string;
  phoneNumber?: string;
  permissions: EnhancedUserPermissions;
  metadata?: UserMetadata;
  createdAt?: Date;
  updatedAt?: Date;
  lastActive?: Date;
}

export interface EnhancedUserPermissions {
  // Existing permissions
  canManageUsers: boolean;
  canManageTrips: boolean;
  canManageRoutes: boolean;
  canViewReports: boolean;
  canManageSchool: boolean;
  canDriveTrips: boolean;
  canSuperviseTrips: boolean;
  
  // Enhanced permissions
  canUseBulkOperations: boolean;
  canAccessOfflineMode: boolean;
  canViewAnalytics: boolean;
  canManageNotifications: boolean;
  canExportData: boolean;
  
  // Super admin permissions
  canAccessSuperAdmin?: boolean;
  canManageAllSchools?: boolean;
  canViewGlobalMetrics?: boolean;
  canManageSystem?: boolean;
}

export interface UserMetadata {
  lastLoginAt?: Date;
  loginCount?: number;
  preferredLanguage?: string;
  timezone?: string;
  notificationPreferences?: NotificationPreferences;
  uiPreferences?: UIPreferences;
}

export interface NotificationPreferences {
  email: boolean;
  push: boolean;
  sms: boolean;
  inApp: boolean;
  frequency: 'immediate' | 'hourly' | 'daily' | 'weekly';
}

export interface UIPreferences {
  theme: 'light' | 'dark' | 'auto';
  language: string;
  compactMode: boolean;
  showTutorials: boolean;
}

// User session information
export interface UserSession {
  uid: string;
  sessionId: string;
  startTime: Date;
  lastActivity: Date;
  ipAddress?: string;
  userAgent?: string;
  deviceInfo?: DeviceInfo;
}

export interface DeviceInfo {
  type: 'mobile' | 'tablet' | 'desktop';
  os: string;
  browser: string;
  version: string;
}

// User activity tracking
export interface UserActivity {
  uid: string;
  action: string;
  resource: string;
  resourceId?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

// Helper type for role checking
export type RoleHierarchy = {
  superadmin: 5;
  admin: 4;
  supervisor: 3;
  driver: 2;
  parent: 1;
};

// Utility types for role-based access
export type RequiredRole = keyof RoleHierarchy;
export type RolePermissionMap = Record<EnhancedUserRole, EnhancedUserPermissions>;
