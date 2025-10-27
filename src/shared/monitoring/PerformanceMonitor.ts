/**
 * Performance Monitoring System
 * Tracks application performance metrics, database queries, component rendering, and user interactions
 */

export interface PerformanceMetric {
  id: string;
  name: string;
  category: 'database' | 'component' | 'route' | 'network' | 'user_interaction';
  startTime: number;
  endTime?: number;
  duration?: number;
  metadata?: Record<string, any>;
  success: boolean;
  error?: string;
}

export interface PerformanceStats {
  totalMetrics: number;
  averageDuration: number;
  successRate: number;
  errorCount: number;
  slowestOperations: PerformanceMetric[];
  categoryStats: Record<string, {
    count: number;
    averageDuration: number;
    successRate: number;
  }>;
}

export interface PerformanceThresholds {
  database: number; // ms
  component: number; // ms
  route: number; // ms
  network: number; // ms
  user_interaction: number; // ms
}

class PerformanceMonitorService {
  private metrics: Map<string, PerformanceMetric> = new Map();
  private completedMetrics: PerformanceMetric[] = [];
  private maxStoredMetrics = 1000;
  private isEnabled = true;
  
  private thresholds: PerformanceThresholds = {
    database: 500,
    component: 100,
    route: 2000,
    network: 1000,
    user_interaction: 200,
  };

  private listeners: Array<(metric: PerformanceMetric) => void> = [];

  constructor() {
    // Enable performance monitoring in development and staging
    this.isEnabled = process.env.NODE_ENV !== 'production' || 
                     process.env.NEXT_PUBLIC_ENABLE_PERFORMANCE_MONITORING === 'true';
    
    if (this.isEnabled) {
      this.setupPerformanceObserver();
    }
  }

  /**
   * Start tracking a performance metric
   */
  startMetric(
    name: string, 
    category: PerformanceMetric['category'], 
    metadata?: Record<string, any>,
  ): string {
    if (!this.isEnabled) return '';

    const id = `${category}_${name}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const metric: PerformanceMetric = {
      id,
      name,
      category,
      startTime: performance.now(),
      metadata,
      success: true,
    };

    this.metrics.set(id, metric);
    return id;
  }

  /**
   * End tracking a performance metric
   */
  endMetric(id: string, success = true, error?: string): PerformanceMetric | null {
    if (!this.isEnabled || !id) return null;

    const metric = this.metrics.get(id);
    if (!metric) return null;

    const endTime = performance.now();
    const duration = endTime - metric.startTime;

    const completedMetric: PerformanceMetric = {
      ...metric,
      endTime,
      duration,
      success,
      error,
    };

    this.metrics.delete(id);
    this.addCompletedMetric(completedMetric);

    // Check if metric exceeds threshold
    this.checkThreshold(completedMetric);

    // Notify listeners
    this.notifyListeners(completedMetric);

    return completedMetric;
  }

  /**
   * Track a complete operation
   */
  async trackOperation<T>(
    name: string,
    category: PerformanceMetric['category'],
    operation: () => Promise<T>,
    metadata?: Record<string, any>,
  ): Promise<T> {
    const metricId = this.startMetric(name, category, metadata);
    
    try {
      const result = await operation();
      this.endMetric(metricId, true);
      return result;
    } catch (error) {
      this.endMetric(metricId, false, error instanceof Error ? error.message : 'Unknown error');
      throw error;
    }
  }

  /**
   * Track a synchronous operation
   */
  trackSync<T>(
    name: string,
    category: PerformanceMetric['category'],
    operation: () => T,
    metadata?: Record<string, any>,
  ): T {
    const metricId = this.startMetric(name, category, metadata);
    
    try {
      const result = operation();
      this.endMetric(metricId, true);
      return result;
    } catch (error) {
      this.endMetric(metricId, false, error instanceof Error ? error.message : 'Unknown error');
      throw error;
    }
  }

  /**
   * Get performance statistics
   */
  getStats(timeWindow?: number): PerformanceStats {
    const now = Date.now();
    const windowStart = timeWindow ? now - timeWindow : 0;
    
    const relevantMetrics = this.completedMetrics.filter(
      metric => !timeWindow || (metric.startTime >= windowStart),
    );

    if (relevantMetrics.length === 0) {
      return {
        totalMetrics: 0,
        averageDuration: 0,
        successRate: 0,
        errorCount: 0,
        slowestOperations: [],
        categoryStats: {},
      };
    }

    const totalDuration = relevantMetrics.reduce((sum, metric) => sum + (metric.duration || 0), 0);
    const successCount = relevantMetrics.filter(metric => metric.success).length;
    const errorCount = relevantMetrics.length - successCount;

    // Get slowest operations
    const slowestOperations = [...relevantMetrics]
      .sort((a, b) => (b.duration || 0) - (a.duration || 0))
      .slice(0, 10);

    // Calculate category stats
    const categoryStats: Record<string, any> = {};
    const categories = [...new Set(relevantMetrics.map(m => m.category))];
    
    categories.forEach(category => {
      const categoryMetrics = relevantMetrics.filter(m => m.category === category);
      const categoryDuration = categoryMetrics.reduce((sum, m) => sum + (m.duration || 0), 0);
      const categorySuccess = categoryMetrics.filter(m => m.success).length;
      
      categoryStats[category] = {
        count: categoryMetrics.length,
        averageDuration: categoryDuration / categoryMetrics.length,
        successRate: (categorySuccess / categoryMetrics.length) * 100,
      };
    });

    return {
      totalMetrics: relevantMetrics.length,
      averageDuration: totalDuration / relevantMetrics.length,
      successRate: (successCount / relevantMetrics.length) * 100,
      errorCount,
      slowestOperations,
      categoryStats,
    };
  }

  /**
   * Get metrics by category
   */
  getMetricsByCategory(category: PerformanceMetric['category'], limit = 50): PerformanceMetric[] {
    return this.completedMetrics
      .filter(metric => metric.category === category)
      .slice(-limit);
  }

  /**
   * Clear all stored metrics
   */
  clearMetrics(): void {
    this.completedMetrics = [];
    this.metrics.clear();
  }

  /**
   * Add a listener for performance metrics
   */
  addListener(listener: (metric: PerformanceMetric) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Update performance thresholds
   */
  updateThresholds(newThresholds: Partial<PerformanceThresholds>): void {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }

  /**
   * Get current thresholds
   */
  getThresholds(): PerformanceThresholds {
    return { ...this.thresholds };
  }

  /**
   * Export metrics for analysis
   */
  exportMetrics(): PerformanceMetric[] {
    return [...this.completedMetrics];
  }

  private addCompletedMetric(metric: PerformanceMetric): void {
    this.completedMetrics.push(metric);
    
    // Keep only the most recent metrics
    if (this.completedMetrics.length > this.maxStoredMetrics) {
      this.completedMetrics = this.completedMetrics.slice(-this.maxStoredMetrics);
    }
  }

  private checkThreshold(metric: PerformanceMetric): void {
    const threshold = this.thresholds[metric.category];
    if (metric.duration && metric.duration > threshold) {
      console.warn(`Performance threshold exceeded for ${metric.category}:${metric.name}`, {
        duration: metric.duration,
        threshold,
        metric,
      });
    }
  }

  private notifyListeners(metric: PerformanceMetric): void {
    this.listeners.forEach(listener => {
      try {
        listener(metric);
      } catch (error) {
        console.error('Error in performance metric listener:', error);
      }
    });
  }

  private setupPerformanceObserver(): void {
    if (typeof window !== 'undefined' && 'PerformanceObserver' in window) {
      try {
        const observer = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          entries.forEach(entry => {
            if (entry.entryType === 'navigation') {
              this.trackNavigationTiming(entry as PerformanceNavigationTiming);
            } else if (entry.entryType === 'resource') {
              this.trackResourceTiming(entry as PerformanceResourceTiming);
            }
          });
        });

        observer.observe({ entryTypes: ['navigation', 'resource'] });
      } catch (error) {
        console.warn('Performance Observer not supported:', error);
      }
    }
  }

  private trackNavigationTiming(entry: PerformanceNavigationTiming): void {
    const metric: PerformanceMetric = {
      id: `navigation_${Date.now()}`,
      name: 'page_load',
      category: 'route',
      startTime: entry.startTime,
      endTime: entry.loadEventEnd,
      duration: entry.loadEventEnd - entry.startTime,
      success: true,
      metadata: {
        domContentLoaded: entry.domContentLoadedEventEnd - entry.startTime,
        firstPaint: entry.responseEnd - entry.startTime,
        type: entry.type,
      },
    };

    this.addCompletedMetric(metric);
  }

  private trackResourceTiming(entry: PerformanceResourceTiming): void {
    // Only track significant resources
    if (entry.duration < 10) return;

    const metric: PerformanceMetric = {
      id: `resource_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: entry.name.split('/').pop() || 'unknown',
      category: 'network',
      startTime: entry.startTime,
      endTime: entry.responseEnd,
      duration: entry.duration,
      success: true,
      metadata: {
        url: entry.name,
        size: entry.transferSize,
        type: entry.initiatorType,
      },
    };

    this.addCompletedMetric(metric);
  }
}

// Global performance monitor instance
let performanceMonitor: PerformanceMonitorService | null = null;

export function getPerformanceMonitor(): PerformanceMonitorService {
  if (!performanceMonitor) {
    performanceMonitor = new PerformanceMonitorService();
  }
  return performanceMonitor;
}

// Convenience functions
export const startMetric = (name: string, category: PerformanceMetric['category'], metadata?: Record<string, any>) => 
  getPerformanceMonitor().startMetric(name, category, metadata);

export const endMetric = (id: string, success = true, error?: string) => 
  getPerformanceMonitor().endMetric(id, success, error);

export const trackOperation = <T>(
  name: string,
  category: PerformanceMetric['category'],
  operation: () => Promise<T>,
  metadata?: Record<string, any>,
) => getPerformanceMonitor().trackOperation(name, category, operation, metadata);

export const trackSync = <T>(
  name: string,
  category: PerformanceMetric['category'],
  operation: () => T,
  metadata?: Record<string, any>,
) => getPerformanceMonitor().trackSync(name, category, operation, metadata);

// React Hook for performance monitoring
export function usePerformanceMonitor() {
  const monitor = getPerformanceMonitor();
  
  return {
    startMetric: monitor.startMetric.bind(monitor),
    endMetric: monitor.endMetric.bind(monitor),
    trackOperation: monitor.trackOperation.bind(monitor),
    trackSync: monitor.trackSync.bind(monitor),
    getStats: monitor.getStats.bind(monitor),
    clearMetrics: monitor.clearMetrics.bind(monitor),
    addListener: monitor.addListener.bind(monitor),
  };
}
