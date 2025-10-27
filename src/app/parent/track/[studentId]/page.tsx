'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, onSnapshot, collection, query, where, orderBy, limit, getDocs, getDoc, Timestamp } from 'firebase/firestore';
import { GoogleMap, Marker, useJsApiLoader } from '@react-google-maps/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MapPin, Clock, Navigation, StopCircle, ArrowLeft, Wifi, WifiOff, Loader2 } from 'lucide-react';
import { useProfile } from '@/lib/useProfileSimple';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';

// Custom hook for responsive map dimensions
const useResponsiveMapSize = () => {
  const [mapSize, setMapSize] = useState({
    width: '100%',
    height: '400px',
  });

  useEffect(() => {
    const updateMapSize = () => {
      const width = window.innerWidth;
      setMapSize({
        width: '100%',
        height: width < 640 ? '300px' : width < 1024 ? '350px' : '400px',
      });
    };

    // Set initial size
    updateMapSize();

    // Add event listener
    window.addEventListener('resize', updateMapSize);

    // Cleanup
    return () => window.removeEventListener('resize', updateMapSize);
  }, []);

  return mapSize;
};

interface LiveLocation {
  lat: number;
  lng: number;
  timestamp: any;
  tripId?: string;
  direction?: 'toSchool' | 'fromSchool';
}

interface TripEvent {
  id: string;
  type: string;
  timestamp: any;
  studentId?: string;
  tripId?: string;
}

interface ETAData {
  etaMins: number;
  distanceM: number;
}

const mapContainerStyle = {
  width: '100%',
  height: '400px',
};

const defaultCenter = {
  lat: 40.7128,
  lng: -74.0060,
};

export default function TrackStudentPage() {
  const params = useParams();
  const router = useRouter();
  const studentId = params.studentId as string;
  const { profile } = useProfile();
  const { toast } = useToast();
  const mapSize = useResponsiveMapSize();

  const [isTracking, setIsTracking] = useState(false);
  const [liveLocation, setLiveLocation] = useState<LiveLocation | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [eta, setEta] = useState<ETAData | null>(null);
  const [recentEvents, setRecentEvents] = useState<TripEvent[]>([]);
  const [studentData, setStudentData] = useState<any>(null);
  const [activeTrip, setActiveTrip] = useState<any>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'connecting' | 'disconnected'>('connecting');
  const [isLoadingStudent, setIsLoadingStudent] = useState(true);
  const [isLoadingTrip, setIsLoadingTrip] = useState(true);

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
  });

  // Fetch student data for home location
  useEffect(() => {
    if (!profile?.schoolId || !studentId) return;

    setIsLoadingStudent(true);
    setConnectionStatus('connecting');

    const studentRef = doc(db, `schools/${profile.schoolId}/students/${studentId}`);
    const unsubscribe = onSnapshot(
      studentRef, 
      (doc) => {
        if (doc.exists()) {
          setStudentData(doc.data());
          setConnectionStatus('connected');
        } else {
          setConnectionStatus('disconnected');
        }
        setIsLoadingStudent(false);
      },
      (error) => {
        console.error('Error fetching student data:', error);
        setConnectionStatus('disconnected');
        setIsLoadingStudent(false);
        toast({
          title: 'Connection Error',
          description: 'Unable to load student data. Please check your connection.',
          variant: 'destructive',
        });
      },
    );

    return unsubscribe;
  }, [profile?.schoolId, studentId, toast]);

  // Detect active trips for the student and auto-start tracking
  useEffect(() => {
    if (!profile?.schoolId || !studentId) return;

    const startOfToday = () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return Timestamp.fromDate(today);
    };

    // Query for active trips today
    const tripsQuery = query(
      collection(db, `schools/${profile.schoolId}/trips`),
      where('startedAt', '>=', startOfToday()),
      orderBy('startedAt', 'desc'),
    );

    const unsubscribe = onSnapshot(tripsQuery, async (snapshot) => {
      if (snapshot.empty) {
        setActiveTrip(null);
        setIsTracking(false);
        return;
      }

      // Find active trip that includes this student
      for (const tripDoc of snapshot.docs) {
        const tripData = tripDoc.data();
        
        // Check if trip is active and not ended
        if (tripData.status === 'active' && !tripData.endedAt) {
          // Check if this student is in the trip's passengers
          const passengersRef = collection(db, `schools/${profile.schoolId}/trips/${tripDoc.id}/passengers`);
          const passengerQuery = query(passengersRef, where('studentId', '==', studentId));
          const passengerSnap = await getDocs(passengerQuery);
          
          if (!passengerSnap.empty) {
            // Found active trip with this student
            setActiveTrip({ id: tripDoc.id, ...tripData });
            // Automatically start tracking when active trip is found
            setIsTracking(true);
            break;
          }
        }
      }
    });

    return unsubscribe;
  }, [profile?.schoolId, studentId]);

  // Subscribe to live location when tracking
  useEffect(() => {
    if (!isTracking || !profile?.schoolId || !activeTrip) return;

    // Subscribe to the active trip's current location
    const tripRef = doc(db, `schools/${profile.schoolId}/trips/${activeTrip.id}`);
    const unsubscribe = onSnapshot(tripRef, (doc) => {
      if (doc.exists()) {
        const tripData = doc.data();
        if (tripData.currentLocation) {
          const liveLocationData: LiveLocation = {
            lat: tripData.currentLocation.lat,
            lng: tripData.currentLocation.lng,
            timestamp: tripData.updatedAt || new Date(),
            direction: tripData.direction || 'toSchool',
          };
          setLiveLocation(liveLocationData);
          setLastUpdated(new Date());
        }
      } else {
        setLiveLocation(null);
        setLastUpdated(null);
      }
    });

    return unsubscribe;
  }, [isTracking, profile?.schoolId, activeTrip]);

  // Fetch recent events
  useEffect(() => {
    if (!profile?.schoolId || !studentId) return;

    const fetchRecentEvents = async () => {
      try {
        // Query events across all trips for this student
        const eventsQuery = query(
          collection(db, `schools/${profile.schoolId}/trips`),
          orderBy('createdAt', 'desc'),
          limit(10),
        );

        const tripsSnap = await getDocs(eventsQuery);
        const allEvents: TripEvent[] = [];

        for (const tripDoc of tripsSnap.docs) {
          const eventsRef = collection(db, `schools/${profile.schoolId}/trips/${tripDoc.id}/events`);
          const studentEventsQuery = query(
            eventsRef,
            where('studentId', '==', studentId),
            where('type', 'in', ['boarded', 'dropped', 'arrived', 'approaching']),
            orderBy('timestamp', 'desc'),
            limit(5),
          );

          const eventsSnap = await getDocs(studentEventsQuery);
          eventsSnap.docs.forEach(doc => {
            allEvents.push({
              id: doc.id,
              tripId: tripDoc.id,
              ...doc.data(),
            } as TripEvent);
          });
        }

        // Sort all events by timestamp and take the 5 most recent
        allEvents.sort((a, b) => b.timestamp?.toDate() - a.timestamp?.toDate());
        setRecentEvents(allEvents.slice(0, 5));
      } catch (error) {
        console.error('Error fetching recent events:', error);
      }
    };

    fetchRecentEvents();
  }, [profile?.schoolId, studentId]);

  // Calculate ETA when live location changes
  useEffect(() => {
    if (!liveLocation || !studentData || !activeTrip) return;

    // Get student home location from available fields
    const studentLocation = studentData.coordinates || 
      (studentData.pickupLat && studentData.pickupLng ? 
        { lat: studentData.pickupLat, lng: studentData.pickupLng } : null);

    if (!studentLocation) return;

    const calculateETA = async () => {
      try {
        // First try route-based ETA calculation that considers all stops
        if (profile?.schoolId && activeTrip?.id) {
          const routeResponse = await fetch('/api/driver-route-eta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              driverLocation: {
                latitude: liveLocation.lat,
                longitude: liveLocation.lng,
              },
              targetStudentId: studentId,
              tripId: activeTrip.id,
              schoolId: profile.schoolId,
            }),
          });

          if (routeResponse.ok) {
            const routeEtaData = await routeResponse.json();
            setEta({ 
              etaMins: routeEtaData.etaMins, 
              distanceM: routeEtaData.distanceM, 
            });
            return;
          }
        }

        // Fallback to simple direct ETA calculation
        const response = await fetch('/api/eta', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin: { lat: liveLocation.lat, lng: liveLocation.lng },
            destination: studentLocation,
          }),
        });

        if (response.ok) {
          const etaData: ETAData = await response.json();
          setEta(etaData);
        } else {
          // Final fallback: calculate simple straight-line ETA
          const distance = calculateDistance(
            liveLocation.lat, liveLocation.lng,
            studentLocation.lat, studentLocation.lng,
          );
          const avgSpeed = 30; // km/h average speed
          const etaMins = Math.round((distance / avgSpeed) * 60);
          setEta({ etaMins, distanceM: distance * 1000 });
        }
      } catch (error) {
        console.error('Error calculating ETA:', error);
        // Fallback calculation
        const distance = calculateDistance(
          liveLocation.lat, liveLocation.lng,
          studentLocation.lat, studentLocation.lng,
        );
        const avgSpeed = 30; // km/h average speed
        const etaMins = Math.round((distance / avgSpeed) * 60);
        setEta({ etaMins, distanceM: distance * 1000 });
      }
    };



    calculateETA();

    // Update ETA every 30 seconds for more frequent updates
    const interval = setInterval(calculateETA, 30000);
    return () => clearInterval(interval);
  }, [liveLocation, studentData, activeTrip]);

  // Helper function to calculate distance between two points
  const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in km
  };

  const handleStartTracking = useCallback(() => {
    setIsTracking(true);
    toast({
      title: 'Tracking started',
      description: "Now tracking your child's bus location",
    });
  }, [toast]);

  const handleStopTracking = useCallback(() => {
    setIsTracking(false);
    setLiveLocation(null);
    setLastUpdated(null);
    setEta(null);
    toast({
      title: 'Tracking stopped',
      description: 'Bus tracking has been stopped',
    });
  }, [toast]);

  const formatEventType = (type: string) => {
    switch (type) {
    case 'boarded': return 'Boarded Bus';
    case 'dropped': return 'Dropped Off';
    case 'arrived': return 'Bus Arrived';
    case 'approaching': return 'Bus Approaching';
    default: return type;
    }
  };

  const getEventColor = (type: string) => {
    switch (type) {
    case 'boarded': return 'bg-green-500';
    case 'dropped': return 'bg-blue-500';
    case 'arrived': return 'bg-orange-500';
    case 'approaching': return 'bg-yellow-500';
    default: return 'bg-gray-500';
    }
  };

  if (!isLoaded) {
    return <div className="flex items-center justify-center h-screen">Loading map...</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-4xl">
        <div className="space-y-6">
          {/* Header Section - Mobile Responsive */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              {/* Back Navigation Button */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.back()}
                className="h-9 w-9 p-0 sm:h-10 sm:w-auto sm:px-3 touch-manipulation"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline ml-2">Back</span>
              </Button>
              
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold">
                    {isLoadingStudent ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" />
                         Loading...
                      </span>
                    ) : (
                      `Track ${studentData?.name || 'Student'}`
                    )}
                  </h1>
                   
                  {/* Connection Status Indicator */}
                  <div className="flex items-center">
                    {connectionStatus === 'connected' && (
                      <Wifi className="w-4 h-4 text-green-500" title="Connected" />
                    )}
                    {connectionStatus === 'connecting' && (
                      <Loader2 className="w-4 h-4 animate-spin text-yellow-500" title="Connecting..." />
                    )}
                    {connectionStatus === 'disconnected' && (
                      <WifiOff className="w-4 h-4 text-red-500" title="Disconnected" />
                    )}
                  </div>
                </div>
                <p className="text-sm sm:text-base text-muted-foreground">Real-time bus location tracking</p>
              </div>
            </div>
             
            {/* Status and Controls - Stack on mobile */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              {activeTrip && (
                <Badge variant="outline" className="flex items-center gap-2 px-3 py-1">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                   Active Trip
                </Badge>
              )}
              {!isTracking ? (
                <Button 
                  onClick={handleStartTracking} 
                  className="w-full sm:w-auto h-10 flex items-center gap-2 touch-manipulation" 
                  disabled={!activeTrip}
                >
                  <MapPin className="w-4 h-4" />
                  {activeTrip ? 'Track Bus' : 'No Active Trip'}
                </Button>
              ) : (
                <Button 
                  onClick={handleStopTracking} 
                  variant="destructive" 
                  className="w-full sm:w-auto h-10 flex items-center gap-2 touch-manipulation"
                >
                  <StopCircle className="w-4 h-4" />
                  Stop Tracking
                </Button>
              )}
            </div>
          </div>

          {/* Auto-show map when there's an active trip */}
          {(isTracking || activeTrip) && (
            <Card className="overflow-hidden">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Navigation className="w-5 h-5" />
                  Live Bus Location
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 sm:p-6 sm:pt-0">
                {liveLocation ? (
                  <div className="space-y-4">
                    <div className="relative">
                      <GoogleMap
                        mapContainerStyle={mapSize}
                        center={{ lat: liveLocation.lat, lng: liveLocation.lng }}
                        zoom={13}
                        options={{
                          zoomControl: true,
                          mapTypeControl: false,
                          streetViewControl: false,
                          fullscreenControl: false,
                        }}
                      >
                        {/* Bus marker */}
                        <Marker
                          position={{ lat: liveLocation.lat, lng: liveLocation.lng }}
                          icon={{
                            url: 'https://maps.google.com/mapfiles/ms/icons/bus.png',
                            scaledSize: new google.maps.Size(40, 40),
                          }}
                          title="Bus Location"
                        />
                  
                        {/* Student home location marker */}
                        {(studentData?.pickupLat && studentData?.pickupLng) || studentData?.coordinates ? (
                          <Marker
                            position={{ 
                              lat: studentData?.coordinates?.lat || studentData?.pickupLat || 0, 
                              lng: studentData?.coordinates?.lng || studentData?.pickupLng || 0,
                            }}
                            icon={{
                              url: 'https://maps.google.com/mapfiles/ms/icons/red-dot.png',
                              scaledSize: new google.maps.Size(32, 32),
                            }}
                            title={`${studentData?.name || 'Student'} Home`}
                          />
                        ) : null}
                      </GoogleMap>
                    </div>
                
                    {/* Mobile-friendly info panel */}
                    <div className="p-4 sm:p-0 sm:pt-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-muted-foreground" />
                          <span className="text-sm text-muted-foreground">
                        Updated {lastUpdated ? `${Math.round((Date.now() - lastUpdated.getTime()) / 1000)}s ago` : 'just now'}
                          </span>
                        </div>
                    
                        {eta && (
                          <div className="flex flex-col sm:items-end gap-1">
                            <Badge variant="outline" className="flex items-center gap-1 w-fit">
                              <Navigation className="w-3 h-3" />
                          ETA: {eta.etaMins} min
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                          Arrives at {new Date(Date.now() + eta.etaMins * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : activeTrip ? (
                  <div className="text-center py-12 px-4">
                    <div className="flex flex-col items-center gap-4">
                      <div className="relative">
                        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary/20 border-t-primary"></div>
                        <MapPin className="absolute inset-0 m-auto h-6 w-6 text-primary" />
                      </div>
                      <div className="space-y-1 text-center">
                        <p className="font-medium">Waiting for bus location...</p>
                        <p className="text-sm text-muted-foreground">
                          {connectionStatus === 'connected' ? 
                            'Connected - waiting for GPS data' : 
                            'Establishing connection...'
                          }
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 px-4">
                    <div className="flex flex-col items-center gap-3">
                      <div className="rounded-full bg-muted p-3">
                        <StopCircle className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <div className="space-y-1 text-center">
                        <p className="font-medium">No Active Trip</p>
                        <p className="text-sm text-muted-foreground">Trip not in progress</p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                 Recent Activity
                {connectionStatus === 'connecting' && (
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              {isLoadingStudent ? (
              // Loading skeleton
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 border rounded-lg animate-pulse">
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-muted flex-shrink-0" />
                        <div className="h-4 bg-muted rounded w-32" />
                      </div>
                      <div className="h-3 bg-muted rounded w-24 ml-6 sm:ml-0" />
                    </div>
                  ))}
                </div>
              ) : recentEvents.length > 0 ? (
                <div className="space-y-3">
                  {recentEvents.map((event) => (
                    <div key={event.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full flex-shrink-0 ${getEventColor(event.type)}`} />
                        <span className="font-medium text-sm sm:text-base">{formatEventType(event.type)}</span>
                      </div>
                      <span className="text-xs sm:text-sm text-muted-foreground ml-6 sm:ml-0">
                        {event.timestamp?.toDate?.()?.toLocaleString() || 'Unknown time'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="flex flex-col items-center gap-2">
                    <Clock className="w-8 h-8 text-muted-foreground" />
                    <span className="text-muted-foreground">No recent activity</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}