"use client";

import { useEffect } from 'react';
import { registerServiceWorker, clearAllServiceWorkers } from '@/lib/serviceWorker';
import { getPWAManager } from '@/shared/pwa/PWAManager';

export function ServiceWorkerProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Clear any old service worker registrations and register the new one
    const initializeServiceWorker = async () => {
      console.log('[SW] Initializing service worker...');
      await clearAllServiceWorkers();
      await registerServiceWorker();
      
      // Initialize PWA Manager after service worker is ready
      try {
        console.log('[PWA] Initializing PWA Manager...');
        const pwaManager = getPWAManager();
        await pwaManager.initialize();
        console.log('[PWA] PWA Manager initialized successfully');
      } catch (error) {
        console.error('[PWA] Failed to initialize PWA Manager:', error);
      }
    };
    
    initializeServiceWorker().catch(console.error);
  }, []);

  return <>{children}</>;
}
