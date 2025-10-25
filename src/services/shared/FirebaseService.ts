/**
 * Shared Firebase Service
 * 
 * Enhanced Firebase service with batch operations, optimistic updates,
 * performance monitoring, and error handling.
 */

import { 
  doc, 
  collection, 
  writeBatch, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  limit,
  startAfter,
  DocumentSnapshot,
  QuerySnapshot,
  Unsubscribe,
  DocumentReference,
  CollectionReference,
  QueryConstraint,
  serverTimestamp,
  runTransaction,
  Transaction
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { featureFlags } from '@/config/featureFlags';
import type { 
  BatchOperation, 
  RealtimeSubscription, 
  CacheEntry, 
  PerformanceMetrics,
  AppError 
} from '@/types/shared';

/**
 * Enhanced Firebase Service Class
 */
export class FirebaseService {
  private static cache = new Map<string, CacheEntry<any>>();
  private static subscriptions = new Map<string, RealtimeSubscription>();
  private static metrics: PerformanceMetrics = {
    loadTime: 0,
    renderTime: 0,
    apiCalls: 0,
    cacheHits: 0,
    cacheMisses: 0,
  };

  /**
   * Batch write operations with error handling and rollback
   */
  static async batchWrite(operations: BatchOperation[]): Promise<void> {
    if (!featureFlags.bulkOperations) {
      throw new Error('Bulk operations are disabled');
    }

    const startTime = performance.now();
    const batch = writeBatch(db);
    
    try {
      operations.forEach(operation => {
        const docRef = doc(db, operation.collection, operation.docId);
        
        switch (operation.type) {
          case 'create':
          case 'update':
            batch.set(docRef, {
              ...operation.data,
              updatedAt: serverTimestamp(),
            }, { merge: operation.type === 'update' });
            break;
            
          case 'delete':
            batch.delete(docRef);
            break;
        }
      });

      await batch.commit();
      
      // Update metrics
      this.metrics.apiCalls++;
      this.metrics.loadTime += performance.now() - startTime;
      
      if (featureFlags.debugMode) {
        console.log(`[FirebaseService] Batch operation completed: ${operations.length} operations`);
      }
      
    } catch (error) {
      this.logError('batchWrite', error, { operationsCount: operations.length });
      throw error;
    }
  }

  /**
   * Optimistic update with rollback capability
   */
  static async optimisticUpdate<T>(
    path: string, 
    data: Partial<T>,
    optimisticData?: T
  ): Promise<void> {
    if (!featureFlags.optimisticUpdates) {
      return this.regularUpdate(path, data);
    }

    const cacheKey = `optimistic_${path}`;
    const originalData = this.cache.get(cacheKey)?.data;
    
    try {
      // Apply optimistic update to cache
      if (optimisticData) {
        this.setCache(cacheKey, optimisticData, 5000); // 5 second TTL
      }

      // Perform actual update
      const docRef = doc(db, ...path.split('/'));
      await runTransaction(db, async (transaction: Transaction) => {
        const docSnap = await transaction.get(docRef);
        
        if (!docSnap.exists()) {
          throw new Error('Document does not exist');
        }
        
        transaction.update(docRef, {
          ...data,
          updatedAt: serverTimestamp(),
        });
      });

      // Clear optimistic cache on success
      this.cache.delete(cacheKey);
      
    } catch (error) {
      // Rollback optimistic update
      if (originalData) {
        this.setCache(cacheKey, originalData, 5000);
      } else {
        this.cache.delete(cacheKey);
      }
      
      this.logError('optimisticUpdate', error, { path });
      throw error;
    }
  }

  /**
   * Regular update without optimistic behavior
   */
  private static async regularUpdate<T>(path: string, data: Partial<T>): Promise<void> {
    const docRef = doc(db, ...path.split('/'));
    await runTransaction(db, async (transaction: Transaction) => {
      transaction.update(docRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    });
  }

  /**
   * Create realtime listener with automatic cleanup
   */
  static createRealtimeListener(
    path: string,
    constraints: QueryConstraint[] = [],
    callback: (data: any) => void,
    errorCallback?: (error: Error) => void
  ): string {
    const subscriptionId = `${path}_${Date.now()}_${Math.random()}`;
    
    try {
      const collectionRef = collection(db, ...path.split('/'));
      const q = query(collectionRef, ...constraints);
      
      const unsubscribe = onSnapshot(
        q,
        (snapshot: QuerySnapshot) => {
          const data = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          }));
          
          // Cache the data
          this.setCache(path, data, 30000); // 30 second TTL
          this.metrics.cacheHits++;
          
          callback(data);
        },
        (error) => {
          this.logError('realtimeListener', error, { path, subscriptionId });
          if (errorCallback) {
            errorCallback(error);
          }
        }
      );

      // Store subscription for cleanup
      this.subscriptions.set(subscriptionId, {
        id: subscriptionId,
        path,
        callback,
        unsubscribe,
      });

      if (featureFlags.debugMode) {
        console.log(`[FirebaseService] Created realtime listener: ${subscriptionId}`);
      }

      return subscriptionId;
      
    } catch (error) {
      this.logError('createRealtimeListener', error, { path });
      throw error;
    }
  }

  /**
   * Remove realtime listener
   */
  static removeRealtimeListener(subscriptionId: string): void {
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      subscription.unsubscribe();
      this.subscriptions.delete(subscriptionId);
      
      if (featureFlags.debugMode) {
        console.log(`[FirebaseService] Removed realtime listener: ${subscriptionId}`);
      }
    }
  }

  /**
   * Clean up all subscriptions
   */
  static cleanupAllSubscriptions(): void {
    this.subscriptions.forEach((subscription) => {
      subscription.unsubscribe();
    });
    this.subscriptions.clear();
    
    if (featureFlags.debugMode) {
      console.log('[FirebaseService] Cleaned up all subscriptions');
    }
  }

  /**
   * Cache management
   */
  static setCache<T>(key: string, data: T, ttl: number = 60000): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
    });
  }

  static getCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) {
      this.metrics.cacheMisses++;
      return null;
    }

    // Check if cache entry is expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      this.metrics.cacheMisses++;
      return null;
    }

    this.metrics.cacheHits++;
    return entry.data;
  }

  static clearCache(pattern?: string): void {
    if (pattern) {
      // Clear cache entries matching pattern
      for (const [key] of this.cache) {
        if (key.includes(pattern)) {
          this.cache.delete(key);
        }
      }
    } else {
      // Clear all cache
      this.cache.clear();
    }
  }

  /**
   * Performance metrics
   */
  static getMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  static resetMetrics(): void {
    this.metrics = {
      loadTime: 0,
      renderTime: 0,
      apiCalls: 0,
      cacheHits: 0,
      cacheMisses: 0,
    };
  }

  /**
   * Error logging
   */
  private static logError(operation: string, error: any, context?: any): void {
    const appError: AppError = {
      code: `FIREBASE_${operation.toUpperCase()}_ERROR`,
      message: error.message || 'Unknown Firebase error',
      details: error,
      timestamp: Date.now(),
      context: JSON.stringify(context),
    };

    if (featureFlags.debugMode) {
      console.error('[FirebaseService] Error:', appError);
    }

    // In production, you might want to send this to an error tracking service
    if (featureFlags.performanceMonitoring) {
      // TODO: Integrate with error tracking service (e.g., Sentry)
    }
  }

  /**
   * Health check
   */
  static async healthCheck(): Promise<boolean> {
    try {
      const testDoc = doc(db, 'health', 'check');
      await runTransaction(db, async (transaction) => {
        transaction.set(testDoc, { timestamp: serverTimestamp() });
      });
      return true;
    } catch (error) {
      this.logError('healthCheck', error);
      return false;
    }
  }
}

// Auto-cleanup on page unload
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    FirebaseService.cleanupAllSubscriptions();
  });
}
