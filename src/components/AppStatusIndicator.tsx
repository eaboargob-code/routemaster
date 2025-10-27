'use client';

import React from 'react';
import { useAppContext } from '@/components/AppProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Wifi, 
  WifiOff, 
  Download, 
  Smartphone,
  RefreshCw,
  Activity,
} from 'lucide-react';

export default function AppStatusIndicator() {
  const { 
    pwaManager, 
    realtimeManager, 
    isOnline, 
    isPWAInstallable, 
    isPWAInstalled,
    installPWA,
  } = useAppContext();

  const handleInstallPWA = async () => {
    await installPWA();
  };

  const handleUpdatePWA = async () => {
    if (pwaManager) {
      try {
        await pwaManager.update();
      } catch (error) {
        console.error('Failed to update PWA:', error);
      }
    }
  };

  const getRealtimeStats = () => {
    if (!realtimeManager) return null;
    
    const stats = realtimeManager.getStats();
    return {
      subscriptions: stats.activeSubscriptions,
      optimisticUpdates: stats.optimisticUpdates,
    };
  };

  const stats = getRealtimeStats();

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {/* Connection Status */}
      <Badge 
        variant={isOnline ? 'default' : 'destructive'}
        className="flex items-center gap-1"
      >
        {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
        {isOnline ? 'Online' : 'Offline'}
      </Badge>

      {/* PWA Status */}
      {isPWAInstalled && (
        <Badge variant="secondary" className="flex items-center gap-1">
          <Smartphone className="w-3 h-3" />
          PWA Installed
        </Badge>
      )}

      {/* Realtime Status */}
      {stats && stats.subscriptions > 0 && (
        <Badge variant="outline" className="flex items-center gap-1">
          <Activity className="w-3 h-3" />
          {stats.subscriptions} Active
        </Badge>
      )}

      {/* PWA Install Button */}
      {isPWAInstallable && !isPWAInstalled && (
        <Button
          size="sm"
          onClick={handleInstallPWA}
          className="flex items-center gap-1"
        >
          <Download className="w-3 h-3" />
          Install App
        </Button>
      )}

      {/* PWA Update Button */}
      {isPWAInstalled && (
        <Button
          size="sm"
          variant="outline"
          onClick={handleUpdatePWA}
          className="flex items-center gap-1"
        >
          <RefreshCw className="w-3 h-3" />
          Check Updates
        </Button>
      )}
    </div>
  );
}
