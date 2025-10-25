// Real-time Updates Manager with Optimistic UI
import { useState, useEffect, useCallback } from 'react';
import { 
  collection, 
  doc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  limit,
  DocumentSnapshot,
  QuerySnapshot,
  FirestoreError,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth, hasFirebaseConfig } from '@/lib/firebase';
import { getPerformanceMonitor } from '../monitoring/PerformanceMonitor';
import { getQueryCache, cacheGetData } from '../cache/QueryCache';

export interface OptimisticUpdate<T = any> {
  id: string;
  type: 'create' | 'update' | 'delete';
  data: T;
  timestamp: number;
  collection: string;
  documentId?: string;
  rollback?: () => void;
}

export interface RealtimeSubscription {
  id: string;
  collection: string;
  query?: any;
  callback: (data: any[], error?: FirestoreError) => void;
  unsubscribe: Unsubscribe;
  isActive: boolean;
}

export interface OptimisticState<T = any> {
  data: T[];
  optimisticUpdates: Map<string, OptimisticUpdate<T>>;
  lastSync: number;
  isLoading: boolean;
  error: FirestoreError | null;
}

export interface RealtimeConfig {
  enableOptimisticUI: boolean;
  maxOptimisticUpdates: number;
  optimisticTimeout: number;
  retryAttempts: number;
  retryDelay: number;
  batchUpdates: boolean;
  batchDelay: number;
}

class RealtimeManagerService {
  private subscriptions: Map<string, RealtimeSubscription> = new Map();
  private optimisticUpdates: Map<string, OptimisticUpdate> = new Map();
  private stateListeners: Map<string, Set<(state: OptimisticState) => void>> = new Map();
  private batchTimeouts: Map<string, number> = new Map();
  private config: RealtimeConfig;

  constructor(config: Partial<RealtimeConfig> = {}) {
    this.config = {
      enableOptimisticUI: true,
      maxOptimisticUpdates: 100,
      optimisticTimeout: 30000, // 30 seconds
      retryAttempts: 3,
      retryDelay: 1000,
      batchUpdates: true,
      batchDelay: 100,
      ...config
    };

    this.startOptimisticCleanup();
  }

  /**
   * Subscribe to real-time updates for a collection
   */
  subscribeToCollection<T>(
    collectionName: string,
    options: {
      filters?: Array<{ field: string; operator: any; value: any }>;
      orderBy?: { field: string; direction: 'asc' | 'desc' };
      limit?: number;
      callback: (data: T[], error?: FirestoreError) => void;
    }
  ): string {
    const subscriptionId = `${collectionName}_${Date.now()}_${Math.random()}`;
    
    // Check if Firebase is properly configured
    if (!hasFirebaseConfig) {
      console.warn('[Realtime] Firebase not configured - using mock data');
      // Return empty data for development
      setTimeout(() => options.callback([]), 100);
      return subscriptionId;
    }
    
    // Check if user is authenticated
    if (!auth.currentUser) {
      console.warn('[Realtime] Cannot subscribe - user not authenticated');
      const authError = new Error('User not authenticated') as FirestoreError;
      authError.code = 'permission-denied';
      options.callback([], authError);
      return subscriptionId;
    }
    
    try {
      // Build Firestore query
      let firestoreQuery: any = collection(db, collectionName);
      
      if (options.filters) {
        options.filters.forEach(filter => {
          firestoreQuery = query(firestoreQuery, where(filter.field, filter.operator, filter.value));
        });
      }
      
      if (options.orderBy) {
        firestoreQuery = query(firestoreQuery, orderBy(options.orderBy.field, options.orderBy.direction));
      }
      
      if (options.limit) {
        firestoreQuery = query(firestoreQuery, limit(options.limit));
      }

      // Create subscription
      const unsubscribe = onSnapshot(
        firestoreQuery,
        (snapshot: QuerySnapshot) => {
          const perfId = getPerformanceMonitor().startMetric('realtime_update', 'network', {
            collection: collectionName,
            docCount: snapshot.docs.length
          });

          try {
            const data = snapshot.docs.map(doc => ({
              id: doc.id,
              ...doc.data()
            })) as T[];

            // Apply optimistic updates
            const optimisticData = this.applyOptimisticUpdates(collectionName, data);
            
            // Update cache
            const cacheKey = `realtime_${collectionName}`;
            getQueryCache().set(cacheKey, optimisticData, ['realtime', collectionName]);

            // Notify listeners
            this.notifyStateListeners(collectionName, {
              data: optimisticData,
              optimisticUpdates: this.getOptimisticUpdatesForCollection(collectionName),
              lastSync: Date.now(),
              isLoading: false,
              error: null
            });

            if (this.config.batchUpdates) {
              this.batchCallback(subscriptionId, () => options.callback(optimisticData));
            } else {
              options.callback(optimisticData);
            }

            getPerformanceMonitor().endOperation(perfId);
          } catch (error) {
            console.error('[Realtime] Snapshot processing error:', error);
            getPerformanceMonitor().endOperation(perfId, { error: true });
          }
        },
        (error: FirestoreError) => {
          // Provide user-friendly error messages based on error type
          let userMessage = 'Connection error occurred';
          
          switch (error.code) {
            case 'permission-denied':
              userMessage = 'Access denied - please check your permissions';
              console.warn('[Realtime] Permission denied for collection:', collectionName);
              break;
            case 'unavailable':
              userMessage = 'Service temporarily unavailable - will retry automatically';
              console.warn('[Realtime] Service unavailable for collection:', collectionName);
              break;
            case 'unauthenticated':
              userMessage = 'Authentication required - please sign in';
              console.warn('[Realtime] User not authenticated for collection:', collectionName);
              break;
            case 'failed-precondition':
              userMessage = 'Database configuration issue - please contact support';
              console.error('[Realtime] Failed precondition for collection:', collectionName, error);
              break;
            default:
              console.error('[Realtime] Subscription error for collection:', collectionName, error);
              break;
          }
          
          // Create user-friendly error object
          const userError = {
            ...error,
            message: userMessage,
            originalMessage: error.message
          };
          
          this.notifyStateListeners(collectionName, {
            data: [],
            optimisticUpdates: this.getOptimisticUpdatesForCollection(collectionName),
            lastSync: Date.now(),
            isLoading: false,
            error: userError
          });

          options.callback([], userError);
        }
      );

      // Store subscription
      const subscription: RealtimeSubscription = {
        id: subscriptionId,
        collection: collectionName,
        query: options,
        callback: options.callback,
        unsubscribe,
        isActive: true
      };

      this.subscriptions.set(subscriptionId, subscription);
      
      console.log(`[Realtime] Subscribed to ${collectionName} with ID: ${subscriptionId}`);
      return subscriptionId;

    } catch (error) {
      console.error('[Realtime] Subscription failed:', error);
      throw error;
    }
  }

  /**
   * Subscribe to a specific document
   */
  subscribeToDocument<T>(
    collectionName: string,
    documentId: string,
    callback: (data: T | null, error?: FirestoreError) => void
  ): string {
    const subscriptionId = `${collectionName}_${documentId}_${Date.now()}`;
    
    // Check if Firebase is properly configured
    if (!hasFirebaseConfig) {
      console.warn('[Realtime] Firebase not configured - using mock data');
      // Return null data for development
      setTimeout(() => callback(null), 100);
      return subscriptionId;
    }
    
    // Check if user is authenticated
    if (!auth.currentUser) {
      console.warn('[Realtime] Cannot subscribe to document - user not authenticated');
      const authError = new Error('User not authenticated') as FirestoreError;
      authError.code = 'permission-denied';
      callback(null, authError);
      return subscriptionId;
    }
    
    try {
      const docRef = doc(db, collectionName, documentId);
      
      const unsubscribe = onSnapshot(
        docRef,
        (snapshot: DocumentSnapshot) => {
          const perfId = getPerformanceMonitor().startMetric('realtime_doc_update', 'network', {
            collection: collectionName,
            documentId
          });

          try {
            const data = snapshot.exists() ? {
              id: snapshot.id,
              ...snapshot.data()
            } as T : null;

            // Apply optimistic updates for this specific document
            const optimisticData = this.applyOptimisticUpdateToDocument(collectionName, documentId, data);
            
            callback(optimisticData);
            getPerformanceMonitor().endOperation(perfId);
          } catch (error) {
            console.error('[Realtime] Document snapshot processing error:', error);
            getPerformanceMonitor().endOperation(perfId, { error: true });
          }
        },
        (error: FirestoreError) => {
          // Provide user-friendly error messages based on error type
          let userMessage = 'Connection error occurred';
          
          switch (error.code) {
            case 'permission-denied':
              userMessage = 'Access denied - please check your permissions';
              console.warn('[Realtime] Permission denied for document:', `${collectionName}/${documentId}`);
              break;
            case 'unavailable':
              userMessage = 'Service temporarily unavailable - will retry automatically';
              console.warn('[Realtime] Service unavailable for document:', `${collectionName}/${documentId}`);
              break;
            case 'unauthenticated':
              userMessage = 'Authentication required - please sign in';
              console.warn('[Realtime] User not authenticated for document:', `${collectionName}/${documentId}`);
              break;
            case 'not-found':
              userMessage = 'Document not found or has been deleted';
              console.warn('[Realtime] Document not found:', `${collectionName}/${documentId}`);
              break;
            case 'failed-precondition':
              userMessage = 'Database configuration issue - please contact support';
              console.error('[Realtime] Failed precondition for document:', `${collectionName}/${documentId}`, error);
              break;
            default:
              console.error('[Realtime] Document subscription error:', `${collectionName}/${documentId}`, error);
              break;
          }
          
          // Create user-friendly error object
          const userError = {
            ...error,
            message: userMessage,
            originalMessage: error.message
          };
          
          callback(null, userError);
        }
      );

      // Store subscription
      const subscription: RealtimeSubscription = {
        id: subscriptionId,
        collection: collectionName,
        query: { documentId },
        callback: (data) => callback(data[0] || null),
        unsubscribe,
        isActive: true
      };

      this.subscriptions.set(subscriptionId, subscription);
      
      console.log(`[Realtime] Subscribed to document ${collectionName}/${documentId}`);
      return subscriptionId;

    } catch (error) {
      console.error('[Realtime] Document subscription failed:', error);
      throw error;
    }
  }

  /**
   * Add optimistic update
   */
  addOptimisticUpdate<T>(update: Omit<OptimisticUpdate<T>, 'timestamp'>): string {
    if (!this.config.enableOptimisticUI) {
      throw new Error('Optimistic UI is disabled');
    }

    const optimisticUpdate: OptimisticUpdate<T> = {
      ...update,
      timestamp: Date.now()
    };

    this.optimisticUpdates.set(update.id, optimisticUpdate);
    
    // Cleanup old updates if we exceed the limit
    if (this.optimisticUpdates.size > this.config.maxOptimisticUpdates) {
      this.cleanupOldOptimisticUpdates();
    }

    // Invalidate cache for the collection
    getQueryCache().invalidateByTags([update.collection]);

    // Notify state listeners
    this.notifyStateListeners(update.collection, this.getStateForCollection(update.collection));

    console.log(`[Realtime] Added optimistic update: ${update.id}`);
    return update.id;
  }

  /**
   * Remove optimistic update (when confirmed by server)
   */
  removeOptimisticUpdate(updateId: string): void {
    const update = this.optimisticUpdates.get(updateId);
    if (update) {
      this.optimisticUpdates.delete(updateId);
      
      // Notify state listeners
      this.notifyStateListeners(update.collection, this.getStateForCollection(update.collection));
      
      console.log(`[Realtime] Removed optimistic update: ${updateId}`);
    }
  }

  /**
   * Rollback optimistic update
   */
  rollbackOptimisticUpdate(updateId: string): void {
    const update = this.optimisticUpdates.get(updateId);
    if (update && update.rollback) {
      update.rollback();
      this.removeOptimisticUpdate(updateId);
      console.log(`[Realtime] Rolled back optimistic update: ${updateId}`);
    }
  }

  /**
   * Apply optimistic updates to data
   */
  private applyOptimisticUpdates<T>(collectionName: string, data: T[]): T[] {
    if (!this.config.enableOptimisticUI) {
      return data;
    }

    const updates = Array.from(this.optimisticUpdates.values())
      .filter(update => update.collection === collectionName)
      .sort((a, b) => a.timestamp - b.timestamp);

    let result = [...data];

    updates.forEach(update => {
      switch (update.type) {
        case 'create':
          // Add optimistic item if not already in data
          if (!result.find((item: any) => item.id === update.data.id)) {
            result.push(update.data);
          }
          break;
          
        case 'update':
          // Update existing item
          const updateIndex = result.findIndex((item: any) => item.id === update.documentId);
          if (updateIndex !== -1) {
            result[updateIndex] = { ...result[updateIndex], ...update.data };
          }
          break;
          
        case 'delete':
          // Remove item
          result = result.filter((item: any) => item.id !== update.documentId);
          break;
      }
    });

    return result;
  }

  /**
   * Apply optimistic updates to a single document
   */
  private applyOptimisticUpdateToDocument<T>(
    collectionName: string, 
    documentId: string, 
    data: T | null
  ): T | null {
    if (!this.config.enableOptimisticUI) {
      return data;
    }

    const updates = Array.from(this.optimisticUpdates.values())
      .filter(update => 
        update.collection === collectionName && 
        update.documentId === documentId
      )
      .sort((a, b) => a.timestamp - b.timestamp);

    let result = data;

    updates.forEach(update => {
      switch (update.type) {
        case 'create':
          if (!result) {
            result = update.data;
          }
          break;
          
        case 'update':
          if (result) {
            result = { ...result, ...update.data };
          }
          break;
          
        case 'delete':
          result = null;
          break;
      }
    });

    return result;
  }

  /**
   * Get optimistic updates for a collection
   */
  private getOptimisticUpdatesForCollection(collectionName: string): Map<string, OptimisticUpdate> {
    const updates = new Map<string, OptimisticUpdate>();
    
    this.optimisticUpdates.forEach((update, id) => {
      if (update.collection === collectionName) {
        updates.set(id, update);
      }
    });

    return updates;
  }

  /**
   * Get current state for a collection
   */
  private getStateForCollection(collectionName: string): OptimisticState {
    const cacheKey = `realtime_${collectionName}`;
    const cachedData = cacheGetData(cacheKey);
    
    return {
      data: cachedData || [],
      optimisticUpdates: this.getOptimisticUpdatesForCollection(collectionName),
      lastSync: Date.now(),
      isLoading: false,
      error: null
    };
  }

  /**
   * Batch callback execution
   */
  private batchCallback(subscriptionId: string, callback: () => void): void {
    // Clear existing timeout
    const existingTimeout = this.batchTimeouts.get(subscriptionId);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }

    // Set new timeout
    const timeout = window.setTimeout(() => {
      callback();
      this.batchTimeouts.delete(subscriptionId);
    }, this.config.batchDelay);

    this.batchTimeouts.set(subscriptionId, timeout);
  }

  /**
   * Add state listener
   */
  addStateListener(collectionName: string, listener: (state: OptimisticState) => void): void {
    if (!this.stateListeners.has(collectionName)) {
      this.stateListeners.set(collectionName, new Set());
    }
    this.stateListeners.get(collectionName)!.add(listener);
  }

  /**
   * Remove state listener
   */
  removeStateListener(collectionName: string, listener: (state: OptimisticState) => void): void {
    const listeners = this.stateListeners.get(collectionName);
    if (listeners) {
      listeners.delete(listener);
    }
  }

  /**
   * Notify state listeners
   */
  private notifyStateListeners(collectionName: string, state: OptimisticState): void {
    const listeners = this.stateListeners.get(collectionName);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(state);
        } catch (error) {
          console.error('[Realtime] State listener error:', error);
        }
      });
    }
  }

  /**
   * Cleanup old optimistic updates
   */
  private cleanupOldOptimisticUpdates(): void {
    const now = Date.now();
    const updates = Array.from(this.optimisticUpdates.entries());
    
    // Sort by timestamp and remove oldest
    updates.sort((a, b) => a[1].timestamp - b[1].timestamp);
    
    const toRemove = updates.slice(0, updates.length - this.config.maxOptimisticUpdates + 10);
    toRemove.forEach(([id]) => {
      this.optimisticUpdates.delete(id);
    });
  }

  /**
   * Start periodic cleanup of optimistic updates
   */
  private startOptimisticCleanup(): void {
    setInterval(() => {
      const now = Date.now();
      const expiredUpdates: string[] = [];

      this.optimisticUpdates.forEach((update, id) => {
        if (now - update.timestamp > this.config.optimisticTimeout) {
          expiredUpdates.push(id);
        }
      });

      expiredUpdates.forEach(id => {
        console.log(`[Realtime] Cleaning up expired optimistic update: ${id}`);
        this.removeOptimisticUpdate(id);
      });
    }, 10000); // Check every 10 seconds
  }

  /**
   * Unsubscribe from updates
   */
  unsubscribe(subscriptionId: string): void {
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      subscription.unsubscribe();
      subscription.isActive = false;
      this.subscriptions.delete(subscriptionId);
      
      // Clear any pending batch timeouts
      const timeout = this.batchTimeouts.get(subscriptionId);
      if (timeout) {
        clearTimeout(timeout);
        this.batchTimeouts.delete(subscriptionId);
      }
      
      console.log(`[Realtime] Unsubscribed from: ${subscriptionId}`);
    }
  }

  /**
   * Unsubscribe from all updates
   */
  unsubscribeAll(): void {
    this.subscriptions.forEach((subscription, id) => {
      this.unsubscribe(id);
    });
    
    this.optimisticUpdates.clear();
    this.stateListeners.clear();
    
    console.log('[Realtime] Unsubscribed from all updates');
  }

  /**
   * Get active subscriptions
   */
  getActiveSubscriptions(): RealtimeSubscription[] {
    return Array.from(this.subscriptions.values()).filter(sub => sub.isActive);
  }

  /**
   * Get subscription stats
   */
  getStats() {
    return {
      activeSubscriptions: this.getActiveSubscriptions().length,
      optimisticUpdates: this.optimisticUpdates.size,
      stateListeners: Array.from(this.stateListeners.values()).reduce((sum, set) => sum + set.size, 0)
    };
  }
}

// Global realtime manager instance
let realtimeManager: RealtimeManagerService | null = null;

/**
 * Get global realtime manager instance
 */
export function getRealtimeManager(config?: Partial<RealtimeConfig>): RealtimeManagerService {
  if (!realtimeManager) {
    realtimeManager = new RealtimeManagerService(config);
  }
  return realtimeManager;
}

/**
 * React hook for real-time data with optimistic UI
 */

export function useRealtimeCollection<T>(
  collectionName: string | null,
  options: {
    filters?: Array<{ field: string; operator: any; value: any }>;
    orderBy?: { field: string; direction: 'asc' | 'desc' };
    limit?: number;
    enableOptimistic?: boolean;
  } = {}
) {
  const [state, setState] = useState<OptimisticState<T>>({
    data: [],
    optimisticUpdates: new Map(),
    lastSync: 0,
    isLoading: !collectionName, // Not loading if no collection name
    error: null
  });

  const manager = getRealtimeManager();

  useEffect(() => {
    // If no collection name, return early with empty state
    if (!collectionName) {
      setState({
        data: [],
        optimisticUpdates: new Map(),
        lastSync: 0,
        isLoading: false,
        error: null
      });
      return;
    }

    const subscriptionId = manager.subscribeToCollection<T>(collectionName, {
      ...options,
      callback: (data, error) => {
        setState(prevState => ({
          ...prevState,
          data: data || [], // Ensure data is always an array
          isLoading: false,
          error: error || null
        }));
      }
    });

    // Listen for state changes
    const stateListener = (newState: OptimisticState<T>) => {
      setState(newState);
    };
    
    manager.addStateListener(collectionName, stateListener);

    return () => {
      manager.unsubscribe(subscriptionId);
      manager.removeStateListener(collectionName, stateListener);
    };
  }, [collectionName, JSON.stringify(options)]);

  const addOptimisticUpdate = useCallback((update: Omit<OptimisticUpdate<T>, 'timestamp' | 'collection'>) => {
    if (options.enableOptimistic !== false) {
      return manager.addOptimisticUpdate({
        ...update,
        collection: collectionName
      });
    }
    return null;
  }, [collectionName, options.enableOptimistic]);

  const removeOptimisticUpdate = useCallback((updateId: string) => {
    manager.removeOptimisticUpdate(updateId);
  }, []);

  const rollbackOptimisticUpdate = useCallback((updateId: string) => {
    manager.rollbackOptimisticUpdate(updateId);
  }, []);

  return {
    ...state,
    addOptimisticUpdate,
    removeOptimisticUpdate,
    rollbackOptimisticUpdate
  };
}

/**
 * React hook for real-time document with optimistic UI
 */
export function useRealtimeDocument<T>(
  collectionName: string,
  documentId: string,
  enableOptimistic: boolean = true
) {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  const manager = getRealtimeManager();

  useEffect(() => {
    if (!documentId) {
      setData(null);
      setIsLoading(false);
      return;
    }

    const subscriptionId = manager.subscribeToDocument<T>(
      collectionName,
      documentId,
      (docData, docError) => {
        setData(docData);
        setIsLoading(false);
        setError(docError || null);
      }
    );

    return () => {
      manager.unsubscribe(subscriptionId);
    };
  }, [collectionName, documentId]);

  const addOptimisticUpdate = useCallback((update: Omit<OptimisticUpdate<T>, 'timestamp' | 'collection' | 'documentId'>) => {
    if (enableOptimistic) {
      return manager.addOptimisticUpdate({
        ...update,
        collection: collectionName,
        documentId
      });
    }
    return null;
  }, [collectionName, documentId, enableOptimistic]);

  return {
    data,
    isLoading,
    error,
    addOptimisticUpdate,
    removeOptimisticUpdate: manager.removeOptimisticUpdate.bind(manager),
    rollbackOptimisticUpdate: manager.rollbackOptimisticUpdate.bind(manager)
  };
}
