/**
 * Memory Management Utilities for RouteMASTER
 * 
 * This module provides utilities to prevent memory leaks in:
 * - Firebase listeners
 * - Map components
 * - Event listeners
 * - Timers and intervals
 */

import { Unsubscribe } from 'firebase/firestore';

/**
 * LRU Cache implementation to prevent unbounded memory growth
 */
export class LRUCache<K, V> {
  private cache = new Map<K, V>();
  private maxSize: number;

  constructor(maxSize: number = 100) {
    this.maxSize = maxSize;
  }

  get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      // Move to end (most recently used)
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxSize) {
      // Remove least recently used
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    this.cache.set(key, value);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }
}

/**
 * Firebase Listener Manager to prevent listener accumulation
 */
export class FirebaseListenerManager {
  private listeners = new Map<string, Unsubscribe>();
  private static instance: FirebaseListenerManager;

  static getInstance(): FirebaseListenerManager {
    if (!FirebaseListenerManager.instance) {
      FirebaseListenerManager.instance = new FirebaseListenerManager();
    }
    return FirebaseListenerManager.instance;
  }

  /**
   * Add a Firebase listener with automatic cleanup
   */
  addListener(key: string, unsubscribe: Unsubscribe): void {
    // Clean up existing listener with same key
    this.removeListener(key);
    this.listeners.set(key, unsubscribe);
  }

  /**
   * Remove a specific listener
   */
  removeListener(key: string): void {
    const unsubscribe = this.listeners.get(key);
    if (unsubscribe) {
      unsubscribe();
      this.listeners.delete(key);
    }
  }

  /**
   * Remove all listeners (useful for component unmount)
   */
  removeAllListeners(): void {
    this.listeners.forEach(unsubscribe => unsubscribe());
    this.listeners.clear();
  }

  /**
   * Get count of active listeners
   */
  getListenerCount(): number {
    return this.listeners.size;
  }

  /**
   * Get all listener keys
   */
  getListenerKeys(): string[] {
    return Array.from(this.listeners.keys());
  }

  /**
   * Cleanup all listeners (alias for removeAllListeners for consistency)
   */
  cleanup(): void {
    this.removeAllListeners();
  }
}

/**
 * Map Component Memory Manager
 */
export class MapMemoryManager {
  private markers: google.maps.marker.AdvancedMarkerElement[] = [];
  private eventListeners: google.maps.MapsEventListener[] = [];
  private directionsRenderer?: google.maps.DirectionsRenderer;
  private map?: google.maps.Map;

  /**
   * Add marker with automatic tracking
   */
  addMarker(marker: google.maps.marker.AdvancedMarkerElement): void {
    this.markers.push(marker);
  }

  /**
   * Add event listener with automatic tracking
   */
  addEventListener(listener: google.maps.MapsEventListener): void {
    this.eventListeners.push(listener);
  }

  /**
   * Set directions renderer
   */
  setDirectionsRenderer(renderer: google.maps.DirectionsRenderer): void {
    this.directionsRenderer = renderer;
  }

  /**
   * Set map instance
   */
  setMap(map: google.maps.Map): void {
    this.map = map;
  }

  /**
   * Clear all markers
   */
  clearMarkers(): void {
    this.markers.forEach(marker => {
      if (marker.map) {
        marker.map = null;
      }
    });
    this.markers = [];
  }

  /**
   * Clear all event listeners
   */
  clearEventListeners(): void {
    this.eventListeners.forEach(listener => {
      google.maps.event.removeListener(listener);
    });
    this.eventListeners = [];
  }

  /**
   * Complete cleanup of all map resources
   */
  cleanup(): void {
    this.clearMarkers();
    this.clearEventListeners();
    
    if (this.directionsRenderer) {
      this.directionsRenderer.setMap(null);
      this.directionsRenderer = undefined;
    }

    // Note: We don't destroy the map itself as it might be reused
    // The map container cleanup should be handled by the component
  }

  /**
   * Get memory usage statistics
   */
  getMemoryStats(): {
    markerCount: number;
    listenerCount: number;
    hasDirectionsRenderer: boolean;
    } {
    return {
      markerCount: this.markers.length,
      listenerCount: this.eventListeners.length,
      hasDirectionsRenderer: !!this.directionsRenderer,
    };
  }
}

/**
 * Timer Manager to prevent timer leaks
 */
export class TimerManager {
  private timers = new Set<NodeJS.Timeout>();
  private intervals = new Set<NodeJS.Timeout>();

  /**
   * Create a managed timeout
   */
  setTimeout(callback: () => void, delay: number): NodeJS.Timeout {
    const timer = setTimeout(() => {
      callback();
      this.timers.delete(timer);
    }, delay);
    this.timers.add(timer);
    return timer;
  }

  /**
   * Create a managed interval
   */
  setInterval(callback: () => void, delay: number): NodeJS.Timeout {
    const interval = setInterval(callback, delay);
    this.intervals.add(interval);
    return interval;
  }

  /**
   * Clear a specific timeout
   */
  clearTimeout(timer: NodeJS.Timeout): void {
    clearTimeout(timer);
    this.timers.delete(timer);
  }

  /**
   * Clear a specific interval
   */
  clearInterval(interval: NodeJS.Timeout): void {
    clearInterval(interval);
    this.intervals.delete(interval);
  }

  /**
   * Clear all timers and intervals
   */
  clearAll(): void {
    this.timers.forEach(timer => clearTimeout(timer));
    this.intervals.forEach(interval => clearInterval(interval));
    this.timers.clear();
    this.intervals.clear();
  }

  /**
   * Get count of active timers
   */
  getActiveCount(): { timers: number; intervals: number } {
    return {
      timers: this.timers.size,
      intervals: this.intervals.size,
    };
  }
}

/**
 * Memory Monitor for development
 */
export class MemoryMonitor {
  private static enabled = process.env.NODE_ENV === 'development';

  /**
   * Log memory usage with context
   */
  static logMemoryUsage(context: string): void {
    if (!this.enabled || !performance.memory) return;

    const memory = performance.memory;
    console.log(`[Memory Monitor] ${context}:`, {
      used: Math.round(memory.usedJSHeapSize / 1024 / 1024) + 'MB',
      total: Math.round(memory.totalJSHeapSize / 1024 / 1024) + 'MB',
      limit: Math.round(memory.jsHeapSizeLimit / 1024 / 1024) + 'MB',
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Check for memory growth
   */
  static checkMemoryGrowth(
    context: string, 
    threshold: number = 50 * 1024 * 1024, // 50MB
  ): boolean {
    if (!this.enabled || !performance.memory) return false;

    const currentUsage = performance.memory.usedJSHeapSize;
    const key = `memory_baseline_${context}`;
    const baseline = (window as any)[key] || currentUsage;
    
    if (!((window as any)[key])) {
      (window as any)[key] = currentUsage;
      return false;
    }

    const growth = currentUsage - baseline;
    if (growth > threshold) {
      console.warn(`[Memory Monitor] Excessive memory growth in ${context}:`, {
        growth: Math.round(growth / 1024 / 1024) + 'MB',
        current: Math.round(currentUsage / 1024 / 1024) + 'MB',
        baseline: Math.round(baseline / 1024 / 1024) + 'MB',
      });
      return true;
    }

    return false;
  }

  /**
   * Force garbage collection if available (development only)
   */
  static forceGC(): void {
    if (!this.enabled) return;
    
    if ((window as any).gc) {
      (window as any).gc();
      console.log('[Memory Monitor] Forced garbage collection');
    }
  }
}

/**
 * React Hook for automatic memory management
 */
export function useMemoryManager() {
  const listenerManager = FirebaseListenerManager.getInstance();
  const mapManager = new MapMemoryManager();
  const timerManager = new TimerManager();

  // Cleanup function for React components
  const cleanup = () => {
    listenerManager.removeAllListeners();
    mapManager.cleanup();
    timerManager.clearAll();
    MemoryMonitor.logMemoryUsage('Component Cleanup');
  };

  return {
    listenerManager,
    mapManager,
    timerManager,
    cleanup,
    logMemory: (context: string) => MemoryMonitor.logMemoryUsage(context),
    checkMemoryGrowth: (context: string, threshold?: number) => 
      MemoryMonitor.checkMemoryGrowth(context, threshold),
  };
}

/**
 * Distance calculation cache to prevent repeated calculations
 */
export class DistanceCache {
  private static instance: DistanceCache;
  private cache = new LRUCache<string, number>(1000); // Cache up to 1000 distance calculations

  static getInstance(): DistanceCache {
    if (!DistanceCache.instance) {
      DistanceCache.instance = new DistanceCache();
    }
    return DistanceCache.instance;
  }

  /**
   * Get cached distance or calculate and cache
   */
  getDistance(
    lat1: number, 
    lng1: number, 
    lat2: number, 
    lng2: number,
    calculator: (lat1: number, lng1: number, lat2: number, lng2: number) => number,
  ): number {
    const key = `${lat1.toFixed(6)},${lng1.toFixed(6)}-${lat2.toFixed(6)},${lng2.toFixed(6)}`;
    
    let distance = this.cache.get(key);
    if (distance === undefined) {
      distance = calculator(lat1, lng1, lat2, lng2);
      this.cache.set(key, distance);
    }
    
    return distance;
  }

  /**
   * Clear the distance cache
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; maxSize: number } {
    return {
      size: this.cache.size(),
      maxSize: 1000,
    };
  }
}