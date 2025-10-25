/**
 * Route basic information
 */
export interface RouteInfo {
  id: string;
  name: string;
  schoolId: string;
}

/**
 * Extended route information
 */
export interface Route extends RouteInfo {
  description?: string;
  active: boolean;
  estimatedDuration: number; // minutes
  estimatedDistance: number; // miles
  maxCapacity: number;
  assignedBusId?: string;
  assignedDriverId?: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Route stop information
 */
export interface RouteStop {
  id: string;
  routeId: string;
  sequence: number;
  name: string;
  address: string;
  location: {
    latitude: number;
    longitude: number;
  };
  estimatedArrival: string; // HH:mm format
  type: 'pickup' | 'dropoff' | 'both';
  students: string[]; // student IDs
  active: boolean;
  notes?: string;
}

/**
 * Route optimization settings
 */
export interface RouteOptimization {
  routeId: string;
  enabled: boolean;
  algorithm: 'shortest_distance' | 'shortest_time' | 'balanced';
  constraints: {
    maxDetour: number;      // percentage
    maxWalkDistance: number; // meters
    timeWindows: boolean;
    trafficConsideration: boolean;
  };
  lastOptimized?: Date;
  optimizedBy?: string;
}

/**
 * Route performance metrics
 */
export interface RouteMetrics {
  routeId: string;
  period: {
    start: Date;
    end: Date;
  };
  totalTrips: number;
  completedTrips: number;
  averageDuration: number;
  averageDistance: number;
  onTimePerformance: number;
  fuelEfficiency: number;
  passengerCount: {
    average: number;
    peak: number;
  };
}
