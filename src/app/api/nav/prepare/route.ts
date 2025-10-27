// src/app/api/nav/prepare/route.ts
import { NextRequest, NextResponse } from 'next/server';

type LatLng = { lat:number; lng:number };
type Student = { id:string; lat:number; lng:number; name?:string; status?:string };
type Body = { 
  type:'AM'|'PM'|'toSchool'|'fromSchool'; 
  school:LatLng; 
  driver?:LatLng|null; 
  students:Student[];
  direction?: 'toSchool'|'fromSchool'; // New field for explicit direction
  schoolId?: string;
  tripId?: string;
  userId?: string;
};

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_SERVER_KEY;

// Helper function to validate coordinates
const isValidCoordinate = (coord: any): coord is LatLng => {
  return coord && 
         typeof coord.lat === 'number' && 
         typeof coord.lng === 'number' && 
         !isNaN(coord.lat) && 
         !isNaN(coord.lng) &&
         coord.lat >= -90 && coord.lat <= 90 &&
         coord.lng >= -180 && coord.lng <= 180;
};

// Helper function to deduplicate waypoints
const deduplicateWaypoints = (waypoints: LatLng[]): LatLng[] => {
  const seen = new Set<string>();
  return waypoints.filter(wp => {
    if (!isValidCoordinate(wp)) return false;
    const key = `${wp.lat.toFixed(6)},${wp.lng.toFixed(6)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const buildUrl = (origin:LatLng, destination:LatLng, waypoints:LatLng[]) => {
  // Validate coordinates
  if (!isValidCoordinate(origin) || !isValidCoordinate(destination)) {
    throw new Error('Invalid origin or destination coordinates');
  }
  
  // Deduplicate and validate waypoints
  const validWaypoints = deduplicateWaypoints(waypoints);
  
  const o = `${origin.lat},${origin.lng}`;
  const d = `${destination.lat},${destination.lng}`;
  const w = validWaypoints.map(p=>`${p.lat},${p.lng}`).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${o}&destination=${d}${w?`&waypoints=${encodeURIComponent(w)}`:''}&travelmode=driving`;
};

// Helper function to calculate distance between two points (Haversine formula)
const haversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c * 1000; // Return distance in meters
};

export async function POST(req: NextRequest) {
  try {
    if (!KEY) return NextResponse.json({error:'Missing Google Maps API key'}, {status:500});

    const body = (await req.json()) as Body;
    if (!body?.school || !Array.isArray(body.students)) return NextResponse.json({error:'Bad request'}, {status:400});

    // Determine direction - use explicit direction field or infer from type
    const direction = body.direction || (body.type === 'AM' || body.type === 'toSchool' ? 'toSchool' : 'fromSchool');
    
    // Calculate canSupervise (placeholder - would need actual trip/user data)
    const canSupervise = true; // TODO: Implement actual logic based on trip.allowDriverAsSupervisor || user.supervisorMode

    if (direction === 'toSchool') {
      // P4: Enhanced logic for "To School" direction
      
      // 1. Filter students: keep those with status !== "boarded" && status !== "dropped" && status !== "absent"
      // Also validate coordinates
      const filteredStudents = body.students.filter(s => 
        s.status !== 'boarded' && s.status !== 'dropped' && s.status !== 'absent' &&
        isValidCoordinate({ lat: s.lat, lng: s.lng }),
      );

      if (filteredStudents.length === 0) {
        // No students to pick up, just navigate to school
        return NextResponse.json({
          url: buildUrl(body.driver || body.school, body.school, []),
          orderedStops: [],
          canSupervise,
        });
      }

      // 2. Determine origin: driver || nearest student || school
      let origin: LatLng;
      if (body.driver?.lat && body.driver?.lng) {
        origin = body.driver;
      } else if (filteredStudents.length > 0) {
        // Find nearest student to school as fallback origin
        const nearestStudent = filteredStudents.reduce((nearest, student) => {
          const distToSchool = haversineDistance(student.lat, student.lng, body.school.lat, body.school.lng);
          const nearestDistToSchool = haversineDistance(nearest.lat, nearest.lng, body.school.lat, body.school.lng);
          return distToSchool < nearestDistToSchool ? student : nearest;
        });
        origin = { lat: nearestStudent.lat, lng: nearestStudent.lng };
      } else {
        origin = body.school;
      }

      // 3. Build Google Directions with optimization
      const allWp = filteredStudents.map(s => ({ lat: s.lat, lng: s.lng }));
      const waypointsParam = 'optimize:true|' + allWp.map(p => `${p.lat},${p.lng}`).join('|');

      const url = 'https://maps.googleapis.com/maps/api/directions/json?' + new URLSearchParams({
        origin: `${origin.lat},${origin.lng}`,
        destination: `${body.school.lat},${body.school.lng}`,
        waypoints: waypointsParam,
        departure_time: 'now',
        traffic_model: 'best_guess',
        key: KEY!,
      }).toString();

      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (!data?.routes?.[0]) {
        return NextResponse.json({error:'No route', gmapsError:data?.status||'UNKNOWN'}, {status:400});
      }

      const order: number[] = data.routes[0].waypoint_order || [];
      const orderedStudents = order.map(i => filteredStudents[i]);

      return NextResponse.json({
        url: buildUrl(origin, body.school, orderedStudents.map(s => ({ lat: s.lat, lng: s.lng }))),
        orderedStops: orderedStudents.map(s => s.id),
        canSupervise,
      });

    } else {
      // P5: "From School" logic with near/far proximity threshold
      const NEAR_SCHOOL_M = 150; // Proximity threshold in meters
      
      // 1. Filter students: keep those with status !== "dropped" && status !== "absent"
      // Also validate coordinates
      const filteredStudents = body.students.filter(s => 
        s.status !== 'dropped' && s.status !== 'absent' &&
        isValidCoordinate({ lat: s.lat, lng: s.lng }),
      );

      if (filteredStudents.length === 0) {
        return NextResponse.json({
          url: buildUrl(body.school, body.school, []),
          orderedStops: [],
          canSupervise,
        });
      }

      // 2. Compute driver to school distance
      const driverToSchoolMeters = body.driver?.lat && body.driver?.lng
        ? haversineDistance(body.driver.lat, body.driver.lng, body.school.lat, body.school.lng)
        : 0; // If no driver location, assume at school

      const studentHomes = filteredStudents.map(s => ({ lat: s.lat, lng: s.lng }));

      if (driverToSchoolMeters > NEAR_SCHOOL_M) {
        // A) FAR MODE: Driver is far from school
        // Strategy: Two separate API calls for optimal routing
        
        // First call: Driver to school (no optimization needed)
        const driverToSchoolUrl = 'https://maps.googleapis.com/maps/api/directions/json?' + new URLSearchParams({
          origin: `${body.driver!.lat},${body.driver!.lng}`,
          destination: `${body.school.lat},${body.school.lng}`,
          departure_time: 'now',
          traffic_model: 'best_guess',
          key: KEY!,
        }).toString();

        // Second call: School to homes (with optimization)
        const waypointsParam = 'optimize:true|' + studentHomes.map(p => `${p.lat},${p.lng}`).join('|');
        const schoolToHomesUrl = 'https://maps.googleapis.com/maps/api/directions/json?' + new URLSearchParams({
          origin: `${body.school.lat},${body.school.lng}`,
          destination: `${studentHomes[0].lat},${studentHomes[0].lng}`,
          waypoints: waypointsParam,
          departure_time: 'now',
          traffic_model: 'best_guess',
          key: KEY!,
        }).toString();

        // Execute both API calls
        const [driverToSchoolRes, schoolToHomesRes] = await Promise.all([
          fetch(driverToSchoolUrl, { cache: 'no-store' }),
          fetch(schoolToHomesUrl, { cache: 'no-store' }),
        ]);

        const [driverToSchoolData, schoolToHomesData] = await Promise.all([
          driverToSchoolRes.json(),
          schoolToHomesRes.json(),
        ]);

        if (!schoolToHomesData?.routes?.[0]) {
          return NextResponse.json({error:'No route for school to homes', gmapsError:schoolToHomesData?.status||'UNKNOWN'}, {status:400});
        }

        // Get optimized order from school-to-homes call
        const order: number[] = schoolToHomesData.routes[0].waypoint_order || [];
        const orderedStudents = order.map(i => filteredStudents[i]);

        // Build final URL: driver -> school -> optimized homes
        const finalDestination = orderedStudents.length > 0
          ? { lat: orderedStudents[orderedStudents.length - 1].lat, lng: orderedStudents[orderedStudents.length - 1].lng }
          : body.school;

        const allWaypoints = [
          body.school, // First waypoint is school
          ...orderedStudents.slice(0, -1).map(s => ({ lat: s.lat, lng: s.lng })), // Intermediate homes
        ];

        return NextResponse.json({
          url: buildUrl(body.driver!, finalDestination, allWaypoints),
          orderedStops: orderedStudents.map(s => s.id),
          canSupervise,
          mode: 'far', // Indicate this is far mode for client reference
        });

      } else {
        // B) NEAR MODE: Driver is at or near school
        // Skip the school hop, go directly to optimized homes
        
        const waypointsParam = 'optimize:true|' + studentHomes.map(p => `${p.lat},${p.lng}`).join('|');

        const url = 'https://maps.googleapis.com/maps/api/directions/json?' + new URLSearchParams({
          origin: `${body.school.lat},${body.school.lng}`,
          destination: `${studentHomes[0].lat},${studentHomes[0].lng}`,
          waypoints: waypointsParam,
          departure_time: 'now',
          traffic_model: 'best_guess',
          key: KEY!,
        }).toString();

        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json();
        if (!data?.routes?.[0]) {
          return NextResponse.json({error:'No route', gmapsError:data?.status||'UNKNOWN'}, {status:400});
        }

        const order: number[] = data.routes[0].waypoint_order || [];
        const orderedStudents = order.map(i => filteredStudents[i]);

        const destination: LatLng = orderedStudents.length > 0
          ? { lat: orderedStudents[orderedStudents.length - 1].lat, lng: orderedStudents[orderedStudents.length - 1].lng }
          : body.school;

        const wpForUrl = orderedStudents.length > 0
          ? orderedStudents.slice(0, -1).map(s => ({ lat: s.lat, lng: s.lng }))
          : [];

        return NextResponse.json({
          url: buildUrl(body.school, destination, wpForUrl),
          orderedStops: orderedStudents.map(s => s.id),
          canSupervise,
          mode: 'near', // Indicate this is near mode for client reference
        });
      }
    }
  } catch (e: any) {
    return NextResponse.json({error:'Server error', detail:e?.message||String(e)}, {status:500});
  }
}
