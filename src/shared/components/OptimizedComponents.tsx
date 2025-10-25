/**
 * Optimized Components with React.memo and Performance Enhancements
 * These components are optimized for expensive operations and frequent re-renders
 */

import React, { memo, useMemo, useCallback } from 'react';
import { trackOperation } from '../monitoring/PerformanceMonitor';

// Types for component props
export interface StudentListItemProps {
  student: {
    id: string;
    name: string;
    grade: string;
    parentIds: string[];
    routeId?: string;
    busId?: string;
    pickupTime?: string;
    dropoffTime?: string;
  };
  onSelect?: (studentId: string) => void;
  onEdit?: (studentId: string) => void;
  isSelected?: boolean;
  showActions?: boolean;
}

export interface TripListItemProps {
  trip: {
    id: string;
    routeId: string;
    busId: string;
    driverId: string;
    status: string;
    startTime: string;
    endTime?: string;
    studentCount: number;
    type: 'pickup' | 'dropoff';
  };
  onSelect?: (tripId: string) => void;
  onStatusChange?: (tripId: string, status: string) => void;
  isSelected?: boolean;
  showActions?: boolean;
}

export interface BusListItemProps {
  bus: {
    id: string;
    plateNumber: string;
    capacity: number;
    driverId?: string;
    routeId?: string;
    status: 'active' | 'inactive' | 'maintenance';
    lastMaintenance?: string;
  };
  onSelect?: (busId: string) => void;
  onEdit?: (busId: string) => void;
  isSelected?: boolean;
  showActions?: boolean;
}

export interface RouteListItemProps {
  route: {
    id: string;
    name: string;
    description?: string;
    stops: Array<{
      id: string;
      name: string;
      coordinates: { lat: number; lng: number };
      estimatedTime?: string;
    }>;
    busId?: string;
    driverId?: string;
    status: 'active' | 'inactive';
  };
  onSelect?: (routeId: string) => void;
  onEdit?: (routeId: string) => void;
  isSelected?: boolean;
  showActions?: boolean;
}

export interface DataTableProps {
  data: any[];
  columns: Array<{
    key: string;
    label: string;
    sortable?: boolean;
    render?: (value: any, row: any) => React.ReactNode;
  }>;
  onSort?: (key: string, direction: 'asc' | 'desc') => void;
  onRowSelect?: (row: any) => void;
  selectedRows?: string[];
  loading?: boolean;
  emptyMessage?: string;
  pageSize?: number;
}

/**
 * Optimized Student List Item Component
 */
export const OptimizedStudentListItem = memo<StudentListItemProps>(({
  student,
  onSelect,
  onEdit,
  isSelected = false,
  showActions = true,
}) => {
  const handleSelect = useCallback(() => {
    onSelect?.(student.id);
  }, [onSelect, student.id]);

  const handleEdit = useCallback(() => {
    onEdit?.(student.id);
  }, [onEdit, student.id]);

  const statusColor = useMemo(() => {
    if (student.routeId && student.busId) return 'text-green-600';
    if (student.routeId || student.busId) return 'text-yellow-600';
    return 'text-red-600';
  }, [student.routeId, student.busId]);

  return (
    <div 
      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
        isSelected ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200 hover:bg-gray-50'
      }`}
      onClick={handleSelect}
    >
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <h3 className="font-semibold text-gray-900">{student.name}</h3>
          <p className="text-sm text-gray-600">Grade: {student.grade}</p>
          <p className="text-sm text-gray-600">Parents: {student.parentIds.length}</p>
          
          {student.routeId && (
            <div className="mt-2 text-xs">
              <span className={`inline-block px-2 py-1 rounded ${statusColor} bg-opacity-10`}>
                Route: {student.routeId}
              </span>
              {student.pickupTime && (
                <span className="ml-2 text-gray-500">
                  Pickup: {student.pickupTime}
                </span>
              )}
            </div>
          )}
        </div>
        
        {showActions && (
          <div className="flex space-x-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleEdit();
              }}
              className="text-blue-600 hover:text-blue-800 text-sm"
            >
              Edit
            </button>
          </div>
        )}
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparison for better performance
  return (
    prevProps.student.id === nextProps.student.id &&
    prevProps.student.name === nextProps.student.name &&
    prevProps.student.grade === nextProps.student.grade &&
    prevProps.student.routeId === nextProps.student.routeId &&
    prevProps.student.busId === nextProps.student.busId &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.showActions === nextProps.showActions
  );
});

/**
 * Optimized Trip List Item Component
 */
export const OptimizedTripListItem = memo<TripListItemProps>(({
  trip,
  onSelect,
  onStatusChange,
  isSelected = false,
  showActions = true,
}) => {
  const handleSelect = useCallback(() => {
    onSelect?.(trip.id);
  }, [onSelect, trip.id]);

  const handleStatusChange = useCallback((newStatus: string) => {
    onStatusChange?.(trip.id, newStatus);
  }, [onStatusChange, trip.id]);

  const statusColor = useMemo(() => {
    switch (trip.status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'completed': return 'bg-blue-100 text-blue-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }, [trip.status]);

  const tripTypeIcon = useMemo(() => {
    return trip.type === 'pickup' ? '🚌' : '🏠';
  }, [trip.type]);

  return (
    <div 
      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
        isSelected ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200 hover:bg-gray-50'
      }`}
      onClick={handleSelect}
    >
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <div className="flex items-center space-x-2">
            <span className="text-lg">{tripTypeIcon}</span>
            <h3 className="font-semibold text-gray-900">
              {trip.type === 'pickup' ? 'Pickup' : 'Drop-off'} Trip
            </h3>
            <span className={`px-2 py-1 rounded-full text-xs ${statusColor}`}>
              {trip.status}
            </span>
          </div>
          
          <div className="mt-2 text-sm text-gray-600">
            <p>Route: {trip.routeId}</p>
            <p>Bus: {trip.busId}</p>
            <p>Students: {trip.studentCount}</p>
            <p>Start: {new Date(trip.startTime).toLocaleTimeString()}</p>
            {trip.endTime && (
              <p>End: {new Date(trip.endTime).toLocaleTimeString()}</p>
            )}
          </div>
        </div>
        
        {showActions && trip.status === 'active' && (
          <div className="flex space-x-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleStatusChange('completed');
              }}
              className="text-green-600 hover:text-green-800 text-sm"
            >
              Complete
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleStatusChange('cancelled');
              }}
              className="text-red-600 hover:text-red-800 text-sm"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * Optimized Bus List Item Component
 */
export const OptimizedBusListItem = memo<BusListItemProps>(({
  bus,
  onSelect,
  onEdit,
  isSelected = false,
  showActions = true,
}) => {
  const handleSelect = useCallback(() => {
    onSelect?.(bus.id);
  }, [onSelect, bus.id]);

  const handleEdit = useCallback(() => {
    onEdit?.(bus.id);
  }, [onEdit, bus.id]);

  const statusColor = useMemo(() => {
    switch (bus.status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'inactive': return 'bg-gray-100 text-gray-800';
      case 'maintenance': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }, [bus.status]);

  return (
    <div 
      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
        isSelected ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200 hover:bg-gray-50'
      }`}
      onClick={handleSelect}
    >
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <div className="flex items-center space-x-2">
            <h3 className="font-semibold text-gray-900">{bus.plateNumber}</h3>
            <span className={`px-2 py-1 rounded-full text-xs ${statusColor}`}>
              {bus.status}
            </span>
          </div>
          
          <div className="mt-2 text-sm text-gray-600">
            <p>Capacity: {bus.capacity} students</p>
            {bus.driverId && <p>Driver: {bus.driverId}</p>}
            {bus.routeId && <p>Route: {bus.routeId}</p>}
            {bus.lastMaintenance && (
              <p>Last Maintenance: {new Date(bus.lastMaintenance).toLocaleDateString()}</p>
            )}
          </div>
        </div>
        
        {showActions && (
          <div className="flex space-x-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleEdit();
              }}
              className="text-blue-600 hover:text-blue-800 text-sm"
            >
              Edit
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * Optimized Route List Item Component
 */
export const OptimizedRouteListItem = memo<RouteListItemProps>(({
  route,
  onSelect,
  onEdit,
  isSelected = false,
  showActions = true,
}) => {
  const handleSelect = useCallback(() => {
    onSelect?.(route.id);
  }, [onSelect, route.id]);

  const handleEdit = useCallback(() => {
    onEdit?.(route.id);
  }, [onEdit, route.id]);

  const statusColor = useMemo(() => {
    return route.status === 'active' 
      ? 'bg-green-100 text-green-800' 
      : 'bg-gray-100 text-gray-800';
  }, [route.status]);

  const stopCount = useMemo(() => route.stops.length, [route.stops.length]);

  return (
    <div 
      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
        isSelected ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200 hover:bg-gray-50'
      }`}
      onClick={handleSelect}
    >
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <div className="flex items-center space-x-2">
            <h3 className="font-semibold text-gray-900">{route.name}</h3>
            <span className={`px-2 py-1 rounded-full text-xs ${statusColor}`}>
              {route.status}
            </span>
          </div>
          
          {route.description && (
            <p className="text-sm text-gray-600 mt-1">{route.description}</p>
          )}
          
          <div className="mt-2 text-sm text-gray-600">
            <p>Stops: {stopCount}</p>
            {route.busId && <p>Bus: {route.busId}</p>}
            {route.driverId && <p>Driver: {route.driverId}</p>}
          </div>
        </div>
        
        {showActions && (
          <div className="flex space-x-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleEdit();
              }}
              className="text-blue-600 hover:text-blue-800 text-sm"
            >
              Edit
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * Optimized Data Table Component
 */
export const OptimizedDataTable = memo<DataTableProps>(({
  data,
  columns,
  onSort,
  onRowSelect,
  selectedRows = [],
  loading = false,
  emptyMessage = 'No data available',
  pageSize = 50,
}) => {
  const handleSort = useCallback((key: string) => {
    // Simple sort direction toggle logic
    onSort?.(key, 'asc'); // You might want to implement direction tracking
  }, [onSort]);

  const handleRowSelect = useCallback((row: any) => {
    onRowSelect?.(row);
  }, [onRowSelect]);

  const visibleData = useMemo(() => {
    return trackOperation('dataTable:slice', 'component', () => {
      if (!Array.isArray(data)) return [];
      return data.slice(0, pageSize);
    });
  }, [data, pageSize]);

  const tableHeaders = useMemo(() => (
    <thead className="bg-gray-50">
      <tr>
        {columns.map((column) => (
          <th
            key={column.key}
            className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${
              column.sortable ? 'cursor-pointer hover:bg-gray-100' : ''
            }`}
            onClick={column.sortable ? () => handleSort(column.key) : undefined}
          >
            {column.label}
            {column.sortable && <span className="ml-1">↕️</span>}
          </th>
        ))}
      </tr>
    </thead>
  ), [columns, handleSort]);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!Array.isArray(data) || data.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        {tableHeaders}
        <tbody className="bg-white divide-y divide-gray-200">
          {visibleData.map((row, index) => (
            <tr
              key={row.id || index}
              className={`hover:bg-gray-50 cursor-pointer ${
                selectedRows.includes(row.id) ? 'bg-blue-50' : ''
              }`}
              onClick={() => handleRowSelect(row)}
            >
              {columns.map((column) => (
                <td key={column.key} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {column.render 
                    ? column.render(row[column.key], row)
                    : row[column.key]
                  }
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      
      {Array.isArray(data) && data.length > pageSize && (
        <div className="mt-4 text-center text-sm text-gray-500">
          Showing {Math.min(pageSize, data.length)} of {data.length} items
        </div>
      )}
    </div>
  );
});

// Set display names for better debugging
OptimizedStudentListItem.displayName = 'OptimizedStudentListItem';
OptimizedTripListItem.displayName = 'OptimizedTripListItem';
OptimizedBusListItem.displayName = 'OptimizedBusListItem';
OptimizedRouteListItem.displayName = 'OptimizedRouteListItem';
OptimizedDataTable.displayName = 'OptimizedDataTable';
