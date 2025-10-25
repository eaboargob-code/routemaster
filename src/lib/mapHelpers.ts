// src/lib/mapHelpers.ts

import { Coordinates } from './mapAdapter';

/**
 * Validates if coordinates are valid numbers
 */
export function isValidLocation(location: { lat: number; lng: number } | null): location is { lat: number; lng: number } {
  return location !== null && 
    typeof location.lat === 'number' && 
    typeof location.lng === 'number' &&
    !isNaN(location.lat) && 
    !isNaN(location.lng) &&
    location.lat >= -90 && location.lat <= 90 &&
    location.lng >= -180 && location.lng <= 180;
}

/**
 * Calculates the distance between two points using the Haversine formula
 * Returns distance in kilometers
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;
  
  return distance;
}

/**
 * Converts degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Converts radians to degrees
 */
export function toDegrees(radians: number): number {
  return radians * (180 / Math.PI);
}

/**
 * Calculates the center point of multiple coordinates
 */
export function calculateCenter(coordinates: Coordinates[]): Coordinates {
  if (coordinates.length === 0) {
    return { lat: 0, lng: 0 };
  }

  if (coordinates.length === 1) {
    return coordinates[0];
  }

  let totalLat = 0;
  let totalLng = 0;

  coordinates.forEach(coord => {
    totalLat += coord.lat;
    totalLng += coord.lng;
  });

  return {
    lat: totalLat / coordinates.length,
    lng: totalLng / coordinates.length
  };
}

/**
 * Calculates bounds that encompass all given coordinates
 */
export function calculateBounds(coordinates: Coordinates[]): {
  north: number;
  south: number;
  east: number;
  west: number;
} {
  if (coordinates.length === 0) {
    return { north: 0, south: 0, east: 0, west: 0 };
  }

  let north = coordinates[0].lat;
  let south = coordinates[0].lat;
  let east = coordinates[0].lng;
  let west = coordinates[0].lng;

  coordinates.forEach(coord => {
    north = Math.max(north, coord.lat);
    south = Math.min(south, coord.lat);
    east = Math.max(east, coord.lng);
    west = Math.min(west, coord.lng);
  });

  // Add some padding
  const latPadding = (north - south) * 0.1;
  const lngPadding = (east - west) * 0.1;

  return {
    north: north + latPadding,
    south: south - latPadding,
    east: east + lngPadding,
    west: west - lngPadding
  };
}

/**
 * Generates a safe name for use in IDs and classes
 */
export function toSafeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Formats distance for display
 */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)}m`;
  }
  return `${distanceKm.toFixed(1)}km`;
}

/**
 * Formats duration for display
 */
export function formatDuration(durationMinutes: number): string {
  if (durationMinutes < 60) {
    return `${Math.round(durationMinutes)}min`;
  }
  const hours = Math.floor(durationMinutes / 60);
  const minutes = Math.round(durationMinutes % 60);
  return `${hours}h ${minutes}min`;
}

/**
 * Gets marker color based on status
 */
export function getMarkerColor(
  type: 'school' | 'student' | 'driver' | 'stop',
  status?: 'pending' | 'boarded' | 'dropped' | 'absent' | 'current'
): string {
  switch (type) {
    case 'school':
      return '#3b82f6'; // blue
    case 'driver':
      return '#f59e0b'; // amber
    case 'student':
      switch (status) {
        case 'boarded':
          return '#10b981'; // green
        case 'dropped':
          return '#6b7280'; // gray
        case 'absent':
          return '#ef4444'; // red
        case 'current':
          return '#8b5cf6'; // purple
        default:
          return '#f59e0b'; // amber (pending)
      }
    case 'stop':
      return status === 'current' ? '#8b5cf6' : '#6b7280'; // purple or gray
    default:
      return '#6b7280'; // gray
  }
}

/**
 * Gets marker icon/emoji based on type
 */
export function getMarkerIcon(type: 'school' | 'student' | 'driver' | 'stop'): string {
  switch (type) {
    case 'school':
      return '🏫';
    case 'student':
      return '👤';
    case 'driver':
      return '🚌';
    case 'stop':
      return '📍';
    default:
      return '📍';
  }
}

/**
 * Checks if a coordinate is within New York area (for debugging)
 */
export function isInNewYorkArea(coord: Coordinates): boolean {
  // Rough bounds for New York area
  return coord.lat >= 40.4 && coord.lat <= 41.0 && 
         coord.lng >= -74.5 && coord.lng <= -73.5;
}

/**
 * Creates a Google Maps URL for navigation
 */
export function createGoogleMapsUrl(
  origin?: Coordinates,
  destination?: Coordinates,
  waypoints?: Coordinates[]
): string {
  const baseUrl = 'https://www.google.com/maps/dir/?api=1';
  const params = new URLSearchParams();

  if (origin) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }

  if (destination) {
    params.set('destination', `${destination.lat},${destination.lng}`);
  }

  if (waypoints && waypoints.length > 0) {
    const waypointStr = waypoints
      .map(wp => `${wp.lat},${wp.lng}`)
      .join('|');
    params.set('waypoints', waypointStr);
  }

  params.set('travelmode', 'driving');

  return `${baseUrl}&${params.toString()}`;
}

/**
 * Debounce function for performance optimization
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

/**
 * Throttle function for performance optimization
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean;
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}
