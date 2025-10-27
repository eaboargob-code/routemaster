'use client';

import { useAppContext } from '@/components/AppProvider';
import { useCallback, useEffect, useState } from 'react';
import type { RealtimeSubscription } from '@/shared/realtime/RealtimeManager';

export function useAppFeatures() {
  const { 
    pwaManager, 
    realtimeManager, 
    isOnline, 
    isPWAInstallable, 
    isPWAInstalled,
    installPWA,
  } = useAppContext();

  const updatePWA = useCallback(async () => {
    if (pwaManager) {
      return await pwaManager.update();
    }
    throw new Error('PWA Manager not available');
  }, [pwaManager]);

  const checkForUpdates = useCallback(async () => {
    if (pwaManager) {
      return await pwaManager.checkForUpdates();
    }
    throw new Error('PWA Manager not available');
  }, [pwaManager]);

  // Realtime Features
  const subscribeToCollection = useCallback((
    collectionPath: string,
    callback: (data: any[]) => void,
    options?: any,
  ): RealtimeSubscription | null => {
    if (realtimeManager) {
      return realtimeManager.subscribeToCollection(collectionPath, callback, options);
    }
    return null;
  }, [realtimeManager]);

  const subscribeToDocument = useCallback((
    documentPath: string,
    callback: (data: any) => void,
    options?: any,
  ): RealtimeSubscription | null => {
    if (realtimeManager) {
      return realtimeManager.subscribeToDocument(documentPath, callback, options);
    }
    return null;
  }, [realtimeManager]);

  const addOptimisticUpdate = useCallback((
    id: string,
    operation: 'create' | 'update' | 'delete',
    data: any,
    rollbackData?: any,
  ) => {
    if (realtimeManager) {
      return realtimeManager.addOptimisticUpdate(id, operation, data, rollbackData);
    }
  }, [realtimeManager]);

  const removeOptimisticUpdate = useCallback((id: string) => {
    if (realtimeManager) {
      return realtimeManager.removeOptimisticUpdate(id);
    }
  }, [realtimeManager]);

  // Statistics
  const [stats, setStats] = useState({
    pwa: {
      isInstallable: isPWAInstallable,
      isInstalled: isPWAInstalled,
      isOnline,
    },
    realtime: {
      activeSubscriptions: 0,
      optimisticUpdates: 0,
      totalDataReceived: 0,
      averageLatency: 0,
    },
  });

  useEffect(() => {
    const updateStats = () => {
      const realtimeStats = realtimeManager?.getStats() || {
        activeSubscriptions: 0,
        optimisticUpdates: 0,
        totalDataReceived: 0,
        averageLatency: 0,
      };

      setStats({
        pwa: {
          isInstallable: isPWAInstallable,
          isInstalled: isPWAInstalled,
          isOnline,
        },
        realtime: realtimeStats,
      });
    };

    updateStats();
    const interval = setInterval(updateStats, 5000); // Update every 5 seconds

    return () => clearInterval(interval);
  }, [realtimeManager, isPWAInstallable, isPWAInstalled, isOnline]);

  return {
    // PWA Features
    pwa: {
      install: installPWA,
      update: updatePWA,
      checkForUpdates,
      isInstallable: isPWAInstallable,
      isInstalled: isPWAInstalled,
    },
    
    // Realtime Features
    realtime: {
      subscribeToCollection,
      subscribeToDocument,
      addOptimisticUpdate,
      removeOptimisticUpdate,
    },

    // General
    isOnline,
    stats,
    
    // Raw managers (for advanced usage)
    managers: {
      pwa: pwaManager,
      realtime: realtimeManager,
    },
  };
}
