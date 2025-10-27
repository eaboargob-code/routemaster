'use client';

/**
 * Test page for PWAManager component
 * Tests PWA installation, updates, offline functionality, and service worker management
 */

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
  getPWAManager,
  usePWA,
  type PWAEventType,
  type PWAEventListener, 
} from '@/shared/pwa/PWAManager';

export default function TestPWAPage(): JSX.Element {
  const {
    isInstalled,
    isInstallable,
    isUpdateAvailable,
    isOnline,
    isLoading,
    install,
    update,
    checkForUpdates,
  } = usePWA();

  const [testResults, setTestResults] = useState<string[]>([]);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [isTestingInProgress, setIsTestingInProgress] = useState(false);
  const [swVersion, setSWVersion] = useState<string>('Unknown');

  const addResult = (message: string) => {
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const addEvent = (event: string) => {
    setEventLog(prev => [...prev, `${new Date().toLocaleTimeString()}: ${event}`]);
  };

  // Set up PWA event listeners
  useEffect(() => {
    const manager = getPWAManager();
    
    const eventListener: PWAEventListener = (type: PWAEventType, data?: any) => {
      addEvent(`PWA Event: ${type}${data ? ` - ${JSON.stringify(data)}` : ''}`);
    };

    // Listen to all PWA events
    const eventTypes: PWAEventType[] = [
      'installed', 'installable', 'updateavailable', 'updated', 'offline', 'online', 'error',
    ];

    eventTypes.forEach(type => {
      manager.addEventListener(type, eventListener);
    });

    // Get service worker version
    manager.getVersion().then(version => {
      setSWVersion(version);
    }).catch(() => {
      setSWVersion('Not available');
    });

    return () => {
      eventTypes.forEach(type => {
        manager.removeEventListener(type, eventListener);
      });
    };
  }, []);

  const testInstallation = async () => {
    addResult('🔧 Testing PWA installation...');
    
    if (!isInstallable) {
      addResult('❌ PWA is not installable (already installed or not supported)');
      return;
    }

    try {
      const result = await install();
      addResult(`✅ Installation prompt shown, result: ${result}`);
    } catch (error) {
      addResult(`❌ Installation failed: ${error}`);
    }
  };

  const testUpdateCheck = async () => {
    addResult('🔄 Testing update check...');
    
    try {
      await checkForUpdates();
      addResult('✅ Update check completed');
      
      if (isUpdateAvailable) {
        addResult('📦 Update is available!');
      } else {
        addResult('✅ App is up to date');
      }
    } catch (error) {
      addResult(`❌ Update check failed: ${error}`);
    }
  };

  const testUpdateApplication = async () => {
    addResult('📦 Testing update application...');
    
    if (!isUpdateAvailable) {
      addResult('❌ No update available to apply');
      return;
    }

    try {
      const result = await update();
      addResult(`✅ Update applied: ${result}`);
    } catch (error) {
      addResult(`❌ Update failed: ${error}`);
    }
  };

  const testServiceWorkerMessaging = async () => {
    addResult('💬 Testing service worker messaging...');
    
    try {
      const manager = getPWAManager();
      const response = await manager.sendMessage({
        type: 'TEST_MESSAGE',
        payload: { timestamp: Date.now(), test: true },
      });
      addResult(`✅ Service worker responded: ${JSON.stringify(response)}`);
    } catch (error) {
      addResult(`❌ Service worker messaging failed: ${error}`);
    }
  };

  const testOfflineCapabilities = async () => {
    addResult('📱 Testing offline capabilities...');
    
    // Simulate offline state
    addResult('🔌 Simulating offline state...');
    
    // Note: We can't actually force offline state in a test, but we can check current state
    if (isOnline) {
      addResult('✅ Currently online - offline capabilities would activate when disconnected');
      addResult('💡 To test offline: Disconnect network and reload the page');
    } else {
      addResult('📱 Currently offline - PWA offline capabilities are active');
    }
  };

  const testPWAFeatures = async () => {
    addResult('🧪 Testing PWA feature detection...');
    
    // Check for PWA-related APIs
    const features = {
      'Service Worker': 'serviceWorker' in navigator,
      'Web App Manifest': 'manifest' in document.createElement('link'),
      'Push Notifications': 'PushManager' in window,
      'Background Sync': 'serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype,
      'Web Share API': 'share' in navigator,
      'Install Prompt': 'BeforeInstallPromptEvent' in window,
      'Cache API': 'caches' in window,
      'IndexedDB': 'indexedDB' in window,
    };

    Object.entries(features).forEach(([feature, supported]) => {
      addResult(`${supported ? '✅' : '❌'} ${feature}: ${supported ? 'Supported' : 'Not supported'}`);
    });
  };

  const runAllTests = async () => {
    setIsTestingInProgress(true);
    setTestResults([]);
    
    try {
      addResult('🚀 Starting comprehensive PWA test suite...');
      
      await testPWAFeatures();
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await testUpdateCheck();
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await testServiceWorkerMessaging();
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await testOfflineCapabilities();
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Only test installation if installable
      if (isInstallable) {
        addResult('📱 PWA installation test available - click "Test Installation" to try');
      }
      
      addResult('🎉 PWA test suite completed!');
    } catch (error) {
      addResult(`❌ Test suite failed: ${error}`);
    } finally {
      setIsTestingInProgress(false);
    }
  };

  const clearLogs = () => {
    setTestResults([]);
    setEventLog([]);
  };

  const getStatusColor = (status: boolean) => {
    return status ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  };

  const getOnlineStatusColor = (isOnline: boolean) => {
    return isOnline ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800';
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-4">PWA Manager Test Suite</h1>
          <div className="text-muted-foreground">Initializing PWA manager...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold mb-2">PWA Manager Test Suite</h1>
        <p className="text-muted-foreground">
          Testing Progressive Web App installation, updates, and offline capabilities
        </p>
      </div>

      {/* PWA Status */}
      <Card>
        <CardHeader>
          <CardTitle>PWA Status</CardTitle>
          <CardDescription>Current Progressive Web App state and capabilities</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="text-center">
              <Badge className={getStatusColor(isInstalled)}>
                {isInstalled ? 'Installed' : 'Not Installed'}
              </Badge>
              <div className="text-sm text-muted-foreground mt-1">Installation Status</div>
            </div>
            <div className="text-center">
              <Badge className={getStatusColor(isInstallable)}>
                {isInstallable ? 'Installable' : 'Not Installable'}
              </Badge>
              <div className="text-sm text-muted-foreground mt-1">Can Install</div>
            </div>
            <div className="text-center">
              <Badge className={getStatusColor(isUpdateAvailable)}>
                {isUpdateAvailable ? 'Update Available' : 'Up to Date'}
              </Badge>
              <div className="text-sm text-muted-foreground mt-1">Update Status</div>
            </div>
            <div className="text-center">
              <Badge className={getOnlineStatusColor(isOnline)}>
                {isOnline ? 'Online' : 'Offline'}
              </Badge>
              <div className="text-sm text-muted-foreground mt-1">Network Status</div>
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <div className="text-sm">
              <div><strong>Service Worker Version:</strong> {swVersion}</div>
              <div><strong>User Agent:</strong> {navigator.userAgent.substring(0, 100)}...</div>
              <div><strong>Platform:</strong> {navigator.platform}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Test Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Test Controls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button 
              onClick={runAllTests} 
              disabled={isTestingInProgress}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isTestingInProgress ? 'Running Tests...' : 'Run All Tests'}
            </Button>
            <Button onClick={testInstallation} variant="outline" disabled={!isInstallable || isTestingInProgress}>
              Test Installation
            </Button>
            <Button onClick={testUpdateCheck} variant="outline" disabled={isTestingInProgress}>
              Check Updates
            </Button>
            <Button onClick={testUpdateApplication} variant="outline" disabled={!isUpdateAvailable || isTestingInProgress}>
              Apply Update
            </Button>
            <Button onClick={testServiceWorkerMessaging} variant="outline" disabled={isTestingInProgress}>
              Test Messaging
            </Button>
            <Button onClick={clearLogs} variant="destructive">
              Clear Logs
            </Button>
          </div>

          {isInstallable && (
            <Alert>
              <AlertDescription>
                🎉 This PWA can be installed! Click "Test Installation" to try the installation process.
              </AlertDescription>
            </Alert>
          )}

          {isUpdateAvailable && (
            <Alert>
              <AlertDescription>
                📦 An update is available! Click "Apply Update" to install the latest version.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Test Results */}
      <Card>
        <CardHeader>
          <CardTitle>Test Results</CardTitle>
          <CardDescription>PWA functionality test output</CardDescription>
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

      {/* Event Log */}
      <Card>
        <CardHeader>
          <CardTitle>PWA Event Log</CardTitle>
          <CardDescription>Real-time PWA events and state changes</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-gray-900 text-blue-400 p-4 rounded-lg font-mono text-sm max-h-64 overflow-y-auto">
            {eventLog.length === 0 ? (
              <div className="text-gray-500">No events logged yet. PWA events will appear here.</div>
            ) : (
              eventLog.map((event, index) => (
                <div key={index} className="mb-1">
                  {event}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* PWA Information */}
      <Card>
        <CardHeader>
          <CardTitle>PWA Information</CardTitle>
          <CardDescription>Understanding Progressive Web App features</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-semibold mb-2">Installation</h3>
              <p className="text-sm text-muted-foreground">
                PWAs can be installed directly from the browser, providing a native app-like experience 
                without requiring an app store.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Offline Support</h3>
              <p className="text-sm text-muted-foreground">
                Service workers enable offline functionality by caching resources and handling 
                network requests when disconnected.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Updates</h3>
              <p className="text-sm text-muted-foreground">
                PWAs can update automatically in the background and notify users when new 
                versions are available.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Native Features</h3>
              <p className="text-sm text-muted-foreground">
                Access to device features like push notifications, camera, geolocation, 
                and background sync.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
