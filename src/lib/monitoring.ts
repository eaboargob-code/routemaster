// src/lib/monitoring.ts
import { getAnalytics, logEvent, setUserId, setUserProperties } from 'firebase/analytics';
import { getPerformance, trace } from 'firebase/performance';
import { app } from './firebase';
import { errorHandler, ErrorCategory, ErrorSeverity } from './errorHandler';
import { featureFlags } from '@/config/featureFlags';

export interface PerformanceMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  context?: Record<string, any>;
}

export interface UserAction {
  action: string;
  category: string;
  label?: string;
  value?: number;
  context?: Record<string, any>;
}

export interface CustomEvent {
  name: string;
  parameters?: Record<string, any>;
}

export interface MonitoringConfig {
  enablePerformanceTracking?: boolean;
  enableUserTracking?: boolean;
  sampleRate?: number;
  environment?: string;
}

class MonitoringService {
  private static instance: MonitoringService;
  private analytics: any = null;
  private performance: any = null;
  private isInitialized = false;
  private metricsQueue: PerformanceMetric[] = [];
  private actionsQueue: UserAction[] = [];
  private config: MonitoringConfig = {
    enablePerformanceTracking: true,
    enableUserTracking: true,
    sampleRate: 1.0,
    environment: 'development',
  };

  private constructor() {
    this.initializeInternal();
  }

  static getInstance(): MonitoringService {
    if (!MonitoringService.instance) {
      MonitoringService.instance = new MonitoringService();
    }
    return MonitoringService.instance;
  }



  private processQueuedData(): void {
    // Process queued metrics
    this.metricsQueue.forEach(metric => {
      this.trackPerformanceMetric(metric.name, metric.value, metric.unit, metric.context);
    });
    this.metricsQueue = [];

    // Process queued actions
    this.actionsQueue.forEach(action => {
      this.trackUserAction(action.action, action.category, action.label, action.value, action.context);
    });
    this.actionsQueue = [];
  }

  // User identification and properties
  setUser(userId: string, properties?: Record<string, any>): void {
    try {
      if (!this.isInitialized || !featureFlags.performanceMonitoring || !this.analytics) {
        return;
      }

      setUserId(this.analytics, userId);
      
      if (properties) {
        setUserProperties(this.analytics, properties);
      }
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'set_user', userId },
      );
    }
  }

  // Track custom events
  trackEvent(event: CustomEvent): void {
    try {
      if (!this.isInitialized || !featureFlags.performanceMonitoring || !this.analytics) {
        return;
      }

      logEvent(this.analytics, event.name, event.parameters);
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'track_event', eventName: event.name },
      );
    }
  }

  // Track user actions
  trackUserAction(
    action: string,
    category: string,
    label?: string,
    value?: number,
    context?: Record<string, any>,
  ): void {
    try {
      if (!this.isInitialized || !featureFlags.performanceMonitoring || !this.analytics) {
        if (!this.isInitialized) {
          this.actionsQueue.push({ action, category, label, value, context });
        }
        return;
      }

      const eventParams: Record<string, any> = {
        event_category: category,
        event_label: label,
        value: value,
        ...context,
      };

      logEvent(this.analytics, action, eventParams);
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'track_user_action', userAction: action },
      );
    }
  }

  // Track performance metrics
  trackPerformanceMetric(
    name: string,
    value: number,
    unit: string = 'ms',
    context?: Record<string, any>,
  ): void {
    try {
      if (!this.isInitialized) {
        this.metricsQueue.push({ name, value, unit, timestamp: Date.now(), context });
        return;
      }

      // Log to Firebase Analytics
      logEvent(this.analytics, 'performance_metric', {
        metric_name: name,
        metric_value: value,
        metric_unit: unit,
        ...context,
      });

      // Also log to console in development
      if (process.env.NODE_ENV === 'development') {
        console.log(`⚡ Performance: ${name} = ${value}${unit}`, context);
      }
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'track_performance', metricName: name },
      );
    }
  }

  // Create performance trace
  createTrace(name: string): any {
    try {
      if (!this.isInitialized || !this.performance) {
        return {
          start: () => {},
          stop: () => {},
          putAttribute: () => {},
          putMetric: () => {},
        };
      }

      return trace(this.performance, name);
    } catch (error) {
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.LOW,
        { action: 'create_trace', traceName: name },
      );
      
      // Return mock trace object
      return {
        start: () => {},
        stop: () => {},
        putAttribute: () => {},
        putMetric: () => {},
      };
    }
  }

  // Track page views
  trackPageView(pageName: string, additionalParams?: Record<string, any>): void {
    this.trackEvent({
      name: 'page_view',
      parameters: {
        page_title: pageName,
        page_location: window.location.href,
        ...additionalParams,
      },
    });
  }

  // Track feature usage
  trackFeatureUsage(feature: string, context?: Record<string, any>): void {
    this.trackUserAction('feature_used', 'engagement', feature, 1, context);
  }

  // Track errors (integration with error handler)
  trackError(errorId: string, category: string, severity: string, context?: Record<string, any>): void {
    this.trackEvent({
      name: 'error_occurred',
      parameters: {
        error_id: errorId,
        error_category: category,
        error_severity: severity,
        ...context,
      },
    });
  }

  // Track business metrics
  trackBusinessMetric(metric: string, value: number, context?: Record<string, any>): void {
    this.trackEvent({
      name: 'business_metric',
      parameters: {
        metric_name: metric,
        metric_value: value,
        ...context,
      },
    });
  }

  // RouteMAster specific tracking methods
  trackTripEvent(eventType: string, tripId: string, context?: Record<string, any>): void {
    this.trackUserAction('trip_event', 'trip_management', eventType, 1, {
      trip_id: tripId,
      ...context,
    });
  }

  trackQRScan(success: boolean, studentId?: string, context?: Record<string, any>): void {
    this.trackUserAction('qr_scan', 'scanning', success ? 'success' : 'failure', 1, {
      student_id: studentId,
      ...context,
    });
  }

  trackLocationUpdate(accuracy: number, context?: Record<string, any>): void {
    this.trackPerformanceMetric('location_accuracy', accuracy, 'meters', context);
  }

  trackRouteOptimization(duration: number, studentCount: number): void {
    this.trackPerformanceMetric('route_optimization_duration', duration, 'ms', {
      student_count: studentCount,
    });
  }

  trackCachePerformance(cacheType: string, hitRate: number): void {
    this.trackPerformanceMetric('cache_hit_rate', hitRate * 100, 'percent', {
      cache_type: cacheType,
    });
  }

  // Network performance tracking
  trackNetworkRequest(url: string, duration: number, success: boolean): void {
    this.trackPerformanceMetric('network_request_duration', duration, 'ms', {
      url: url,
      success: success,
    });
  }

  // Memory usage tracking
  trackMemoryUsage(): void {
    if ('memory' in performance) {
      const memory = (performance as any).memory;
      this.trackPerformanceMetric('memory_used', memory.usedJSHeapSize, 'bytes');
      this.trackPerformanceMetric('memory_total', memory.totalJSHeapSize, 'bytes');
    }
  }

  // Session tracking
  startSession(): void {
    this.trackEvent({
      name: 'session_start',
      parameters: {
        timestamp: Date.now(),
      },
    });
  }

  endSession(duration: number): void {
    this.trackEvent({
      name: 'session_end',
      parameters: {
        session_duration: duration,
        timestamp: Date.now(),
      },
    });
  }

  // Initialize with configuration
  async initialize(config?: MonitoringConfig): Promise<void> {
    if (config) {
      this.config = { ...this.config, ...config };
    }
    
    if (!this.isInitialized) {
      await this.initializeInternal();
    }
  }

  private async initializeInternal(): Promise<void> {
    try {
      // Only initialize in browser environment
      if (typeof window === 'undefined') {
        return;
      }

      // Initialize Firebase Analytics only if performance monitoring is enabled
      if (featureFlags.performanceMonitoring) {
        this.analytics = getAnalytics(app);
      }
      
      // Initialize Firebase Performance
      this.performance = getPerformance(app);
      
      this.isInitialized = true;
      
      // Process any queued metrics
      this.processQueuedData();
      
      console.log('📊 Monitoring service initialized');
    } catch (error) {
      console.error('Failed to initialize monitoring:', error);
      errorHandler.handleError(
        error as Error,
        ErrorCategory.UNKNOWN,
        ErrorSeverity.HIGH,
        { action: 'initialize_monitoring' },
      );
    }
  }

  // Check if monitoring is healthy
  isHealthy(): boolean {
    return this.isInitialized && this.analytics !== null;
  }

  // Flush any pending data
  async flush(): Promise<void> {
    // Process any remaining queued data
    this.processQueuedData();
    
    // In a real implementation, you might want to ensure all data is sent
    return Promise.resolve();
  }
}

// Export singleton instance
export const monitoring = MonitoringService.getInstance();

// Performance measurement decorator
export function measurePerformance<T extends (...args: any[]) => any>(
  name: string,
  fn: T,
): T {
  return ((...args: any[]) => {
    const start = performance.now();
    
    try {
      const result = fn(...args);
      
      // Handle both sync and async functions
      if (result instanceof Promise) {
        return result.finally(() => {
          const duration = performance.now() - start;
          monitoring.trackPerformanceMetric(name, duration);
        });
      } else {
        const duration = performance.now() - start;
        monitoring.trackPerformanceMetric(name, duration);
        return result;
      }
    } catch (error) {
      const duration = performance.now() - start;
      monitoring.trackPerformanceMetric(name, duration, 'ms', { error: true });
      throw error;
    }
  }) as T;
}

// Trace decorator for async functions
export function traced(traceName: string) {
  return function <T extends (...args: any[]) => Promise<any>>(
    target: any,
    propertyName: string,
    descriptor: TypedPropertyDescriptor<T>,
  ) {
    const method = descriptor.value!;
    
    descriptor.value = (async function (this: any, ...args: any[]) {
      const trace = monitoring.createTrace(traceName);
      trace.start();
      
      try {
        const result = await method.apply(this, args);
        trace.stop();
        return result;
      } catch (error) {
        trace.putAttribute('error', 'true');
        trace.stop();
        throw error;
      }
    }) as T;
  };
}
