import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '../../../lib/firebase-admin';
import { 
  optimizeRouteWithDriverLocation, 
  calculateDistance, 
  estimateTravelTime,
  type StudentLocation,
  type DriverLocation,
  type SchoolLocation, 
} from '../../../lib/routeOptimization';

interface DriverRouteETARequest {
  driverLocation: DriverLocation;
  targetStudentId: string;
  tripId: string;
  schoolId: string;
  currentStopIndex?: number;
}

interface DriverRouteETAResponse {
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
    const body: DriverRouteETARequest = await request.json();
    const { driverLocation, targetStudentId, tripId, schoolId, currentStopIndex = 0 } = body;

    // Validate input
    if (!driverLocation?.latitude || !driverLocation?.longitude) {
      return NextResponse.json(
        { error: 'Invalid driver location' },
        { status: 400 },
      );
    }

    if (!targetStudentId || !tripId || !schoolId) {
      return NextResponse.json(
        { error: 'Missing required parameters' },
        { status: 400 },
      );
    }

    // Fetch trip passengers using admin SDK (bypasses security rules)
    const passengersRef = adminDb.collection(`schools/${schoolId}/trips/${tripId}/passengers`);
    const passengersSnap = await passengersRef.get();
    
    if (passengersSnap.empty) {
      return NextResponse.json(
        { error: 'No passengers found for trip' },
        { status: 404 },
      );
    }

    // Fetch student locations
    const students: StudentLocation[] = [];
    for (const passengerDoc of passengersSnap.docs) {
      const passengerData = passengerDoc.data();
      
      // Get student details
      const studentRef = adminDb.doc(`schools/${schoolId}/students/${passengerData.studentId}`);
      const studentSnap = await studentRef.get();
      
      if (studentSnap.exists) {
        const student = studentSnap.data();
        const location = student?.pickupLat && student?.pickupLng 
          ? { lat: student.pickupLat, lng: student.pickupLng }
          : student?.homeLat && student?.homeLng 
            ? { lat: student.homeLat, lng: student.homeLng }
            : null;
        
        if (location) {
          students.push({
            id: passengerData.studentId,
            latitude: location.lat,
            longitude: location.lng,
            status: passengerData.status || 'pending',
          });
        }
      }
    }

    if (students.length === 0) {
      return NextResponse.json(
        { error: 'No valid student locations found' },
        { status: 404 },
      );
    }

    // Fetch school location
    const schoolRef = adminDb.doc(`schools/${schoolId}`);
    const schoolSnap = await schoolRef.get();
    
    if (!schoolSnap.exists) {
      return NextResponse.json(
        { error: 'School not found' },
        { status: 404 },
      );
    }

    const schoolData = schoolSnap.data();
    const schoolLocation: SchoolLocation = {
      latitude: schoolData?.latitude || schoolData?.lat || 0,
      longitude: schoolData?.longitude || schoolData?.lng || 0,
    };

    // Find the target student
    const targetStudent = students.find(s => s.id === targetStudentId);
    if (!targetStudent) {
      return NextResponse.json(
        { error: 'Target student not found in trip' },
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

    const result: DriverRouteETAResponse = {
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
    console.error('Driver Route ETA API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
