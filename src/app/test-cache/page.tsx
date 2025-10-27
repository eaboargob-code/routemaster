'use client';

/**
 * Test page for QueryCache component
 * Tests caching functionality, TTL, invalidation, and performance
 */

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  getQueryCache, 
  cacheGet, 
  cacheSet, 
  cacheDelete, 
  cacheInvalidateByTags,
  cacheClear,
  generateCacheKey,
  cacheTags,
  useQueryCache,
  type CacheStats, 
} from '@/shared/cache/QueryCache';

export default function TestCachePage(): JSX.Element {
  const [stats, setStats] = useState<CacheStats | null>(null);
  const [testResults, setTestResults] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const cache = useQueryCache();

  const addResult = (message: string) => {
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const updateStats = () => {
    const currentStats = cache.getStats();
    setStats(currentStats);
  };

  // Mock async function to simulate API calls
  const mockApiCall = async (data: string, delay: number = 1000): Promise<string> => {
    await new Promise(resolve => setTimeout(resolve, delay));
    return `API Response: ${data} at ${new Date().toISOString()}`;
  };

  const testBasicCaching = async () => {
    addResult('🧪 Testing basic caching...');
    
    // Test 1: First call should hit the API
    const start1 = Date.now();
    const result1 = await cacheGet(
      generateCacheKey.user('test-user-1'),
      () => mockApiCall('User Data 1'),
      { ttl: 30000, tags: cacheTags.user('test-user-1') },
    );
    const time1 = Date.now() - start1;
    addResult(`✅ First call: ${time1}ms - ${result1.substring(0, 50)}...`);

    // Test 2: Second call should use cache (much faster)
    const start2 = Date.now();
    const result2 = await cacheGet(
      generateCacheKey.user('test-user-1'),
      () => mockApiCall('User Data 1'),
      { ttl: 30000, tags: cacheTags.user('test-user-1') },
    );
    const time2 = Date.now() - start2;
    addResult(`✅ Cached call: ${time2}ms - Same data: ${result1 === result2}`);
    
    updateStats();
  };

  const testTTLExpiration = async () => {
    addResult('⏰ Testing TTL expiration...');
    
    // Set short TTL
    const key = generateCacheKey.school('test-school');
    await cacheGet(
      key,
      () => mockApiCall('School Data', 500),
      { ttl: 2000 }, // 2 seconds
    );
    addResult('✅ Data cached with 2s TTL');
    
    // Wait for expiration
    addResult('⏳ Waiting 3 seconds for expiration...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Should hit API again
    const start = Date.now();
    await cacheGet(
      key,
      () => mockApiCall('School Data Fresh', 500),
      { ttl: 2000 },
    );
    const time = Date.now() - start;
    addResult(`✅ After expiration: ${time}ms (should be ~500ms)`);
    
    updateStats();
  };

  const testTagInvalidation = async () => {
    addResult('🏷️ Testing tag-based invalidation...');
    
    // Cache multiple items with same tag
    const schoolId = 'test-school-123';
    await Promise.all([
      cacheGet(
        generateCacheKey.students(schoolId),
        () => mockApiCall('Students Data', 300),
        { tags: cacheTags.students(schoolId) },
      ),
      cacheGet(
        generateCacheKey.buses(schoolId),
        () => mockApiCall('Buses Data', 300),
        { tags: cacheTags.buses(schoolId) },
      ),
      cacheGet(
        generateCacheKey.drivers(schoolId),
        () => mockApiCall('Drivers Data', 300),
        { tags: cacheTags.drivers(schoolId) },
      ),
    ]);
    addResult('✅ Cached students, buses, and drivers data');
    
    // Invalidate by school tag
    const invalidated = cacheInvalidateByTags([`school:${schoolId}`]);
    addResult(`✅ Invalidated ${invalidated} entries by school tag`);
    
    // Next calls should hit API again
    const start = Date.now();
    await cacheGet(
      generateCacheKey.students(schoolId),
      () => mockApiCall('Students Data Fresh', 300),
      { tags: cacheTags.students(schoolId) },
    );
    const time = Date.now() - start;
    addResult(`✅ Students refetch: ${time}ms (should be ~300ms)`);
    
    updateStats();
  };

  const testRouteOptimizationCaching = async () => {
    addResult('🗺️ Testing route optimization caching...');
    
    const schoolId = 'school-123';
    const studentIds = ['student-1', 'student-2', 'student-3'];
    const driverLocation = '40.7128,-74.0060';
    
    const key = generateCacheKey.routeOptimization(schoolId, studentIds, driverLocation);
    
    // Simulate route optimization (expensive operation)
    const mockRouteOptimization = async () => {
      await new Promise(resolve => setTimeout(resolve, 2000)); // 2s delay
      return {
        optimizedRoute: studentIds.reverse(),
        totalDistance: 15.7,
        estimatedTime: 25,
        calculatedAt: new Date().toISOString(),
      };
    };
    
    const start1 = Date.now();
    const result1 = await cacheGet(
      key,
      mockRouteOptimization,
      { ttl: 300000, tags: ['route-optimization', `school:${schoolId}`] },
    );
    const time1 = Date.now() - start1;
    addResult(`✅ Route optimization: ${time1}ms - Distance: ${result1.totalDistance}km`);
    
    // Second call should be instant
    const start2 = Date.now();
    const result2 = await cacheGet(
      key,
      mockRouteOptimization,
      { ttl: 300000, tags: ['route-optimization', `school:${schoolId}`] },
    );
    const time2 = Date.now() - start2;
    addResult(`✅ Cached route: ${time2}ms - Same result: ${result1.calculatedAt === result2.calculatedAt}`);
    
    updateStats();
  };

  const testMemoryManagement = async () => {
    addResult('💾 Testing memory management...');
    
    // Fill cache with many entries
    const promises = [];
    for (let i = 0; i < 50; i++) {
      promises.push(
        cacheGet(
          `test-memory-${i}`,
          () => mockApiCall(`Data ${i}`, 10),
          { ttl: 60000 },
        ),
      );
    }
    
    await Promise.all(promises);
    addResult('✅ Added 50 cache entries');
    
    updateStats();
    addResult(`📊 Memory usage: ${stats?.memoryUsage || 0} bytes`);
    addResult(`📊 Total entries: ${stats?.totalEntries || 0}`);
  };

  const runAllTests = async () => {
    setIsLoading(true);
    setTestResults([]);
    
    try {
      await testBasicCaching();
      await testTTLExpiration();
      await testTagInvalidation();
      await testRouteOptimizationCaching();
      await testMemoryManagement();
      addResult('🎉 All tests completed!');
    } catch (error) {
      addResult(`❌ Test failed: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  const clearCache = () => {
    cacheClear();
    addResult('🗑️ Cache cleared');
    updateStats();
  };

  useEffect(() => {
    updateStats();
  }, []);

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold mb-2">QueryCache Test Suite</h1>
        <p className="text-muted-foreground">
          Testing caching functionality, TTL, invalidation, and performance
        </p>
      </div>

      {/* Stats Card */}
      <Card>
        <CardHeader>
          <CardTitle>Cache Statistics</CardTitle>
          <CardDescription>Real-time cache performance metrics</CardDescription>
        </CardHeader>
        <CardContent>
          {stats ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{stats.totalEntries}</div>
                <div className="text-sm text-muted-foreground">Total Entries</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {(stats.hitRate * 100).toFixed(1)}%
                </div>
                <div className="text-sm text-muted-foreground">Hit Rate</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">{stats.totalHits}</div>
                <div className="text-sm text-muted-foreground">Total Hits</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {(stats.memoryUsage / 1024).toFixed(1)}KB
                </div>
                <div className="text-sm text-muted-foreground">Memory Usage</div>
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
            <Button onClick={testBasicCaching} variant="outline" disabled={isLoading}>
              Basic Caching
            </Button>
            <Button onClick={testTTLExpiration} variant="outline" disabled={isLoading}>
              TTL Test
            </Button>
            <Button onClick={testTagInvalidation} variant="outline" disabled={isLoading}>
              Tag Invalidation
            </Button>
            <Button onClick={testRouteOptimizationCaching} variant="outline" disabled={isLoading}>
              Route Optimization
            </Button>
            <Button onClick={clearCache} variant="destructive">
              Clear Cache
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Test Results */}
      <Card>
        <CardHeader>
          <CardTitle>Test Results</CardTitle>
          <CardDescription>Live test output and performance metrics</CardDescription>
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
