'use client';

import React, { ReactNode, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/shared/contexts/AuthContext';
import { UserRole } from '@/lib/useProfileSimple';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShieldAlert, LogOut, Loader2 } from 'lucide-react';

export interface RouteConfig {
  path: string;
  requiredRoles: UserRole[];
  redirectPath?: string;
  exact?: boolean;
}

export interface AuthMiddlewareProps {
  children: ReactNode;
  routeConfigs?: RouteConfig[];
  fallbackRedirect?: string;
  showDebugInfo?: boolean;
}

// Default route configurations for different user types
const DEFAULT_ROUTE_CONFIGS: RouteConfig[] = [
  {
    path: '/admin',
    requiredRoles: ['admin'],
    redirectPath: '/admin/login',
    exact: false,
  },
  {
    path: '/driver',
    requiredRoles: ['driver'],
    redirectPath: '/driver/login',
    exact: false,
  },
  {
    path: '/supervisor',
    requiredRoles: ['supervisor', 'admin'],
    redirectPath: '/supervisor/login',
    exact: false,
  },
  {
    path: '/parent',
    requiredRoles: ['parent'],
    redirectPath: '/parent/login',
    exact: false,
  },
];

function LoadingScreen() {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Verifying authentication...</p>
      </div>
    </div>
  );
}

function UnauthorizedScreen({ 
  message, 
  details, 
  redirectPath,
  onSignOut, 
}: { 
  message: string; 
  details?: string; 
  redirectPath?: string;
  onSignOut: () => void;
}) {
  const router = useRouter();

  const handleRedirect = () => {
    if (redirectPath) {
      router.push(redirectPath);
    }
  };

  return (
    <div className="flex h-screen w-full items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-6 text-center p-6 max-w-md mx-auto">
        <ShieldAlert className="h-16 w-16 text-destructive" />
        
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-destructive">{message}</h1>
          {details && (
            <p className="text-muted-foreground">{details}</p>
          )}
        </div>

        <Alert className="w-full">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Access Denied</AlertTitle>
          <AlertDescription>
            You don't have the required permissions to access this area.
            Please contact your administrator if you believe this is an error.
          </AlertDescription>
        </Alert>

        <div className="flex gap-3 w-full">
          {redirectPath && (
            <Button 
              onClick={handleRedirect} 
              variant="default" 
              className="flex-1"
            >
              Go to Login
            </Button>
          )}
          <Button 
            onClick={onSignOut} 
            variant="outline" 
            className="flex-1"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

function DebugInfo({ 
  user, 
  profile, 
  currentPath, 
  matchedRoute, 
}: {
  user: any;
  profile: any;
  currentPath: string;
  matchedRoute?: RouteConfig;
}) {
  return (
    <div className="fixed bottom-4 right-4 bg-background border rounded-lg p-4 shadow-lg max-w-sm text-xs">
      <h3 className="font-semibold mb-2">Auth Debug Info</h3>
      <div className="space-y-1">
        <div><strong>Path:</strong> {currentPath}</div>
        <div><strong>User:</strong> {user?.email || 'None'}</div>
        <div><strong>Role:</strong> {profile?.role || 'None'}</div>
        <div><strong>School:</strong> {profile?.schoolId || 'None'}</div>
        {matchedRoute && (
          <div><strong>Required Roles:</strong> {matchedRoute.requiredRoles.join(', ')}</div>
        )}
      </div>
    </div>
  );
}

export function AuthMiddleware({
  children,
  routeConfigs = DEFAULT_ROUTE_CONFIGS,
  fallbackRedirect = '/login',
  showDebugInfo = false,
}: AuthMiddlewareProps) {
  const { 
    user, 
    profile, 
    loading, 
    error, 
    isAuthenticated, 
    canAccess, 
    signOut, 
  } = useAuth();
  
  const pathname = usePathname();
  const router = useRouter();

  // Find matching route configuration
  const matchedRoute = routeConfigs.find(config => {
    if (config.exact) {
      return pathname === config.path;
    }
    return pathname.startsWith(config.path);
  });

  useEffect(() => {
    // Handle authentication errors
    if (error) {
      console.error('Authentication error:', error);
    }
  }, [error]);

  // Show loading screen while authentication is being verified
  if (loading) {
    return <LoadingScreen />;
  }

  // If no route configuration matches, allow access
  if (!matchedRoute) {
    return (
      <>
        {children}
        {showDebugInfo && (
          <DebugInfo 
            user={user} 
            profile={profile} 
            currentPath={pathname}
          />
        )}
      </>
    );
  }

  // Check if user is authenticated
  if (!isAuthenticated) {
    const redirectPath = matchedRoute.redirectPath || fallbackRedirect;
    
    // Redirect to login page
    useEffect(() => {
      router.push(redirectPath);
    }, [router, redirectPath]);

    return <LoadingScreen />;
  }

  // Check if user has required roles
  if (!canAccess(matchedRoute.requiredRoles)) {
    return (
      <UnauthorizedScreen
        message="Access Denied"
        details={`This area requires one of the following roles: ${matchedRoute.requiredRoles.join(', ')}`}
        redirectPath={matchedRoute.redirectPath}
        onSignOut={signOut}
      />
    );
  }

  // User is authenticated and authorized
  return (
    <>
      {children}
      {showDebugInfo && (
        <DebugInfo 
          user={user} 
          profile={profile} 
          currentPath={pathname}
          matchedRoute={matchedRoute}
        />
      )}
    </>
  );
}

// Hook for checking route access programmatically
export function useRouteAccess() {
  const { canAccess, isAuthenticated } = useAuth();
  const pathname = usePathname();

  const checkAccess = (requiredRoles: UserRole[]): boolean => {
    return isAuthenticated && canAccess(requiredRoles);
  };

  const getCurrentRouteAccess = (routeConfigs: RouteConfig[] = DEFAULT_ROUTE_CONFIGS) => {
    const matchedRoute = routeConfigs.find(config => {
      if (config.exact) {
        return pathname === config.path;
      }
      return pathname.startsWith(config.path);
    });

    if (!matchedRoute) {
      return { hasAccess: true, requiredRoles: [] };
    }

    return {
      hasAccess: checkAccess(matchedRoute.requiredRoles),
      requiredRoles: matchedRoute.requiredRoles,
      redirectPath: matchedRoute.redirectPath,
    };
  };

  return {
    checkAccess,
    getCurrentRouteAccess,
  };
}
