/**
 * School basic information
 */
export interface School {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phoneNumber: string;
  email: string;
  principalName?: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * School settings and configuration
 */
export interface SchoolSettings {
  id: string;
  schoolId: string;
  timezone: string;
  academicYear: {
    startDate: Date;
    endDate: Date;
  };
  operatingHours: {
    start: string; // HH:mm format
    end: string;   // HH:mm format
  };
  notifications: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    pushEnabled: boolean;
    parentNotifications: boolean;
    driverNotifications: boolean;
    adminNotifications: boolean;
  };
  tracking: {
    updateInterval: number; // seconds
    geofenceRadius: number; // meters
    speedLimit: number;     // mph
    idleTimeout: number;    // minutes
  };
  safety: {
    requireSupervisor: boolean;
    emergencyContacts: string[];
    maxPassengers: number;
    childCheckRequired: boolean;
  };
  features: {
    routeOptimization: boolean;
    realTimeTracking: boolean;
    parentApp: boolean;
    analytics: boolean;
  };
}

/**
 * School statistics
 */
export interface SchoolStats {
  totalStudents: number;
  totalDrivers: number;
  totalSupervisors: number;
  totalParents: number;
  totalBuses: number;
  totalRoutes: number;
  activeTrips: number;
  completedTrips: number;
  onTimePerformance: number;
}
