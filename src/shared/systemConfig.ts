// src/shared/systemConfig.ts
import { errorHandler, ErrorCategory, ErrorSeverity } from '@/lib/errorHandler';
import { cacheManager } from '@/lib/cache';
import { monitoring } from '@/lib/monitoring';
import { featureFlags } from '@/config/featureFlags';

/**
 * System Configuration for RouteMaster
 * Initializes and configures Cache, Error handling, and Monitoring systems
 */

export interface SystemConfig {
  cache: {
    enabled: boolean;
    maxSize: number;
    defaultTTL: number;
    enablePersistence: boolean;
  };
  errorHandling: {
    enabled: boolean;
    showUserNotifications: boolean;
    enableReporting: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
  };
  monitoring: {
    enabled: boolean;
    enablePerformanceTracking: boolean;
    enableUserTracking: boolean;
    sampleRate: number;
  };
  environment: 'development' | 'staging' | 'production';
}

// Default configuration
const defaultConfig: SystemConfig = {
  cache: {
    enabled: true,
    maxSize: 1000,
    defaultTTL: 5 * 60 * 1000, // 5 minutes
    enablePersistence: true,
  },
  errorHandling: {
    enabled: true,
    showUserNotifications: true,
    enableReporting: true,
    logLevel: process.env.NODE_ENV === 'development' ? 'debug' : 'error',
  },
  monitoring: {
    enabled: true,
    enablePerformanceTracking: true,
    enableUserTracking: true,
    sampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,
  },
  environment: (process.env.NODE_ENV as any) || 'development',
};

class SystemManager {
  private config: SystemConfig;
  private initialized = false;

  constructor(config: Partial<SystemConfig> = {}) {
    this.config = { ...defaultConfig, ...config };
  }

  /**
   * Initialize all systems
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      console.warn('SystemManager already initialized');
      return;
    }

    try {
      console.log('🚀 Initializing RouteMaster Systems...');

      // Initialize Cache System
      if (this.config.cache.enabled) {
        await this.initializeCache();
      }

      // Initialize Error Handling
      if (this.config.errorHandling.enabled) {
        await this.initializeErrorHandling();
      }

      // Initialize Monitoring
      if (this.config.monitoring.enabled) {
        await this.initializeMonitoring();
      }

      this.initialized = true;
      console.log('✅ All systems initialized successfully');

      // Track successful initialization
      monitoring.trackEvent({
        name: 'system_initialization',
        parameters: {
          environment: this.config.environment,
          cache_enabled: this.config.cache.enabled,
          error_handling_enabled: this.config.errorHandling.enabled,
          monitoring_enabled: this.config.monitoring.enabled,
        },
      });

    } catch (error) {
      console.error('❌ Failed to initialize systems:', error);
      throw error;
    }
  }

  private async initializeCache(): Promise<void> {
    try {
      // Configure cache settings
      cacheManager.configure({
        maxSize: this.config.cache.maxSize,
        defaultTTL: this.config.cache.defaultTTL,
      });

      console.log('✅ Cache system initialized');
    } catch (error) {
      console.error('❌ Failed to initialize cache system:', error);
      throw error;
    }
  }

  private async initializeErrorHandling(): Promise<void> {
    try {
      // Configure error handler
      errorHandler.configure({
        showUserNotifications: this.config.errorHandling.showUserNotifications,
        enableReporting: this.config.errorHandling.enableReporting,
        logLevel: this.config.errorHandling.logLevel,
        environment: this.config.environment,
      });

      // Set up global error handlers
      if (typeof window !== 'undefined') {
        window.addEventListener('error', (event) => {
          errorHandler.handleError(
            new Error(event.message),
            ErrorCategory.UNKNOWN,
            ErrorSeverity.HIGH,
            {
              filename: event.filename,
              lineno: event.lineno,
              colno: event.colno,
              source: 'window.error',
            },
          );
        });

        window.addEventListener('unhandledrejection', (event) => {
          errorHandler.handleError(
            new Error(event.reason?.message || 'Unhandled Promise Rejection'),
            ErrorCategory.UNKNOWN,
            ErrorSeverity.HIGH,
            {
              reason: event.reason,
              source: 'unhandledrejection',
            },
          );
        });
      }

      console.log('✅ Error handling system initialized');
    } catch (error) {
      console.error('❌ Failed to initialize error handling:', error);
      throw error;
    }
  }

  private async initializeMonitoring(): Promise<void> {
    try {
      // Configure monitoring
      await monitoring.initialize({
        enableAnalytics: featureFlags.performanceMonitoring,
        enablePerformanceTracking: this.config.monitoring.enablePerformanceTracking,
        enableUserTracking: this.config.monitoring.enableUserTracking,
        sampleRate: this.config.monitoring.sampleRate,
        environment: this.config.environment,
      });

      // Set up performance observers if available
      if (typeof window !== 'undefined' && 'PerformanceObserver' in window) {
        try {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.entryType === 'navigation') {
                monitoring.trackPerformanceMetric(
                  'page_load_time',
                  (entry as PerformanceNavigationTiming).loadEventEnd,
                  'ms',
                );
              }
            }
          });
          observer.observe({ entryTypes: ['navigation'] });
        } catch (error) {
          console.warn('Performance observer not supported:', error);
        }
      }

      console.log('✅ Monitoring system initialized');
    } catch (error) {
      console.error('❌ Failed to initialize monitoring:', error);
      throw error;
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): SystemConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<SystemConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    if (this.initialized) {
      console.log('⚠️ Configuration updated. Consider reinitializing systems.');
    }
  }

  /**
   * Get system health status
   */
  getSystemHealth(): {
    cache: boolean;
    errorHandling: boolean;
    monitoring: boolean;
    overall: boolean;
    } {
    const cacheHealth = this.config.cache.enabled && cacheManager.isHealthy();
    const errorHealth = this.config.errorHandling.enabled && errorHandler.isHealthy();
    const monitoringHealth = this.config.monitoring.enabled && monitoring.isHealthy();

    return {
      cache: cacheHealth,
      errorHandling: errorHealth,
      monitoring: monitoringHealth,
      overall: cacheHealth && errorHealth && monitoringHealth,
    };
  }

  /**
   * Shutdown all systems
   */
  async shutdown(): Promise<void> {
    try {
      console.log('🔄 Shutting down systems...');

      if (this.config.cache.enabled) {
        await cacheManager.clear();
      }

      if (this.config.monitoring.enabled) {
        await monitoring.flush();
      }

      this.initialized = false;
      console.log('✅ Systems shutdown complete');
    } catch (error) {
      console.error('❌ Error during shutdown:', error);
      throw error;
    }
  }

  /**
   * Check if systems are initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }
}

// Create singleton instance
export const systemManager = new SystemManager();

// Export convenience functions
export const initializeSystems = (config?: Partial<SystemConfig>) => {
  if (config) {
    systemManager.updateConfig(config);
  }
  return systemManager.initialize();
};

export const getSystemHealth = () => systemManager.getSystemHealth();
export const getSystemConfig = () => systemManager.getConfig();

// Auto-initialize in browser environment
if (typeof window !== 'undefined') {
  // Initialize systems when the page loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initializeSystems().catch(console.error);
    });
  } else {
    // Document already loaded
    initializeSystems().catch(console.error);
  }
}

export default systemManager;
