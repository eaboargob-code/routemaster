import { FirebaseService } from './FirebaseService';
import { serverTimestamp } from 'firebase/firestore';

export interface GeolocationPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface GeolocationError {
  code: number;
  message: string;
}

export interface LocationUpdateOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}

export interface TripLocationData {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: any; // Firestore timestamp
  tripId: string;
  driverId: string;
}

export class LocationService {
  private static instance: LocationService;
  private watchId: number | null = null;
  private currentPosition: GeolocationPosition | null = null;
  private callbacks: ((position: GeolocationPosition) => void)[] = [];
  private errorCallbacks: ((error: GeolocationError) => void)[] = [];
  private _firebaseService: FirebaseService | null = null;

  private constructor() {
    // Lazy initialization to avoid circular dependencies
  }

  private get firebaseService(): FirebaseService {
    if (!this._firebaseService) {
      this._firebaseService = FirebaseService.getInstance();
    }
    return this._firebaseService;
  }

  static getInstance(): LocationService {
    if (!LocationService.instance) {
      LocationService.instance = new LocationService();
    }
    return LocationService.instance;
  }

  /**
   * Check if geolocation is supported by the browser
   */
  isSupported(): boolean {
    return 'geolocation' in navigator;
  }

  /**
   * Get the current position once
   */
  async getCurrentPosition(options?: LocationUpdateOptions): Promise<GeolocationPosition> {
    const defaultOptions = {
      enableHighAccuracy: true,
      timeout: 15000, // Increased timeout
      maximumAge: 60000, // 1 minute
    };

    const finalOptions = { ...defaultOptions, ...options };

    return new Promise((resolve, reject) => {
      if (!this.isSupported()) {
        reject({
          code: 0,
          message: 'Geolocation is not supported by this browser',
        });
        return;
      }

      // Try high accuracy first, then fallback to lower accuracy
      const tryGetPosition = (highAccuracy: boolean) => {
        const opts = { ...finalOptions, enableHighAccuracy: highAccuracy };
        
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const geoPosition: GeolocationPosition = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
              timestamp: position.timestamp,
            };
            this.currentPosition = geoPosition;
            resolve(geoPosition);
          },
          (error) => {
            if (highAccuracy && (error.code === 3 || error.code === 2)) {
              // Timeout or position unavailable with high accuracy, try low accuracy
              console.warn('High accuracy geolocation failed, trying low accuracy');
              tryGetPosition(false);
            } else {
              const geoError: GeolocationError = {
                code: error.code,
                message: this.getErrorMessage(error.code),
              };
              reject(geoError);
            }
          },
          opts,
        );
      };

      tryGetPosition(finalOptions.enableHighAccuracy || true);
    });
  }

  /**
   * Start watching the position for real-time updates
   */
  startWatching(options?: LocationUpdateOptions): void {
    const defaultOptions = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000, // 30 seconds
    };

    const finalOptions = { ...defaultOptions, ...options };

    if (!this.isSupported()) {
      this.notifyError({
        code: 0,
        message: 'Geolocation is not supported by this browser',
      });
      return;
    }

    if (this.watchId !== null) {
      this.stopWatching();
    }

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        const geoPosition: GeolocationPosition = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        };
        this.currentPosition = geoPosition;
        this.notifyCallbacks(geoPosition);
      },
      (error) => {
        const geoError: GeolocationError = {
          code: error.code,
          message: this.getErrorMessage(error.code),
        };
        this.notifyError(geoError);
      },
      finalOptions,
    );
  }

  /**
   * Stop watching the position
   */
  stopWatching(): void {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  }

  /**
   * Subscribe to position updates
   */
  onPositionUpdate(callback: (position: GeolocationPosition) => void): void {
    this.callbacks.push(callback);
  }

  /**
   * Subscribe to geolocation errors
   */
  onError(callback: (error: GeolocationError) => void): void {
    this.errorCallbacks.push(callback);
  }

  /**
   * Unsubscribe from position updates
   */
  offPositionUpdate(callback: (position: GeolocationPosition) => void): void {
    this.callbacks = this.callbacks.filter(cb => cb !== callback);
  }

  /**
   * Unsubscribe from error updates
   */
  offError(callback: (error: GeolocationError) => void): void {
    this.errorCallbacks = this.errorCallbacks.filter(cb => cb !== callback);
  }

  /**
   * Get the last known position
   */
  getLastKnownPosition(): GeolocationPosition | null {
    return this.currentPosition;
  }

  /**
   * Update driver location in Firestore for active trip
   */
  async updateDriverLocation(
    schoolId: string,
    tripId: string,
    driverId: string,
    position?: GeolocationPosition,
  ): Promise<void> {
    try {
      const currentPos = position || this.currentPosition;
      if (!currentPos) {
        throw new Error('No location data available');
      }

      const locationData: TripLocationData = {
        latitude: currentPos.latitude,
        longitude: currentPos.longitude,
        accuracy: currentPos.accuracy,
        timestamp: serverTimestamp(),
        tripId,
        driverId,
      };

      // Update current location in trip document
      await this.firebaseService.updateDocument(
        `schools/${schoolId}/trips/${tripId}`,
        {
          currentLocation: {
            latitude: currentPos.latitude,
            longitude: currentPos.longitude,
            accuracy: currentPos.accuracy,
            timestamp: serverTimestamp(),
          },
          lastLocationUpdate: serverTimestamp(),
        },
      );

      // Also update driver's last known location
      await this.firebaseService.updateDocument(
        `schools/${schoolId}/users/${driverId}`,
        {
          lastLocation: {
            latitude: currentPos.latitude,
            longitude: currentPos.longitude,
            accuracy: currentPos.accuracy,
            timestamp: serverTimestamp(),
          },
        },
      );

    } catch (error) {
      console.error('Error updating driver location:', error);
      throw error;
    }
  }

  /**
   * Start automatic location tracking for a trip
   */
  startTripTracking(
    schoolId: string,
    tripId: string,
    driverId: string,
    updateInterval: number = 30000, // 30 seconds
  ): number {
    // Start watching position
    this.startWatching({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000,
    });

    // Set up automatic updates
    const intervalId = setInterval(async () => {
      try {
        await this.updateDriverLocation(schoolId, tripId, driverId);
      } catch (error) {
        console.error('Error in automatic location update:', error);
      }
    }, updateInterval);

    return intervalId;
  }

  /**
   * Stop trip tracking
   */
  stopTripTracking(intervalId: number): void {
    clearInterval(intervalId);
    this.stopWatching();
  }

  /**
   * Calculate distance between two points using Haversine formula
   */
  calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in kilometers
  }

  /**
   * Check if driver is within a certain radius of a location
   */
  isWithinRadius(
    currentLat: number,
    currentLon: number,
    targetLat: number,
    targetLon: number,
    radiusKm: number,
  ): boolean {
    const distance = this.calculateDistance(currentLat, currentLon, targetLat, targetLon);
    return distance <= radiusKm;
  }

  /**
   * Clear all callbacks and stop watching
   */
  cleanup(): void {
    this.stopWatching();
    this.callbacks = [];
    this.errorCallbacks = [];
    this.currentPosition = null;
  }

  private notifyCallbacks(position: GeolocationPosition): void {
    this.callbacks.forEach(callback => {
      try {
        callback(position);
      } catch (error) {
        console.error('Error in geolocation callback:', error);
      }
    });
  }

  private notifyError(error: GeolocationError): void {
    this.errorCallbacks.forEach(callback => {
      try {
        callback(error);
      } catch (err) {
        console.error('Error in geolocation error callback:', err);
      }
    });
  }

  private getErrorMessage(code: number): string {
    switch (code) {
    case 1:
      return 'Location access denied by user';
    case 2:
      return 'Location information unavailable';
    case 3:
      return 'Location request timeout';
    default:
      return 'Unknown geolocation error';
    }
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }
}

// Export a singleton instance
export const locationService = LocationService.getInstance();
