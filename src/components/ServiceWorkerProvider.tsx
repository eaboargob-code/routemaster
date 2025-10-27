'use client';

import { useEffect } from 'react';
import { registerServiceWorker, clearAllServiceWorkers } from '@/lib/serviceWorker';
import { getPWAManager } from '@/shared/pwa/PWAManager';

export function ServiceWorkerProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Clear any old service worker registrations and register the new one
    const initializeServiceWorker = async () => {
      try {
        console.log('[SW] Initializing service worker...');
        
        // Log environment information for debugging
        console.log('[SW] Environment info:', {
          userAgent: navigator.userAgent,
          isSecureContext: window.isSecureContext,
          isTopWindow: window === window.top,
          hasServiceWorker: 'serviceWorker' in navigator,
          documentState: document.readyState,
          visibilityState: document.visibilityState
        });
        
        // Add a small delay to ensure document is fully ready
        await new Promise(resolve => setTimeout(resolve, 100));
        
        await clearAllServiceWorkers();
        const registration = await registerServiceWorker();
        
        if (registration) {
          console.log('[SW] Service worker initialized successfully');
          
          // Initialize PWA Manager after service worker is ready
          try {
            console.log('[PWA] Initializing PWA Manager...');
            const pwaManager = getPWAManager();
            await pwaManager.initialize();
            console.log('[PWA] PWA Manager initialized successfully');
          } catch (error) {
            console.error('[PWA] Failed to initialize PWA Manager:', error);
          }
        } else {
          console.log('[SW] Service worker registration skipped (likely due to environment constraints)');
        }
      } catch (error) {
        console.error('[SW] Failed to initialize service worker:', error);
        // Don't throw the error to prevent app crashes
      }
    };
    
    initializeServiceWorker();
  }, []);

  return <>{children}</>;
}
