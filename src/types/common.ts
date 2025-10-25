/**
 * Common location interface
 */
export interface Location {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: Date;
}

/**
 * Address information
 */
export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country?: string;
  formatted?: string;
}

/**
 * Geofence definition
 */
export interface Geofence {
  id: string;
  name: string;
  center: Location;
  radius: number; // meters
  type: 'school' | 'stop' | 'home' | 'emergency';
  active: boolean;
}

/**
 * Notification types
 */
export type NotificationType = 
  | 'trip_started' 
  | 'trip_completed' 
  | 'student_pickup' 
  | 'student_dropoff' 
  | 'delay_alert' 
  | 'emergency' 
  | 'maintenance_due' 
  | 'route_change';

/**
 * Notification interface
 */
export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  recipientId: string;
  recipientType: 'user' | 'parent' | 'driver' | 'admin';
  read: boolean;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  data?: Record<string, any>;
  createdAt: Date;
  readAt?: Date;
}

/**
 * API Response wrapper
 */
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Time range filter
 */
export interface TimeRange {
  start: Date;
  end: Date;
}

/**
 * Filter options for queries
 */
export interface FilterOptions {
  schoolId?: string;
  status?: string;
  dateRange?: TimeRange;
  search?: string;
  tags?: string[];
}
