// src/lib/cache.ts
import { errorHandler, ErrorCategory, ErrorSeverity } from './errorHandler';

export interface CacheItem<T> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
  accessCount: number;
  lastAccessed: number;
}

export interface CacheOptions {
  ttl?: number; // Default TTL in milliseconds
  maxSize?: number; // Maximum number of items
  enableLRU?: boolean; // Enable Least Recently Used eviction
}

export interface CacheStats {
  hits: number;
  misses: number;
  size: number;
  maxSize: number;
  hitRate: number;
}

class LRUCache<T> {
  private cache = new Map<string, CacheItem<T>>();
  private maxSize: number;
  private defaultTTL: number;
  private stats: CacheStats;

  constructor(options: CacheOptions = {}) {
    this.maxSize = options.maxSize || 100;
    this.defaultTTL = options.ttl || 5 * 60 * 1000; // 5 minutes default
    this.stats = {
      hits: 0,
      misses: 0,
      size: 0,
      maxSize: this.maxSize,
      hitRate: 0,
    };
  }

  set(key: string, data: T, ttl?: number): void {
    try {
      const now = Date.now();
      const item: CacheItem<T> = {
        data,
        timestamp: now,
        ttl: ttl || this.defaultTTL,
        accessCount: 0,
        lastAccessed: now,
      };

      // Remove oldest item if cache is full
      if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
        this.evictLRU();
      }

      this.cache.set(key, item);
      this.updateStats();
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'cache_set', key },
      );
    }
  }

  get(key: string): T | null {
    try {
      const item = this.cache.get(key);
      
      if (!item) {
        this.stats.misses++;
        this.updateHitRate();
        return null;
      }

      const now = Date.now();
      
      // Check if item has expired
      if (now - item.timestamp > item.ttl) {
        this.cache.delete(key);
        this.stats.misses++;
        this.updateHitRate();
        return null;
      }

      // Update access information
      item.accessCount++;
      item.lastAccessed = now;
      
      this.stats.hits++;
      this.updateHitRate();
      
      return item.data;
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'cache_get', key },
      );
      return null;
    }
  }

  has(key: string): boolean {
    const item = this.cache.get(key);
    if (!item) return false;
    
    const now = Date.now();
    if (now - item.timestamp > item.ttl) {
      this.cache.delete(key);
      return false;
    }
    
    return true;
  }

  delete(key: string): boolean {
    const result = this.cache.delete(key);
    this.updateStats();
    return result;
  }

  clear(): void {
    this.cache.clear();
    this.stats.hits = 0;
    this.stats.misses = 0;
    this.updateStats();
  }

  private evictLRU(): void {
    let oldestKey = '';
    let oldestTime = Date.now();

    for (const [key, item] of this.cache.entries()) {
      if (item.lastAccessed < oldestTime) {
        oldestTime = item.lastAccessed;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }

  private updateStats(): void {
    this.stats.size = this.cache.size;
  }

  private updateHitRate(): void {
    const total = this.stats.hits + this.stats.misses;
    this.stats.hitRate = total > 0 ? this.stats.hits / total : 0;
  }

  getStats(): CacheStats {
    return { ...this.stats };
  }

  // Clean expired items
  cleanup(): number {
    const now = Date.now();
    let removedCount = 0;

    for (const [key, item] of this.cache.entries()) {
      if (now - item.timestamp > item.ttl) {
        this.cache.delete(key);
        removedCount++;
      }
    }

    this.updateStats();
    return removedCount;
  }
}

// Cache Manager for different data types
class CacheManager {
  private static instance: CacheManager;
  
  // Different caches for different data types
  private userProfileCache: LRUCache<any>;
  private firestoreQueryCache: LRUCache<any>;
  private routeDataCache: LRUCache<any>;
  private studentDataCache: LRUCache<any>;
  private tripDataCache: LRUCache<any>;

  private constructor() {
    // Initialize different caches with appropriate settings
    this.userProfileCache = new LRUCache({
      maxSize: 50,
      ttl: 10 * 60 * 1000, // 10 minutes
    });

    this.firestoreQueryCache = new LRUCache({
      maxSize: 200,
      ttl: 2 * 60 * 1000, // 2 minutes
    });

    this.routeDataCache = new LRUCache({
      maxSize: 100,
      ttl: 15 * 60 * 1000, // 15 minutes
    });

    this.studentDataCache = new LRUCache({
      maxSize: 500,
      ttl: 30 * 60 * 1000, // 30 minutes
    });

    this.tripDataCache = new LRUCache({
      maxSize: 100,
      ttl: 5 * 60 * 1000, // 5 minutes
    });

    // Setup periodic cleanup
    this.setupPeriodicCleanup();
  }

  static getInstance(): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager();
    }
    return CacheManager.instance;
  }

  private setupPeriodicCleanup(): void {
    // Clean up expired items every 5 minutes
    setInterval(() => {
      try {
        this.userProfileCache.cleanup();
        this.firestoreQueryCache.cleanup();
        this.routeDataCache.cleanup();
        this.studentDataCache.cleanup();
        this.tripDataCache.cleanup();
      } catch (error) {
        errorHandler.handleError(
          error as Error,
          ErrorCategory.UNKNOWN,
          ErrorSeverity.LOW,
          { action: 'cache_cleanup' },
        );
      }
    }, 5 * 60 * 1000);
  }

  // User Profile Cache Methods
  setUserProfile(userId: string, profile: any): void {
    this.userProfileCache.set(`profile_${userId}`, profile);
  }

  getUserProfile(userId: string): any | null {
    return this.userProfileCache.get(`profile_${userId}`);
  }

  invalidateUserProfile(userId: string): void {
    this.userProfileCache.delete(`profile_${userId}`);
  }

  // Firestore Query Cache Methods
  setQueryResult(queryKey: string, result: any, ttl?: number): void {
    this.firestoreQueryCache.set(queryKey, result, ttl);
  }

  getQueryResult(queryKey: string): any | null {
    return this.firestoreQueryCache.get(queryKey);
  }

  invalidateQuery(queryKey: string): void {
    this.firestoreQueryCache.delete(queryKey);
  }

  // Route Data Cache Methods
  setRouteData(routeId: string, data: any): void {
    this.routeDataCache.set(`route_${routeId}`, data);
  }

  getRouteData(routeId: string): any | null {
    return this.routeDataCache.get(`route_${routeId}`);
  }

  invalidateRouteData(routeId: string): void {
    this.routeDataCache.delete(`route_${routeId}`);
  }

  // Student Data Cache Methods
  setStudentData(studentId: string, data: any): void {
    this.studentDataCache.set(`student_${studentId}`, data);
  }

  getStudentData(studentId: string): any | null {
    return this.studentDataCache.get(`student_${studentId}`);
  }

  invalidateStudentData(studentId: string): void {
    this.studentDataCache.delete(`student_${studentId}`);
  }

  // Trip Data Cache Methods
  setTripData(tripId: string, data: any): void {
    this.tripDataCache.set(`trip_${tripId}`, data);
  }

  getTripData(tripId: string): any | null {
    return this.tripDataCache.get(`trip_${tripId}`);
  }

  invalidateTripData(tripId: string): void {
    this.tripDataCache.delete(`trip_${tripId}`);
  }

  // Bulk invalidation methods
  invalidateAllUserData(userId: string): void {
    this.invalidateUserProfile(userId);
    // Could also invalidate related queries
  }

  invalidateSchoolData(schoolId: string): void {
    // Invalidate all school-related data
    this.routeDataCache.clear();
    this.studentDataCache.clear();
    this.tripDataCache.clear();
  }

  // Cache statistics
  getAllStats(): Record<string, CacheStats> {
    return {
      userProfile: this.userProfileCache.getStats(),
      firestoreQuery: this.firestoreQueryCache.getStats(),
      routeData: this.routeDataCache.getStats(),
      studentData: this.studentDataCache.getStats(),
      tripData: this.tripDataCache.getStats(),
    };
  }

  // Configure cache settings
  configure(config: { maxSize?: number; defaultTTL?: number }): void {
    // Note: This is a simplified configuration
    // In a real implementation, you might want to recreate caches with new settings
    console.log('Cache configuration updated:', config);
  }

  // Check if cache system is healthy
  isHealthy(): boolean {
    try {
      const stats = this.getAllStats();
      // Consider healthy if all caches are operational and not at max capacity
      return Object.values(stats).every(stat => 
        stat.size < stat.maxSize && 
        !isNaN(stat.hitRate),
      );
    } catch (error) {
      return false;
    }
  }

  // Clear all caches (alias for clearAll for consistency)
  clear(): Promise<void> {
    return Promise.resolve(this.clearAll());
  }

  // Clear all caches
  clearAll(): void {
    this.userProfileCache.clear();
    this.firestoreQueryCache.clear();
    this.routeDataCache.clear();
    this.studentDataCache.clear();
    this.tripDataCache.clear();
  }
}

// Export singleton instance
export const cacheManager = CacheManager.getInstance();

// Utility function to generate cache keys
export function generateCacheKey(prefix: string, ...parts: (string | number)[]): string {
  return `${prefix}_${parts.join('_')}`;
}

// Cache decorator for functions
export function cached<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  keyGenerator: (...args: Parameters<T>) => string,
  ttl?: number,
): T {
  return (async (...args: Parameters<T>) => {
    const key = keyGenerator(...args);
    
    // Try to get from cache first
    const cached = cacheManager.getQueryResult(key);
    if (cached !== null) {
      return cached;
    }

    // Execute function and cache result
    try {
      const result = await fn(...args);
      cacheManager.setQueryResult(key, result, ttl);
      return result;
    } catch (error) {
      // Don't cache errors
      throw error;
    }
  }) as T;
}
