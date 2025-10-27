/**
 * Query Cache System for Firestore Operations
 * Provides intelligent caching with TTL, invalidation, and memory management
 */

import { trackOperation } from '../monitoring/PerformanceMonitor';

export interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
  ttl: number;
  key: string;
  tags: string[];
  accessCount: number;
  lastAccessed: number;
}

export interface CacheConfig {
  defaultTTL: number; // milliseconds
  maxSize: number; // maximum number of entries
  cleanupInterval: number; // milliseconds
  enableMetrics: boolean;
}

export interface CacheStats {
  totalEntries: number;
  hitRate: number;
  missRate: number;
  totalHits: number;
  totalMisses: number;
  memoryUsage: number;
  oldestEntry: number;
  newestEntry: number;
}

export interface QueryCacheOptions {
  ttl?: number;
  tags?: string[];
  forceRefresh?: boolean;
  staleWhileRevalidate?: boolean;
}

class QueryCacheService {
  private cache = new Map<string, CacheEntry>();
  private stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
  };
  
  private config: CacheConfig = {
    defaultTTL: 5 * 60 * 1000, // 5 minutes
    maxSize: 1000,
    cleanupInterval: 60 * 1000, // 1 minute
    enableMetrics: true,
  };

  private cleanupTimer: NodeJS.Timeout | null = null;
  private pendingQueries = new Map<string, Promise<any>>();

  constructor(config?: Partial<CacheConfig>) {
    this.config = { ...this.config, ...config };
    this.startCleanupTimer();
  }

  /**
   * Get cached data or execute query function
   */
  async get<T>(
    key: string,
    queryFn: () => Promise<T>,
    options: QueryCacheOptions = {},
  ): Promise<T> {
    // Defensive check for queryFn
    if (typeof queryFn !== 'function') {
      const error = new Error(`QueryCache.get: queryFn must be a function, received ${typeof queryFn}`);
      console.error('[QueryCache] Invalid queryFn:', { key, queryFn, options });
      throw error;
    }

    const {
      ttl = this.config.defaultTTL,
      tags = [],
      forceRefresh = false,
      staleWhileRevalidate = false,
    } = options;

    // Check for pending query to avoid duplicate requests
    if (this.pendingQueries.has(key)) {
      return this.pendingQueries.get(key);
    }

    // Check cache first (unless force refresh)
    if (!forceRefresh) {
      const cached = this.getCached<T>(key);
      if (cached) {
        this.stats.hits++;
        
        // Handle stale-while-revalidate
        if (staleWhileRevalidate && this.isStale(cached)) {
          this.refreshInBackground(key, queryFn, { ttl, tags });
        }
        
        return cached.data;
      }
    }

    // Execute query with deduplication
    const queryPromise = this.executeQuery(key, queryFn, { ttl, tags });
    this.pendingQueries.set(key, queryPromise);

    try {
      const result = await queryPromise;
      return result;
    } finally {
      this.pendingQueries.delete(key);
    }
  }

  /**
   * Set cache entry manually
   */
  set<T>(key: string, data: T, options: QueryCacheOptions = {}): void {
    const {
      ttl = this.config.defaultTTL,
      tags = [],
    } = options;

    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl,
      key,
      tags,
      accessCount: 0,
      lastAccessed: Date.now(),
    };

    this.cache.set(key, entry);
    this.stats.sets++;

    // Enforce max size
    this.enforceMaxSize();
  }

  /**
   * Delete specific cache entry
   */
  delete(key: string): boolean {
    const deleted = this.cache.delete(key);
    if (deleted) {
      this.stats.deletes++;
    }
    return deleted;
  }

  /**
   * Invalidate cache entries by tags
   */
  invalidateByTags(tags: string[]): number {
    let deletedCount = 0;
    
    for (const [key, entry] of this.cache.entries()) {
      if (entry.tags.some(tag => tags.includes(tag))) {
        this.cache.delete(key);
        deletedCount++;
      }
    }
    
    this.stats.deletes += deletedCount;
    return deletedCount;
  }

  /**
   * Invalidate cache entries by pattern
   */
  invalidateByPattern(pattern: RegExp): number {
    let deletedCount = 0;
    
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        this.cache.delete(key);
        deletedCount++;
      }
    }
    
    this.stats.deletes += deletedCount;
    return deletedCount;
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    const size = this.cache.size;
    this.cache.clear();
    this.stats.deletes += size;
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    const entries = Array.from(this.cache.values());
    const totalRequests = this.stats.hits + this.stats.misses;
    
    return {
      totalEntries: this.cache.size,
      hitRate: totalRequests > 0 ? (this.stats.hits / totalRequests) * 100 : 0,
      missRate: totalRequests > 0 ? (this.stats.misses / totalRequests) * 100 : 0,
      totalHits: this.stats.hits,
      totalMisses: this.stats.misses,
      memoryUsage: this.estimateMemoryUsage(),
      oldestEntry: entries.length > 0 ? Math.min(...entries.map(e => e.timestamp)) : 0,
      newestEntry: entries.length > 0 ? Math.max(...entries.map(e => e.timestamp)) : 0,
    };
  }

  /**
   * Get all cache keys
   */
  getKeys(): string[] {
    return Array.from(this.cache.keys());
  }

  /**
   * Get cache entry info without accessing data
   */
  getEntryInfo(key: string): Omit<CacheEntry, 'data'> | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const { data, ...info } = entry;
    return info;
  }

  /**
   * Check if cache has entry for key (and it's not expired)
   */
  has(key: string): boolean {
    const entry = this.getCached(key);
    return entry !== null;
  }

  /**
   * Get cached data without requiring a queryFn
   * Returns null if not found or expired
   */
  getCachedData<T>(key: string): T | null {
    const entry = this.getCached<T>(key);
    return entry ? entry.data : null;
  }

  /**
   * Update cache configuration
   */
  updateConfig(newConfig: Partial<CacheConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    if (newConfig.cleanupInterval) {
      this.restartCleanupTimer();
    }
  }

  /**
   * Cleanup expired entries manually
   */
  cleanup(): number {
    const now = Date.now();
    let deletedCount = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
        deletedCount++;
      }
    }

    this.stats.deletes += deletedCount;
    return deletedCount;
  }

  /**
   * Destroy cache and cleanup timers
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.clear();
  }

  private getCached<T>(key: string): CacheEntry<T> | null {
    const entry = this.cache.get(key) as CacheEntry<T>;
    if (!entry) {
      this.stats.misses++;
      return null;
    }

    // Check if expired
    if (this.isExpired(entry)) {
      this.cache.delete(key);
      this.stats.misses++;
      return null;
    }

    // Update access info
    entry.accessCount++;
    entry.lastAccessed = Date.now();

    return entry;
  }

  private isExpired(entry: CacheEntry): boolean {
    return Date.now() - entry.timestamp > entry.ttl;
  }

  private isStale(entry: CacheEntry): boolean {
    // Consider stale if more than 50% of TTL has passed
    return Date.now() - entry.timestamp > entry.ttl * 0.5;
  }

  private async executeQuery<T>(
    key: string,
    queryFn: () => Promise<T>,
    options: QueryCacheOptions,
  ): Promise<T> {
    const { ttl = this.config.defaultTTL, tags = [] } = options;

    // Additional defensive check
    if (typeof queryFn !== 'function') {
      const error = new Error(`QueryCache.executeQuery: queryFn must be a function, received ${typeof queryFn}`);
      console.error('[QueryCache] Invalid queryFn in executeQuery:', { key, queryFn, options });
      throw error;
    }

    return trackOperation(
      `cache_query_${key}`,
      'database',
      async () => {
        this.stats.misses++;
        const result = await queryFn();
        this.set(key, result, { ttl, tags });
        return result;
      },
      { cacheKey: key, tags },
    );
  }

  private async refreshInBackground<T>(
    key: string,
    queryFn: () => Promise<T>,
    options: QueryCacheOptions,
  ): Promise<void> {
    try {
      // Defensive check for queryFn
      if (typeof queryFn !== 'function') {
        console.error('[QueryCache] Invalid queryFn in refreshInBackground:', { key, queryFn, options });
        return;
      }
      
      const result = await queryFn();
      this.set(key, result, options);
    } catch (error) {
      console.warn(`Background refresh failed for key ${key}:`, error);
    }
  }

  private enforceMaxSize(): void {
    if (this.cache.size <= this.config.maxSize) return;

    // Remove least recently used entries
    const entries = Array.from(this.cache.entries())
      .sort(([, a], [, b]) => a.lastAccessed - b.lastAccessed);

    const toRemove = this.cache.size - this.config.maxSize;
    for (let i = 0; i < toRemove; i++) {
      const [key] = entries[i];
      this.cache.delete(key);
      this.stats.deletes++;
    }
  }

  private estimateMemoryUsage(): number {
    let size = 0;
    for (const entry of this.cache.values()) {
      size += JSON.stringify(entry).length * 2; // Rough estimate
    }
    return size;
  }

  private startCleanupTimer(): void {
    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  private restartCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    this.startCleanupTimer();
  }
}

// Global cache instance
let queryCache: QueryCacheService | null = null;

export function getQueryCache(): QueryCacheService {
  if (!queryCache) {
    queryCache = new QueryCacheService();
  }
  return queryCache;
}

// Convenience functions for common cache operations
export const cacheGet = <T>(key: string, queryFn: () => Promise<T>, options?: QueryCacheOptions) =>
  getQueryCache().get(key, queryFn, options);

export const cacheSet = <T>(key: string, data: T, options?: QueryCacheOptions) =>
  getQueryCache().set(key, data, options);

export const cacheDelete = (key: string) =>
  getQueryCache().delete(key);

export const cacheInvalidateByTags = (tags: string[]) =>
  getQueryCache().invalidateByTags(tags);

export const cacheInvalidateByPattern = (pattern: RegExp) =>
  getQueryCache().invalidateByPattern(pattern);

export const cacheClear = () =>
  getQueryCache().clear();

export const cacheGetData = <T>(key: string) =>
  getQueryCache().getCachedData<T>(key);

// React Hook for query cache
export function useQueryCache() {
  const cache = getQueryCache();
  
  return {
    get: cache.get.bind(cache),
    set: cache.set.bind(cache),
    delete: cache.delete.bind(cache),
    has: cache.has.bind(cache),
    getCachedData: cache.getCachedData.bind(cache),
    invalidateByTags: cache.invalidateByTags.bind(cache),
    invalidateByPattern: cache.invalidateByPattern.bind(cache),
    clear: cache.clear.bind(cache),
    getStats: cache.getStats.bind(cache),
  };
}

// Cache key generators for common patterns
export const generateCacheKey = {
  user: (userId: string) => `user:${userId}`,
  school: (schoolId: string) => `school:${schoolId}`,
  trip: (tripId: string) => `trip:${tripId}`,
  route: (routeId: string) => `route:${routeId}`,
  students: (schoolId: string, filters?: string) => `students:${schoolId}${filters ? `:${filters}` : ''}`,
  buses: (schoolId: string) => `buses:${schoolId}`,
  drivers: (schoolId: string) => `drivers:${schoolId}`,
  usersByIds: (ids: string[]) => `users:${ids.sort().join(',')}`,
  routeOptimization: (schoolId: string, studentIds: string[], driverLocation?: string) => 
    `route_opt:${schoolId}:${studentIds.sort().join(',')}${driverLocation ? `:${driverLocation}` : ''}`,
};

// Cache tags for invalidation
export const cacheTags = {
  user: (userId: string) => [`user:${userId}`, 'users'],
  school: (schoolId: string) => [`school:${schoolId}`, 'schools'],
  trip: (tripId: string, schoolId?: string) => [`trip:${tripId}`, 'trips', ...(schoolId ? [`school:${schoolId}`] : [])],
  route: (routeId: string, schoolId?: string) => [`route:${routeId}`, 'routes', ...(schoolId ? [`school:${schoolId}`] : [])],
  students: (schoolId: string) => [`students:${schoolId}`, `school:${schoolId}`, 'students'],
  buses: (schoolId: string) => [`buses:${schoolId}`, `school:${schoolId}`, 'buses'],
  drivers: (schoolId: string) => [`drivers:${schoolId}`, `school:${schoolId}`, 'drivers'],
};
