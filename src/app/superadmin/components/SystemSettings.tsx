'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { 
  Settings, 
  MapPin, 
  Clock, 
  TestTube, 
  Bell, 
  Shield, 
  Database,
  Globe,
  Smartphone,
  Save,
  RotateCcw,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';

interface SystemSettings {
  // Location Settings
  defaultLatitude: number;
  defaultLongitude: number;
  defaultLocationName: string;
  locationFallbackEnabled: boolean;
  
  // QR Code Settings
  qrCodeScanTimeout: number;
  qrCodeRetryAttempts: number;
  qrCodeAutoRefresh: boolean;
  
  // Test Mode Settings
  testModeEnabled: boolean;
  testModeSchools: string[];
  testModeFeatures: string[];
  
  // Notification Settings
  pushNotificationsEnabled: boolean;
  emailNotificationsEnabled: boolean;
  smsNotificationsEnabled: boolean;
  notificationRetryAttempts: number;
  
  // Security Settings
  sessionTimeout: number;
  passwordMinLength: number;
  requireTwoFactor: boolean;
  allowedDomains: string[];
  
  // Performance Settings
  maxConcurrentUsers: number;
  cacheTimeout: number;
  apiRateLimit: number;
  
  // Mobile App Settings
  forceAppUpdate: boolean;
  minimumAppVersion: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export function SystemSettings() {
  const [settings, setSettings] = useState<SystemSettings>({
    // Location Settings
    defaultLatitude: 32.7767,
    defaultLongitude: 13.1792,
    defaultLocationName: 'Tripoli, Libya',
    locationFallbackEnabled: true,
    
    // QR Code Settings
    qrCodeScanTimeout: 30,
    qrCodeRetryAttempts: 3,
    qrCodeAutoRefresh: true,
    
    // Test Mode Settings
    testModeEnabled: false,
    testModeSchools: [],
    testModeFeatures: [],
    
    // Notification Settings
    pushNotificationsEnabled: true,
    emailNotificationsEnabled: true,
    smsNotificationsEnabled: false,
    notificationRetryAttempts: 3,
    
    // Security Settings
    sessionTimeout: 480, // 8 hours in minutes
    passwordMinLength: 8,
    requireTwoFactor: false,
    allowedDomains: [],
    
    // Performance Settings
    maxConcurrentUsers: 1000,
    cacheTimeout: 300, // 5 minutes in seconds
    apiRateLimit: 100, // requests per minute
    
    // Mobile App Settings
    forceAppUpdate: false,
    minimumAppVersion: '1.0.0',
    maintenanceMode: false,
    maintenanceMessage: '',
  });

  const [loading, setLoading] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  useEffect(() => {
    // In a real implementation, load settings from Firestore
    setLastSaved(new Date(Date.now() - 2 * 60 * 60 * 1000)); // 2 hours ago
  }, []);

  const handleSettingChange = (key: keyof SystemSettings, value: any) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSaveSettings = async () => {
    setLoading(true);
    try {
      // In a real implementation, save to Firestore
      console.log('Saving settings:', settings);
      
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      setHasChanges(false);
      setLastSaved(new Date());
    } catch (error) {
      console.error('Failed to save settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleResetSettings = () => {
    // Reset to default values
    setSettings({
      defaultLatitude: 32.7767,
      defaultLongitude: 13.1792,
      defaultLocationName: 'Tripoli, Libya',
      locationFallbackEnabled: true,
      qrCodeScanTimeout: 30,
      qrCodeRetryAttempts: 3,
      qrCodeAutoRefresh: true,
      testModeEnabled: false,
      testModeSchools: [],
      testModeFeatures: [],
      pushNotificationsEnabled: true,
      emailNotificationsEnabled: true,
      smsNotificationsEnabled: false,
      notificationRetryAttempts: 3,
      sessionTimeout: 480,
      passwordMinLength: 8,
      requireTwoFactor: false,
      allowedDomains: [],
      maxConcurrentUsers: 1000,
      cacheTimeout: 300,
      apiRateLimit: 100,
      forceAppUpdate: false,
      minimumAppVersion: '1.0.0',
      maintenanceMode: false,
      maintenanceMessage: '',
    });
    setHasChanges(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            System Settings
          </CardTitle>
          <CardDescription>
            Configure global system settings and preferences
          </CardDescription>
          <div className="flex items-center justify-between pt-4">
            <div className="flex items-center gap-4">
              {hasChanges && (
                <Badge variant="outline" className="text-orange-600">
                  <AlertTriangle className="mr-1 h-3 w-3" />
                  Unsaved Changes
                </Badge>
              )}
              {lastSaved && (
                <div className="text-sm text-muted-foreground">
                  Last saved: {lastSaved.toLocaleString()}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleResetSettings}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset
              </Button>
              <Button onClick={handleSaveSettings} disabled={loading || !hasChanges}>
                {loading ? (
                  <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save Changes
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Settings Tabs */}
      <Tabs defaultValue="location" className="space-y-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="location">Location</TabsTrigger>
          <TabsTrigger value="qr">QR Codes</TabsTrigger>
          <TabsTrigger value="test">Test Mode</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="mobile">Mobile</TabsTrigger>
        </TabsList>

        {/* Location Settings */}
        <TabsContent value="location" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-4 w-4" />
                Default Location Settings
              </CardTitle>
              <CardDescription>
                Configure fallback location when GPS is unavailable
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="defaultLatitude">Default Latitude</Label>
                  <Input
                    id="defaultLatitude"
                    type="number"
                    step="0.0001"
                    value={settings.defaultLatitude}
                    onChange={(e) => handleSettingChange('defaultLatitude', parseFloat(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="defaultLongitude">Default Longitude</Label>
                  <Input
                    id="defaultLongitude"
                    type="number"
                    step="0.0001"
                    value={settings.defaultLongitude}
                    onChange={(e) => handleSettingChange('defaultLongitude', parseFloat(e.target.value))}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="defaultLocationName">Location Name</Label>
                <Input
                  id="defaultLocationName"
                  value={settings.defaultLocationName}
                  onChange={(e) => handleSettingChange('defaultLocationName', e.target.value)}
                  placeholder="City, Country"
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="locationFallback"
                  checked={settings.locationFallbackEnabled}
                  onCheckedChange={(checked) => handleSettingChange('locationFallbackEnabled', checked)}
                />
                <Label htmlFor="locationFallback">Enable location fallback</Label>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* QR Code Settings */}
        <TabsContent value="qr" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4" />
                QR Code Configuration
              </CardTitle>
              <CardDescription>
                Configure QR code scanning behavior and timeouts
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="qrTimeout">Scan Timeout (seconds)</Label>
                  <Input
                    id="qrTimeout"
                    type="number"
                    min="5"
                    max="300"
                    value={settings.qrCodeScanTimeout}
                    onChange={(e) => handleSettingChange('qrCodeScanTimeout', parseInt(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="qrRetries">Retry Attempts</Label>
                  <Input
                    id="qrRetries"
                    type="number"
                    min="1"
                    max="10"
                    value={settings.qrCodeRetryAttempts}
                    onChange={(e) => handleSettingChange('qrCodeRetryAttempts', parseInt(e.target.value))}
                  />
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="qrAutoRefresh"
                  checked={settings.qrCodeAutoRefresh}
                  onCheckedChange={(checked) => handleSettingChange('qrCodeAutoRefresh', checked)}
                />
                <Label htmlFor="qrAutoRefresh">Auto-refresh QR codes</Label>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Test Mode Settings */}
        <TabsContent value="test" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TestTube className="h-4 w-4" />
                Test Mode Configuration
              </CardTitle>
              <CardDescription>
                Enable test mode for development and debugging
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-2">
                <Switch
                  id="testMode"
                  checked={settings.testModeEnabled}
                  onCheckedChange={(checked) => handleSettingChange('testModeEnabled', checked)}
                />
                <Label htmlFor="testMode">Enable test mode</Label>
              </div>
              
              {settings.testModeEnabled && (
                <div className="space-y-4 p-4 border rounded-lg bg-yellow-50">
                  <div className="flex items-center gap-2 text-yellow-800">
                    <AlertTriangle className="h-4 w-4" />
                    <span className="font-medium">Test Mode Active</span>
                  </div>
                  <p className="text-sm text-yellow-700">
                    Test mode enables additional debugging features and may affect performance.
                    Only enable in development environments.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notification Settings */}
        <TabsContent value="notifications" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-4 w-4" />
                Notification Settings
              </CardTitle>
              <CardDescription>
                Configure system-wide notification preferences
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-4">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="pushNotifications"
                    checked={settings.pushNotificationsEnabled}
                    onCheckedChange={(checked) => handleSettingChange('pushNotificationsEnabled', checked)}
                  />
                  <Label htmlFor="pushNotifications">Enable push notifications</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="emailNotifications"
                    checked={settings.emailNotificationsEnabled}
                    onCheckedChange={(checked) => handleSettingChange('emailNotificationsEnabled', checked)}
                  />
                  <Label htmlFor="emailNotifications">Enable email notifications</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="smsNotifications"
                    checked={settings.smsNotificationsEnabled}
                    onCheckedChange={(checked) => handleSettingChange('smsNotificationsEnabled', checked)}
                  />
                  <Label htmlFor="smsNotifications">Enable SMS notifications</Label>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notificationRetries">Notification Retry Attempts</Label>
                <Input
                  id="notificationRetries"
                  type="number"
                  min="1"
                  max="10"
                  value={settings.notificationRetryAttempts}
                  onChange={(e) => handleSettingChange('notificationRetryAttempts', parseInt(e.target.value))}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Security Settings */}
        <TabsContent value="security" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                Security Configuration
              </CardTitle>
              <CardDescription>
                Configure authentication and security settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="sessionTimeout">Session Timeout (minutes)</Label>
                  <Input
                    id="sessionTimeout"
                    type="number"
                    min="30"
                    max="1440"
                    value={settings.sessionTimeout}
                    onChange={(e) => handleSettingChange('sessionTimeout', parseInt(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="passwordLength">Minimum Password Length</Label>
                  <Input
                    id="passwordLength"
                    type="number"
                    min="6"
                    max="32"
                    value={settings.passwordMinLength}
                    onChange={(e) => handleSettingChange('passwordMinLength', parseInt(e.target.value))}
                  />
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="twoFactor"
                  checked={settings.requireTwoFactor}
                  onCheckedChange={(checked) => handleSettingChange('requireTwoFactor', checked)}
                />
                <Label htmlFor="twoFactor">Require two-factor authentication</Label>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Mobile App Settings */}
        <TabsContent value="mobile" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-4 w-4" />
                Mobile App Configuration
              </CardTitle>
              <CardDescription>
                Configure mobile app behavior and maintenance
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="minAppVersion">Minimum App Version</Label>
                <Input
                  id="minAppVersion"
                  value={settings.minimumAppVersion}
                  onChange={(e) => handleSettingChange('minimumAppVersion', e.target.value)}
                  placeholder="1.0.0"
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="forceUpdate"
                  checked={settings.forceAppUpdate}
                  onCheckedChange={(checked) => handleSettingChange('forceAppUpdate', checked)}
                />
                <Label htmlFor="forceUpdate">Force app update</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="maintenanceMode"
                  checked={settings.maintenanceMode}
                  onCheckedChange={(checked) => handleSettingChange('maintenanceMode', checked)}
                />
                <Label htmlFor="maintenanceMode">Maintenance mode</Label>
              </div>
              {settings.maintenanceMode && (
                <div className="space-y-2">
                  <Label htmlFor="maintenanceMessage">Maintenance Message</Label>
                  <Textarea
                    id="maintenanceMessage"
                    value={settings.maintenanceMessage}
                    onChange={(e) => handleSettingChange('maintenanceMessage', e.target.value)}
                    placeholder="The app is currently under maintenance. Please try again later."
                    rows={3}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
