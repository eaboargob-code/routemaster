'use client';

import React, { ReactNode } from 'react';
import { useAuth } from '@/shared/contexts/AuthContext';
import { UserRole } from '@/lib/useProfileSimple';
import { Permission, createPermissionChecker, PermissionContext } from '@/shared/auth/permissions';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShieldAlert, LogOut, Loader2, Lock } from 'lucide-react';

// Base guard component props
interface BaseGuardProps {
  children: ReactNode;
  fallback?: ReactNode;
  showFallback?: boolean;
  loadingComponent?: ReactNode;
}

// Role-based guard props
interface RoleGuardProps extends BaseGuardProps {
  requiredRoles: UserRole[];
  requireAll?: boolean; // If true, user must have ALL roles, otherwise ANY role
}

// Permission-based guard props
interface PermissionGuardProps extends BaseGuardProps {
  requiredPermissions: Permission[];
  requireAll?: boolean; // If true, user must have ALL permissions, otherwise ANY permission
  context?: PermissionContext;
}

// Authentication guard props
interface AuthGuardProps extends BaseGuardProps {
  redirectTo?: string;
}

// Default components
function DefaultLoadingComponent() {
  return (
    <div className="flex items-center justify-center p-4">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span className="ml-2 text-muted-foreground">Loading...</span>
    </div>
  );
}

function DefaultUnauthorizedComponent({ message }: { message?: string }) {
  const { signOut } = useAuth();

  return (
    <div className="flex flex-col items-center gap-4 p-6 text-center">
      <Lock className="h-12 w-12 text-muted-foreground" />
      <div className="space-y-2">
        <h3 className="text-lg font-semibold">Access Restricted</h3>
        <p className="text-muted-foreground">
          {message || "You don't have permission to view this content."}
        </p>
      </div>
      <Button onClick={signOut} variant="outline" size="sm">
        <LogOut className="mr-2 h-4 w-4" />
        Sign Out
      </Button>
    </div>
  );
}

function DefaultForbiddenComponent({ message }: { message?: string }) {
  return (
    <Alert className="border-destructive">
      <ShieldAlert className="h-4 w-4" />
      <AlertTitle>Access Denied</AlertTitle>
      <AlertDescription>
        {message || "You don't have the required permissions to access this feature."}
      </AlertDescription>
    </Alert>
  );
}

// Authentication Guard - Ensures user is logged in
export function AuthGuard({ 
  children, 
  fallback, 
  showFallback = true,
  loadingComponent,
  redirectTo, 
}: AuthGuardProps) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <>{loadingComponent || <DefaultLoadingComponent />}</>;
  }

  if (!isAuthenticated) {
    if (redirectTo && typeof window !== 'undefined') {
      window.location.href = redirectTo;
      return null;
    }

    if (!showFallback) {
      return null;
    }

    return <>{fallback || <DefaultUnauthorizedComponent />}</>;
  }

  return <>{children}</>;
}

// Role Guard - Ensures user has required role(s)
export function RoleGuard({ 
  children, 
  requiredRoles, 
  requireAll = false,
  fallback, 
  showFallback = true,
  loadingComponent, 
}: RoleGuardProps) {
  const { profile, loading, hasRole, hasAnyRole } = useAuth();

  if (loading) {
    return <>{loadingComponent || <DefaultLoadingComponent />}</>;
  }

  if (!profile) {
    if (!showFallback) {
      return null;
    }
    return <>{fallback || <DefaultUnauthorizedComponent message="Authentication required" />}</>;
  }

  const hasRequiredRoles = requireAll 
    ? requiredRoles.every(role => hasRole(role))
    : hasAnyRole(requiredRoles);

  if (!hasRequiredRoles) {
    if (!showFallback) {
      return null;
    }

    const message = `This feature requires ${requireAll ? 'all of' : 'one of'} the following roles: ${requiredRoles.join(', ')}`;
    return <>{fallback || <DefaultForbiddenComponent message={message} />}</>;
  }

  return <>{children}</>;
}

// Permission Guard - Ensures user has required permission(s)
export function PermissionGuard({ 
  children, 
  requiredPermissions, 
  requireAll = false,
  context,
  fallback, 
  showFallback = true,
  loadingComponent, 
}: PermissionGuardProps) {
  const { profile, loading } = useAuth();

  if (loading) {
    return <>{loadingComponent || <DefaultLoadingComponent />}</>;
  }

  if (!profile) {
    if (!showFallback) {
      return null;
    }
    return <>{fallback || <DefaultUnauthorizedComponent message="Authentication required" />}</>;
  }

  const permissionChecker = createPermissionChecker(profile.role, profile, context);
  
  const hasRequiredPermissions = requireAll
    ? permissionChecker.hasAllPermissions(requiredPermissions)
    : permissionChecker.hasAnyPermission(requiredPermissions);

  if (!hasRequiredPermissions) {
    if (!showFallback) {
      return null;
    }

    const message = `This feature requires ${requireAll ? 'all of' : 'one of'} the following permissions: ${requiredPermissions.join(', ')}`;
    return <>{fallback || <DefaultForbiddenComponent message={message} />}</>;
  }

  return <>{children}</>;
}

// Admin Guard - Shortcut for admin-only content
export function AdminGuard(props: Omit<RoleGuardProps, 'requiredRoles'>) {
  return <RoleGuard {...props} requiredRoles={['admin']} />;
}

// Driver Guard - Shortcut for driver-only content
export function DriverGuard(props: Omit<RoleGuardProps, 'requiredRoles'>) {
  return <RoleGuard {...props} requiredRoles={['driver']} />;
}

// Supervisor Guard - Shortcut for supervisor/admin content
export function SupervisorGuard(props: Omit<RoleGuardProps, 'requiredRoles'>) {
  return <RoleGuard {...props} requiredRoles={['supervisor', 'admin']} />;
}

// Parent Guard - Shortcut for parent-only content
export function ParentGuard(props: Omit<RoleGuardProps, 'requiredRoles'>) {
  return <RoleGuard {...props} requiredRoles={['parent']} />;
}

// Staff Guard - Shortcut for staff (admin, supervisor, driver) content
export function StaffGuard(props: Omit<RoleGuardProps, 'requiredRoles'>) {
  return <RoleGuard {...props} requiredRoles={['admin', 'supervisor', 'driver']} />;
}

// Conditional rendering based on authentication state
export function IfAuthenticated({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { isAuthenticated } = useAuth();
  return <>{isAuthenticated ? children : fallback}</>;
}

export function IfNotAuthenticated({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { isAuthenticated } = useAuth();
  return <>{!isAuthenticated ? children : fallback}</>;
}

// Conditional rendering based on roles
export function IfRole({ role, children, fallback }: { role: UserRole; children: ReactNode; fallback?: ReactNode }) {
  const { hasRole } = useAuth();
  return <>{hasRole(role) ? children : fallback}</>;
}

export function IfAnyRole({ roles, children, fallback }: { roles: UserRole[]; children: ReactNode; fallback?: ReactNode }) {
  const { hasAnyRole } = useAuth();
  return <>{hasAnyRole(roles) ? children : fallback}</>;
}

// Conditional rendering based on permissions
export function IfPermission({ 
  permission, 
  children, 
  fallback, 
  context, 
}: { 
  permission: Permission; 
  children: ReactNode; 
  fallback?: ReactNode;
  context?: PermissionContext;
}) {
  const { profile } = useAuth();
  
  if (!profile) {
    return <>{fallback}</>;
  }

  const permissionChecker = createPermissionChecker(profile.role, profile, context);
  const hasPermission = permissionChecker.hasPermission(permission);
  
  return <>{hasPermission ? children : fallback}</>;
}

export function IfAnyPermission({ 
  permissions, 
  children, 
  fallback, 
  context, 
}: { 
  permissions: Permission[]; 
  children: ReactNode; 
  fallback?: ReactNode;
  context?: PermissionContext;
}) {
  const { profile } = useAuth();
  
  if (!profile) {
    return <>{fallback}</>;
  }

  const permissionChecker = createPermissionChecker(profile.role, profile, context);
  const hasAnyPermission = permissionChecker.hasAnyPermission(permissions);
  
  return <>{hasAnyPermission ? children : fallback}</>;
}
