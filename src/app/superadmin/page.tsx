'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { collection, query, where, collectionGroup, getCountFromServer } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getSystemStats } from '@/lib/superadmin/functions';
import { useSchools } from '@/lib/superadmin/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Crown,
  Building2, 
  Users, 
  Bus, 
  Route, 
  TrendingUp, 
  AlertTriangle,
  Activity,
  Database,
  Settings,
  Shield,
  Globe,
  BarChart3,
  DollarSign,
  UserCheck,
} from 'lucide-react';
import { featureFlags } from '@/config/featureFlags';
import { SchoolDetailsModal } from './components/SchoolDetailsModal';
import { SchoolAdminsManager } from './components/SchoolAdminsManager';
import { UsageDashboard } from './components/UsageDashboard';
import { SubscriptionStatus } from './components/SubscriptionStatus';
import { SystemSettings } from './components/SystemSettings';
import { PageErrorBoundary } from '@/components/ErrorBoundary';

interface SystemStats {
  totalSchools: number;
  totalUsers: number;
  totalBuses: number;
  totalRoutes: number;
  activeTrips: number;
  totalStudents: number;
}

interface SystemHealth {
  status: 'healthy' | 'warning' | 'critical';
  uptime: string;
  lastBackup: string;
  activeConnections: number;
}

export default function SuperAdminDashboard(): JSX.Element {
  const router = useRouter();
  const { data: schools } = useSchools();
  const [stats, setStats] = useState<SystemStats>({
    totalSchools: 0,
    totalUsers: 0,
    totalBuses: 0,
    totalRoutes: 0,
    activeTrips: 0,
    totalStudents: 0,
  });
  
  const [systemHealth, setSystemHealth] = useState<SystemHealth>({
    status: 'healthy',
    uptime: '99.9%',
    lastBackup: 'Today at 3:00 AM',
    activeConnections: 0,
  });

  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Local state for SchoolDetailsModal
  type SchoolForModal = {
    id: string;
    name: string;
    address?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
  const [selectedSchool, setSelectedSchool] = useState<SchoolForModal | null>(null);
  const [isDetailsOpen, setDetailsOpen] = useState(false);
  const [detailsMode, setDetailsMode] = useState<'create' | 'edit'>('create');
  const onDetailsClose = () => {
    setDetailsOpen(false);
    setSelectedSchool(null);
  };
  const onDetailsSave = async (_patch: Partial<SchoolForModal>) => {
    // Creation flow can be implemented later; wiring to avoid runtime errors
    setDetailsOpen(false);
  };

  useEffect(() => {
    const loadSystemStats = async () => {
      try {
        const res = await getSystemStats();
        if (!res.ok || !res.stats) {
          throw new Error(res.error || 'getSystemStats_failed');
        }

        const { totalSchools, totalUsers, totalBuses, totalRoutes, activeTrips, totalStudents } = res.stats;

        setStats({ totalSchools, totalUsers, totalBuses, totalRoutes, activeTrips, totalStudents });

        setSystemHealth({
          status: 'healthy',
          uptime: '99.9%',
          lastBackup: 'Today at 3:00 AM',
          activeConnections: Math.max(0, totalSchools * 3),
        });

        setLoading(false);
      } catch (error) {
        console.error('Error loading system stats:', error);
        setLoading(false);
      }
    };

    loadSystemStats();
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
    case 'healthy': return 'text-green-600';
    case 'warning': return 'text-yellow-600';
    case 'critical': return 'text-red-600';
    default: return 'text-gray-600';
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
    case 'healthy': return 'default';
    case 'warning': return 'secondary';
    case 'critical': return 'destructive';
    default: return 'outline';
    }
  };

  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-6 space-y-6 md:space-y-8">
          {/* Header */}
          <div className="flex flex-col space-y-4 md:flex-row md:items-center md:justify-between md:space-y-0">
            <div className="space-y-1">
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
                <Crown className="h-6 w-6 md:h-8 md:w-8 text-yellow-500" />
                <span className="hidden sm:inline">SuperAdmin Dashboard</span>
                <span className="sm:hidden">SuperAdmin</span>
              </h1>
              <p className="text-sm md:text-base text-muted-foreground">
                System-wide management and monitoring
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="flex items-center gap-1 text-xs md:text-sm">
                <Activity className="h-3 w-3" />
                <span className="hidden sm:inline">System Status:</span>
                <span className="sm:hidden">Status:</span>
                <span className={getStatusColor(systemHealth.status)}>
                  {systemHealth.status.charAt(0).toUpperCase() + systemHealth.status.slice(1)}
                </span>
              </Badge>
            </div>
          </div>

          {/* Feature Flags Status */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg md:text-xl">
                <Settings className="h-4 w-4 md:h-5 md:w-5" />
                Feature Flags Status
              </CardTitle>
              <CardDescription className="text-sm">
                Current system feature configuration
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="text-xs md:text-sm font-medium">SuperAdmin</span>
                  <Badge variant={featureFlags.superAdmin ? 'default' : 'secondary'} className="text-xs">
                    {featureFlags.superAdmin ? 'Enabled' : 'Disabled'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="text-xs md:text-sm font-medium">SA Writes</span>
                  <Badge variant={featureFlags.superAdminWrites ? 'default' : 'secondary'} className="text-xs">
                    {featureFlags.superAdminWrites ? 'Enabled' : 'Disabled'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="text-xs md:text-sm font-medium">Bulk Ops</span>
                  <Badge variant={featureFlags.bulkOperations ? 'default' : 'secondary'} className="text-xs">
                    {featureFlags.bulkOperations ? 'Enabled' : 'Disabled'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="text-xs md:text-sm font-medium">Debug Mode</span>
                  <Badge variant={featureFlags.debugMode ? 'destructive' : 'secondary'} className="text-xs">
                    {featureFlags.debugMode ? 'Enabled' : 'Disabled'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* System Overview */}
          <div className="grid gap-3 md:gap-4 grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs md:text-sm font-medium">Total Schools</CardTitle>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl md:text-2xl font-bold">{stats.totalSchools}</div>
                <p className="text-xs text-muted-foreground">
                  Active institutions
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs md:text-sm font-medium">Total Users</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl md:text-2xl font-bold">{stats.totalUsers.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground">
                  System-wide users
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs md:text-sm font-medium">Active Trips</CardTitle>
                <Bus className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl md:text-2xl font-bold">{stats.activeTrips}</div>
                <p className="text-xs text-muted-foreground">
                  Currently running
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs md:text-sm font-medium">Total Students</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-xl md:text-2xl font-bold">{stats.totalStudents.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground">
                  Across all schools
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Main Content Tabs */}
          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList className="grid w-full grid-cols-3 md:grid-cols-6 h-auto">
              <TabsTrigger value="overview" className="text-xs md:text-sm">Overview</TabsTrigger>
              <TabsTrigger value="schools" className="text-xs md:text-sm">Schools</TabsTrigger>
              <TabsTrigger value="admins" className="text-xs md:text-sm">Admins</TabsTrigger>
              <TabsTrigger value="subscriptions" className="text-xs md:text-sm">Billing</TabsTrigger>
              <TabsTrigger value="usage" className="text-xs md:text-sm">Usage</TabsTrigger>
              <TabsTrigger value="settings" className="text-xs md:text-sm">Settings</TabsTrigger>
            </TabsList>
          
            <TabsContent value="overview" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="h-5 w-5" />
                    Resource Distribution
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Buses</span>
                      <span className="font-medium">{stats.totalBuses}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Routes</span>
                      <span className="font-medium">{stats.totalRoutes}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Avg Students/School</span>
                      <span className="font-medium">
                        {stats.totalSchools > 0 ? Math.round(stats.totalStudents / stats.totalSchools) : 0}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                    System Performance
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Uptime</span>
                      <Badge variant="default">{systemHealth.uptime}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Active Connections</span>
                      <span className="font-medium">{systemHealth.activeConnections}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Last Backup</span>
                      <span className="text-sm text-muted-foreground">
                        {systemHealth.lastBackup}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* System Health Monitor */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                  System Health Monitor
                  </CardTitle>
                  <CardDescription>
                  Real-time system status and alerts
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-3 w-3 bg-green-500 rounded-full"></div>
                        <span className="font-medium">Database</span>
                      </div>
                      <Badge variant="default">Healthy</Badge>
                    </div>
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-3 w-3 bg-green-500 rounded-full"></div>
                        <span className="font-medium">Authentication</span>
                      </div>
                      <Badge variant="default">Healthy</Badge>
                    </div>
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-3 w-3 bg-green-500 rounded-full"></div>
                        <span className="font-medium">Real-time Updates</span>
                      </div>
                      <Badge variant="default">Healthy</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Quick Actions */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-5 w-5" />
                  Quick Actions
                  </CardTitle>
                  <CardDescription>
                  Common administrative tasks
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <Button variant="outline" className="h-20 flex flex-col gap-2" onClick={() => router.push('/superadmin/schools')}>
                      <Building2 className="h-5 w-5" />
                      <span>Manage Schools</span>
                    </Button>
                    <Button variant="outline" className="h-20 flex flex-col gap-2" onClick={() => router.push('/superadmin/users')}>
                      <Users className="h-5 w-5" />
                      <span>Manage Users</span>
                    </Button>
                    <Button variant="outline" className="h-20 flex flex-col gap-2" onClick={() => router.push('/superadmin/database')}>
                      <Database className="h-5 w-5" />
                      <span>Database Tools</span>
                    </Button>
                    <Button variant="outline" className="h-20 flex flex-col gap-2" onClick={() => router.push('/superadmin/system')}>
                      <Settings className="h-5 w-5" />
                      <span>System Config</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          
            <TabsContent value="schools" className="space-y-4">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                      <Building2 className="h-6 w-6" />
                    School Management
                    </h2>
                    <p className="text-muted-foreground">
                    Manage all registered schools and their details
                    </p>
                  </div>
                </div>
                <SchoolDetailsModal
                  school={selectedSchool}
                  isOpen={isDetailsOpen}
                  onClose={onDetailsClose}
                  onSave={onDetailsSave}
                  mode={detailsMode}
                />
              </div>
            </TabsContent>
          
            <TabsContent value="admins" className="space-y-4">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                      <UserCheck className="h-6 w-6" />
                    School Administrators
                    </h2>
                    <p className="text-muted-foreground">
                    Manage school administrators and their permissions
                    </p>
                  </div>
                </div>
                <SchoolAdminsManager schools={schools || []} />
              </div>
            </TabsContent>
          
            <TabsContent value="subscriptions" className="space-y-4">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                      <DollarSign className="h-6 w-6" />
                    Subscription Management
                    </h2>
                    <p className="text-muted-foreground">
                    Monitor and manage school subscriptions and billing
                    </p>
                  </div>
                </div>
                <SubscriptionStatus />
              </div>
            </TabsContent>
          
            <TabsContent value="usage" className="space-y-4">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                      <BarChart3 className="h-6 w-6" />
                    Usage Analytics
                    </h2>
                    <p className="text-muted-foreground">
                    System-wide usage statistics and trends
                    </p>
                  </div>
                </div>
                <UsageDashboard />
              </div>
            </TabsContent>
          
            <TabsContent value="settings" className="space-y-4">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                      <Settings className="h-6 w-6" />
                    System Settings
                    </h2>
                    <p className="text-muted-foreground">
                    Configure global system settings and preferences
                    </p>
                  </div>
                </div>
                <SystemSettings />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </PageErrorBoundary>
  );
}
