// src/shared/SystemIntegration.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { 
  Activity, 
  Database, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  BarChart3,
  HardDrive,
  Monitor,
  Bug,
  Zap,
  Clock,
  Users,
} from 'lucide-react';

import { errorHandler, ErrorCategory, ErrorSeverity } from '@/lib/errorHandler';
import { cacheManager, generateCacheKey } from '@/lib/cache';
import { monitoring, measurePerformance } from '@/lib/monitoring';
import { ErrorBoundary, ComponentErrorBoundary } from '@/components/ErrorBoundary';

interface SystemStats {
  cache: any;
  errors: any;
  performance: {
    pageLoadTime: number;
    memoryUsage: number;
    cacheHitRate: number;
  };
}

const SystemIntegration: React.FC = () => {
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, boolean>>({});

  useEffect(() => {
    // Initialize monitoring for this component
    monitoring.trackPageView('SystemIntegration');
    monitoring.trackFeatureUsage('system_integration_demo');
    
    loadSystemStats();
  }, []);

  const loadSystemStats = measurePerformance('load_system_stats', async () => {
    setIsLoading(true);
    
    try {
      // Simulate some async operations
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const cacheStats = cacheManager.getAllStats();
      const errorStats = errorHandler.getErrorStats();
      
      const stats: SystemStats = {
        cache: cacheStats,
        errors: errorStats,
        performance: {
          pageLoadTime: performance.now(),
          memoryUsage: (performance as any).memory?.usedJSHeapSize || 0,
          cacheHitRate: Object.values(cacheStats).reduce((acc, stat) => acc + stat.hitRate, 0) / Object.keys(cacheStats).length,
        },
      };
      
      setStats(stats);
      monitoring.trackPerformanceMetric('system_stats_load_time', performance.now());
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.MEDIUM,
        { component: 'SystemIntegration', action: 'load_stats' },
      );
    } finally {
      setIsLoading(false);
    }
  });

  // Test functions for each system
  const testCacheSystem = async () => {
    try {
      const testKey = generateCacheKey('test', 'cache', Date.now());
      const testData = { message: 'Cache test successful', timestamp: Date.now() };
      
      // Test cache set/get
      cacheManager.setQueryResult(testKey, testData);
      const retrieved = cacheManager.getQueryResult(testKey);
      
      const success = retrieved && retrieved.message === testData.message;
      setTestResults(prev => ({ ...prev, cache: success }));
      
      monitoring.trackUserAction('test_cache_system', 'testing', success ? 'success' : 'failure');
      
      if (success) {
        monitoring.trackFeatureUsage('cache_test_passed');
      }
      
      return success;
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { component: 'SystemIntegration', action: 'test_cache' },
      );
      setTestResults(prev => ({ ...prev, cache: false }));
      return false;
    }
  };

  const testErrorSystem = async () => {
    try {
      // Intentionally trigger a test error
      const errorId = errorHandler.handleError(
        new Error('Test error for system integration'),
        ErrorCategory.VALIDATION,
        ErrorSeverity.LOW,
        { component: 'SystemIntegration', action: 'test_error', isTest: true },
      );
      
      const success = !!errorId;
      setTestResults(prev => ({ ...prev, error: success }));
      
      monitoring.trackUserAction('test_error_system', 'testing', success ? 'success' : 'failure');
      
      return success;
    } catch (error) {
      setTestResults(prev => ({ ...prev, error: false }));
      return false;
    }
  };

  const testMonitoringSystem = async () => {
    try {
      // Test various monitoring features
      monitoring.trackEvent({
        name: 'system_integration_test',
        parameters: {
          test_type: 'monitoring',
          timestamp: Date.now(),
        },
      });
      
      monitoring.trackPerformanceMetric('test_metric', 123.45, 'ms', { test: true });
      monitoring.trackUserAction('test_action', 'testing', 'monitoring_test');
      
      const success = true; // If we get here without throwing, it's successful
      setTestResults(prev => ({ ...prev, monitoring: success }));
      
      return success;
    } catch (error) {
      setTestResults(prev => ({ ...prev, monitoring: false }));
      return false;
    }
  };

  const runAllTests = async () => {
    setIsLoading(true);
    monitoring.trackUserAction('run_all_tests', 'testing', 'system_integration');
    
    try {
      const results = await Promise.all([
        testCacheSystem(),
        testErrorSystem(),
        testMonitoringSystem(),
      ]);
      
      const allPassed = results.every(result => result);
      monitoring.trackBusinessMetric('system_integration_test_success_rate', allPassed ? 100 : 0);
      
      await loadSystemStats(); // Refresh stats after tests
    } finally {
      setIsLoading(false);
    }
  };

  const simulateError = () => {
    throw new Error('Simulated error for testing error boundary');
  };

  const TestErrorComponent: React.FC = () => {
    const [shouldError, setShouldError] = useState(false);
    
    if (shouldError) {
      throw new Error('Test error from component');
    }
    
    return (
      <div className="p-4 border rounded-lg">
        <h4 className="font-semibold mb-2">Error Boundary Test</h4>
        <p className="text-sm text-gray-600 mb-3">
          This component will throw an error when you click the button below.
        </p>
        <Button 
          variant="destructive" 
          size="sm"
          onClick={() => setShouldError(true)}
        >
          Trigger Error
        </Button>
      </div>
    );
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold mb-2">System Integration Dashboard</h1>
        <p className="text-gray-600">
          Test and monitor Cache, Error handling, and Monitoring systems
        </p>
      </div>

      {/* System Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cache System</CardTitle>
            <HardDrive className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {stats?.performance.cacheHitRate ? `${(stats.performance.cacheHitRate * 100).toFixed(1)}%` : 'N/A'}
            </div>
            <p className="text-xs text-gray-600">Hit Rate</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Error Tracking</CardTitle>
            <Bug className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {stats?.errors.total || 0}
            </div>
            <p className="text-xs text-gray-600">Total Errors</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Performance</CardTitle>
            <Zap className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {stats?.performance.pageLoadTime ? `${stats.performance.pageLoadTime.toFixed(0)}ms` : 'N/A'}
            </div>
            <p className="text-xs text-gray-600">Load Time</p>
          </CardContent>
        </Card>
      </div>

      {/* Test Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Tests
          </CardTitle>
          <CardDescription>
            Run tests to verify all systems are working correctly
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={testCacheSystem} disabled={isLoading} size="sm">
              Test Cache
              {testResults.cache !== undefined && (
                testResults.cache ? 
                  <CheckCircle className="ml-2 h-4 w-4 text-green-600" /> :
                  <XCircle className="ml-2 h-4 w-4 text-red-600" />
              )}
            </Button>
            <Button onClick={testErrorSystem} disabled={isLoading} size="sm">
              Test Errors
              {testResults.error !== undefined && (
                testResults.error ? 
                  <CheckCircle className="ml-2 h-4 w-4 text-green-600" /> :
                  <XCircle className="ml-2 h-4 w-4 text-red-600" />
              )}
            </Button>
            <Button onClick={testMonitoringSystem} disabled={isLoading} size="sm">
              Test Monitoring
              {testResults.monitoring !== undefined && (
                testResults.monitoring ? 
                  <CheckCircle className="ml-2 h-4 w-4 text-green-600" /> :
                  <XCircle className="ml-2 h-4 w-4 text-red-600" />
              )}
            </Button>
            <Button onClick={runAllTests} disabled={isLoading} variant="default">
              {isLoading ? 'Running...' : 'Run All Tests'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Statistics */}
      <Tabs defaultValue="cache" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="cache">Cache</TabsTrigger>
          <TabsTrigger value="errors">Errors</TabsTrigger>
          <TabsTrigger value="monitoring">Monitoring</TabsTrigger>
          <TabsTrigger value="testing">Testing</TabsTrigger>
        </TabsList>

        <TabsContent value="cache" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Cache Statistics</CardTitle>
            </CardHeader>
            <CardContent>
              {stats?.cache && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.entries(stats.cache).map(([cacheType, cacheStats]: [string, any]) => (
                    <div key={cacheType} className="p-4 border rounded-lg">
                      <h4 className="font-semibold capitalize mb-2">{cacheType.replace(/([A-Z])/g, ' $1')}</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span>Hits:</span>
                          <Badge variant="secondary">{cacheStats.hits}</Badge>
                        </div>
                        <div className="flex justify-between">
                          <span>Misses:</span>
                          <Badge variant="secondary">{cacheStats.misses}</Badge>
                        </div>
                        <div className="flex justify-between">
                          <span>Hit Rate:</span>
                          <Badge variant={cacheStats.hitRate > 0.7 ? 'default' : 'destructive'}>
                            {(cacheStats.hitRate * 100).toFixed(1)}%
                          </Badge>
                        </div>
                        <div className="flex justify-between">
                          <span>Size:</span>
                          <Badge variant="outline">{cacheStats.size}/{cacheStats.maxSize}</Badge>
                        </div>
                        <Progress value={(cacheStats.size / cacheStats.maxSize) * 100} className="h-2" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="errors" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Error Statistics</CardTitle>
            </CardHeader>
            <CardContent>
              {stats?.errors && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="text-center">
                      <div className="text-2xl font-bold">{stats.errors.total}</div>
                      <div className="text-sm text-gray-600">Total Errors</div>
                    </div>
                    {Object.entries(stats.errors.bySeverity).map(([severity, count]: [string, any]) => (
                      <div key={severity} className="text-center">
                        <div className="text-2xl font-bold">{count}</div>
                        <div className="text-sm text-gray-600 capitalize">{severity}</div>
                      </div>
                    ))}
                  </div>
                  
                  {stats.errors.recent.length > 0 && (
                    <div>
                      <h4 className="font-semibold mb-2">Recent Errors</h4>
                      <div className="space-y-2">
                        {stats.errors.recent.slice(0, 5).map((error: any, index: number) => (
                          <div key={index} className="p-3 border rounded-lg text-sm">
                            <div className="flex justify-between items-start mb-1">
                              <span className="font-medium">{error.message}</span>
                              <Badge variant="outline" className="text-xs">
                                {error.category}
                              </Badge>
                            </div>
                            <div className="text-gray-600 text-xs">
                              {new Date(error.timestamp).toLocaleString()}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monitoring" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Monitoring Dashboard</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 border rounded-lg">
                  <h4 className="font-semibold mb-2">Performance Metrics</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Page Load Time:</span>
                      <Badge variant="secondary">
                        {stats?.performance.pageLoadTime.toFixed(0)}ms
                      </Badge>
                    </div>
                    <div className="flex justify-between">
                      <span>Memory Usage:</span>
                      <Badge variant="secondary">
                        {stats?.performance.memoryUsage ? 
                          `${(stats.performance.memoryUsage / 1024 / 1024).toFixed(1)}MB` : 
                          'N/A'
                        }
                      </Badge>
                    </div>
                  </div>
                </div>
                
                <div className="p-4 border rounded-lg">
                  <h4 className="font-semibold mb-2">System Health</h4>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Cache System</span>
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Error Tracking</span>
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Monitoring</span>
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="testing" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Error Boundary Testing</CardTitle>
              <CardDescription>
                Test error boundaries and error handling
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ComponentErrorBoundary>
                <TestErrorComponent />
              </ComponentErrorBoundary>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SystemIntegration;
