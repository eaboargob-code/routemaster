// Lazy-loaded components for code splitting optimization
import { createFeatureComponent, createRouteComponent, createIntersectionLazyComponent } from '@/lib/lazyLoading';

// Map components (heavy due to Google Maps)
export const LazyGoogleRouteMap = createFeatureComponent(
  () => import('../GoogleRouteMap'),
  'Google Maps'
);

export const LazyOpenStreetRouteMap = createFeatureComponent(
  () => import('../OpenStreetRouteMap'),
  'OpenStreet Maps'
);

export const LazyRouteMapWithAdapter = createFeatureComponent(
  () => import('../RouteMapWithAdapter'),
  'Route Map'
);

export const LazyPickupLocationPicker = createFeatureComponent(
  () => import('../PickupLocationPicker'),
  'Location Picker'
);

// Passenger list components (heavy due to large data sets)
export const LazyEnhancedPassengerList = createFeatureComponent(
  () => import('../EnhancedPassengerList'),
  'Passenger List'
);

export const LazyVirtualizedPassengerList = createFeatureComponent(
  () => import('../VirtualizedPassengerList'),
  'Virtualized Passenger List'
);

export const LazyPassengerList = createFeatureComponent(
  () => import('../PassengerList'),
  'Passenger Management'
);

// QR Scanner (heavy due to camera access)
export const LazyQRScanner = createFeatureComponent(
  () => import('../QRScanner'),
  'QR Scanner'
);

// Student roster (potentially large lists)
export const LazyStudentRoster = createFeatureComponent(
  () => import('../StudentRoster'),
  'Student Roster'
);

// Intersection-based lazy loading for components that might be below the fold
export const LazyIntersectionPassengerList = createIntersectionLazyComponent(
  () => import('../EnhancedPassengerList')
);

export const LazyIntersectionRouteMap = createIntersectionLazyComponent(
  () => import('../GoogleRouteMap')
);

// Route-based lazy loading for page components
export const LazyDriverPage = createRouteComponent(
  () => import('../../app/driver/page'),
  'Driver Dashboard'
);

export const LazySupervisorPage = createRouteComponent(
  () => import('../../app/supervisor/page'),
  'Supervisor Dashboard'
);

export const LazyAdminPage = createRouteComponent(
  () => import('../../app/admin/page'),
  'Admin Dashboard'
);

// Preload critical components
export const preloadCriticalComponents = () => {
  // Preload components that are likely to be needed soon
  import('../GoogleRouteMap');
  import('../PassengerList');
  import('../EnhancedPassengerList');
};

// Preload based on user role
export const preloadByRole = (role: string) => {
  switch (role) {
    case 'driver':
      import('../GoogleRouteMap');
      import('../PassengerList');
      import('../QRScanner');
      break;
    case 'supervisor':
      import('../GoogleRouteMap');
      import('../EnhancedPassengerList');
      import('../StudentRoster');
      break;
    case 'admin':
      import('../StudentRoster');
      import('../PickupLocationPicker');
      break;
  }
};

// Preload on user interaction
export const preloadOnHover = (componentName: string) => {
  switch (componentName) {
    case 'map':
      import('../GoogleRouteMap');
      break;
    case 'passengers':
      import('../EnhancedPassengerList');
      break;
    case 'scanner':
      import('../QRScanner');
      break;
  }
};
