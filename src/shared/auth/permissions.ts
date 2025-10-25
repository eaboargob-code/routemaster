import { UserRole } from '@/lib/useProfileSimple';

// Define specific permissions for granular access control
export enum Permission {
  // User Management
  VIEW_USERS = 'view_users',
  CREATE_USERS = 'create_users',
  EDIT_USERS = 'edit_users',
  DELETE_USERS = 'delete_users',
  MANAGE_USER_ROLES = 'manage_user_roles',
  
  // School Management
  VIEW_SCHOOL_SETTINGS = 'view_school_settings',
  EDIT_SCHOOL_SETTINGS = 'edit_school_settings',
  MANAGE_SCHOOL_DATA = 'manage_school_data',
  
  // Bus Management
  VIEW_BUSES = 'view_buses',
  CREATE_BUSES = 'create_buses',
  EDIT_BUSES = 'edit_buses',
  DELETE_BUSES = 'delete_buses',
  ASSIGN_DRIVERS = 'assign_drivers',
  
  // Route Management
  VIEW_ROUTES = 'view_routes',
  CREATE_ROUTES = 'create_routes',
  EDIT_ROUTES = 'edit_routes',
  DELETE_ROUTES = 'delete_routes',
  MANAGE_ROUTE_ASSIGNMENTS = 'manage_route_assignments',
  
  // Trip Management
  VIEW_TRIPS = 'view_trips',
  CREATE_TRIPS = 'create_trips',
  EDIT_TRIPS = 'edit_trips',
  DELETE_TRIPS = 'delete_trips',
  START_TRIP = 'start_trip',
  END_TRIP = 'end_trip',
  TRACK_TRIP = 'track_trip',
  
  // Student Management
  VIEW_STUDENTS = 'view_students',
  CREATE_STUDENTS = 'create_students',
  EDIT_STUDENTS = 'edit_students',
  DELETE_STUDENTS = 'delete_students',
  ASSIGN_STUDENTS_TO_ROUTES = 'assign_students_to_routes',
  
  // Parent Management
  VIEW_PARENTS = 'view_parents',
  LINK_PARENT_TO_STUDENT = 'link_parent_to_student',
  UNLINK_PARENT_FROM_STUDENT = 'unlink_parent_from_student',
  
  // Tracking & Monitoring
  VIEW_LIVE_TRACKING = 'view_live_tracking',
  VIEW_TRIP_HISTORY = 'view_trip_history',
  VIEW_ANALYTICS = 'view_analytics',
  EXPORT_DATA = 'export_data',
  
  // Notifications
  SEND_NOTIFICATIONS = 'send_notifications',
  MANAGE_NOTIFICATION_SETTINGS = 'manage_notification_settings',
  
  // System Administration
  VIEW_SYSTEM_LOGS = 'view_system_logs',
  MANAGE_SYSTEM_SETTINGS = 'manage_system_settings',
  BACKUP_DATA = 'backup_data',
  RESTORE_DATA = 'restore_data',
}

// Define permission sets for each role
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    // Full access to everything
    Permission.VIEW_USERS,
    Permission.CREATE_USERS,
    Permission.EDIT_USERS,
    Permission.DELETE_USERS,
    Permission.MANAGE_USER_ROLES,
    Permission.VIEW_SCHOOL_SETTINGS,
    Permission.EDIT_SCHOOL_SETTINGS,
    Permission.MANAGE_SCHOOL_DATA,
    Permission.VIEW_BUSES,
    Permission.CREATE_BUSES,
    Permission.EDIT_BUSES,
    Permission.DELETE_BUSES,
    Permission.ASSIGN_DRIVERS,
    Permission.VIEW_ROUTES,
    Permission.CREATE_ROUTES,
    Permission.EDIT_ROUTES,
    Permission.DELETE_ROUTES,
    Permission.MANAGE_ROUTE_ASSIGNMENTS,
    Permission.VIEW_TRIPS,
    Permission.CREATE_TRIPS,
    Permission.EDIT_TRIPS,
    Permission.DELETE_TRIPS,
    Permission.START_TRIP,
    Permission.END_TRIP,
    Permission.TRACK_TRIP,
    Permission.VIEW_STUDENTS,
    Permission.CREATE_STUDENTS,
    Permission.EDIT_STUDENTS,
    Permission.DELETE_STUDENTS,
    Permission.ASSIGN_STUDENTS_TO_ROUTES,
    Permission.VIEW_PARENTS,
    Permission.LINK_PARENT_TO_STUDENT,
    Permission.UNLINK_PARENT_FROM_STUDENT,
    Permission.VIEW_LIVE_TRACKING,
    Permission.VIEW_TRIP_HISTORY,
    Permission.VIEW_ANALYTICS,
    Permission.EXPORT_DATA,
    Permission.SEND_NOTIFICATIONS,
    Permission.MANAGE_NOTIFICATION_SETTINGS,
    Permission.VIEW_SYSTEM_LOGS,
    Permission.MANAGE_SYSTEM_SETTINGS,
    Permission.BACKUP_DATA,
    Permission.RESTORE_DATA,
  ],
  
  supervisor: [
    // Supervisory access with some administrative capabilities
    Permission.VIEW_USERS,
    Permission.EDIT_USERS,
    Permission.VIEW_SCHOOL_SETTINGS,
    Permission.VIEW_BUSES,
    Permission.EDIT_BUSES,
    Permission.ASSIGN_DRIVERS,
    Permission.VIEW_ROUTES,
    Permission.CREATE_ROUTES,
    Permission.EDIT_ROUTES,
    Permission.MANAGE_ROUTE_ASSIGNMENTS,
    Permission.VIEW_TRIPS,
    Permission.CREATE_TRIPS,
    Permission.EDIT_TRIPS,
    Permission.START_TRIP,
    Permission.END_TRIP,
    Permission.TRACK_TRIP,
    Permission.VIEW_STUDENTS,
    Permission.CREATE_STUDENTS,
    Permission.EDIT_STUDENTS,
    Permission.ASSIGN_STUDENTS_TO_ROUTES,
    Permission.VIEW_PARENTS,
    Permission.LINK_PARENT_TO_STUDENT,
    Permission.UNLINK_PARENT_FROM_STUDENT,
    Permission.VIEW_LIVE_TRACKING,
    Permission.VIEW_TRIP_HISTORY,
    Permission.VIEW_ANALYTICS,
    Permission.EXPORT_DATA,
    Permission.SEND_NOTIFICATIONS,
    Permission.MANAGE_NOTIFICATION_SETTINGS,
  ],
  
  driver: [
    // Driver-specific permissions
    Permission.VIEW_TRIPS,
    Permission.START_TRIP,
    Permission.END_TRIP,
    Permission.TRACK_TRIP,
    Permission.VIEW_STUDENTS,
    Permission.VIEW_ROUTES,
    Permission.VIEW_LIVE_TRACKING,
    Permission.VIEW_TRIP_HISTORY,
  ],
  
  parent: [
    // Parent-specific permissions (limited to their own children)
    Permission.VIEW_STUDENTS, // Limited to their linked children
    Permission.VIEW_TRIPS, // Limited to their children's trips
    Permission.VIEW_LIVE_TRACKING, // Limited to their children's buses
    Permission.VIEW_TRIP_HISTORY, // Limited to their children's trip history
  ],
};

// Permission checking utilities
export class PermissionChecker {
  private userRole: UserRole;
  private permissions: Permission[];

  constructor(userRole: UserRole) {
    this.userRole = userRole;
    this.permissions = ROLE_PERMISSIONS[userRole] || [];
  }

  hasPermission(permission: Permission): boolean {
    return this.permissions.includes(permission);
  }

  hasAnyPermission(permissions: Permission[]): boolean {
    return permissions.some(permission => this.hasPermission(permission));
  }

  hasAllPermissions(permissions: Permission[]): boolean {
    return permissions.every(permission => this.hasPermission(permission));
  }

  getPermissions(): Permission[] {
    return [...this.permissions];
  }

  canManageUsers(): boolean {
    return this.hasAnyPermission([
      Permission.CREATE_USERS,
      Permission.EDIT_USERS,
      Permission.DELETE_USERS,
    ]);
  }

  canManageBuses(): boolean {
    return this.hasAnyPermission([
      Permission.CREATE_BUSES,
      Permission.EDIT_BUSES,
      Permission.DELETE_BUSES,
    ]);
  }

  canManageRoutes(): boolean {
    return this.hasAnyPermission([
      Permission.CREATE_ROUTES,
      Permission.EDIT_ROUTES,
      Permission.DELETE_ROUTES,
    ]);
  }

  canManageTrips(): boolean {
    return this.hasAnyPermission([
      Permission.CREATE_TRIPS,
      Permission.EDIT_TRIPS,
      Permission.DELETE_TRIPS,
    ]);
  }

  canOperateTrips(): boolean {
    return this.hasAnyPermission([
      Permission.START_TRIP,
      Permission.END_TRIP,
      Permission.TRACK_TRIP,
    ]);
  }

  canManageStudents(): boolean {
    return this.hasAnyPermission([
      Permission.CREATE_STUDENTS,
      Permission.EDIT_STUDENTS,
      Permission.DELETE_STUDENTS,
    ]);
  }

  canViewAnalytics(): boolean {
    return this.hasPermission(Permission.VIEW_ANALYTICS);
  }

  canExportData(): boolean {
    return this.hasPermission(Permission.EXPORT_DATA);
  }

  canManageSystem(): boolean {
    return this.hasAnyPermission([
      Permission.MANAGE_SYSTEM_SETTINGS,
      Permission.VIEW_SYSTEM_LOGS,
      Permission.BACKUP_DATA,
      Permission.RESTORE_DATA,
    ]);
  }
}

// Context-aware permission checking
export interface PermissionContext {
  schoolId?: string;
  userId?: string;
  studentId?: string;
  tripId?: string;
  routeId?: string;
  busId?: string;
}

export class ContextualPermissionChecker extends PermissionChecker {
  private context: PermissionContext;
  private userProfile: any; // UserProfile type

  constructor(userRole: UserRole, userProfile: any, context: PermissionContext = {}) {
    super(userRole);
    this.userProfile = userProfile;
    this.context = context;
  }

  // Override permission checking with context awareness
  hasPermission(permission: Permission): boolean {
    const basePermission = super.hasPermission(permission);
    
    if (!basePermission) {
      return false;
    }

    // Apply contextual restrictions for parents
    if (this.userRole === 'parent') {
      return this.checkParentContextualPermission(permission);
    }

    // Apply school-level restrictions
    if (this.context.schoolId && this.userProfile.schoolId !== this.context.schoolId) {
      return false;
    }

    return true;
  }

  private checkParentContextualPermission(permission: Permission): boolean {
    // Parents can only access data related to their linked children
    switch (permission) {
      case Permission.VIEW_STUDENTS:
      case Permission.VIEW_TRIPS:
      case Permission.VIEW_LIVE_TRACKING:
      case Permission.VIEW_TRIP_HISTORY:
        // Would need to check if the student/trip is linked to this parent
        // This would require additional database queries in practice
        return true; // Simplified for now
      default:
        return false;
    }
  }
}

// Helper function to create permission checker
export function createPermissionChecker(
  userRole: UserRole, 
  userProfile?: any, 
  context?: PermissionContext
): PermissionChecker | ContextualPermissionChecker {
  if (userProfile && context) {
    return new ContextualPermissionChecker(userRole, userProfile, context);
  }
  return new PermissionChecker(userRole);
}

// Permission-based component wrapper
export function hasPermission(userRole: UserRole, permission: Permission): boolean {
  const checker = new PermissionChecker(userRole);
  return checker.hasPermission(permission);
}

export function hasAnyPermission(userRole: UserRole, permissions: Permission[]): boolean {
  const checker = new PermissionChecker(userRole);
  return checker.hasAnyPermission(permissions);
}

export function hasAllPermissions(userRole: UserRole, permissions: Permission[]): boolean {
  const checker = new PermissionChecker(userRole);
  return checker.hasAllPermissions(permissions);
}
