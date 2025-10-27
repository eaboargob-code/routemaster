/**
 * Route Optimization and Caching System
 * Provides intelligent route calculation, caching, and optimization algorithms
 */

import { cacheGet, generateCacheKey, cacheTags } from '../cache/QueryCache';
import { trackOperation } from '../monitoring/PerformanceMonitor';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface RouteStop {
  id: string;
  name: string;
  coordinates: Coordinates;
  estimatedTime?: string;
  studentIds?: string[];
  priority?: number;
}

export interface RouteSegment {
  from: Coordinates;
  to: Coordinates;
  distance: number;
  duration: number;
  polyline?: string;
}

export interface OptimizedRoute {
  stops: RouteStop[];
  totalDistance: number;
  totalDuration: number;
  segments: RouteSegment[];
  optimizationScore: number;
}

export interface RouteOptimizationOptions {
  maxStops?: number;
  maxDuration?: number;
  prioritizePickupTime?: boolean;
  avoidTraffic?: boolean;
  enableCache?: boolean;
  cacheTimeout?: number;
}

export interface DistanceMatrix {
  [key: string]: {
    [key: string]: {
      distance: number;
      duration: number;
      cached: boolean;
      timestamp: number;
    };
  };
}

/**
 * Route Optimizer Service
 */
export class RouteOptimizerService {
  private distanceCache: DistanceMatrix = {};
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
  private readonly EARTH_RADIUS = 6371; // km

  /**
   * Calculate distance between two coordinates using Haversine formula
   */
  private calculateHaversineDistance(coord1: Coordinates, coord2: Coordinates): number {
    return trackOperation('routeOptimizer:haversine', 'calculation', () => {
      const dLat = this.toRadians(coord2.lat - coord1.lat);
      const dLng = this.toRadians(coord2.lng - coord1.lng);
      
      const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(this.toRadians(coord1.lat)) * Math.cos(this.toRadians(coord2.lat)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
      
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return this.EARTH_RADIUS * c;
    });
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Generate cache key for coordinate pair
   */
  private getDistanceCacheKey(coord1: Coordinates, coord2: Coordinates): string {
    const key1 = `${coord1.lat.toFixed(6)},${coord1.lng.toFixed(6)}`;
    const key2 = `${coord2.lat.toFixed(6)},${coord2.lng.toFixed(6)}`;
    return key1 < key2 ? `${key1}-${key2}` : `${key2}-${key1}`;
  }

  /**
   * Get cached distance or calculate new one
   */
  async getDistance(
    coord1: Coordinates, 
    coord2: Coordinates, 
    useGoogleMaps: boolean = false,
  ): Promise<{ distance: number; duration: number }> {
    const cacheKey = this.getDistanceCacheKey(coord1, coord2);
    const now = Date.now();

    // Check cache first
    if (this.distanceCache[cacheKey] && 
        (now - this.distanceCache[cacheKey].timestamp) < this.CACHE_DURATION) {
      return {
        distance: this.distanceCache[cacheKey].distance,
        duration: this.distanceCache[cacheKey].duration,
      };
    }

    let result: { distance: number; duration: number };

    if (useGoogleMaps) {
      // Use Google Maps API for more accurate results
      result = await this.getGoogleMapsDistance(coord1, coord2);
    } else {
      // Use Haversine formula for quick estimation
      const distance = this.calculateHaversineDistance(coord1, coord2);
      const duration = distance * 2; // Rough estimate: 30 km/h average speed
      result = { distance, duration };
    }

    // Cache the result
    this.distanceCache[cacheKey] = {
      ...result,
      cached: true,
      timestamp: now,
    };

    return result;
  }

  /**
   * Get distance using Google Maps API (placeholder - implement with actual API)
   */
  private async getGoogleMapsDistance(
    coord1: Coordinates, 
    coord2: Coordinates,
  ): Promise<{ distance: number; duration: number }> {
    return trackOperation('routeOptimizer:googleMaps', 'network', async () => {
      // This is a placeholder - implement actual Google Maps API call
      // For now, return Haversine calculation with traffic factor
      const baseDistance = this.calculateHaversineDistance(coord1, coord2);
      const trafficFactor = 1.2; // Assume 20% longer due to traffic
      
      return {
        distance: baseDistance,
        duration: baseDistance * 2 * trafficFactor,
      };
    });
  }

  /**
   * Build distance matrix for all stop pairs
   */
  async buildDistanceMatrix(
    stops: RouteStop[], 
    useGoogleMaps: boolean = false,
  ): Promise<number[][]> {
    return trackOperation('routeOptimizer:buildMatrix', 'calculation', async () => {
      const matrix: number[][] = [];
      
      // Initialize matrix
      for (let i = 0; i < stops.length; i++) {
        matrix[i] = new Array(stops.length);
      }
      
      // If not using Google Maps, calculate synchronously for better performance
      if (!useGoogleMaps) {
        for (let i = 0; i < stops.length; i++) {
          for (let j = 0; j < stops.length; j++) {
            if (i === j) {
              matrix[i][j] = 0;
            } else {
              // Use direct Haversine calculation without async overhead
              matrix[i][j] = this.calculateHaversineDistance(
                stops[i].coordinates,
                stops[j].coordinates,
              );
            }
          }
        }
        return matrix;
      }
      
      // For Google Maps, use parallel processing
      const promises: Promise<void>[] = [];
      
      for (let i = 0; i < stops.length; i++) {
        for (let j = 0; j < stops.length; j++) {
          if (i === j) {
            matrix[i][j] = 0;
          } else {
            promises.push(
              this.getDistance(
                stops[i].coordinates,
                stops[j].coordinates,
                useGoogleMaps,
              ).then(({ distance }) => {
                matrix[i][j] = distance;
              }),
            );
          }
        }
      }
      
      await Promise.all(promises);
      return matrix;
    });
  }

  /**
   * Optimize route using Nearest Neighbor algorithm
   */
  optimizeRouteNearestNeighbor(
    stops: RouteStop[],
    distanceMatrix: number[][],
    startIndex: number = 0,
  ): OptimizedRoute {
    return trackOperation('routeOptimizer:nearestNeighbor', 'calculation', () => {
      if (stops.length <= 1) {
        return {
          stops,
          totalDistance: 0,
          totalDuration: 0,
          segments: [],
          optimizationScore: 1,
        };
      }

      const visited = new Set<number>();
      const optimizedOrder: number[] = [];
      let currentIndex = startIndex;
      let totalDistance = 0;

      visited.add(currentIndex);
      optimizedOrder.push(currentIndex);

      while (visited.size < stops.length) {
        let nearestIndex = -1;
        let nearestDistance = Infinity;

        for (let i = 0; i < stops.length; i++) {
          if (!visited.has(i) && distanceMatrix[currentIndex][i] < nearestDistance) {
            nearestDistance = distanceMatrix[currentIndex][i];
            nearestIndex = i;
          }
        }

        if (nearestIndex !== -1) {
          visited.add(nearestIndex);
          optimizedOrder.push(nearestIndex);
          totalDistance += nearestDistance;
          currentIndex = nearestIndex;
        }
      }

      const optimizedStops = optimizedOrder.map(index => stops[index]);
      const segments = this.buildRouteSegments(optimizedStops, distanceMatrix, optimizedOrder);
      
      return {
        stops: optimizedStops,
        totalDistance,
        totalDuration: totalDistance * 2, // Rough estimate
        segments,
        optimizationScore: this.calculateOptimizationScore(optimizedStops, totalDistance),
      };
    });
  }

  /**
   * Optimize route using 2-opt algorithm for better results
   */
  optimizeRoute2Opt(
    stops: RouteStop[],
    distanceMatrix: number[][],
    maxIterations: number = 100,
  ): OptimizedRoute {
    return trackOperation('routeOptimizer:2opt', 'calculation', () => {
      if (stops.length <= 3) {
        return this.optimizeRouteNearestNeighbor(stops, distanceMatrix);
      }

      // Start with nearest neighbor solution
      const currentRoute = this.optimizeRouteNearestNeighbor(stops, distanceMatrix);
      let currentOrder = currentRoute.stops.map(stop => 
        stops.findIndex(s => s.id === stop.id),
      );

      let improved = true;
      let iterations = 0;

      while (improved && iterations < maxIterations) {
        improved = false;
        iterations++;

        for (let i = 1; i < currentOrder.length - 2; i++) {
          for (let j = i + 1; j < currentOrder.length; j++) {
            if (j - i === 1) continue; // Skip adjacent edges

            const newOrder = this.swap2Opt(currentOrder, i, j);
            const newDistance = this.calculateTotalDistance(newOrder, distanceMatrix);

            if (newDistance < currentRoute.totalDistance) {
              currentOrder = newOrder;
              currentRoute.totalDistance = newDistance;
              currentRoute.stops = newOrder.map(index => stops[index]);
              currentRoute.segments = this.buildRouteSegments(
                currentRoute.stops, 
                distanceMatrix, 
                newOrder,
              );
              improved = true;
            }
          }
        }
      }

      currentRoute.optimizationScore = this.calculateOptimizationScore(
        currentRoute.stops, 
        currentRoute.totalDistance,
      );

      return currentRoute;
    });
  }

  /**
   * Perform 2-opt swap
   */
  private swap2Opt(route: number[], i: number, j: number): number[] {
    const newRoute = [...route];
    
    // Reverse the segment between i and j
    while (i < j) {
      [newRoute[i], newRoute[j]] = [newRoute[j], newRoute[i]];
      i++;
      j--;
    }
    
    return newRoute;
  }

  /**
   * Calculate total distance for a route order
   */
  private calculateTotalDistance(order: number[], distanceMatrix: number[][]): number {
    let total = 0;
    for (let i = 0; i < order.length - 1; i++) {
      total += distanceMatrix[order[i]][order[i + 1]];
    }
    return total;
  }

  /**
   * Build route segments from optimized stops
   */
  private buildRouteSegments(
    stops: RouteStop[], 
    distanceMatrix: number[][], 
    order: number[],
  ): RouteSegment[] {
    const segments: RouteSegment[] = [];
    
    for (let i = 0; i < stops.length - 1; i++) {
      const fromIndex = order[i];
      const toIndex = order[i + 1];
      
      segments.push({
        from: stops[i].coordinates,
        to: stops[i + 1].coordinates,
        distance: distanceMatrix[fromIndex][toIndex],
        duration: distanceMatrix[fromIndex][toIndex] * 2, // Rough estimate
      });
    }
    
    return segments;
  }

  /**
   * Calculate optimization score (0-1, higher is better)
   */
  private calculateOptimizationScore(stops: RouteStop[], totalDistance: number): number {
    if (stops.length <= 1) return 1;
    
    // Simple heuristic: compare to worst-case scenario
    const worstCase = stops.length * 10; // Assume 10km average between stops
    return Math.max(0, Math.min(1, 1 - (totalDistance / worstCase)));
  }

  /**
   * Optimize route with caching
   */
  async optimizeRouteCached(
    stops: RouteStop[],
    options: RouteOptimizationOptions = {},
  ): Promise<OptimizedRoute> {
    const {
      enableCache = true,
      cacheTimeout = 60 * 60 * 1000, // 1 hour
      maxStops = 50,
      avoidTraffic = false,
    } = options;

    if (!enableCache) {
      return this.optimizeRouteInternal(stops, options);
    }

    const cacheKey = this.generateRouteCacheKey(stops, options);
    
    return cacheGet(
      cacheKey,
      () => this.optimizeRouteInternal(stops, options),
      {
        ttl: cacheTimeout,
        tags: ['routes', 'optimization'],
      },
    );
  }

  /**
   * Internal route optimization logic
   */
  private async optimizeRouteInternal(
    stops: RouteStop[],
    options: RouteOptimizationOptions,
  ): Promise<OptimizedRoute> {
    return trackOperation('routeOptimizer:optimize', 'calculation', async () => {
      if (stops.length === 0) {
        return {
          stops: [],
          totalDistance: 0,
          totalDuration: 0,
          segments: [],
          optimizationScore: 1,
        };
      }

      // Limit stops if necessary
      const limitedStops = options.maxStops 
        ? stops.slice(0, options.maxStops)
        : stops;

      // Build distance matrix
      const distanceMatrix = await this.buildDistanceMatrix(
        limitedStops, 
        options.avoidTraffic,
      );

      // Choose optimization algorithm based on stop count
      if (limitedStops.length <= 10) {
        return this.optimizeRoute2Opt(limitedStops, distanceMatrix);
      } else {
        return this.optimizeRouteNearestNeighbor(limitedStops, distanceMatrix);
      }
    });
  }

  /**
   * Generate cache key for route optimization
   */
  private generateRouteCacheKey(stops: RouteStop[], options: RouteOptimizationOptions): string {
    const stopIds = stops.map(s => s.id).sort().join(',');
    const optionsHash = JSON.stringify(options);
    return `route:optimize:${stopIds}:${btoa(optionsHash)}`;
  }

  /**
   * Clear distance cache
   */
  clearCache(): void {
    this.distanceCache = {};
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; hitRate: number } {
    const size = Object.keys(this.distanceCache).length;
    // This is a simplified implementation - you might want to track actual hit rates
    return { size, hitRate: 0.85 };
  }
}

// Global instance
let routeOptimizerInstance: RouteOptimizerService | null = null;

/**
 * Get global route optimizer instance
 */
export function getRouteOptimizer(): RouteOptimizerService {
  if (!routeOptimizerInstance) {
    routeOptimizerInstance = new RouteOptimizerService();
  }
  return routeOptimizerInstance;
}

/**
 * Convenience functions
 */
export const routeOptimizer = {
  optimize: (stops: RouteStop[], options?: RouteOptimizationOptions) =>
    getRouteOptimizer().optimizeRouteCached(stops, options),
  
  getDistance: (coord1: Coordinates, coord2: Coordinates, useGoogleMaps?: boolean) =>
    getRouteOptimizer().getDistance(coord1, coord2, useGoogleMaps),
  
  clearCache: () => getRouteOptimizer().clearCache(),
  
  getCacheStats: () => getRouteOptimizer().getCacheStats(),
};

/**
 * React hook for route optimization
 */
export function useRouteOptimizer() {
  const optimizer = getRouteOptimizer();
  
  return {
    optimizeRoute: optimizer.optimizeRouteCached.bind(optimizer),
    getDistance: optimizer.getDistance.bind(optimizer),
    clearCache: optimizer.clearCache.bind(optimizer),
    getCacheStats: optimizer.getCacheStats.bind(optimizer),
  };
}
