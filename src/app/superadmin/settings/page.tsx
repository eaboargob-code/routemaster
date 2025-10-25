"use client";

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  Settings, 
  Globe, 
  Mail, 
  Bell, 
  Shield, 
  Clock, 
  MapPin,
  Palette,
  Database,
  Save,
  RefreshCw,
  AlertTriangle
} from "lucide-react";
import { canPerformSuperAdminWrites } from "@/lib/roles";
import { useProfile } from "@/lib/useProfileSimple";
import { toast } from "@/hooks/use-toast";
import { getSystemSettings, setSystemSettings, type SystemSettings } from "@/lib/superadmin/functions";

export default function GlobalSettings(): JSX.Element {
  const { profile } = useProfile();
  const canWrite = canPerformSuperAdminWrites(profile);

  const [settings, setSettings] = useState<SystemSettings>({
    general: {
      appName: "RouteManager",
      appDescription: "School bus route management system",
      supportEmail: "support@routemanager.com",
      timezone: "America/New_York",
      defaultLanguage: "en",
      maintenanceMode: false,
    },
    notifications: {
      emailEnabled: true,
      smsEnabled: true,
      pushEnabled: true,
      defaultNotificationTime: "07:00",
      emergencyNotifications: true,
      parentNotifications: true,
      driverNotifications: true,
    },
    security: {
      sessionTimeout: 24,
      passwordMinLength: 8,
      requireMFA: false,
      maxLoginAttempts: 5,
      lockoutDuration: 30,
      auditLogging: true,
    },
    appearance: {
      defaultTheme: "light",
      allowDarkMode: true,
      primaryColor: "#3b82f6",
      logoUrl: "",
      faviconUrl: "",
    },
    integration: {
      googleMapsApiKey: "",
      twilioAccountSid: "",
      sendgridApiKey: "",
      firebaseProjectId: "",
    }
  });

  const [hasChanges, setHasChanges] = useState(false);

  // Load settings from callable on mount
  useEffect(() => {
    const load = async () => {
      try {
        const res = await getSystemSettings();
        if (res.ok && res.settings) {
          setSettings(res.settings);
          setHasChanges(false);
        } else {
          toast({ title: "Failed to load settings", description: res.error || "Unknown error", variant: "destructive" });
        }
      } catch (e) {
        console.error(e);
        toast({ title: "Error loading settings", description: "Check Cloud Functions and auth", variant: "destructive" });
      }
    };
    load();
  }, []);

  const updateSetting = (category: string, key: string, value: any) => {
    if (!canWrite) return;
    
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category as keyof typeof prev],
        [key]: value
      }
    }));
    setHasChanges(true);
  };

  const saveSettings = async () => {
    if (!canWrite) return;
    
    try {
      const res = await setSystemSettings(settings);
      if (res.ok) {
        toast.success("Settings saved successfully");
        setHasChanges(false);
      } else {
        toast({ title: "Failed to save settings", description: res.error || "Unknown error", variant: "destructive" });
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to save settings");
    }
  };

  const resetSettings = async () => {
    if (!canWrite) return;
    
    try {
      const res = await getSystemSettings();
      if (res.ok && res.settings) {
        setSettings(res.settings);
        setHasChanges(false);
        toast.info("Settings reloaded");
      } else {
        toast({ title: "Failed to reload settings", description: res.error || "Unknown error", variant: "destructive" });
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to reload settings");
    }
  };

  return (
      <div className="space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Settings className="h-8 w-8" />
              Global Settings
            </h1>
            <p className="text-muted-foreground">
              Configure system-wide settings and preferences
            </p>
          </div>
          
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              onClick={resetSettings}
              disabled={!canWrite || !hasChanges}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Reset
            </Button>
            <Button 
              onClick={saveSettings}
              disabled={!canWrite || !hasChanges}
            >
              <Save className="mr-2 h-4 w-4" />
              Save Changes
            </Button>
          </div>
        </div>

        {!canWrite && (
          <Alert>
            <Shield className="h-4 w-4" />
            <AlertTitle>Read-Only Mode</AlertTitle>
            <AlertDescription>
              SuperAdmin writes are disabled. You can view but not modify settings.
            </AlertDescription>
          </Alert>
        )}

        {hasChanges && canWrite && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Unsaved Changes</AlertTitle>
            <AlertDescription>
              You have unsaved changes. Don't forget to save your settings.
            </AlertDescription>
          </Alert>
        )}

        {/* Settings Tabs */}
        <Tabs defaultValue="general" className="space-y-4">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="security">Security</TabsTrigger>
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="integration">Integration</TabsTrigger>
          </TabsList>
          
          <TabsContent value="general" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  General Settings
                </CardTitle>
                <CardDescription>
                  Basic application configuration
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="appName">Application Name</Label>
                    <Input
                      id="appName"
                      value={settings.general.appName}
                      onChange={(e) => updateSetting('general', 'appName', e.target.value)}
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="supportEmail">Support Email</Label>
                    <Input
                      id="supportEmail"
                      type="email"
                      value={settings.general.supportEmail}
                      onChange={(e) => updateSetting('general', 'supportEmail', e.target.value)}
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="timezone">Default Timezone</Label>
                    <Select 
                      value={settings.general.timezone}
                      onValueChange={(value) => updateSetting('general', 'timezone', value)}
                      disabled={!canWrite}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="America/New_York">Eastern Time</SelectItem>
                        <SelectItem value="America/Chicago">Central Time</SelectItem>
                        <SelectItem value="America/Denver">Mountain Time</SelectItem>
                        <SelectItem value="America/Los_Angeles">Pacific Time</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="language">Default Language</Label>
                    <Select 
                      value={settings.general.defaultLanguage}
                      onValueChange={(value) => updateSetting('general', 'defaultLanguage', value)}
                      disabled={!canWrite}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English</SelectItem>
                        <SelectItem value="es">Spanish</SelectItem>
                        <SelectItem value="fr">French</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="appDescription">Application Description</Label>
                  <Textarea
                    id="appDescription"
                    value={settings.general.appDescription}
                    onChange={(e) => updateSetting('general', 'appDescription', e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                
                <div className="flex items-center space-x-2">
                  <Switch
                    id="maintenanceMode"
                    checked={settings.general.maintenanceMode}
                    onCheckedChange={(checked) => updateSetting('general', 'maintenanceMode', checked)}
                    disabled={!canWrite}
                  />
                  <Label htmlFor="maintenanceMode">Maintenance Mode</Label>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="notifications" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Notification Settings
                </CardTitle>
                <CardDescription>
                  Configure notification preferences and channels
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-4">
                    <h4 className="font-medium">Notification Channels</h4>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="emailEnabled"
                          checked={settings.notifications.emailEnabled}
                          onCheckedChange={(checked) => updateSetting('notifications', 'emailEnabled', checked)}
                          disabled={!canWrite}
                        />
                        <Label htmlFor="emailEnabled">Email Notifications</Label>
                      </div>
                      
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="smsEnabled"
                          checked={settings.notifications.smsEnabled}
                          onCheckedChange={(checked) => updateSetting('notifications', 'smsEnabled', checked)}
                          disabled={!canWrite}
                        />
                        <Label htmlFor="smsEnabled">SMS Notifications</Label>
                      </div>
                      
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="pushEnabled"
                          checked={settings.notifications.pushEnabled}
                          onCheckedChange={(checked) => updateSetting('notifications', 'pushEnabled', checked)}
                          disabled={!canWrite}
                        />
                        <Label htmlFor="pushEnabled">Push Notifications</Label>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    <h4 className="font-medium">Notification Types</h4>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="emergencyNotifications"
                          checked={settings.notifications.emergencyNotifications}
                          onCheckedChange={(checked) => updateSetting('notifications', 'emergencyNotifications', checked)}
                          disabled={!canWrite}
                        />
                        <Label htmlFor="emergencyNotifications">Emergency Alerts</Label>
                      </div>
                      
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="parentNotifications"
                          checked={settings.notifications.parentNotifications}
                          onCheckedChange={(checked) => updateSetting('notifications', 'parentNotifications', checked)}
                          disabled={!canWrite}
                        />
                        <Label htmlFor="parentNotifications">Parent Updates</Label>
                      </div>
                      
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="driverNotifications"
                          checked={settings.notifications.driverNotifications}
                          onCheckedChange={(checked) => updateSetting('notifications', 'driverNotifications', checked)}
                          disabled={!canWrite}
                        />
                        <Label htmlFor="driverNotifications">Driver Alerts</Label>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="defaultNotificationTime">Default Notification Time</Label>
                  <Input
                    id="defaultNotificationTime"
                    type="time"
                    value={settings.notifications.defaultNotificationTime}
                    onChange={(e) => updateSetting('notifications', 'defaultNotificationTime', e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="security" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Security Settings
                </CardTitle>
                <CardDescription>
                  Configure authentication and security policies
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="sessionTimeout">Session Timeout (hours)</Label>
                    <Input
                      id="sessionTimeout"
                      type="number"
                      value={settings.security.sessionTimeout}
                      onChange={(e) => updateSetting('security', 'sessionTimeout', parseInt(e.target.value))}
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="passwordMinLength">Minimum Password Length</Label>
                    <Input
                      id="passwordMinLength"
                      type="number"
                      value={settings.security.passwordMinLength}
                      onChange={(e) => updateSetting('security', 'passwordMinLength', parseInt(e.target.value))}
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="maxLoginAttempts">Max Login Attempts</Label>
                    <Input
                      id="maxLoginAttempts"
                      type="number"
                      value={settings.security.maxLoginAttempts}
                      onChange={(e) => updateSetting('security', 'maxLoginAttempts', parseInt(e.target.value))}
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="lockoutDuration">Lockout Duration (minutes)</Label>
                    <Input
                      id="lockoutDuration"
                      type="number"
                      value={settings.security.lockoutDuration}
                      onChange={(e) => updateSetting('security', 'lockoutDuration', parseInt(e.target.value))}
                      disabled={!canWrite}
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="requireMFA"
                      checked={settings.security.requireMFA}
                      onCheckedChange={(checked) => updateSetting('security', 'requireMFA', checked)}
                      disabled={!canWrite}
                    />
                    <Label htmlFor="requireMFA">Require Multi-Factor Authentication</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="auditLogging"
                      checked={settings.security.auditLogging}
                      onCheckedChange={(checked) => updateSetting('security', 'auditLogging', checked)}
                      disabled={!canWrite}
                    />
                    <Label htmlFor="auditLogging">Enable Audit Logging</Label>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="appearance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-5 w-5" />
                  Appearance Settings
                </CardTitle>
                <CardDescription>
                  Customize the application's look and feel
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="defaultTheme">Default Theme</Label>
                    <Select 
                      value={settings.appearance.defaultTheme}
                      onValueChange={(value) => updateSetting('appearance', 'defaultTheme', value)}
                      disabled={!canWrite}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="light">Light</SelectItem>
                        <SelectItem value="dark">Dark</SelectItem>
                        <SelectItem value="system">System</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="primaryColor">Primary Color</Label>
                    <Input
                      id="primaryColor"
                      type="color"
                      value={settings.appearance.primaryColor}
                      onChange={(e) => updateSetting('appearance', 'primaryColor', e.target.value)}
                      disabled={!canWrite}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="logoUrl">Logo URL</Label>
                    <Input
                      id="logoUrl"
                      value={settings.appearance.logoUrl}
                      onChange={(e) => updateSetting('appearance', 'logoUrl', e.target.value)}
                      disabled={!canWrite}
                      placeholder="https://example.com/logo.png"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="faviconUrl">Favicon URL</Label>
                    <Input
                      id="faviconUrl"
                      value={settings.appearance.faviconUrl}
                      onChange={(e) => updateSetting('appearance', 'faviconUrl', e.target.value)}
                      disabled={!canWrite}
                      placeholder="https://example.com/favicon.ico"
                    />
                  </div>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Switch
                    id="allowDarkMode"
                    checked={settings.appearance.allowDarkMode}
                    onCheckedChange={(checked) => updateSetting('appearance', 'allowDarkMode', checked)}
                    disabled={!canWrite}
                  />
                  <Label htmlFor="allowDarkMode">Allow Dark Mode</Label>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="integration" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Integration Settings
                </CardTitle>
                <CardDescription>
                  Configure third-party service integrations
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="googleMapsApiKey">Google Maps API Key</Label>
                    <Input
                      id="googleMapsApiKey"
                      type="password"
                      value={settings.integration.googleMapsApiKey}
                      onChange={(e) => updateSetting('integration', 'googleMapsApiKey', e.target.value)}
                      disabled={!canWrite}
                      placeholder="Enter API key"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="twilioAccountSid">Twilio Account SID</Label>
                    <Input
                      id="twilioAccountSid"
                      type="password"
                      value={settings.integration.twilioAccountSid}
                      onChange={(e) => updateSetting('integration', 'twilioAccountSid', e.target.value)}
                      disabled={!canWrite}
                      placeholder="Enter Account SID"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="sendgridApiKey">SendGrid API Key</Label>
                    <Input
                      id="sendgridApiKey"
                      type="password"
                      value={settings.integration.sendgridApiKey}
                      onChange={(e) => updateSetting('integration', 'sendgridApiKey', e.target.value)}
                      disabled={!canWrite}
                      placeholder="Enter API key"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="firebaseProjectId">Firebase Project ID</Label>
                    <Input
                      id="firebaseProjectId"
                      value={settings.integration.firebaseProjectId}
                      onChange={(e) => updateSetting('integration', 'firebaseProjectId', e.target.value)}
                      disabled={!canWrite}
                      placeholder="Enter project ID"
                    />
                  </div>
                </div>

              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
  );
}
