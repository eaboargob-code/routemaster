// src/shared/index.ts
/**
 * RouteMaster Shared System Integration
 * 
 * This module provides centralized access to Cache, Error handling, and Monitoring systems.
 * It includes components, hooks, and utilities for easy integration across the application.
 */

// Core system exports
export { default as systemManager, initializeSystems, getSystemHealth, getSystemConfig } from './systemConfig';
export type { SystemConfig } from './systemConfig';

// React integration
export { default as useSystemIntegration, withSystemIntegration } from './useSystemIntegration';
export type { SystemIntegrationHook } from './useSystemIntegration';

// UI Components
export { default as SystemIntegration } from './SystemIntegration';

// Re-export core system modules for convenience
export { errorHandler, ErrorCategory, ErrorSeverity } from '@/lib/errorHandler';
export type { AppError, ErrorHandlerConfig } from '@/lib/errorHandler';

export { cacheManager, generateCacheKey } from '@/lib/cache';
export type { CacheItem, CacheStats } from '@/lib/cache';

export { monitoring, measurePerformance } from '@/lib/monitoring';
export type { MonitoringConfig, CustomEvent, PerformanceMetric } from '@/lib/monitoring';

export { ErrorBoundary, ComponentErrorBoundary, PageErrorBoundary, CriticalErrorBoundary, withErrorBoundary } from '@/components/ErrorBoundary';

// Utility functions for common patterns
export const createCachedFunction = <T extends any[], R>(
  fn: (...args: T) => Promise<R>,
  keyGenerator: (...args: T) => string,
  ttl?: number,
) => {
  return async (...args: T): Promise<R> => {
    const cacheKey = keyGenerator(...args);
    
    // Try cache first
    const cached = cacheManager.getQueryResult(cacheKey) as R;
    if (cached !== null) {
      return cached;
    }

    // Execute and cache
    const result = await fn(...args);
    cacheManager.setQueryResult(cacheKey, result, ttl);
    return result;
  };
};

export const createMonitoredFunction = <T extends any[], R>(
  fn: (...args: T) => Promise<R>,
  eventName: string,
) => {
  return measurePerformance(eventName, fn);
};

export const createSafeFunction = <T extends any[], R>(
  fn: (...args: T) => Promise<R>,
  category: ErrorCategory = ErrorCategory.UNKNOWN,
  defaultValue?: R,
) => {
  return async (...args: T): Promise<R | typeof defaultValue> => {
    try {
      return await fn(...args);
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        category,
        ErrorSeverity.MEDIUM,
        { functionName: fn.name, args },
      );
      return defaultValue as R;
    }
  };
};

// System health check utility
export const performSystemHealthCheck = async (): Promise<{
  healthy: boolean;
  details: Record<string, any>;
  recommendations: string[];
}> => {
  const health = getSystemHealth();
  const cacheStats = cacheManager.getAllStats();
  const errorStats = errorHandler.getErrorStats();
  
  const recommendations: string[] = [];
  
  // Check cache performance
  const avgHitRate = Object.values(cacheStats).reduce((acc: number, stat: any) => acc + stat.hitRate, 0) / Object.keys(cacheStats).length;
  if (avgHitRate < 0.5) {
    recommendations.push('Consider optimizing cache keys or increasing cache size');
  }
  
  // Check error rates
  if (errorStats.total > 100) {
    recommendations.push('High error count detected - review error logs');
  }
  
  // Check system health
  if (!health.overall) {
    recommendations.push('One or more systems are unhealthy - check system logs');
  }
  
  return {
    healthy: health.overall && avgHitRate > 0.3 && errorStats.total < 100,
    details: {
      health,
      cacheStats,
      errorStats,
      avgHitRate,
    },
    recommendations,
  };
};

// Quick setup function for new components
export const setupComponentSystems = (componentName: string) => {
  // Track component initialization
  monitoring.trackEvent({ 
    name: 'component_setup', 
    parameters: { component: componentName }, 
  });
  
  return {
    // Pre-configured error handler for this component
    handleError: (error: Error, context?: any) => 
      errorHandler.handleError(
        error,
        ErrorCategory.UI,
        ErrorSeverity.MEDIUM,
        { component: componentName, ...context },
      ),
    
    // Pre-configured cache key generator
    getCacheKey: (...parts: string[]) => 
      generateCacheKey(componentName, ...parts),
    
    // Pre-configured monitoring
    trackAction: (action: string, label?: string) =>
      monitoring.trackUserAction(action, componentName, label),
    
    // Performance measurement
    measurePerformance: <T>(name: string, fn: () => Promise<T>) =>
      measurePerformance(`${componentName}_${name}`, fn),
  };
};
