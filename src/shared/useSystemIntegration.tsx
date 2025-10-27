// src/shared/useSystemIntegration.ts
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { errorHandler, ErrorCategory, ErrorSeverity, AppError } from '@/lib/errorHandler';
import { cacheManager, generateCacheKey } from '@/lib/cache';
import { monitoring, measurePerformance } from '@/lib/monitoring';
import { systemManager, getSystemHealth } from './systemConfig';

export interface SystemIntegrationHook {
  // Cache operations
  cache: {
    get: <T>(key: string) => T | null;
    set: <T>(key: string, data: T, ttl?: number) => void;
    remove: (key: string) => void;
    clear: () => void;
    stats: any;
  };
  
  // Error handling
  error: {
    handle: (error: Error, category?: ErrorCategory, severity?: ErrorSeverity, context?: any) => string;
    getStats: () => any;
    clearErrors: () => void;
  };
  
  // Monitoring
  monitoring: {
    trackEvent: (name: string, parameters?: Record<string, any>) => void;
    trackPageView: (pageName: string, parameters?: Record<string, any>) => void;
    trackUserAction: (action: string, category: string, label?: string) => void;
    trackPerformance: (name: string, value: number, unit?: string) => void;
    startTrace: (name: string) => () => void;
  };
  
  // System status
  health: {
    cache: boolean;
    errorHandling: boolean;
    monitoring: boolean;
    overall: boolean;
  };
  
  // Utilities
  utils: {
    withErrorHandling: <T extends any[], R>(
      fn: (...args: T) => Promise<R>,
      category?: ErrorCategory,
      context?: any
    ) => (...args: T) => Promise<R | null>;
    
    withCaching: <T extends any[], R>(
      fn: (...args: T) => Promise<R>,
      keyGenerator: (...args: T) => string,
      ttl?: number
    ) => (...args: T) => Promise<R>;
    
    withMonitoring: <T extends any[], R>(
      fn: (...args: T) => Promise<R>,
      eventName: string
    ) => (...args: T) => Promise<R>;
  };
}

export const useSystemIntegration = (): SystemIntegrationHook => {
  const [health, setHealth] = useState(getSystemHealth());
  const healthCheckInterval = useRef<NodeJS.Timeout>();

  // Update health status periodically
  useEffect(() => {
    const checkHealth = () => {
      setHealth(getSystemHealth());
    };

    // Check health every 30 seconds
    healthCheckInterval.current = setInterval(checkHealth, 30000);

    return () => {
      if (healthCheckInterval.current) {
        clearInterval(healthCheckInterval.current);
      }
    };
  }, []);

  // Cache operations
  const cache = {
    get: useCallback(<T,>(key: string): T | null => {
      try {
        return cacheManager.getQueryResult(key) as T;
      } catch (error) {
        errorHandler.handleError(
          error as Error,
          ErrorCategory.CACHE,
          ErrorSeverity.LOW,
          { operation: 'cache_get', key },
        );
        return null;
      }
    }, []),

    set: useCallback(<T,>(key: string, data: T, ttl?: number): void => {
      try {
        cacheManager.setQueryResult(key, data, ttl);
        monitoring.trackUserAction('cache_set', 'cache', key);
      } catch (error) {
        errorHandler.handleError(
          error as Error,
          ErrorCategory.CACHE,
          ErrorSeverity.LOW,
          { operation: 'cache_set', key },
        );
      }
    }, []),

    remove: useCallback((key: string): void => {
      try {
        cacheManager.invalidateQuery(key);
        monitoring.trackUserAction('cache_remove', 'cache', key);
      } catch (error) {
        errorHandler.handleError(
          error as Error,
          ErrorCategory.CACHE,
          ErrorSeverity.LOW,
          { operation: 'cache_remove', key },
        );
      }
    }, []),

    clear: useCallback((): void => {
      try {
        cacheManager.clear();
        monitoring.trackUserAction('cache_clear', 'cache');
      } catch (error) {
        errorHandler.handleError(
          error as Error,
          ErrorCategory.CACHE,
          ErrorSeverity.MEDIUM,
          { operation: 'cache_clear' },
        );
      }
    }, []),

    get stats() {
      return cacheManager.getAllStats();
    },
  };

  // Error handling operations
  const error = {
    handle: useCallback((
      error: Error,
      category: ErrorCategory = ErrorCategory.UNKNOWN,
      severity: ErrorSeverity = ErrorSeverity.MEDIUM,
      context?: any,
    ): string => {
      return errorHandler.handleError(error, category, severity, context);
    }, []),

    getStats: useCallback(() => {
      return errorHandler.getErrorStats();
    }, []),

    clearErrors: useCallback((): void => {
      errorHandler.clearErrors();
    }, []),
  };

  // Monitoring operations
  const monitoringOps = {
    trackEvent: useCallback((name: string, parameters?: Record<string, any>): void => {
      monitoring.trackEvent({ name, parameters });
    }, []),

    trackPageView: useCallback((pageName: string, parameters?: Record<string, any>): void => {
      monitoring.trackPageView(pageName, parameters);
    }, []),

    trackUserAction: useCallback((action: string, category: string, label?: string): void => {
      monitoring.trackUserAction(action, category, label);
    }, []),

    trackPerformance: useCallback((name: string, value: number, unit: string = 'ms'): void => {
      monitoring.trackPerformanceMetric(name, value, unit);
    }, []),

    startTrace: useCallback((name: string): (() => void) => {
      const startTime = performance.now();
      return () => {
        const duration = performance.now() - startTime;
        monitoring.trackPerformanceMetric(name, duration, 'ms');
      };
    }, []),
  };

  // Utility functions
  const utils = {
    withErrorHandling: useCallback(<T extends readonly any[], R>(
      fn: (...args: T) => Promise<R>,
      category: ErrorCategory = ErrorCategory.UNKNOWN,
      context?: any,
    ) => {
      return async (...args: T): Promise<R | null> => {
        try {
          return await fn(...args);
        } catch (error) {
          errorHandler.handleError(
            error as Error,
            category,
            ErrorSeverity.MEDIUM,
            { ...context, args },
          );
          return null;
        }
      };
    }, []),

    withCaching: useCallback(<T extends readonly any[], R>(
      fn: (...args: T) => Promise<R>,
      keyGenerator: (...args: T) => string,
      ttl?: number,
    ) => {
      return async (...args: T): Promise<R> => {
        const cacheKey = keyGenerator(...args);
        
        // Try to get from cache first
        const cached = cacheManager.getQueryResult(cacheKey) as R;
        if (cached !== null) {
          monitoring.trackUserAction('cache_hit', 'cache', cacheKey);
          return cached;
        }

        // Execute function and cache result
        try {
          const result = await fn(...args);
          cacheManager.setQueryResult(cacheKey, result, ttl);
          monitoring.trackUserAction('cache_miss', 'cache', cacheKey);
          return result;
        } catch (error) {
          monitoring.trackUserAction('cache_error', 'cache', cacheKey);
          throw error;
        }
      };
    }, []),

    withMonitoring: useCallback(<T extends readonly any[], R>(
      fn: (...args: T) => Promise<R>,
      eventName: string,
    ) => {
      return measurePerformance(eventName, fn);
    }, []),
  };

  return {
    cache,
    error,
    monitoring: monitoringOps,
    health,
    utils,
  };
};

// Higher-order component for automatic error boundary integration
export function withSystemIntegration<P extends object>(
  Component: React.ComponentType<P>,
): React.ComponentType<P> {
  return function WrappedComponent(props: P) {
    const systems = useSystemIntegration();
    
    useEffect(() => {
      // Track component mount
      systems.monitoring.trackEvent({
        name: 'component_mount',
        parameters: {
          component: Component.displayName || Component.name || 'Unknown',
        },
      });
      
      return () => {
        // Track component unmount
        systems.monitoring.trackEvent({
          name: 'component_unmount',
          parameters: {
            component: Component.displayName || Component.name || 'Unknown',
          },
        });
      };
    }, [systems.monitoring]);

    return <Component {...props} />;
  };
}

export default useSystemIntegration;
