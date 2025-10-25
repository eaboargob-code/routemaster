/**
 * Trip status types
 */
export type TripStatus = 'scheduled' | 'active' | 'completed' | 'cancelled' | 'delayed';

/**
 * Route mode types
 */
export type RouteMode = 'pickup' | 'dropoff' | 'field_trip' | 'emergency';

/**
 * Basic trip interface
 */
export interface Trip {
  id: string;
  routeId: string;
  status: TripStatus;
  startedAt?: Date;
  endedAt?: Date;
  driverId: string;
  busId: string;
  schoolId: string;
  supervisorId?: string;
}

/**
 * Extended trip document with additional fields
 */
export interface TripDoc extends Trip {
  counts?: {
    expected: number;
    onboard: number;
    dropped: number;
  };
  lastLocation?: {
    latitude: number;
    longitude: number;
    timestamp: Date;
    accuracy?: number;
  };
  routeOptimization?: {
    enabled: boolean;
    algorithm: string;
    lastOptimized?: Date;
  };
  telemetry?: {
    speed: number;
    heading: number;
    altitude?: number;
    timestamp: Date;
  };
  estimatedArrival?: Date;
  actualArrival?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Trip passenger information
 */
export interface PassengerDoc {
  id: string;
  tripId: string;
  studentId: string;
  status: 'waiting' | 'onboard' | 'dropped' | 'absent';
  pickupTime?: Date;
  dropoffTime?: Date;
  pickupLocation: {
    latitude: number;
    longitude: number;
    address: string;
  };
  dropoffLocation: {
    latitude: number;
    longitude: number;
    address: string;
  };
  parentNotified?: boolean;
  specialNeeds?: string[];
}

/**
 * Trip statistics and metrics
 */
export interface TripMetrics {
  totalDistance: number;
  totalDuration: number;
  averageSpeed: number;
  fuelConsumption?: number;
  onTimePerformance: number;
  passengerSatisfaction?: number;
}
