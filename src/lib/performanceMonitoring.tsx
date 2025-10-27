'use client';

// Performance monitoring and Core Web Vitals tracking
import React from 'react';
import { onCLS, onINP, onFCP, onLCP, onTTFB, Metric } from 'web-vitals';

interface PerformanceMetrics {
  // Core Web Vitals
  cls?: number; // Cumulative Layout Shift
  inp?: number; // Interaction to Next Paint
  lcp?: number; // Largest Contentful Paint
  fcp?: number; // First Contentful Paint
  ttfb?: number; // Time to First Byte
  
  // Custom metrics
  componentRenderTime?: number;
  routeChangeTime?: number;
  apiResponseTime?: number;
  memoryUsage?: number;
  
  // Context
  userAgent?: string;
  connectionType?: string;
  timestamp: number;
  route: string;
  userId?: string;
}

class PerformanceMonitor {
  private metrics: PerformanceMetrics[] = [];
  private observers: PerformanceObserver[] = [];
  private isEnabled: boolean = true;

  constructor() {
    this.initializeWebVitals();
    this.initializeCustomMetrics();
  }

  private initializeWebVitals() {
    if (typeof window === 'undefined') return;

    // Core Web Vitals
    onCLS(this.handleMetric.bind(this, 'cls'));
    onINP(this.handleMetric.bind(this, 'inp'));
    onFCP(this.handleMetric.bind(this, 'fcp'));
    onLCP(this.handleMetric.bind(this, 'lcp'));
    onTTFB(this.handleMetric.bind(this, 'ttfb'));
  }

  private handleMetric(metricName: keyof PerformanceMetrics, metric: Metric) {
    if (!this.isEnabled) return;

    const currentMetrics: PerformanceMetrics = {
      [metricName]: metric.value,
      timestamp: Date.now(),
      route: window.location.pathname,
      userAgent: navigator.userAgent,
      connectionType: this.getConnectionType(),
    };

    this.metrics.push(currentMetrics);
    this.reportMetric(metricName, metric.value);
  }

  private initializeCustomMetrics() {
    if (typeof window === 'undefined') return;

    // Monitor long tasks
    if ('PerformanceObserver' in window) {
      const longTaskObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) { // Tasks longer than 50ms
            console.warn('Long task detected:', entry.duration + 'ms');
            this.trackCustomMetric('longTask', entry.duration);
          }
        }
      });

      try {
        longTaskObserver.observe({ entryTypes: ['longtask'] });
        this.observers.push(longTaskObserver);
      } catch (e) {
        console.warn('Long task observer not supported');
      }

      // Monitor layout shifts
      const layoutShiftObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            this.trackCustomMetric('layoutShift', (entry as any).value);
          }
        }
      });

      try {
        layoutShiftObserver.observe({ entryTypes: ['layout-shift'] });
        this.observers.push(layoutShiftObserver);
      } catch (e) {
        console.warn('Layout shift observer not supported');
      }
    }

    // Monitor memory usage
    this.startMemoryMonitoring();
  }

  private getConnectionType(): string {
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    return connection ? connection.effectiveType || 'unknown' : 'unknown';
  }

  private startMemoryMonitoring() {
    if ('memory' in performance) {
      setInterval(() => {
        const memory = (performance as any).memory;
        this.trackCustomMetric('memoryUsage', memory.usedJSHeapSize / memory.jsHeapSizeLimit);
      }, 30000); // Every 30 seconds
    }
  }

  // Public methods
  public trackCustomMetric(name: string, value: number, context?: Record<string, any>) {
    if (!this.isEnabled) return;

    const metric: PerformanceMetrics = {
      [name]: value,
      timestamp: Date.now(),
      route: typeof window !== 'undefined' ? window.location.pathname : '',
      ...context,
    };

    this.metrics.push(metric);
    this.reportMetric(name, value);
  }

  public trackComponentRender(componentName: string, renderTime: number) {
    this.trackCustomMetric('componentRenderTime', renderTime, { componentName });
  }

  public trackRouteChange(from: string, to: string, duration: number) {
    this.trackCustomMetric('routeChangeTime', duration, { from, to });
  }

  public trackApiCall(endpoint: string, duration: number, status: number) {
    this.trackCustomMetric('apiResponseTime', duration, { endpoint, status });
  }

  public startTiming(label: string): () => void {
    const startTime = performance.now();
    return () => {
      const duration = performance.now() - startTime;
      this.trackCustomMetric(`timing_${label}`, duration);
      return duration;
    };
  }

  public measureAsync<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const startTime = performance.now();
    return fn().finally(() => {
      const duration = performance.now() - startTime;
      this.trackCustomMetric(`async_${label}`, duration);
    });
  }

  private reportMetric(name: string, value: number) {
    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.log(`Performance metric - ${name}:`, value);
    }

    // Report to analytics service (implement based on your needs)
    this.sendToAnalytics(name, value);
  }

  private sendToAnalytics(name: string, value: number) {
    // Example: Send to Google Analytics, Firebase Analytics, or custom endpoint
    if (typeof gtag !== 'undefined') {
      gtag('event', 'performance_metric', {
        metric_name: name,
        metric_value: value,
        custom_parameter: true,
      });
    }

    // Example: Send to custom endpoint
    if (process.env.NODE_ENV === 'production') {
      fetch('/api/analytics/performance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metric: name, value, timestamp: Date.now() }),
      }).catch(() => {}); // Silently fail
    }
  }

  public getMetrics(): PerformanceMetrics[] {
    return [...this.metrics];
  }

  public getAverageMetric(metricName: keyof PerformanceMetrics): number {
    const values = this.metrics
      .map(m => m[metricName])
      .filter((v): v is number => typeof v === 'number');
    
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  }

  public getPerformanceScore(): number {
    const lcp = this.getAverageMetric('lcp');
    const inp = this.getAverageMetric('inp');
    const cls = this.getAverageMetric('cls');

    // Simplified scoring based on Core Web Vitals thresholds
    let score = 100;
    
    if (lcp > 4000) score -= 30; // Poor LCP
    else if (lcp > 2500) score -= 15; // Needs improvement
    
    if (inp > 500) score -= 30; // Poor INP
    else if (inp > 200) score -= 15; // Needs improvement
    
    if (cls > 0.25) score -= 30; // Poor CLS
    else if (cls > 0.1) score -= 15; // Needs improvement

    return Math.max(0, score);
  }

  public generateReport(): string {
    const score = this.getPerformanceScore();
    const metrics = {
      lcp: this.getAverageMetric('lcp'),
      inp: this.getAverageMetric('inp'),
      cls: this.getAverageMetric('cls'),
      fcp: this.getAverageMetric('fcp'),
      ttfb: this.getAverageMetric('ttfb'),
    };

    return `
Performance Report
==================
Overall Score: ${score}/100

Core Web Vitals:
- Largest Contentful Paint: ${metrics.lcp.toFixed(2)}ms
- Interaction to Next Paint: ${metrics.inp.toFixed(2)}ms
- Cumulative Layout Shift: ${metrics.cls.toFixed(3)}
- First Contentful Paint: ${metrics.fcp.toFixed(2)}ms
- Time to First Byte: ${metrics.ttfb.toFixed(2)}ms

Total Metrics Collected: ${this.metrics.length}
    `.trim();
  }

  public enable() {
    this.isEnabled = true;
  }

  public disable() {
    this.isEnabled = false;
  }

  public cleanup() {
    this.observers.forEach(observer => observer.disconnect());
    this.observers = [];
    this.metrics = [];
  }
}

// React hook for performance monitoring
export function usePerformanceMonitoring() {
  const monitor = React.useMemo(() => new PerformanceMonitor(), []);

  React.useEffect(() => {
    return () => monitor.cleanup();
  }, [monitor]);

  return {
    trackMetric: monitor.trackCustomMetric.bind(monitor),
    trackComponentRender: monitor.trackComponentRender.bind(monitor),
    trackRouteChange: monitor.trackRouteChange.bind(monitor),
    trackApiCall: monitor.trackApiCall.bind(monitor),
    startTiming: monitor.startTiming.bind(monitor),
    measureAsync: monitor.measureAsync.bind(monitor),
    getMetrics: monitor.getMetrics.bind(monitor),
    getPerformanceScore: monitor.getPerformanceScore.bind(monitor),
    generateReport: monitor.generateReport.bind(monitor),
  };
}

// Component wrapper for automatic render time tracking
export function withPerformanceTracking<P extends object>(
  Component: React.ComponentType<P>,
  componentName: string,
) {
  return React.forwardRef<any, P>((props, ref) => {
    const { trackComponentRender } = usePerformanceMonitoring();
    const renderStartTime = React.useRef(performance.now());

    React.useEffect(() => {
      const renderTime = performance.now() - renderStartTime.current;
      trackComponentRender(componentName, renderTime);
    });

    return <Component {...props} ref={ref} />;
  });
}

// Global performance monitor instance
export const performanceMonitor = new PerformanceMonitor();

// Initialize performance monitoring
export function initializePerformanceMonitoring() {
  if (typeof window !== 'undefined') {
    // Track route changes
    let currentPath = window.location.pathname;
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    const trackRouteChange = (newPath: string) => {
      const startTime = performance.now();
      setTimeout(() => {
        const duration = performance.now() - startTime;
        performanceMonitor.trackRouteChange(currentPath, newPath, duration);
        currentPath = newPath;
      }, 0);
    };

    history.pushState = function(...args) {
      originalPushState.apply(this, args);
      trackRouteChange(window.location.pathname);
    };

    history.replaceState = function(...args) {
      originalReplaceState.apply(this, args);
      trackRouteChange(window.location.pathname);
    };

    window.addEventListener('popstate', () => {
      trackRouteChange(window.location.pathname);
    });

    // Track unhandled errors
    window.addEventListener('error', (event) => {
      performanceMonitor.trackCustomMetric('jsError', 1, {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
      });
    });

    // Track unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      performanceMonitor.trackCustomMetric('unhandledRejection', 1, {
        reason: event.reason?.toString(),
      });
    });
  }
}