// Central export point for all services
export { FirebaseService } from './FirebaseService';
export { LocationService, type GeolocationPosition, type GeolocationError } from './LocationService';

// Re-export singleton instances for convenience
export { firebaseService } from './FirebaseService';
export { locationService } from './LocationService';
