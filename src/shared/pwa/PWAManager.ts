// PWA Manager for RouteMASTER
import { useState, useEffect } from 'react';

export interface PWAInstallPrompt {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PWAUpdateInfo {
  available: boolean;
  waiting: ServiceWorker | null;
  installing: ServiceWorker | null;
}

export interface PWAStatus {
  isInstalled: boolean;
  isInstallable: boolean;
  isUpdateAvailable: boolean;
  isOnline: boolean;
  installPrompt: PWAInstallPrompt | null;
}

export type PWAEventType = 
  | 'installed'
  | 'installable'
  | 'updateavailable'
  | 'updated'
  | 'offline'
  | 'online'
  | 'error';

export interface PWAEventListener {
  (type: PWAEventType, data?: any): void;
}

class PWAManagerService {
  private registration: ServiceWorkerRegistration | null = null;
  private installPrompt: PWAInstallPrompt | null = null;
  private listeners: Map<PWAEventType, Set<PWAEventListener>> = new Map();
  private updateCheckInterval: number | null = null;
  private isInitialized = false;

  constructor() {
    this.initializeEventListeners();
  }

  /**
   * Initialize PWA manager
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Only register service worker when supported and in a valid context
      const canUseSW =
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        // Service workers require secure context, localhost is allowed
        ((window as any).isSecureContext || window.location.hostname === 'localhost');

      const isProd = process.env.NODE_ENV === 'production';

      if (canUseSW && isProd) {
        await this.registerServiceWorker();
      } else {
        console.info('[PWA] Skipping service worker registration:', {
          canUseSW,
          isProd,
          hostname: typeof window !== 'undefined' ? window.location.hostname : 'server',
        });
      }
      
      // Setup install prompt handling
      this.setupInstallPrompt();
      
      // Setup network status monitoring
      this.setupNetworkMonitoring();
      
      // Start periodic update checks
      this.startUpdateChecks();
      
      this.isInitialized = true;
      console.log('[PWA] Manager initialized successfully');
    } catch (error) {
      console.error('[PWA] Failed to initialize:', error);
      this.emit('error', error);
    }
  }

  /**
   * Register service worker
   */
  private async registerServiceWorker(): Promise<void> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      console.warn('[PWA] Service Worker not supported in this environment');
      return; // Gracefully skip instead of throwing
    }

    try {
      console.log('[PWA] Checking for existing service worker...');
      
      // Check if there's already a service worker registered
      this.registration = await navigator.serviceWorker.getRegistration();
      
      if (!this.registration) {
        console.log('[PWA] No existing service worker found, registering firebase-messaging-sw.js...');
        this.registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
      } else {
        console.log('[PWA] Using existing service worker registration:', this.registration);
      }

      console.log('[PWA] Service Worker registered:', this.registration.scope);

      // Handle service worker updates
      this.registration.addEventListener('updatefound', () => {
        const newWorker = this.registration!.installing;
        if (newWorker) {
          this.handleServiceWorkerUpdate(newWorker);
        }
      });

      // Check for existing waiting service worker
      if (this.registration.waiting) {
        this.emit('updateavailable', { waiting: this.registration.waiting });
      }

      // Listen for controller changes
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        console.log('[PWA] Controller changed - page will reload');
        window.location.reload();
      });

    } catch (error) {
      console.error('[PWA] Service Worker registration failed:', error);
      // Do not throw — keep app functional without SW
      return;
    }
  }

  /**
   * Handle service worker updates
   */
  private handleServiceWorkerUpdate(worker: ServiceWorker): void {
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        if (navigator.serviceWorker.controller) {
          // New update available
          console.log('[PWA] New update available');
          this.emit('updateavailable', { waiting: worker });
        } else {
          // First install
          console.log('[PWA] App installed successfully');
          this.emit('installed');
        }
      }
    });
  }

  /**
   * Setup install prompt handling
   */
  private setupInstallPrompt(): void {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.installPrompt = event as any;
      console.log('[PWA] Install prompt available');
      this.emit('installable');
    });

    window.addEventListener('appinstalled', () => {
      console.log('[PWA] App installed via prompt');
      this.installPrompt = null;
      this.emit('installed');
    });
  }

  /**
   * Setup network monitoring
   */
  private setupNetworkMonitoring(): void {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    
    const updateOnlineStatus = () => {
      if (navigator.onLine) {
        this.emit('online');
      } else {
        this.emit('offline');
      }
    };

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    
    // Initial status
    updateOnlineStatus();
  }

  /**
   * Start periodic update checks
   */
  private startUpdateChecks(): void {
    if (typeof window === 'undefined') return;
    
    // Check for updates every 30 minutes
    this.updateCheckInterval = window.setInterval(() => {
      this.checkForUpdates();
    }, 30 * 60 * 1000);
  }

  /**
   * Check for service worker updates
   */
  async checkForUpdates(): Promise<void> {
    if (!this.registration) return;

    try {
      await this.registration.update();
      console.log('[PWA] Update check completed');
    } catch (error) {
      console.error('[PWA] Update check failed:', error);
    }
  }

  /**
   * Apply pending update
   */
  async applyUpdate(): Promise<{ success: boolean; message: string }> {
    if (!this.registration?.waiting) {
      console.log('[PWA] No update available to apply');
      return { success: false, message: 'No update available' };
    }

    try {
      // Send message to waiting service worker to skip waiting
      this.registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      
      console.log('[PWA] Update applied - page will reload');
      return { success: true, message: 'Update applied successfully' };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[PWA] Failed to apply update:', errorMessage);
      return { success: false, message: `Failed to apply update: ${errorMessage}` };
    }
  }

  /**
   * Show install prompt
   */
  async showInstallPrompt(): Promise<{ success: boolean; result?: 'accepted' | 'dismissed'; message: string }> {
    if (!this.installPrompt) {
      console.log('[PWA] Install prompt not available');
      return { success: false, message: 'Install prompt not available' };
    }

    try {
      await this.installPrompt.prompt();
      const result = await this.installPrompt.userChoice;
      
      if (result.outcome === 'accepted') {
        console.log('[PWA] Install prompt accepted');
      } else {
        console.log('[PWA] Install prompt dismissed');
      }
      
      this.installPrompt = null;
      return { 
        success: true, 
        result: result.outcome, 
        message: `Install prompt ${result.outcome}`, 
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[PWA] Install prompt failed:', errorMessage);
      return { 
        success: false, 
        message: `Install prompt failed: ${errorMessage}`, 
      };
    }
  }

  /**
   * Get current PWA status
   */
  getStatus(): PWAStatus {
    return {
      isInstalled: this.isInstalled(),
      isInstallable: !!this.installPrompt,
      isUpdateAvailable: !!(this.registration?.waiting),
      isOnline: navigator.onLine,
      installPrompt: this.installPrompt,
    };
  }

  /**
   * Check if app is installed
   */
  private isInstalled(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    
    // Check if running in standalone mode
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }

    // Check if running as PWA on mobile
    if ((window.navigator as any).standalone === true) {
      return true;
    }

    // Check for TWA (Trusted Web Activity) on Android
    if (document.referrer.includes('android-app://')) {
      return true;
    }

    return false;
  }

  /**
   * Add event listener
   */
  addEventListener(type: PWAEventType, listener: PWAEventListener): void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(listener);
  }

  /**
   * Remove event listener
   */
  removeEventListener(type: PWAEventType, listener: PWAEventListener): void {
    const listeners = this.listeners.get(type);
    if (listeners) {
      listeners.delete(listener);
    }
  }

  /**
   * Emit event to listeners
   */
  private emit(type: PWAEventType, data?: any): void {
    const listeners = this.listeners.get(type);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(type, data);
        } catch (error) {
          console.error(`[PWA] Event listener error for ${type}:`, error);
        }
      });
    }
  }

  /**
   * Initialize event listeners
   */
  private initializeEventListeners(): void {
    // Initialize listener maps
    const eventTypes: PWAEventType[] = [
      'installed', 'installable', 'updateavailable', 
      'updated', 'offline', 'online', 'error',
    ];
    
    eventTypes.forEach(type => {
      this.listeners.set(type, new Set());
    });
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.updateCheckInterval) {
      clearInterval(this.updateCheckInterval);
      this.updateCheckInterval = null;
    }
    
    this.listeners.clear();
    this.isInitialized = false;
    console.log('[PWA] Manager destroyed');
  }

  /**
   * Send message to service worker
   */
  async sendMessage(message: any): Promise<any> {
    if (typeof window === 'undefined') {
      throw new Error('Service worker not available in server environment');
    }
    
    if (!this.registration?.active) {
      throw new Error('No active service worker');
    }

    return new Promise((resolve, reject) => {
      const messageChannel = new MessageChannel();
      
      messageChannel.port1.onmessage = (event) => {
        if (event.data.error) {
          reject(new Error(event.data.error));
        } else {
          resolve(event.data);
        }
      };

      this.registration!.active!.postMessage(message, [messageChannel.port2]);
    });
  }

  /**
   * Get service worker version
   */
  async getVersion(): Promise<string> {
    try {
      const response = await this.sendMessage({ type: 'GET_VERSION' });
      return response.version || 'unknown';
    } catch (error) {
      console.error('[PWA] Failed to get version:', error);
      return 'unknown';
    }
  }
}

// Global PWA manager instance
let pwaManager: PWAManagerService | null = null;

/**
 * Get global PWA manager instance
 */
export function getPWAManager(): PWAManagerService {
  if (!pwaManager) {
    pwaManager = new PWAManagerService();
  }
  return pwaManager;
}

/**
 * React hook for PWA functionality
 */

export function usePWA() {
  const [status, setStatus] = useState<PWAStatus>(() => 
    getPWAManager().getStatus(),
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const manager = getPWAManager();
    
    // Initialize PWA manager
    manager.initialize().finally(() => {
      setIsLoading(false);
      setStatus(manager.getStatus());
    });

    // Listen for PWA events
    const updateStatus = () => setStatus(manager.getStatus());
    
    manager.addEventListener('installed', updateStatus);
    manager.addEventListener('installable', updateStatus);
    manager.addEventListener('updateavailable', updateStatus);
    manager.addEventListener('online', updateStatus);
    manager.addEventListener('offline', updateStatus);

    return () => {
      manager.removeEventListener('installed', updateStatus);
      manager.removeEventListener('installable', updateStatus);
      manager.removeEventListener('updateavailable', updateStatus);
      manager.removeEventListener('online', updateStatus);
      manager.removeEventListener('offline', updateStatus);
    };
  }, []);

  const install = async () => {
    const result = await getPWAManager().showInstallPrompt();
    setStatus(getPWAManager().getStatus());
    
    if (!result.success) {
      throw new Error(result.message);
    }
    
    return result.result;
  };

  const update = async () => {
    const result = await getPWAManager().applyUpdate();
    
    if (!result.success) {
      throw new Error(result.message);
    }
    
    return result.message;
  };

  const checkForUpdates = async () => {
    try {
      await getPWAManager().checkForUpdates();
      setStatus(getPWAManager().getStatus());
    } catch (error) {
      console.error('Update check failed:', error);
      throw error;
    }
  };

  return {
    ...status,
    isLoading,
    install,
    update,
    checkForUpdates,
  };
}
