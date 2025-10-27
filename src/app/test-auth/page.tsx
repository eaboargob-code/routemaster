'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { 
  Shield, 
  User, 
  Clock, 
  Key, 
  CheckCircle, 
  XCircle, 
  AlertTriangle,
  RefreshCw,
  LogOut,
  Eye,
  EyeOff,
} from 'lucide-react';

// Import our new authentication system
import { AuthProvider, useAuth } from '@/shared/contexts/AuthContext';
import { 
  AuthGuard, 
  RoleGuard, 
  PermissionGuard, 
  AdminGuard, 
  DriverGuard, 
  SupervisorGuard, 
  ParentGuard,
  IfAuthenticated,
  IfNotAuthenticated,
  IfRole,
  IfPermission,
} from '@/shared/components/AuthGuard';
import { AuthMiddleware } from '@/shared/middleware/AuthMiddleware';
import { Permission, createPermissionChecker } from '@/shared/auth/permissions';
import { getSessionManager } from '@/shared/auth/sessionManager';
import { loginUser, logoutUser, resetPassword } from '@/shared/auth/authFlows';

// Test components for different authentication scenarios
function AuthStatusCard() {
  const { 
    user, 
    profile, 
    loading, 
    error, 
    isAuthenticated, 
    isAdmin, 
    isDriver, 
    isSupervisor, 
    isParent, 
  } = useAuth();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <User className="h-5 w-5" />
          Authentication Status
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Authenticated</Label>
            <div className="flex items-center gap-2">
              {isAuthenticated ? (
                <CheckCircle className="h-4 w-4 text-green-500" />
              ) : (
                <XCircle className="h-4 w-4 text-red-500" />
              )}
              <span>{isAuthenticated ? 'Yes' : 'No'}</span>
            </div>
          </div>
          
          <div>
            <Label>Loading</Label>
            <div className="flex items-center gap-2">
              {loading ? (
                <RefreshCw className="h-4 w-4 animate-spin text-blue-500" />
              ) : (
                <CheckCircle className="h-4 w-4 text-green-500" />
              )}
              <span>{loading ? 'Yes' : 'No'}</span>
            </div>
          </div>
        </div>

        {user && (
          <div className="space-y-2">
            <Label>User Information</Label>
            <div className="text-sm space-y-1">
              <div><strong>UID:</strong> {user.uid}</div>
              <div><strong>Email:</strong> {user.email}</div>
              <div><strong>Display Name:</strong> {user.displayName || 'Not set'}</div>
            </div>
          </div>
        )}

        {profile && (
          <div className="space-y-2">
            <Label>Profile Information</Label>
            <div className="text-sm space-y-1">
              <div><strong>Role:</strong> <Badge variant="outline">{profile.role}</Badge></div>
              <div><strong>School ID:</strong> {profile.schoolId}</div>
              <div><strong>School Name:</strong> {profile.schoolName || 'Not set'}</div>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label>Role Checks</Label>
          <div className="flex gap-2 flex-wrap">
            <Badge variant={isAdmin ? 'default' : 'secondary'}>
              Admin: {isAdmin ? 'Yes' : 'No'}
            </Badge>
            <Badge variant={isDriver ? 'default' : 'secondary'}>
              Driver: {isDriver ? 'Yes' : 'No'}
            </Badge>
            <Badge variant={isSupervisor ? 'default' : 'secondary'}>
              Supervisor: {isSupervisor ? 'Yes' : 'No'}
            </Badge>
            <Badge variant={isParent ? 'default' : 'secondary'}>
              Parent: {isParent ? 'Yes' : 'No'}
            </Badge>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Authentication Error</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

function PermissionTestCard() {
  const { profile } = useAuth();
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>([]);

  const testPermissions = [
    Permission.VIEW_USERS,
    Permission.CREATE_USERS,
    Permission.EDIT_USERS,
    Permission.DELETE_USERS,
    Permission.VIEW_BUSES,
    Permission.CREATE_BUSES,
    Permission.START_TRIP,
    Permission.END_TRIP,
    Permission.VIEW_ANALYTICS,
    Permission.MANAGE_SYSTEM_SETTINGS,
  ];

  const permissionChecker = profile ? createPermissionChecker(profile.role) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key className="h-5 w-5" />
          Permission Testing
        </CardTitle>
        <CardDescription>
          Test granular permissions for the current user role
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!profile ? (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>Please log in to test permissions</AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-4">
            <div>
              <Label>Current Role: <Badge>{profile.role}</Badge></Label>
            </div>
            
            <div className="grid grid-cols-1 gap-2">
              {testPermissions.map(permission => {
                const hasPermission = permissionChecker?.hasPermission(permission) || false;
                return (
                  <div key={permission} className="flex items-center justify-between p-2 border rounded">
                    <span className="text-sm">{permission}</span>
                    <div className="flex items-center gap-2">
                      {hasPermission ? (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-500" />
                      )}
                      <span className="text-sm">{hasPermission ? 'Allowed' : 'Denied'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SessionTestCard() {
  const [sessionStats, setSessionStats] = useState<any>(null);
  const sessionManager = getSessionManager();

  useEffect(() => {
    const updateStats = () => {
      const stats = sessionManager.getSessionStats();
      setSessionStats(stats);
    };

    updateStats();
    const interval = setInterval(updateStats, 1000);

    return () => clearInterval(interval);
  }, [sessionManager]);

  const formatTime = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Session Management
        </CardTitle>
        <CardDescription>
          Monitor session state and token management
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!sessionStats ? (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>No active session</AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Session Active</Label>
                <div className="flex items-center gap-2">
                  {sessionStats.isActive ? (
                    <CheckCircle className="h-4 w-4 text-green-500" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-500" />
                  )}
                  <span>{sessionStats.isActive ? 'Yes' : 'No'}</span>
                </div>
              </div>
              
              <div>
                <Label>Time Until Expiry</Label>
                <div className="text-sm">
                  {formatTime(sessionStats.timeUntilExpiry)}
                </div>
              </div>
              
              <div>
                <Label>Last Activity</Label>
                <div className="text-sm">
                  {formatTime(sessionStats.timeSinceLastActivity)} ago
                </div>
              </div>
              
              <div>
                <Label>Next Refresh</Label>
                <div className="text-sm">
                  {formatTime(sessionStats.timeUntilRefresh)}
                </div>
              </div>
            </div>
            
            <Button 
              onClick={() => sessionManager.refreshToken()} 
              variant="outline" 
              size="sm"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Force Token Refresh
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function GuardTestCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Guard Components Test
        </CardTitle>
        <CardDescription>
          Test role-based and permission-based guards
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-4">
          <div>
            <Label>Authentication Guard</Label>
            <AuthGuard fallback={<Alert><AlertDescription>Please log in to see this content</AlertDescription></Alert>}>
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>✅ You are authenticated!</AlertDescription>
              </Alert>
            </AuthGuard>
          </div>

          <div>
            <Label>Admin Guard</Label>
            <AdminGuard fallback={<Alert variant="destructive"><AlertDescription>Admin access required</AlertDescription></Alert>}>
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>✅ You have admin access!</AlertDescription>
              </Alert>
            </AdminGuard>
          </div>

          <div>
            <Label>Driver Guard</Label>
            <DriverGuard fallback={<Alert variant="destructive"><AlertDescription>Driver access required</AlertDescription></Alert>}>
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>✅ You have driver access!</AlertDescription>
              </Alert>
            </DriverGuard>
          </div>

          <div>
            <Label>Permission Guard (VIEW_USERS)</Label>
            <PermissionGuard 
              requiredPermissions={[Permission.VIEW_USERS]}
              fallback={<Alert variant="destructive"><AlertDescription>VIEW_USERS permission required</AlertDescription></Alert>}
            >
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>✅ You can view users!</AlertDescription>
              </Alert>
            </PermissionGuard>
          </div>

          <div>
            <Label>Conditional Rendering</Label>
            <div className="space-y-2">
              <IfAuthenticated fallback={<Badge variant="destructive">Not authenticated</Badge>}>
                <Badge variant="default">Authenticated</Badge>
              </IfAuthenticated>
              
              <IfRole role="admin" fallback={<Badge variant="secondary">Not admin</Badge>}>
                <Badge variant="default">Admin user</Badge>
              </IfRole>
              
              <IfPermission 
                permission={Permission.MANAGE_SYSTEM_SETTINGS} 
                fallback={<Badge variant="secondary">Cannot manage system</Badge>}
              >
                <Badge variant="default">Can manage system</Badge>
              </IfPermission>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LoginTestCard() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const { signOut } = useAuth();

  const handleLogin = async () => {
    setLoading(true);
    setMessage('');
    
    try {
      const result = await loginUser({ email, password });
      if (result.success) {
        setMessage('Login successful!');
        setEmail('');
        setPassword('');
      } else {
        setMessage(result.error || 'Login failed');
      }
    } catch (error) {
      setMessage('Login error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await signOut();
      setMessage('Logged out successfully');
    } catch (error) {
      setMessage('Logout error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Authentication Flow Test</CardTitle>
        <CardDescription>
          Test login and logout functionality
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <IfNotAuthenticated>
          <div className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter email"
              />
            </div>
            
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            
            <Button 
              onClick={handleLogin} 
              disabled={loading || !email || !password}
              className="w-full"
            >
              {loading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
              Login
            </Button>
          </div>
        </IfNotAuthenticated>

        <IfAuthenticated>
          <Button 
            onClick={handleLogout} 
            disabled={loading}
            variant="outline"
            className="w-full"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </IfAuthenticated>

        {message && (
          <Alert variant={message.includes('successful') ? 'default' : 'destructive'}>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

function TestAuthPage() {
  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">Authentication System Test</h1>
        <p className="text-muted-foreground">
          Comprehensive testing of the enhanced authentication system including context, guards, permissions, and session management.
        </p>
      </div>

      <Tabs defaultValue="status" className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="status">Status</TabsTrigger>
          <TabsTrigger value="permissions">Permissions</TabsTrigger>
          <TabsTrigger value="guards">Guards</TabsTrigger>
          <TabsTrigger value="session">Session</TabsTrigger>
          <TabsTrigger value="flows">Auth Flows</TabsTrigger>
        </TabsList>

        <TabsContent value="status" className="space-y-4">
          <AuthStatusCard />
        </TabsContent>

        <TabsContent value="permissions" className="space-y-4">
          <PermissionTestCard />
        </TabsContent>

        <TabsContent value="guards" className="space-y-4">
          <GuardTestCard />
        </TabsContent>

        <TabsContent value="session" className="space-y-4">
          <SessionTestCard />
        </TabsContent>

        <TabsContent value="flows" className="space-y-4">
          <LoginTestCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function TestAuthPageWrapper(): JSX.Element {
  return (
    <AuthProvider>
      <AuthMiddleware showDebugInfo={true}>
        <TestAuthPage />
      </AuthMiddleware>
    </AuthProvider>
  );
}
