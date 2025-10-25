/**
 * Shared Types for RouteMASTER
 * 
 * Centralized type definitions used across services, components, and utilities.
 * These types ensure consistency and type safety throughout the application.
 */

// Re-export all shared types
export * from './trip';
export * from './user';
export * from './notification';
export * from './location';
export * from './school';

// Common utility types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: number;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
}

export interface BatchOperation {
  type: 'create' | 'update' | 'delete';
  collection: string;
  docId: string;
  data?: any;
}

export interface RealtimeSubscription {
  id: string;
  path: string;
  callback: (data: any) => void;
  unsubscribe: () => void;
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

export interface PerformanceMetrics {
  loadTime: number;
  renderTime: number;
  apiCalls: number;
  cacheHits: number;
  cacheMisses: number;
}

// Error types
export interface AppError {
  code: string;
  message: string;
  details?: any;
  timestamp: number;
  userId?: string;
  context?: string;
}

// Audit types
export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  resource: string;
  resourceId: string;
  changes?: Record<string, any>;
  timestamp: number;
  ip?: string;
  userAgent?: string;
}
