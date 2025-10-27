'use client';

/**
 * Test page for RealtimeManager component
 * Tests real-time data synchronization, optimistic updates, and subscription management
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  getRealtimeManager,
  useRealtimeCollection,
  useRealtimeDocument,
  type OptimisticUpdate,
  type RealtimeConfig,
} from '@/shared/realtime/RealtimeManager';

interface TestData {
  id: string;
  name: string;
  value: number;
  timestamp: number;
  status: 'active' | 'inactive';
}

export default function TestRealtimePage(): JSX.Element {
  const [testResults, setTestResults] = useState<string[]>([]);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [isTestingInProgress, setIsTestingInProgress] = useState(false);
  const [testCollection, setTestCollection] = useState('test-realtime');
  const [testDocumentId, setTestDocumentId] = useState('test-doc-1');
  const [optimisticUpdateId, setOptimisticUpdateId] = useState<string | null>(null);

  // Test real-time collection subscription
  const {
    data: collectionData,
    loading: collectionLoading,
    error: collectionError,
    optimisticState: collectionOptimisticState,
  } = useRealtimeCollection<TestData>(testCollection, {
    orderBy: { field: 'timestamp', direction: 'desc' },
    limit: 10,
    enableOptimistic: true,
  });

  // Test real-time document subscription
  const {
    data: documentData,
    loading: documentLoading,
    error: documentError,
    optimisticState: documentOptimisticState,
  } = useRealtimeDocument<TestData>(testCollection, testDocumentId, true);

  const addResult = useCallback((result: string) => {
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${result}`]);
  }, []);

  const addEvent = useCallback((event: string) => {
    setEventLog(prev => [...prev, `${new Date().toLocaleTimeString()}: ${event}`]);
  }, []);

  // Monitor real-time data changes
  useEffect(() => {
    if (collectionData) {
      addEvent(`Collection data updated: ${collectionData.length} items`);
    }
  }, [collectionData, addEvent]);

  useEffect(() => {
    if (documentData) {
      addEvent(`Document data updated: ${documentData.name || 'Unknown'}`);
    }
  }, [documentData, addEvent]);

  useEffect(() => {
    if (collectionError) {
      addEvent(`Collection error: ${collectionError.message}`);
    }
  }, [collectionError, addEvent]);

  useEffect(() => {
    if (documentError) {
      addEvent(`Document error: ${documentError.message}`);
    }
  }, [documentError, addEvent]);

  const testRealtimeSubscriptions = async () => {
    addResult('🔄 Testing real-time subscriptions...');
    
    try {
      const manager = getRealtimeManager();
      
      // Test collection subscription
      const subscriptionId = manager.subscribeToCollection<TestData>('test-collection', {
        filters: [{ field: 'status', operator: '==', value: 'active' }],
        orderBy: { field: 'timestamp', direction: 'desc' },
        limit: 5,
        callback: (data, error) => {
          if (error) {
            addResult(`❌ Collection subscription error: ${error.message}`);
          } else {
            addResult(`✅ Collection subscription received ${data.length} items`);
          }
        },
      });

      addResult(`✅ Collection subscription created: ${subscriptionId}`);

      // Test document subscription
      const docSubscriptionId = manager.subscribeToDocument<TestData>('test-collection', 'test-doc', (data, error) => {
        if (error) {
          addResult(`❌ Document subscription error: ${error.message}`);
        } else {
          addResult(`✅ Document subscription received: ${data ? 'data' : 'null'}`);
        }
      });

      addResult(`✅ Document subscription created: ${docSubscriptionId}`);

      // Clean up after 3 seconds
      setTimeout(() => {
        manager.unsubscribe(subscriptionId);
        manager.unsubscribe(docSubscriptionId);
        addResult('🧹 Subscriptions cleaned up');
      }, 3000);

    } catch (error) {
      addResult(`❌ Subscription test failed: ${error}`);
    }
  };

  const testOptimisticUpdates = async () => {
    addResult('⚡ Testing optimistic updates...');
    
    try {
      const manager = getRealtimeManager();
      
      // Add optimistic update
      const updateId = manager.addOptimisticUpdate<TestData>({
        id: 'optimistic-test',
        type: 'create',
        data: {
          id: 'optimistic-test',
          name: 'Optimistic Test Item',
          value: Math.floor(Math.random() * 100),
          timestamp: Date.now(),
          status: 'active',
        },
        collection: testCollection,
        rollback: () => {
          addResult('🔄 Optimistic update rolled back');
        },
      });

      setOptimisticUpdateId(updateId);
      addResult(`✅ Optimistic update added: ${updateId}`);

      // Test rollback after 5 seconds
      setTimeout(() => {
        if (optimisticUpdateId) {
          manager.rollbackOptimisticUpdate(optimisticUpdateId);
          setOptimisticUpdateId(null);
        }
      }, 5000);

    } catch (error) {
      addResult(`❌ Optimistic update test failed: ${error}`);
    }
  };

  const testRealtimeStats = async () => {
    addResult('📊 Testing real-time statistics...');
    
    try {
      const manager = getRealtimeManager();
      const stats = manager.getStats();
      
      addResult(`✅ Active subscriptions: ${stats.activeSubscriptions}`);
      addResult(`✅ Optimistic updates: ${stats.optimisticUpdates}`);
      addResult(`✅ Total data received: ${stats.totalDataReceived} bytes`);
      addResult(`✅ Average latency: ${stats.averageLatency}ms`);

    } catch (error) {
      addResult(`❌ Stats test failed: ${error}`);
    }
  };

  const testRealtimeConfiguration = async () => {
    addResult('⚙️ Testing real-time configuration...');
    
    try {
      const customConfig: Partial<RealtimeConfig> = {
        enableOptimisticUI: true,
        maxOptimisticUpdates: 50,
        optimisticTimeout: 15000,
        retryAttempts: 2,
        retryDelay: 500,
        batchUpdates: true,
        batchDelay: 200,
      };

      const manager = getRealtimeManager(customConfig);
      addResult('✅ Custom configuration applied successfully');

      // Test subscription management
      const activeSubscriptions = manager.getActiveSubscriptions();
      addResult(`✅ Active subscriptions count: ${activeSubscriptions.length}`);

    } catch (error) {
      addResult(`❌ Configuration test failed: ${error}`);
    }
  };

  const runComprehensiveTest = async () => {
    setIsTestingInProgress(true);
    setTestResults([]);
    setEventLog([]);
    
    addResult('🚀 Starting comprehensive RealtimeManager test suite...');
    
    await testRealtimeConfiguration();
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    await testRealtimeStats();
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    await testRealtimeSubscriptions();
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    await testOptimisticUpdates();
    
    addResult('🎉 RealtimeManager test suite completed!');
    setIsTestingInProgress(false);
  };

  const clearResults = () => {
    setTestResults([]);
    setEventLog([]);
  };

  const removeOptimisticUpdate = () => {
    if (optimisticUpdateId) {
      const manager = getRealtimeManager();
      manager.removeOptimisticUpdate(optimisticUpdateId);
      setOptimisticUpdateId(null);
      addResult('🗑️ Optimistic update removed');
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold mb-2">RealtimeManager Test Suite</h1>
        <p className="text-muted-foreground">
          Test real-time data synchronization, optimistic updates, and subscription management
        </p>
      </div>

      {/* Real-time Status */}
      <Card>
        <CardHeader>
          <CardTitle>Real-time Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <Label>Collection Loading</Label>
              <div>
                <Badge variant={collectionLoading ? 'secondary' : 'outline'}>
                  {collectionLoading ? 'Loading...' : 'Ready'}
                </Badge>
              </div>
            </div>
            <div>
              <Label>Document Loading</Label>
              <div>
                <Badge variant={documentLoading ? 'secondary' : 'outline'}>
                  {documentLoading ? 'Loading...' : 'Ready'}
                </Badge>
              </div>
            </div>
            <div>
              <Label>Collection Items</Label>
              <div><strong>{collectionData?.length || 0}</strong></div>
            </div>
            <div>
              <Label>Optimistic Updates</Label>
              <div><strong>{collectionOptimisticState?.optimisticUpdates.size || 0}</strong></div>
            </div>
          </div>

          {collectionError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md">
              <strong>Collection Error:</strong> {collectionError.message}
            </div>
          )}

          {documentError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md">
              <strong>Document Error:</strong> {documentError.message}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Test Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Test Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="testCollection">Test Collection</Label>
              <Input
                id="testCollection"
                value={testCollection}
                onChange={(e) => setTestCollection(e.target.value)}
                placeholder="Collection name"
              />
            </div>
            <div>
              <Label htmlFor="testDocumentId">Test Document ID</Label>
              <Input
                id="testDocumentId"
                value={testDocumentId}
                onChange={(e) => setTestDocumentId(e.target.value)}
                placeholder="Document ID"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Test Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Test Controls</CardTitle>
          <CardDescription>Run individual tests or comprehensive test suite</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <Button onClick={testRealtimeSubscriptions} variant="outline" disabled={isTestingInProgress}>
              Test Subscriptions
            </Button>
            <Button onClick={testOptimisticUpdates} variant="outline" disabled={isTestingInProgress}>
              Test Optimistic Updates
            </Button>
            <Button onClick={testRealtimeStats} variant="outline" disabled={isTestingInProgress}>
              Test Statistics
            </Button>
            <Button onClick={testRealtimeConfiguration} variant="outline" disabled={isTestingInProgress}>
              Test Configuration
            </Button>
            <Button onClick={removeOptimisticUpdate} variant="outline" disabled={!optimisticUpdateId}>
              Remove Optimistic Update
            </Button>
            <Button onClick={clearResults} variant="outline">
              Clear Results
            </Button>
          </div>
          
          <div className="flex gap-4">
            <Button 
              onClick={runComprehensiveTest} 
              disabled={isTestingInProgress}
              className="flex-1"
            >
              {isTestingInProgress ? 'Testing...' : 'Run Comprehensive Test'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Test Results */}
      <Card>
        <CardHeader>
          <CardTitle>Test Results</CardTitle>
          <CardDescription>Real-time functionality test output</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-gray-50 p-4 rounded-md max-h-96 overflow-y-auto">
            {testResults.length === 0 ? (
              <div className="text-gray-500">No test results yet. Run tests to see output here.</div>
            ) : (
              <div className="space-y-1">
                {testResults.map((result, index) => (
                  <div key={index} className="text-sm font-mono">
                    {result}
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Event Log */}
      <Card>
        <CardHeader>
          <CardTitle>Real-time Event Log</CardTitle>
          <CardDescription>Real-time data changes and events</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-blue-50 p-4 rounded-md max-h-64 overflow-y-auto">
            {eventLog.length === 0 ? (
              <div className="text-gray-500">No events logged yet. Real-time events will appear here.</div>
            ) : (
              <div className="space-y-1">
                {eventLog.map((event, index) => (
                  <div key={index} className="text-sm font-mono text-blue-800">
                    {event}
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Real-time Data Display */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Collection Data</CardTitle>
            <CardDescription>Real-time collection subscription data</CardDescription>
          </CardHeader>
          <CardContent>
            {collectionLoading ? (
              <div className="text-center py-4">Loading collection data...</div>
            ) : collectionData && collectionData.length > 0 ? (
              <div className="space-y-2">
                {collectionData.slice(0, 5).map((item, index) => (
                  <div key={item.id || index} className="p-2 bg-gray-50 rounded border">
                    <div className="font-medium">{item.name || `Item ${index + 1}`}</div>
                    <div className="text-sm text-gray-600">
                      Value: {item.value || 'N/A'} | Status: {item.status || 'unknown'}
                    </div>
                  </div>
                ))}
                {collectionData.length > 5 && (
                  <div className="text-sm text-gray-500 text-center">
                    ... and {collectionData.length - 5} more items
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-4 text-gray-500">
                No collection data available
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Document Data</CardTitle>
            <CardDescription>Real-time document subscription data</CardDescription>
          </CardHeader>
          <CardContent>
            {documentLoading ? (
              <div className="text-center py-4">Loading document data...</div>
            ) : documentData ? (
              <div className="space-y-2">
                <div className="p-2 bg-gray-50 rounded border">
                  <div className="font-medium">{documentData.name || 'Unnamed Document'}</div>
                  <div className="text-sm text-gray-600">
                    Value: {documentData.value || 'N/A'}
                  </div>
                  <div className="text-sm text-gray-600">
                    Status: {documentData.status || 'unknown'}
                  </div>
                  <div className="text-sm text-gray-600">
                    Last Updated: {documentData.timestamp ? new Date(documentData.timestamp).toLocaleString() : 'N/A'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-4 text-gray-500">
                No document data available
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* RealtimeManager Information */}
      <Card>
        <CardHeader>
          <CardTitle>RealtimeManager Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="font-semibold mb-2">Key Features</h4>
              <ul className="text-sm space-y-1 text-gray-600">
                <li>• Real-time collection and document subscriptions</li>
                <li>• Optimistic UI updates with rollback support</li>
                <li>• Automatic retry and error handling</li>
                <li>• Performance monitoring integration</li>
                <li>• Batch updates and caching</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-2">Configuration Options</h4>
              <ul className="text-sm space-y-1 text-gray-600">
                <li>• Optimistic UI enable/disable</li>
                <li>• Maximum optimistic updates limit</li>
                <li>• Timeout and retry configuration</li>
                <li>• Batch update settings</li>
                <li>• Custom error handling</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
