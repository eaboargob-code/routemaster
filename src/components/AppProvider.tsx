'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { getPWAManager } from '@/shared/pwa/PWAManager';
import { getRealtimeManager } from '@/shared/realtime/RealtimeManager';
import type { PWAManagerService } from '@/shared/pwa/PWAManager';
import type { RealtimeManagerService } from '@/shared/realtime/RealtimeManager';
import { useToast } from '@/hooks/use-toast';
import { AuthProvider } from '@/shared/contexts/AuthContext';

interface AppContextType {
  pwaManager: PWAManagerService | null;
  realtimeManager: RealtimeManagerService | null;
  isOnline: boolean;
  isPWAInstallable: boolean;
  isPWAInstalled: boolean;
  installPWA: () => Promise<void>;
}

const AppContext = createContext<AppContextType>({
  pwaManager: null,
  realtimeManager: null,
  isOnline: true,
  isPWAInstallable: false,
  isPWAInstalled: false,
  installPWA: async () => {},
});

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

// Backward compatibility alias
export const useApp = useAppContext;

interface AppProviderProps {
  children: React.ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const [pwaManager, setPwaManager] = useState<PWAManagerService | null>(null);
  const [realtimeManager, setRealtimeManager] = useState<RealtimeManagerService | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isPWAInstallable, setIsPWAInstallable] = useState(false);
  const [isPWAInstalled, setIsPWAInstalled] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    // Initialize managers
    const initializeManagers = async () => {
      try {
        // Initialize PWA Manager
        const pwa = getPWAManager();
        await pwa.initialize();
        setPwaManager(pwa);

        // Initialize Realtime Manager
        const realtime = getRealtimeManager();
        setRealtimeManager(realtime);

        // Set up PWA event listeners
        pwa.addEventListener('installable', () => {
          setIsPWAInstallable(true);
          toast({
            title: 'App Installation Available',
            description: 'You can install this app for a better experience.',
            duration: 5000,
          });
        });

        pwa.addEventListener('installed', () => {
          setIsPWAInstalled(true);
          toast({
            title: 'App Installed',
            description: 'The app has been successfully installed.',
          });
        });



        pwa.addEventListener('updateavailable', () => {
          toast({
            title: 'Update Available',
            description: 'A new version of the app is available.',
            action: (
              <button
                onClick={() => pwa.applyUpdate()}
                className="px-3 py-1 bg-primary text-primary-foreground rounded text-sm"
              >
                Update
              </button>
            ),
            duration: 10000,
          });
        });

        pwa.addEventListener('offline', () => {
          setIsOnline(false);
          toast({
            title: 'You are offline',
            description: 'Some features may be limited.',
            variant: 'destructive',
          });
        });

        pwa.addEventListener('online', () => {
          setIsOnline(true);
          toast({
            title: 'Back online',
            description: 'All features are now available.',
          });
        });

        // Check initial PWA status
        const pwaStatus = pwa.getStatus();
        setIsPWAInstallable(pwaStatus.isInstallable);
        setIsPWAInstalled(pwaStatus.isInstalled);
        setIsOnline(navigator.onLine);

      } catch (error) {
        console.error('Failed to initialize app managers:', error);
        toast({
          title: 'Initialization Error',
          description: 'Some app features may not work properly.',
          variant: 'destructive',
        });
      }
    };

    initializeManagers();

    // Set up online/offline listeners
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [toast]);

  const installPWA = async () => {
    if (pwaManager) {
      try {
        const result = await pwaManager.showInstallPrompt();
        if (result.success) {
          toast({
            title: 'PWA Installed',
            description: 'PWA installed successfully!',
          });
        } else {
          toast({
            title: 'Installation Failed',
            description: result.message,
            variant: 'destructive',
          });
        }
      } catch (error) {
        toast({
          title: 'Installation Failed',
          description: 'Failed to install PWA',
          variant: 'destructive',
        });
        console.error('PWA installation failed:', error);
      }
    }
  };

  const value: AppContextType = {
    pwaManager,
    realtimeManager,
    isOnline,
    isPWAInstallable,
    isPWAInstalled,
    installPWA,
  };

  return (
    <AuthProvider>
      <AppContext.Provider value={value}>
        {children}
      </AppContext.Provider>
    </AuthProvider>
  );
}
