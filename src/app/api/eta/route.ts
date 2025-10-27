import { NextRequest, NextResponse } from 'next/server';

interface ETARequest {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
}

interface ETAResponse {
  etaMins: number;
  distanceM: number;
}

export async function POST(request: NextRequest) {
  try {
    const body: ETARequest = await request.json();
    const { origin, destination } = body;

    // Validate input
    if (!origin?.lat || !origin?.lng || !destination?.lat || !destination?.lng) {
      return NextResponse.json(
        { error: 'Invalid origin or destination coordinates' },
        { status: 400 },
      );
    }

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_SERVER_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Maps API key not configured' },
        { status: 500 },
      );
    }

    // Build Distance Matrix API URL
    const url = new URL('https://maps.googleapis.com/maps/api/distancematrix/json');
    url.searchParams.set('origins', `${origin.lat},${origin.lng}`);
    url.searchParams.set('destinations', `${destination.lat},${destination.lng}`);
    url.searchParams.set('mode', 'driving');
    url.searchParams.set('traffic_model', 'best_guess');
    url.searchParams.set('departure_time', 'now');
    url.searchParams.set('key', apiKey);

    // Fetch from Google Distance Matrix API
    const response = await fetch(url.toString());
    const data = await response.json();

    if (data.status !== 'OK') {
      console.error('Distance Matrix API error:', data);
      
      // If it's a legacy API error or request denied, fall back to straight-line calculation
      if (data.status === 'REQUEST_DENIED' || data.error_message?.includes('legacy API')) {
        console.log('Google Maps API not available, falling back to straight-line calculation');
        
        // Calculate straight-line distance using Haversine formula
        const R = 6371000; // Earth's radius in meters
        const lat1Rad = (origin.lat * Math.PI) / 180;
        const lat2Rad = (destination.lat * Math.PI) / 180;
        const deltaLatRad = ((destination.lat - origin.lat) * Math.PI) / 180;
        const deltaLngRad = ((destination.lng - origin.lng) * Math.PI) / 180;

        const a = Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
                  Math.cos(lat1Rad) * Math.cos(lat2Rad) *
                  Math.sin(deltaLngRad / 2) * Math.sin(deltaLngRad / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const straightLineDistanceM = R * c;

        // Apply road network factor (roads are not straight lines)
        // Typical road network factor is 1.2-1.4 for urban areas
        const roadNetworkFactor = 1.3;
        const actualRoadDistanceM = straightLineDistanceM * roadNetworkFactor;

        // Determine time-based speed factors
        const currentHour = new Date().getHours();
        let speedFactor = 1.0;
        
        // Adjust speed based on time of day (school bus hours)
        if ((currentHour >= 7 && currentHour <= 9) || (currentHour >= 14 && currentHour <= 16)) {
          // Peak school hours - slower due to traffic and frequent stops
          speedFactor = 0.6; // 40% slower
        } else if (currentHour >= 6 && currentHour <= 18) {
          // Daytime - moderate traffic
          speedFactor = 0.8; // 20% slower
        } else {
          // Off-peak hours
          speedFactor = 1.0; // Normal speed
        }

        // Base speed for school bus in urban areas (accounting for stops)
        const baseSpeedKmh = 25; // School buses are slower due to frequent stops
        const adjustedSpeedKmh = baseSpeedKmh * speedFactor;
        const adjustedSpeedMs = adjustedSpeedKmh * 1000 / 3600; // Convert to m/s
        
        // Calculate travel time
        let etaMins = Math.round((actualRoadDistanceM / adjustedSpeedMs) / 60);
        
        // Add buffer time for school bus operations (stops, loading/unloading)
        const distanceKm = actualRoadDistanceM / 1000;
        let bufferMins = 0;
        
        if (distanceKm > 10) {
          bufferMins = 8; // Long distance
        } else if (distanceKm > 5) {
          bufferMins = 5; // Medium distance
        } else if (distanceKm > 1) {
          bufferMins = 3; // Short distance
        } else {
          bufferMins = 1; // Very short distance
        }
        
        etaMins += bufferMins;

        const result: ETAResponse = {
          etaMins: Math.max(2, etaMins), // Minimum 2 minutes for realistic school bus timing
          distanceM: Math.round(actualRoadDistanceM),
        };

        return NextResponse.json(result);
      }
      
      return NextResponse.json(
        { error: 'Failed to calculate distance and time' },
        { status: 500 },
      );
    }

    const element = data.rows[0]?.elements[0];
    if (!element || element.status !== 'OK') {
      console.error('Distance Matrix element error:', element);
      return NextResponse.json(
        { error: 'No route found between origin and destination' },
        { status: 404 },
      );
    }

    // Extract duration in traffic (if available) or regular duration
    const durationInTraffic = element.duration_in_traffic?.value;
    const duration = element.duration?.value;
    const distance = element.distance?.value;

    if (!duration || !distance) {
      return NextResponse.json(
        { error: 'Invalid response from Distance Matrix API' },
        { status: 500 },
      );
    }

    // Use traffic-aware duration if available, otherwise fall back to regular duration
    const durationSeconds = durationInTraffic || duration;
    const etaMins = Math.round(durationSeconds / 60);
    const distanceM = distance;

    const result: ETAResponse = {
      etaMins,
      distanceM,
    };

    return NextResponse.json(result);

  } catch (error) {
    console.error('ETA API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
