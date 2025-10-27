import { NextRequest, NextResponse } from 'next/server';
import { 
  optimizeRouteWithDriverLocation, 
  calculateDistance, 
  estimateTravelTime,
  type StudentLocation,
  type DriverLocation,
  type SchoolLocation, 
} from '@/lib/routeOptimization';

interface RouteETARequest {
  driverLocation: DriverLocation;
  targetStudentId: string;
  students: StudentLocation[];
  schoolLocation: SchoolLocation;
  currentStopIndex?: number;
}

interface RouteETAResponse {
  etaMins: number;
  distanceM: number;
  stopsBeforeTarget: number;
  routeDetails: {
    totalStops: number;
    currentStopIndex: number;
    targetStopIndex: number;
    remainingDistance: number;
  };
}

export async function POST(request: NextRequest) {
  try {
    const body: RouteETARequest = await request.json();
    const { driverLocation, targetStudentId, students, schoolLocation, currentStopIndex = 0 } = body;

    // Validate input
    if (!driverLocation?.latitude || !driverLocation?.longitude) {
      return NextResponse.json(
        { error: 'Invalid driver location' },
        { status: 400 },
      );
    }

    if (!targetStudentId || !students || students.length === 0) {
      return NextResponse.json(
        { error: 'Invalid student data' },
        { status: 400 },
      );
    }

    if (!schoolLocation?.latitude || !schoolLocation?.longitude) {
      return NextResponse.json(
        { error: 'Invalid school location' },
        { status: 400 },
      );
    }

    // Find the target student
    const targetStudent = students.find(s => s.id === targetStudentId);
    if (!targetStudent) {
      return NextResponse.json(
        { error: 'Target student not found' },
        { status: 404 },
      );
    }

    // Optimize the route based on driver's current location
    const optimizedStops = optimizeRouteWithDriverLocation(students, driverLocation, schoolLocation);
    
    if (optimizedStops.length === 0) {
      return NextResponse.json(
        { error: 'No valid route found' },
        { status: 404 },
      );
    }

    // Find the target student's position in the optimized route
    const targetStopIndex = optimizedStops.findIndex(stop => stop.student.id === targetStudentId);
    
    if (targetStopIndex === -1) {
      return NextResponse.json(
        { error: 'Target student not found in route' },
        { status: 404 },
      );
    }

    // Calculate ETA based on route progression
    let totalDistance = 0;
    let currentLocation = driverLocation;
    let stopsBeforeTarget = 0;

    // If the driver has already passed some stops, start from the current stop index
    const startIndex = Math.max(0, currentStopIndex);
    
    // Calculate distance from driver's current position to the target student
    // considering all stops in between
    for (let i = startIndex; i <= targetStopIndex; i++) {
      const stop = optimizedStops[i];
      
      // Calculate distance from current location to this stop
      const distanceToStop = calculateDistance(
        currentLocation.latitude,
        currentLocation.longitude,
        stop.student.latitude,
        stop.student.longitude,
      );
      
      totalDistance += distanceToStop;
      
      // Update current location to this stop
      currentLocation = {
        latitude: stop.student.latitude,
        longitude: stop.student.longitude,
      };
      
      // Count stops before target (excluding the target itself)
      if (i < targetStopIndex) {
        stopsBeforeTarget++;
      }
    }

    // Calculate ETA in minutes
    const etaMins = Math.round(estimateTravelTime(totalDistance));
    const distanceM = Math.round(totalDistance * 1000); // Convert km to meters

    const result: RouteETAResponse = {
      etaMins,
      distanceM,
      stopsBeforeTarget,
      routeDetails: {
        totalStops: optimizedStops.length,
        currentStopIndex: startIndex,
        targetStopIndex,
        remainingDistance: totalDistance,
      },
    };

    return NextResponse.json(result);

  } catch (error) {
    console.error('Route ETA API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
