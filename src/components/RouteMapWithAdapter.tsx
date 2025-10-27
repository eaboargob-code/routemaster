'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useMemoryManager } from '@/lib/memoryManagement';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  MapPin, 
  School, 
  Navigation, 
  Clock, 
  Route as RouteIcon,
  Users,
  CheckCircle,
  XCircle,
  AlertCircle,
  Phone,
  Play,
  Square,
} from 'lucide-react';
import { 
  StudentLocation, 
  SchoolLocation, 
  DriverLocation,
  OptimizedStop, 
  optimizeRoute, 
  getRouteStatistics,
  getNextStop,
} from '@/lib/routeOptimization';
import { MapAdapter, Coordinates, MarkerConfig } from '@/lib/mapAdapter';
import { createPreferredMapAdapter } from '@/lib/adapters/MapAdapterFactory';
import { 
  isValidLocation, 
  getMarkerColor, 
  getMarkerIcon, 
  formatDistance, 
  formatDuration,
  toSafeName,
  createGoogleMapsUrl,
} from '@/lib/mapHelpers';

interface PassengerStatus {
  studentId: string;
  status: 'pending' | 'boarded' | 'dropped' | 'absent';
  timestamp?: any;
}

interface RouteStats {
  totalDistance: number;
  estimatedTime: number;
  studentsCount: number;
  completedStops: number;
}

interface RouteMapWithAdapterProps {
  students: {
    id: string;
    name: string;
    location: { lat: number; lng: number };
    parentPhone?: string;
    grade?: string;
    pickupTime?: string;
    specialNeeds?: string;
  }[];
  schoolLocation: { lat: number; lng: number } | null;
  optimizedStops: OptimizedStop[];
  driverLocation?: DriverLocation;
  currentDriverLocation?: { lat: number; lng: number } | null;
  passengerStatuses: PassengerStatus[];
  currentStopIndex: number;
  onNavigateToStop?: (stop: OptimizedStop) => void;
  tripStarted: boolean;
  routeCoordinates: Coordinates[];
  mapProvider?: 'google' | 'openstreet';
}

export default function RouteMapWithAdapter({
  students,
  schoolLocation,
  optimizedStops,
  driverLocation,
  currentDriverLocation,
  passengerStatuses,
  currentStopIndex,
  onNavigateToStop,
  tripStarted,
  routeCoordinates,
  mapProvider,
}: RouteMapWithAdapterProps) {
  // Memory management
  const { mapManager, logMemory } = useMemoryManager();
  
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapAdapterRef = useRef<MapAdapter | null>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [isMapLoading, setIsMapLoading] = useState(true);
  const [routeStats, setRouteStats] = useState<RouteStats>({
    totalDistance: 0,
    estimatedTime: 0,
    studentsCount: students.length,
    completedStops: 0,
  });

  // Initialize map adapter
  useEffect(() => {
    if (!mapContainerRef.current || mapAdapterRef.current) return;

    const initializeMap = async () => {
      setIsMapLoading(true);
      setMapError(null);
      logMemory('Map Adapter Initialization Started');
      
      try {
        const adapter = createPreferredMapAdapter();
        mapAdapterRef.current = adapter;

        await adapter.initialize(mapContainerRef.current!);
        
        // Set initial viewport with fallback
        const defaultLocation = { lat: 40.7128, lng: -74.0060 }; // NYC as fallback
        const centerLocation = (schoolLocation && isValidLocation(schoolLocation)) 
          ? schoolLocation 
          : defaultLocation;
          
        await adapter.setViewport({
          center: centerLocation,
          zoom: schoolLocation ? 12 : 10,
        });

        setIsMapReady(true);
        setMapError(null);
        logMemory('Map Adapter Initialized Successfully');
      } catch (error) {
        console.error('Failed to initialize map:', error);
        const errorMessage = error instanceof Error 
          ? error.message 
          : 'Failed to load map. Please check your internet connection and try again.';
        setMapError(errorMessage);
        logMemory('Map Adapter Initialization Failed');
      } finally {
        setIsMapLoading(false);
      }
    };

    initializeMap();

    return () => {
      if (mapAdapterRef.current) {
        mapAdapterRef.current.destroy();
        mapAdapterRef.current = null;
      }
      mapManager.cleanup();
      logMemory('Map Adapter Component Cleanup');
    };
  }, [schoolLocation, mapManager, logMemory]);

  // Update markers when data changes
  useEffect(() => {
    if (!isMapReady || !mapAdapterRef.current) return;

    const adapter = mapAdapterRef.current;
    
    // Clear existing markers
    adapter.removeMarker('all');

    // Add school marker
    if (schoolLocation && isValidLocation(schoolLocation)) {
      adapter.addMarker({
        id: 'school',
        position: schoolLocation,
        title: 'School',
        icon: getMarkerIcon('school'),
        color: getMarkerColor('school'),
      });
    }

    // Add student markers
    optimizedStops.forEach((stop, index) => {
      const student = students.find(s => s.id === stop.studentId);
      if (!student || !isValidLocation(stop.location)) return;

      const passengerStatus = passengerStatuses.find(p => p.studentId === stop.studentId);
      const status = passengerStatus?.status || 'pending';
      
      // Determine if this is the next stop
      const isNextStop = index === currentStopIndex + 1;
      const isCurrentStop = index === currentStopIndex;
      
      let markerColor = getMarkerColor(status);
      if (isNextStop) markerColor = '#eab308'; // Yellow for next stop
      if (isCurrentStop) markerColor = '#3b82f6'; // Blue for current stop

      adapter.addMarker({
        id: `student-${student.id}`,
        position: stop.location,
        title: `${student.name} (${status})`,
        icon: getMarkerIcon('student'),
        color: markerColor,
        popup: {
          content: `
            <div class="p-2">
              <h3 class="font-semibold">${student.name}</h3>
              <p class="text-sm text-gray-600">Status: ${status}</p>
              ${student.grade ? `<p class="text-sm">Grade: ${student.grade}</p>` : ''}
              ${student.pickupTime ? `<p class="text-sm">Pickup: ${student.pickupTime}</p>` : ''}
            </div>
          `,
        },
      });
    });

    // Add driver marker
    if (currentDriverLocation && isValidLocation(currentDriverLocation)) {
      adapter.addMarker({
        id: 'driver',
        position: currentDriverLocation,
        title: 'Driver Location',
        icon: getMarkerIcon('driver'),
        color: getMarkerColor('driver'),
      });
    }

    // Fit map to show all markers
    adapter.fitToMarkers();

  }, [isMapReady, students, optimizedStops, passengerStatuses, currentStopIndex, currentDriverLocation, schoolLocation]);

  // Update route when coordinates change
  useEffect(() => {
    if (!isMapReady || !mapAdapterRef.current || routeCoordinates.length === 0) return;

    const adapter = mapAdapterRef.current;
    
    adapter.clearRoutes();
    adapter.addRoute({
      id: 'main-route',
      coordinates: routeCoordinates,
      color: '#3b82f6',
      weight: 4,
    });

  }, [isMapReady, routeCoordinates]);

  // Calculate route statistics
  useEffect(() => {
    if (optimizedStops.length === 0) return;

    const stats = getRouteStatistics(optimizedStops, schoolLocation);
    const completedStops = passengerStatuses.filter(p => 
      p.status === 'boarded' || p.status === 'dropped',
    ).length;

    setRouteStats({
      totalDistance: stats.totalDistance,
      estimatedTime: stats.estimatedTime,
      studentsCount: students.length,
      completedStops,
    });
  }, [optimizedStops, schoolLocation, passengerStatuses, students.length]);

  const handleNavigateToStop = useCallback((stop: OptimizedStop) => {
    if (onNavigateToStop) {
      onNavigateToStop(stop);
    }
    
    // Open navigation in external app
    const student = students.find(s => s.id === stop.studentId);
    if (student && isValidLocation(stop.location)) {
      const url = createGoogleMapsUrl(stop.location.lat, stop.location.lng, student.name);
      window.open(url, '_blank');
    }
  }, [onNavigateToStop, students]);

  const nextStop = getNextStop(optimizedStops, currentStopIndex);

  return (
    <div className="space-y-4">
      {/* Route Statistics */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RouteIcon className="h-5 w-5" />
            Route Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {formatDistance(routeStats.totalDistance)}
              </div>
              <div className="text-sm text-gray-600">Total Distance</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {formatDuration(routeStats.estimatedTime)}
              </div>
              <div className="text-sm text-gray-600">Est. Time</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">
                {routeStats.studentsCount}
              </div>
              <div className="text-sm text-gray-600">Students</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">
                {routeStats.completedStops}/{optimizedStops.length}
              </div>
              <div className="text-sm text-gray-600">Stops</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Next Stop Info */}
      {nextStop && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Navigation className="h-5 w-5" />
              Next Stop
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">
                  {students.find(s => s.id === nextStop.studentId)?.name}
                </h3>
                <p className="text-sm text-gray-600">
                  Stop {currentStopIndex + 2} of {optimizedStops.length}
                </p>
              </div>
              <Button 
                onClick={() => handleNavigateToStop(nextStop)}
                className="flex items-center gap-2"
              >
                <Navigation className="h-4 w-4" />
                Navigate
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Map Container */}
      <Card>
        <CardContent className="p-0">
          <div className="relative w-full h-96 rounded-lg" style={{ minHeight: '400px' }}>
            <div 
              ref={mapContainerRef}
              className="w-full h-full rounded-lg"
            />
            
            {/* Loading State */}
            {isMapLoading && (
              <div className="absolute inset-0 bg-gray-50 rounded-lg flex items-center justify-center">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
                  <p className="text-sm text-gray-600">Loading map...</p>
                </div>
              </div>
            )}
            
            {/* Error State */}
            {mapError && (
              <div className="absolute inset-0 bg-red-50 rounded-lg flex items-center justify-center">
                <div className="text-center p-4">
                  <AlertCircle className="h-8 w-8 text-red-600 mx-auto mb-2" />
                  <p className="text-sm text-red-800 font-medium mb-2">Map Error</p>
                  <p className="text-xs text-red-600 mb-3">{mapError}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.location.reload()}
                  >
                    Retry
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Student List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Students ({students.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {optimizedStops.map((stop, index) => {
              const student = students.find(s => s.id === stop.studentId);
              const passengerStatus = passengerStatuses.find(p => p.studentId === stop.studentId);
              const status = passengerStatus?.status || 'pending';
              
              if (!student) return null;

              const isNextStop = index === currentStopIndex + 1;
              const isCurrentStop = index === currentStopIndex;

              return (
                <div 
                  key={student.id}
                  className={`flex items-center justify-between p-3 rounded-lg border ${
                    isCurrentStop ? 'bg-blue-50 border-blue-200' :
                      isNextStop ? 'bg-yellow-50 border-yellow-200' :
                        'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">#{index + 1}</span>
                      {status === 'boarded' && <CheckCircle className="h-4 w-4 text-green-600" />}
                      {status === 'dropped' && <CheckCircle className="h-4 w-4 text-gray-600" />}
                      {status === 'absent' && <XCircle className="h-4 w-4 text-red-600" />}
                      {status === 'pending' && <AlertCircle className="h-4 w-4 text-orange-600" />}
                    </div>
                    <div>
                      <div className="font-medium">{student.name}</div>
                      <div className="text-sm text-gray-600">
                        {student.grade && `Grade ${student.grade}`}
                        {student.pickupTime && ` • ${student.pickupTime}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={
                      status === 'boarded' ? 'default' :
                        status === 'dropped' ? 'secondary' :
                          status === 'absent' ? 'destructive' :
                            'outline'
                    }>
                      {status}
                    </Badge>
                    {student.parentPhone && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(`tel:${student.parentPhone}`, '_self')}
                      >
                        <Phone className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleNavigateToStop(stop)}
                    >
                      <Navigation className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
