'use client';

/**
 * Test page for PerformanceMonitor component
 * Tests performance tracking, metrics collection, and threshold monitoring
 */

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  getPerformanceMonitor,
  startMetric,
  endMetric,
  trackOperation,
  trackSync,
  usePerformanceMonitor,
  type PerformanceMetric,
  type PerformanceStats 
} from '@/shared/monitoring/PerformanceMonitor';

export default function TestMonitoringPage(): JSX.Element {
  const [stats, setStats] = useState<PerformanceStats | null>(null);
  const [recentMetrics, setRecentMetrics] = useState<PerformanceMetric[]>([]);
  const [testResults, setTestResults] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const monitor = usePerformanceMonitor();
  const monitorService = getPerformanceMonitor();

  const addResult = (message: string) => {
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const updateStats = () => {
    const currentStats = monitor.getStats();
    setStats(currentStats);
    
    // Get recent metrics from all categories
    const allMetrics = [
      ...monitorService.getMetricsByCategory('database', 10),
      ...monitorService.getMetricsByCategory('component', 10),
      ...monitorService.getMetricsByCategory('network', 10),
      ...monitorService.getMetricsByCategory('route', 10),
      ...monitorService.getMetricsByCategory('user_interaction', 10),
    ].sort((a, b) => (b.endTime || 0) - (a.endTime || 0)).slice(0, 20);
    
    setRecentMetrics(allMetrics);
  };

  // Mock async operations for testing
  const mockDatabaseQuery = async (queryName: string, delay: number = 300): Promise<string> => {
    await new Promise(resolve => setTimeout(resolve, delay));
    return `Query result for ${queryName}`;
  };

  const mockNetworkRequest = async (endpoint: string, delay: number = 800): Promise<string> => {
    await new Promise(resolve => setTimeout(resolve, delay));
    return `Response from ${endpoint}`;
  };

  const mockComponentRender = (componentName: string, complexity: number = 50): string => {
    // Simulate component rendering work
    let result = '';
    for (let i = 0; i < complexity * 1000; i++) {
      result += Math.random().toString(36);
    }
    return `Rendered ${componentName}`;
  };

  const testBasicMetrics = async () => {
    addResult('📊 Testing basic metrics tracking...');
    
    // Test manual start/end metrics
    const metricId = startMetric('test-manual-metric', 'database', { query: 'SELECT * FROM users' });
    await new Promise(resolve => setTimeout(resolve, 200));
    const metric = endMetric(metricId, true);
    
    if (metric) {
      addResult(`✅ Manual metric: ${metric.name} took ${metric.duration}ms`);
    }
    
    updateStats();
  };

  const testAsyncOperations = async () => {
    addResult('⚡ Testing async operation tracking...');
    
    const operations = [
      { name: 'user-query', category: 'database' as const, delay: 150 },
      { name: 'school-query', category: 'database' as const, delay: 300 },
      { name: 'api-call', category: 'network' as const, delay: 500 },
      { name: 'route-calculation', category: 'route' as const, delay: 800 },
    ];

    for (const op of operations) {
      try {
        const result = await trackOperation(
          op.name,
          op.category,
          () => op.category === 'database' 
            ? mockDatabaseQuery(op.name, op.delay)
            : mockNetworkRequest(op.name, op.delay),
          { testOperation: true, expectedDelay: op.delay }
        );
        addResult(`✅ ${op.name}: ${result.substring(0, 30)}...`);
      } catch (error) {
        addResult(`❌ ${op.name} failed: ${error}`);
      }
    }
    
    updateStats();
  };

  const testSyncOperations = async () => {
    addResult('🔄 Testing sync operation tracking...');
    
    const syncOps = [
      { name: 'light-component', complexity: 10 },
      { name: 'medium-component', complexity: 50 },
      { name: 'heavy-component', complexity: 100 },
    ];

    for (const op of syncOps) {
      const result = trackSync(
        op.name,
        'component',
        () => mockComponentRender(op.name, op.complexity),
        { complexity: op.complexity }
      );
      addResult(`✅ ${op.name}: ${result}`);
    }
    
    updateStats();
  };

  const testThresholdMonitoring = async () => {
    addResult('⚠️ Testing threshold monitoring...');
    
    // Add a listener to catch threshold violations
    const removeListener = monitor.addListener((metric) => {
      const threshold = monitorService.getThresholds()[metric.category];
      if (metric.duration && metric.duration > threshold) {
        addResult(`🚨 Threshold violation: ${metric.name} took ${metric.duration}ms (threshold: ${threshold}ms)`);
      }
    });

    // Intentionally create slow operations
    await trackOperation(
      'slow-database-query',
      'database',
      () => mockDatabaseQuery('slow-query', 1000), // Exceeds 500ms threshold
      { intentionallySlow: true }
    );

    await trackOperation(
      'slow-network-request',
      'network',
      () => mockNetworkRequest('slow-api', 1500), // Exceeds 1000ms threshold
      { intentionallySlow: true }
    );

    // Clean up listener
    removeListener();
    addResult('✅ Threshold monitoring test completed');
    updateStats();
  };

  const testUserInteractions = async () => {
    addResult('👆 Testing user interaction tracking...');
    
    const interactions = [
      'button-click',
      'form-submit',
      'page-navigation',
      'modal-open',
      'search-query'
    ];

    for (const interaction of interactions) {
      trackSync(
        interaction,
        'user_interaction',
        () => {
          // Simulate interaction processing
          const delay = Math.random() * 100;
          const start = Date.now();
          while (Date.now() - start < delay) {
            // Busy wait to simulate work
          }
          return `Processed ${interaction}`;
        },
        { userAgent: 'test-browser', timestamp: Date.now() }
      );
      addResult(`✅ Tracked interaction: ${interaction}`);
    }
    
    updateStats();
  };

  const testConcurrentOperations = async () => {
    addResult('🔀 Testing concurrent operations...');
    
    const concurrentOps = Array.from({ length: 5 }, (_, i) => 
      trackOperation(
        `concurrent-op-${i + 1}`,
        'network',
        () => mockNetworkRequest(`endpoint-${i + 1}`, Math.random() * 500 + 200),
        { concurrent: true, operationId: i + 1 }
      )
    );

    const results = await Promise.all(concurrentOps);
    addResult(`✅ Completed ${results.length} concurrent operations`);
    
    updateStats();
  };

  const runAllTests = async () => {
    setIsLoading(true);
    setTestResults([]);
    monitor.clearMetrics();
    
    try {
      await testBasicMetrics();
      await testAsyncOperations();
      await testSyncOperations();
      await testThresholdMonitoring();
      await testUserInteractions();
      await testConcurrentOperations();
      addResult('🎉 All performance monitoring tests completed!');
    } catch (error) {
      addResult(`❌ Test suite failed: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'database': return 'bg-blue-100 text-blue-800';
      case 'component': return 'bg-green-100 text-green-800';
      case 'route': return 'bg-purple-100 text-purple-800';
      case 'network': return 'bg-orange-100 text-orange-800';
      case 'user_interaction': return 'bg-pink-100 text-pink-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getDurationColor = (duration: number, category: string) => {
    const thresholds = monitorService.getThresholds();
    const threshold = thresholds[category as keyof typeof thresholds];
    
    if (duration > threshold * 1.5) return 'text-red-600';
    if (duration > threshold) return 'text-orange-600';
    if (duration > threshold * 0.7) return 'text-yellow-600';
    return 'text-green-600';
  };

  useEffect(() => {
    updateStats();
    const interval = setInterval(updateStats, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold mb-2">PerformanceMonitor Test Suite</h1>
        <p className="text-muted-foreground">
          Testing performance tracking, metrics collection, and threshold monitoring
        </p>
      </div>

      {/* Performance Stats */}
      <Card>
        <CardHeader>
          <CardTitle>Performance Statistics</CardTitle>
          <CardDescription>Real-time performance metrics and analysis</CardDescription>
        </CardHeader>
        <CardContent>
          {stats ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-600">{stats.totalMetrics}</div>
                  <div className="text-sm text-muted-foreground">Total Metrics</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">
                    {stats.averageDuration.toFixed(1)}ms
                  </div>
                  <div className="text-sm text-muted-foreground">Avg Duration</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-purple-600">
                    {(stats.successRate * 100).toFixed(1)}%
                  </div>
                  <div className="text-sm text-muted-foreground">Success Rate</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">{stats.errorCount}</div>
                  <div className="text-sm text-muted-foreground">Errors</div>
                </div>
              </div>

              {/* Category Breakdown */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Category Breakdown</h3>
                <div className="space-y-3">
                  {Object.entries(stats.categoryStats).map(([category, categoryStats]) => (
                    <div key={category} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <Badge className={getCategoryColor(category)}>
                          {category}
                        </Badge>
                        <span className="text-sm">
                          {categoryStats.count} operations
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <span>Avg: {categoryStats.averageDuration.toFixed(1)}ms</span>
                        <span>Success: {(categoryStats.successRate * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center text-muted-foreground">Loading stats...</div>
          )}
        </CardContent>
      </Card>

      {/* Test Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Test Controls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={runAllTests} disabled={isLoading}>
              {isLoading ? 'Running Tests...' : 'Run All Tests'}
            </Button>
            <Button onClick={testBasicMetrics} variant="outline" disabled={isLoading}>
              Basic Metrics
            </Button>
            <Button onClick={testAsyncOperations} variant="outline" disabled={isLoading}>
              Async Operations
            </Button>
            <Button onClick={testThresholdMonitoring} variant="outline" disabled={isLoading}>
              Threshold Test
            </Button>
            <Button onClick={() => { monitor.clearMetrics(); updateStats(); }} variant="destructive">
              Clear Metrics
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Recent Metrics */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Metrics</CardTitle>
          <CardDescription>Last 20 performance measurements</CardDescription>
        </CardHeader>
        <CardContent>
          {recentMetrics.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              No metrics recorded yet. Run tests to see performance data.
            </div>
          ) : (
            <div className="space-y-2">
              {recentMetrics.map((metric, index) => (
                <div key={metric.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <Badge className={getCategoryColor(metric.category)}>
                      {metric.category}
                    </Badge>
                    <span className="font-medium">{metric.name}</span>
                    {!metric.success && (
                      <Badge variant="destructive">Failed</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className={getDurationColor(metric.duration || 0, metric.category)}>
                      {metric.duration?.toFixed(1)}ms
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(metric.endTime || 0).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Test Results */}
      <Card>
        <CardHeader>
          <CardTitle>Test Results</CardTitle>
          <CardDescription>Live test output and performance logs</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-black text-green-400 p-4 rounded-lg font-mono text-sm max-h-96 overflow-y-auto">
            {testResults.length === 0 ? (
              <div className="text-gray-500">No tests run yet. Click "Run All Tests" to start.</div>
            ) : (
              testResults.map((result, index) => (
                <div key={index} className="mb-1">
                  {result}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
