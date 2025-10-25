/**
 * Bus/Vehicle basic information
 */
export interface BusDoc {
  id: string;
  busCode: string;
  plate: string;
  assignedRouteId?: string;
  supervisorId?: string;
  schoolId: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Extended vehicle information
 */
export interface Vehicle extends BusDoc {
  make: string;
  model: string;
  year: number;
  capacity: number;
  fuelType: 'diesel' | 'gasoline' | 'electric' | 'hybrid';
  mileage: number;
  lastMaintenance?: Date;
  nextMaintenance?: Date;
  insuranceExpiry?: Date;
  registrationExpiry?: Date;
  gpsDeviceId?: string;
}

/**
 * Vehicle maintenance record
 */
export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  type: 'routine' | 'repair' | 'inspection' | 'emergency';
  description: string;
  cost: number;
  performedBy: string;
  performedAt: Date;
  nextDue?: Date;
  parts?: string[];
  mileageAtService: number;
}

/**
 * Vehicle telemetry data
 */
export interface VehicleTelemetry {
  vehicleId: string;
  timestamp: Date;
  location: {
    latitude: number;
    longitude: number;
    accuracy: number;
  };
  speed: number;
  heading: number;
  altitude?: number;
  engineStatus: 'on' | 'off' | 'idle';
  fuelLevel?: number;
  engineTemp?: number;
  batteryVoltage?: number;
  odometer: number;
}
