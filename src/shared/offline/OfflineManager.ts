/**
 * Offline Manager and PWA Support
 * Provides offline capabilities, data synchronization, and PWA features
 */

import React from 'react';
import { trackOperation } from '../monitoring/PerformanceMonitor';
import { errorHandler } from '../error/ErrorHandler';
import { featureFlags } from '@/config/featureFlags';

export interface OfflineData {
  id: string;
  type: 'create' | 'update' | 'delete';
  collection: string;
  documentId: string;
  data: any;
  timestamp: number;
  synced: boolean;
  retryCount: number;
}

export interface NetworkStatus {
  online: boolean;
  connectionType?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
}

export interface OfflineConfig {
  maxOfflineActions: number;
  syncInterval: number;
  retryAttempts: number;
  enableBackgroundSync: boolean;
}

/**
 * Network Status Monitor
 */
export class NetworkMonitor {
  private listeners: Array<(status: NetworkStatus) => void> = [];
  // Start with offline state to prevent hydration mismatch
  private currentStatus: NetworkStatus = { online: false };
  private isInitialized = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupEventListeners();
      this.updateNetworkInfo();
      // Delay the actual online status update to prevent hydration mismatch
      setTimeout(() => {
        this.currentStatus.online = navigator.onLine;
        this.isInitialized = true;
        this.notifyListeners();
      }, 0);
    }
  }

  private setupEventListeners(): void {
    if (typeof window === 'undefined') return;
    
    window.addEventListener('online', this.handleOnline.bind(this));
    window.addEventListener('offline', this.handleOffline.bind(this));

    // Monitor connection changes
    if (typeof navigator !== 'undefined' && 'connection' in navigator) {
      const connection = (navigator as any).connection;
      connection.addEventListener('change', this.handleConnectionChange.bind(this));
    }
  }

  private handleOnline(): void {
    this.currentStatus.online = true;
    this.updateNetworkInfo();
    this.notifyListeners();
  }

  private handleOffline(): void {
    this.currentStatus.online = false;
    this.notifyListeners();
  }

  private handleConnectionChange(): void {
    this.updateNetworkInfo();
    this.notifyListeners();
  }

  private updateNetworkInfo(): void {
    if (typeof navigator !== 'undefined' && 'connection' in navigator) {
      const connection = (navigator as any).connection;
      this.currentStatus = {
        ...this.currentStatus,
        connectionType: connection.type,
        effectiveType: connection.effectiveType,
        downlink: connection.downlink,
        rtt: connection.rtt,
      };
    }
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener(this.currentStatus);
      } catch (error) {
        console.error('Network status listener error:', error);
      }
    });
  }

  getStatus(): NetworkStatus {
    return { ...this.currentStatus };
  }

  addListener(listener: (status: NetworkStatus) => void): void {
    this.listeners.push(listener);
  }

  removeListener(listener: (status: NetworkStatus) => void): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  isOnline(): boolean {
    return this.currentStatus.online;
  }

  isSlowConnection(): boolean {
    return this.currentStatus.effectiveType === '2g' || 
           this.currentStatus.effectiveType === 'slow-2g';
  }
}

/**
 * Offline Storage Manager
 */
export class OfflineStorage {
  private readonly STORAGE_KEY = 'routemaster_offline_data';
  private readonly MAX_STORAGE_SIZE = 50 * 1024 * 1024; // 50MB

  async saveOfflineAction(action: Omit<OfflineData, 'id' | 'timestamp' | 'synced' | 'retryCount'>): Promise<void> {
    return trackOperation('offlineStorage:save', 'storage', async () => {
      const offlineData: OfflineData = {
        ...action,
        id: this.generateId(),
        timestamp: Date.now(),
        synced: false,
        retryCount: 0,
      };

      const existingData = await this.getOfflineActions();
      existingData.push(offlineData);

      // Check storage size and clean if necessary
      await this.cleanupIfNeeded(existingData);

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(existingData));
    });
  }

  async getOfflineActions(): Promise<OfflineData[]> {
    return trackOperation('offlineStorage:get', 'storage', async () => {
      try {
        const data = localStorage.getItem(this.STORAGE_KEY);
        return data ? JSON.parse(data) : [];
      } catch (error) {
        console.error('Failed to parse offline data:', error);
        return [];
      }
    });
  }

  async markActionSynced(actionId: string): Promise<void> {
    const actions = await this.getOfflineActions();
    const actionIndex = actions.findIndex(action => action.id === actionId);
    
    if (actionIndex > -1) {
      actions[actionIndex].synced = true;
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(actions));
    }
  }

  async removeAction(actionId: string): Promise<void> {
    const actions = await this.getOfflineActions();
    const filteredActions = actions.filter(action => action.id !== actionId);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filteredActions));
  }

  async incrementRetryCount(actionId: string): Promise<void> {
    const actions = await this.getOfflineActions();
    const actionIndex = actions.findIndex(action => action.id === actionId);
    
    if (actionIndex > -1) {
      actions[actionIndex].retryCount++;
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(actions));
    }
  }

  async clearSyncedActions(): Promise<void> {
    const actions = await this.getOfflineActions();
    const unsyncedActions = actions.filter(action => !action.synced);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(unsyncedActions));
  }

  private async cleanupIfNeeded(data: OfflineData[]): Promise<void> {
    const dataSize = JSON.stringify(data).length;
    
    if (dataSize > this.MAX_STORAGE_SIZE) {
      // Remove oldest synced actions first
      const sortedData = data.sort((a, b) => {
        if (a.synced && !b.synced) return -1;
        if (!a.synced && b.synced) return 1;
        return a.timestamp - b.timestamp;
      });

      // Keep only the most recent actions
      const keepCount = Math.floor(data.length * 0.8);
      data.splice(0, data.length - keepCount);
    }
  }

  private generateId(): string {
    return `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  async getStorageInfo(): Promise<{ size: number; count: number; syncedCount: number }> {
    const actions = await this.getOfflineActions();
    const size = JSON.stringify(actions).length;
    const syncedCount = actions.filter(action => action.synced).length;
    
    return {
      size,
      count: actions.length,
      syncedCount,
    };
  }
}

/**
 * Data Synchronization Manager
 */
export class SyncManager {
  private storage: OfflineStorage;
  private syncInProgress = false;
  private syncListeners: Array<(status: 'started' | 'completed' | 'failed') => void> = [];

  constructor(storage: OfflineStorage) {
    this.storage = storage;
  }

  async syncOfflineData(): Promise<void> {
    if (this.syncInProgress) {
      console.log('Sync already in progress');
      return;
    }

    this.syncInProgress = true;
    this.notifyListeners('started');

    try {
      await trackOperation('syncManager:sync', 'network', async () => {
        const offlineActions = await this.storage.getOfflineActions();
        const unsyncedActions = offlineActions.filter(action => !action.synced);

        console.log(`Syncing ${unsyncedActions.length} offline actions`);

        for (const action of unsyncedActions) {
          try {
            await this.syncSingleAction(action);
            await this.storage.markActionSynced(action.id);
          } catch (error) {
            console.error(`Failed to sync action ${action.id}:`, error);
            await this.storage.incrementRetryCount(action.id);
            
            // Remove action if it has exceeded retry limit
            if (action.retryCount >= 5) {
              await this.storage.removeAction(action.id);
              console.warn(`Removed action ${action.id} after max retries`);
            }
          }
        }

        // Clean up synced actions
        await this.storage.clearSyncedActions();
      });

      this.notifyListeners('completed');
    } catch (error) {
      console.error('Sync failed:', error);
      this.notifyListeners('failed');
    } finally {
      this.syncInProgress = false;
    }
  }

  private async syncSingleAction(action: OfflineData): Promise<void> {
    // This is a placeholder for actual Firestore sync logic
    // You would implement the actual database operations here
    console.log(`Syncing action: ${action.type} on ${action.collection}/${action.documentId}`);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // In a real implementation, you would:
    // 1. Apply the action to Firestore
    // 2. Handle conflicts if the document was modified online
    // 3. Update local cache with the result
  }

  addSyncListener(listener: (status: 'started' | 'completed' | 'failed') => void): void {
    this.syncListeners.push(listener);
  }

  removeSyncListener(listener: (status: 'started' | 'completed' | 'failed') => void): void {
    const index = this.syncListeners.indexOf(listener);
    if (index > -1) {
      this.syncListeners.splice(index, 1);
    }
  }

  private notifyListeners(status: 'started' | 'completed' | 'failed'): void {
    this.syncListeners.forEach(listener => {
      try {
        listener(status);
      } catch (error) {
        console.error('Sync listener error:', error);
      }
    });
  }

  isSyncing(): boolean {
    return this.syncInProgress;
  }
}

/**
 * Main Offline Manager
 */
export class OfflineManager {
  private static instance: OfflineManager;
  private networkMonitor: NetworkMonitor;
  private storage: OfflineStorage;
  private syncManager: SyncManager;
  private config: OfflineConfig;
  private syncInterval?: NodeJS.Timeout;

  constructor(config: Partial<OfflineConfig> = {}) {
    this.config = {
      maxOfflineActions: 1000,
      syncInterval: 30000, // 30 seconds
      retryAttempts: 3,
      enableBackgroundSync: true,
      ...config,
    };

    this.networkMonitor = new NetworkMonitor();
    this.storage = new OfflineStorage();
    this.syncManager = new SyncManager(this.storage);

    if (typeof window !== 'undefined') {
      this.setupEventListeners();
      this.startPeriodicSync();
    }
  }

  static getInstance(config?: Partial<OfflineConfig>): OfflineManager {
    if (!OfflineManager.instance) {
      OfflineManager.instance = new OfflineManager(config);
    }
    return OfflineManager.instance;
  }

  private setupEventListeners(): void {
    this.networkMonitor.addListener((status) => {
      if (status.online && featureFlags.offlineMode) {
        // Trigger sync when coming back online
        setTimeout(() => this.syncManager.syncOfflineData(), 1000);
      }
    });

    // Handle page visibility changes for background sync
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.networkMonitor.isOnline()) {
        this.syncManager.syncOfflineData();
      }
    });
  }

  private startPeriodicSync(): void {
    if (typeof window === 'undefined') return;
    
    if (featureFlags.offlineMode && this.config.syncInterval > 0) {
      this.syncInterval = setInterval(() => {
        if (this.networkMonitor.isOnline() && !this.syncManager.isSyncing()) {
          this.syncManager.syncOfflineData();
        }
      }, this.config.syncInterval);
    }
  }

  async executeOfflineCapable<T>(
    operation: () => Promise<T>,
    offlineAction?: Omit<OfflineData, 'id' | 'timestamp' | 'synced' | 'retryCount'>,
  ): Promise<T> {
    if (this.networkMonitor.isOnline()) {
      try {
        return await operation();
      } catch (error) {
        // If online operation fails and we have offline action, store it
        if (offlineAction && featureFlags.offlineMode) {
          await this.storage.saveOfflineAction(offlineAction);
          throw new Error('Operation failed but saved for offline sync');
        }
        throw error;
      }
    } else {
      // We're offline
      if (offlineAction && featureFlags.offlineMode) {
        await this.storage.saveOfflineAction(offlineAction);
        return Promise.resolve(null as T); // Return optimistic result
      } else {
        throw new Error('Operation not available offline');
      }
    }
  }

  async forceSync(): Promise<void> {
    return this.syncManager.syncOfflineData();
  }

  getNetworkStatus(): NetworkStatus {
    return this.networkMonitor.getStatus();
  }

  isOnline(): boolean {
    return this.networkMonitor.isOnline();
  }

  isOfflineModeEnabled(): boolean {
    return featureFlags.offlineMode;
  }

  async getOfflineStats(): Promise<{
    actionsCount: number;
    syncedCount: number;
    storageSize: number;
    isSyncing: boolean;
  }> {
    const storageInfo = await this.storage.getStorageInfo();
    return {
      actionsCount: storageInfo.count,
      syncedCount: storageInfo.syncedCount,
      storageSize: storageInfo.size,
      isSyncing: this.syncManager.isSyncing(),
    };
  }

  addNetworkListener(listener: (status: NetworkStatus) => void): void {
    this.networkMonitor.addListener(listener);
  }

  removeNetworkListener(listener: (status: NetworkStatus) => void): void {
    this.networkMonitor.removeListener(listener);
  }

  addSyncListener(listener: (status: 'started' | 'completed' | 'failed') => void): void {
    this.syncManager.addSyncListener(listener);
  }

  removeSyncListener(listener: (status: 'started' | 'completed' | 'failed') => void): void {
    this.syncManager.removeSyncListener(listener);
  }

  destroy(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
  }
}

// Global instance
export const offlineManager = OfflineManager.getInstance();

/**
 * React hook for offline capabilities
 */
export function useOffline() {
  // Start with consistent offline state to prevent hydration mismatch
  const [networkStatus, setNetworkStatus] = React.useState<NetworkStatus>({ online: false });
  const [offlineStats, setOfflineStats] = React.useState<any>(null);
  const [isMounted, setIsMounted] = React.useState(false);

  React.useEffect(() => {
    setIsMounted(true);
    
    const handleNetworkChange = (status: NetworkStatus) => {
      setNetworkStatus(status);
    };

    const updateStats = async () => {
      const stats = await offlineManager.getOfflineStats();
      setOfflineStats(stats);
    };

    // Add listener first
    offlineManager.addNetworkListener(handleNetworkChange);
    
    // Then get initial status after a brief delay to ensure hydration is complete
    setTimeout(() => {
      setNetworkStatus(offlineManager.getNetworkStatus());
    }, 100);
    
    updateStats();

    const statsInterval = setInterval(updateStats, 5000);

    return () => {
      offlineManager.removeNetworkListener(handleNetworkChange);
      clearInterval(statsInterval);
    };
  }, []);

  return {
    isOnline: networkStatus.online,
    networkStatus,
    offlineStats,
    executeOfflineCapable: offlineManager.executeOfflineCapable.bind(offlineManager),
    forceSync: offlineManager.forceSync.bind(offlineManager),
    isOfflineModeEnabled: offlineManager.isOfflineModeEnabled(),
  };
}
