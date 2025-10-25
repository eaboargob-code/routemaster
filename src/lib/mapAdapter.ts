// src/lib/mapAdapter.ts

import { OptimizedStop } from './routeOptimization';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface MarkerConfig {
  id: string;
  position: Coordinates;
  type: 'school' | 'student' | 'driver' | 'stop';
  title?: string;
  content?: string;
  status?: 'pending' | 'boarded' | 'dropped' | 'absent' | 'current';
  onClick?: () => void;
}

export interface RouteConfig {
  waypoints: Coordinates[];
  strokeColor?: string;
  strokeWeight?: number;
  strokeOpacity?: number;
}

export interface MapViewport {
  center: Coordinates;
  zoom: number;
  bounds?: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
}

export interface DirectionsResult {
  routes: Array<{
    legs: Array<{
      distance: { text: string; value: number };
      duration: { text: string; value: number };
      start_location: Coordinates;
      end_location: Coordinates;
    }>;
    overview_path: Coordinates[];
  }>;
}

/**
 * Abstract interface for map implementations (Google Maps, OpenStreetMap, etc.)
 * Provides a unified API for common map operations
 */
export abstract class MapAdapter {
  protected mapContainer: HTMLElement | null = null;
  protected markers: Map<string, any> = new Map();
  protected routes: any[] = [];

  /**
   * Initialize the map with a container element
   */
  abstract initialize(container: HTMLElement, viewport: MapViewport): Promise<void>;

  /**
   * Update the map viewport (center and zoom)
   */
  abstract setViewport(viewport: MapViewport): void;

  /**
   * Add or update a marker on the map
   */
  abstract addMarker(config: MarkerConfig): void;

  /**
   * Remove a marker from the map
   */
  abstract removeMarker(markerId: string): void;

  /**
   * Clear all markers from the map
   */
  abstract clearMarkers(): void;

  /**
   * Add a route/polyline to the map
   */
  abstract addRoute(config: RouteConfig): void;

  /**
   * Clear all routes from the map
   */
  abstract clearRoutes(): void;

  /**
   * Calculate directions between points
   */
  abstract calculateDirections(
    origin: Coordinates,
    destination: Coordinates,
    waypoints?: Coordinates[]
  ): Promise<DirectionsResult>;

  /**
   * Fit the map view to show all markers
   */
  abstract fitToMarkers(): void;

  /**
   * Get the current map center
   */
  abstract getCenter(): Coordinates;

  /**
   * Get the current zoom level
   */
  abstract getZoom(): number;

  /**
   * Cleanup resources when the map is destroyed
   */
  abstract destroy(): void;

  /**
   * Check if the adapter is ready to use
   */
  abstract isReady(): boolean;

  /**
   * Get the native map instance (for advanced usage)
   */
  abstract getNativeMap(): any;
}

/**
 * Map provider types
 */
export type MapProvider = 'google' | 'openstreet';

/**
 * Factory interface for creating map adapters
 */
export interface MapAdapterFactory {
  createAdapter(provider: MapProvider, apiKey?: string): MapAdapter;
}
