"use client";

import React, { useState } from 'react';
import { PageErrorBoundary } from "@/components/ErrorBoundary";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { 
  Database, 
  Search, 
  Download, 
  Upload, 
  Trash2, 
  RefreshCw, 
  Play, 
  AlertTriangle,
  CheckCircle,
  Clock,
  BarChart3,
  FileText,
  Shield,
  Zap
} from "lucide-react";
import { canPerformSuperAdminWrites } from "@/lib/roles";
import { useProfile } from "@/lib/useProfileSimple";
import { toast } from "@/hooks/use-toast";

export default function DatabaseTools(): JSX.Element {
  const { profile } = useProfile();
  const canWrite = canPerformSuperAdminWrites(profile);

  const [queryText, setQueryText] = useState("");
  const [queryResults, setQueryResults] = useState<any[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [backupProgress, setBackupProgress] = useState(0);
  const [isBackingUp, setIsBackingUp] = useState(false);

  // Mock database statistics
  const [dbStats] = useState({
    collections: 12,
    documents: 15420,
    storageUsed: "2.3 GB",
    reads24h: 45230,
    writes24h: 8940,
    lastBackup: "2024-01-15 14:30:00",
    indexCount: 28,
    activeConnections: 15
  });

  const executeQuery = async () => {
    if (!canWrite || !queryText.trim()) return;
    
    setIsQuerying(true);
    try {
      // Mock query execution
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Mock results
      const mockResults = [
        { id: "1", collection: "users", field: "email", value: "admin@example.com" },
        { id: "2", collection: "schools", field: "name", value: "Lincoln Elementary" },
        { id: "3", collection: "routes", field: "status", value: "active" }
      ];
      
      setQueryResults(mockResults);
      toast.success("Query executed successfully");
    } catch (error) {
      toast.error("Query execution failed");
    } finally {
      setIsQuerying(false);
    }
  };

  const createBackup = async () => {
    if (!canWrite) return;
    
    setIsBackingUp(true);
    setBackupProgress(0);
    
    try {
      // Simulate backup progress
      for (let i = 0; i <= 100; i += 10) {
        setBackupProgress(i);
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      
      toast.success("Backup created successfully");
    } catch (error) {
      toast.error("Backup creation failed");
    } finally {
      setIsBackingUp(false);
      setBackupProgress(0);
    }
  };

  const optimizeDatabase = async () => {
    if (!canWrite) return;
    
    try {
      toast.info("Database optimization started...");
      // Mock optimization
      await new Promise(resolve => setTimeout(resolve, 3000));
      toast.success("Database optimization completed");
    } catch (error) {
      toast.error("Database optimization failed");
    }
  };

  return (
      <PageErrorBoundary>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Database className="h-8 w-8" />
              Database Tools
            </h1>
            <p className="text-muted-foreground">
              Manage database operations and monitoring
            </p>
          </div>
        </div>

        {!canWrite && (
          <Alert>
            <Shield className="h-4 w-4" />
            <AlertTitle>Read-Only Mode</AlertTitle>
            <AlertDescription>
              SuperAdmin writes are disabled. You can view but not perform database operations.
            </AlertDescription>
          </Alert>
        )}

        {/* Database Statistics */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Collections</CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{dbStats.collections}</div>
              <p className="text-xs text-muted-foreground">
                Active collections
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Documents</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{dbStats.documents.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">
                Total documents
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Storage Used</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{dbStats.storageUsed}</div>
              <p className="text-xs text-muted-foreground">
                Database size
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Operations (24h)</CardTitle>
              <Zap className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{(dbStats.reads24h + dbStats.writes24h).toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">
                {dbStats.reads24h.toLocaleString()} reads, {dbStats.writes24h.toLocaleString()} writes
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs defaultValue="query" className="space-y-4">
          <TabsList>
            <TabsTrigger value="query">Query Console</TabsTrigger>
            <TabsTrigger value="backup">Backup & Restore</TabsTrigger>
            <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
            <TabsTrigger value="monitoring">Monitoring</TabsTrigger>
          </TabsList>
          
          <TabsContent value="query" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Search className="h-5 w-5" />
                  Database Query Console
                </CardTitle>
                <CardDescription>
                  Execute database queries and view results
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="query">Query</Label>
                  <Textarea
                    id="query"
                    placeholder="Enter your Firestore query here..."
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    disabled={!canWrite}
                    rows={6}
                  />
                </div>
                
                <div className="flex gap-2">
                  <Button 
                    onClick={executeQuery}
                    disabled={!canWrite || !queryText.trim() || isQuerying}
                  >
                    {isQuerying ? (
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="mr-2 h-4 w-4" />
                    )}
                    Execute Query
                  </Button>
                  <Button 
                    variant="outline"
                    onClick={() => setQueryText("")}
                    disabled={!canWrite}
                  >
                    Clear
                  </Button>
                </div>
                
                {queryResults.length > 0 && (
                  <div className="space-y-2">
                    <Label>Query Results</Label>
                    <div className="border rounded-lg p-4 bg-muted/50">
                      <div className="space-y-2">
                        {queryResults.map((result, index) => (
                          <div key={index} className="flex items-center gap-4 p-2 bg-background rounded border">
                            <Badge variant="outline">{result.collection}</Badge>
                            <span className="font-medium">{result.field}:</span>
                            <span>{result.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="backup" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Download className="h-5 w-5" />
                    Create Backup
                  </CardTitle>
                  <CardDescription>
                    Create a full database backup
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span>Last backup:</span>
                      <span className="text-muted-foreground">{dbStats.lastBackup}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span>Backup size estimate:</span>
                      <span className="text-muted-foreground">{dbStats.storageUsed}</span>
                    </div>
                  </div>
                  
                  {isBackingUp && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span>Progress:</span>
                        <span>{backupProgress}%</span>
                      </div>
                      <Progress value={backupProgress} />
                    </div>
                  )}
                  
                  <Button 
                    className="w-full"
                    onClick={createBackup}
                    disabled={!canWrite || isBackingUp}
                  >
                    {isBackingUp ? (
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-4 w-4" />
                    )}
                    Create Backup
                  </Button>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Upload className="h-5 w-5" />
                    Restore Database
                  </CardTitle>
                  <CardDescription>
                    Restore from a backup file
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Warning</AlertTitle>
                    <AlertDescription>
                      Restoring will overwrite all current data. This action cannot be undone.
                    </AlertDescription>
                  </Alert>
                  
                  <div className="space-y-2">
                    <Label htmlFor="backupFile">Backup File</Label>
                    <Input
                      id="backupFile"
                      type="file"
                      accept=".json,.bak"
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <Button 
                    className="w-full"
                    variant="destructive"
                    disabled={!canWrite}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    Restore Database
                  </Button>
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
                    Database Optimization
                  </CardTitle>
                  <CardDescription>
                    Optimize database performance
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span>Index count:</span>
                      <span className="text-muted-foreground">{dbStats.indexCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span>Last optimization:</span>
                      <span className="text-muted-foreground">2024-01-10 09:15:00</span>
                    </div>
                  </div>
                  
                  <Button 
                    className="w-full"
                    onClick={optimizeDatabase}
                    disabled={!canWrite}
                  >
                    <Zap className="mr-2 h-4 w-4" />
                    Optimize Database
                  </Button>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Trash2 className="h-5 w-5" />
                    Cleanup Operations
                  </CardTitle>
                  <CardDescription>
                    Clean up unused data and optimize storage
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Button 
                      className="w-full"
                      variant="outline"
                      disabled={!canWrite}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Clean Expired Sessions
                    </Button>
                    <Button 
                      className="w-full"
                      variant="outline"
                      disabled={!canWrite}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Remove Old Logs
                    </Button>
                    <Button 
                      className="w-full"
                      variant="outline"
                      disabled={!canWrite}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Cleanup Orphaned Data
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          <TabsContent value="monitoring" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5" />
                    Performance Metrics
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Average Response Time</span>
                      <span className="font-medium">120ms</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Query Success Rate</span>
                      <span className="font-medium">99.8%</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Active Connections</span>
                      <span className="font-medium">{dbStats.activeConnections}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Cache Hit Rate</span>
                      <span className="font-medium">94.2%</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5" />
                    Recent Activity
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span>Backup completed successfully</span>
                      <span className="text-muted-foreground ml-auto">2h ago</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span>Database optimization completed</span>
                      <span className="text-muted-foreground ml-auto">1d ago</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <AlertTriangle className="h-4 w-4 text-yellow-500" />
                      <span>High query volume detected</span>
                      <span className="text-muted-foreground ml-auto">2d ago</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
      </PageErrorBoundary>
  );
}
