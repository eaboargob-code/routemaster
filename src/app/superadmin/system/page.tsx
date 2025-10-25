"use client";

import React, { useState } from 'react';
import { PageErrorBoundary } from "@/components/ErrorBoundary";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  Settings, 
  Flag, 
  Database, 
  Activity, 
  AlertTriangle,
  CheckCircle,
  XCircle,
  RefreshCw,
  Download,
  Upload,
  Shield,
  Globe,
  Zap,
  Monitor
} from "lucide-react";
import { featureFlags, isFeatureEnabled } from "@/config/featureFlags";
import { canPerformSuperAdminWrites } from "@/lib/roles";
import { useProfile } from "@/lib/useProfileSimple";

export default function SystemManagement(): JSX.Element {
  const { profile } = useProfile();
  const [systemStatus, setSystemStatus] = useState({
    database: 'healthy',
    authentication: 'healthy', 
    realtime: 'healthy',
    storage: 'healthy',
  });

  const canWrite = canPerformSuperAdminWrites(profile);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy': return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'warning': return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case 'error': return <XCircle className="h-4 w-4 text-red-500" />;
      default: return <Monitor className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600';
      case 'warning': return 'text-yellow-600';
      case 'error': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  return (
    <PageErrorBoundary>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Settings className="h-8 w-8" />
              System Management
            </h1>
            <p className="text-muted-foreground">
              Configure system settings and monitor health
            </p>
          </div>
        </div>

        {/* System Status Overview */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Database</CardTitle>
              {getStatusIcon(systemStatus.database)}
            </CardHeader>
            <CardContent>
              <div className={`text-lg font-semibold ${getStatusColor(systemStatus.database)}`}>
                {systemStatus.database.charAt(0).toUpperCase() + systemStatus.database.slice(1)}
              </div>
              <p className="text-xs text-muted-foreground">
                Firestore connection
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Authentication</CardTitle>
              {getStatusIcon(systemStatus.authentication)}
            </CardHeader>
            <CardContent>
              <div className={`text-lg font-semibold ${getStatusColor(systemStatus.authentication)}`}>
                {systemStatus.authentication.charAt(0).toUpperCase() + systemStatus.authentication.slice(1)}
              </div>
              <p className="text-xs text-muted-foreground">
                Firebase Auth
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Real-time</CardTitle>
              {getStatusIcon(systemStatus.realtime)}
            </CardHeader>
            <CardContent>
              <div className={`text-lg font-semibold ${getStatusColor(systemStatus.realtime)}`}>
                {systemStatus.realtime.charAt(0).toUpperCase() + systemStatus.realtime.slice(1)}
              </div>
              <p className="text-xs text-muted-foreground">
                Live updates
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Storage</CardTitle>
              {getStatusIcon(systemStatus.storage)}
            </CardHeader>
            <CardContent>
              <div className={`text-lg font-semibold ${getStatusColor(systemStatus.storage)}`}>
                {systemStatus.storage.charAt(0).toUpperCase() + systemStatus.storage.slice(1)}
              </div>
              <p className="text-xs text-muted-foreground">
                File storage
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs defaultValue="features" className="space-y-4">
          <TabsList>
            <TabsTrigger value="features">Feature Flags</TabsTrigger>
            <TabsTrigger value="monitoring">System Monitoring</TabsTrigger>
            <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
            <TabsTrigger value="security">Security</TabsTrigger>
          </TabsList>
          
          <TabsContent value="features" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Flag className="h-5 w-5" />
                  Feature Flags Configuration
                </CardTitle>
                <CardDescription>
                  Control system-wide feature availability
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!canWrite && (
                  <Alert className="mb-4">
                    <Shield className="h-4 w-4" />
                    <AlertTitle>Read-Only Mode</AlertTitle>
                    <AlertDescription>
                      SuperAdmin writes are disabled. You can view but not modify feature flags.
                    </AlertDescription>
                  </Alert>
                )}
                
                <div className="space-y-4">
                  {Object.entries(featureFlags).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="space-y-1">
                        <div className="font-medium">{key}</div>
                        <div className="text-sm text-muted-foreground">
                          {getFeatureDescription(key)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={value ? "default" : "secondary"}>
                          {value ? "Enabled" : "Disabled"}
                        </Badge>
                        <Switch 
                          checked={value} 
                          disabled={!canWrite}
                          onCheckedChange={(checked) => {
                            // In a real implementation, this would update the feature flag
                            console.log(`Would update ${key} to ${checked}`);
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="monitoring" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-5 w-5" />
                    System Performance
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">CPU Usage</span>
                    <span className="font-medium">12%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Memory Usage</span>
                    <span className="font-medium">45%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Active Connections</span>
                    <span className="font-medium">234</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Response Time</span>
                    <span className="font-medium">120ms</span>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    Database Metrics
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Read Operations/min</span>
                    <span className="font-medium">1,234</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Write Operations/min</span>
                    <span className="font-medium">456</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Storage Used</span>
                    <span className="font-medium">2.3 GB</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Backup Status</span>
                    <Badge variant="default">Up to date</Badge>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          <TabsContent value="maintenance" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <RefreshCw className="h-5 w-5" />
                    System Maintenance
                  </CardTitle>
                  <CardDescription>
                    Perform system maintenance tasks
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button className="w-full" variant="outline" disabled={!canWrite}>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Clear System Cache
                  </Button>
                  <Button className="w-full" variant="outline" disabled={!canWrite}>
                    <Database className="mr-2 h-4 w-4" />
                    Optimize Database
                  </Button>
                  <Button className="w-full" variant="outline" disabled={!canWrite}>
                    <Activity className="mr-2 h-4 w-4" />
                    Generate Health Report
                  </Button>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Download className="h-5 w-5" />
                    Data Management
                  </CardTitle>
                  <CardDescription>
                    Backup and restore operations
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button className="w-full" variant="outline" disabled={!canWrite}>
                    <Download className="mr-2 h-4 w-4" />
                    Create System Backup
                  </Button>
                  <Button className="w-full" variant="outline" disabled={!canWrite}>
                    <Upload className="mr-2 h-4 w-4" />
                    Restore from Backup
                  </Button>
                  <Button className="w-full" variant="outline" disabled={!canWrite}>
                    <Database className="mr-2 h-4 w-4" />
                    Export System Data
                  </Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          <TabsContent value="security" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Security Settings
                </CardTitle>
                <CardDescription>
                  System security configuration and monitoring
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-4">
                    <h4 className="font-medium">Authentication Settings</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Multi-factor Authentication</span>
                        <Badge variant="default">Enabled</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Session Timeout</span>
                        <span className="text-sm text-muted-foreground">24 hours</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Password Policy</span>
                        <Badge variant="default">Strong</Badge>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    <h4 className="font-medium">Access Control</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Role-based Access</span>
                        <Badge variant="default">Active</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">API Rate Limiting</span>
                        <Badge variant="default">Enabled</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Audit Logging</span>
                        <Badge variant="default">Active</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      </PageErrorBoundary>
  );
}

function getFeatureDescription(key: string): string {
  const descriptions: Record<string, string> = {
    superAdmin: "Enable SuperAdmin functionality and access",
    superAdminWrites: "Allow SuperAdmin to perform write operations",
    offlineMode: "Enable offline functionality and data caching",
    bulkOperations: "Allow bulk operations on multiple records",
    optimisticUpdates: "Enable optimistic UI updates for better performance",
    debugMode: "Development debugging features and logging",
    performanceMonitoring: "System performance tracking and analytics",
  };
  
  return descriptions[key] || "Feature flag configuration";
}
