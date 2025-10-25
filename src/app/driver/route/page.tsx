"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// 🔧 Adjust these two imports to match your project (e.g. "@/hooks/useAuth", "@/lib/useProfile")
import { useProfile } from "@/lib/useProfileSimple";

// Firebase
import {
  doc,
  getDoc,
  getDocs,
  updateDoc,
  setDoc,
  onSnapshot,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { app, db } from "@/lib/firebase"; // 🔧 adjust if your firebase export path differs

// UI (shadcn-like; adjust if you use other components)
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast"; // 🔧 adjust if your toast hook differs

// Icons (lucide-react)
import {
  Play,
  Square,
  Users,
  QrCode,
  Phone,
  Navigation,
  MapPin,
  School,
  Route,
  RotateCcw,
  Sun,
  Moon,
  Target,
  Settings,
  UserCheck,
  UserX,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { AbsenceService } from "@/services/admin/AbsenceService";
import { FirebaseService } from "@/services/shared/FirebaseService";

// Trip logging
import { logTripEvent, logPassengerEvent, logLocationUpdate } from "@/lib/tripLogger";
import { validateScanAndApply } from "@/lib/superadmin/functions";

// Firestore queries
import { getLinkedParentsByStudent, startOfToday } from "@/lib/firestoreQueries";

// Event emissions
import { TripEvents } from "@/lib/events";
import { useTodayTrip } from "@/lib/useTodayTrip";
import { logBell } from "@/lib/notifications";
import { canSuperviseTrip } from "@/lib/roles";

// Google Maps
import {
  GoogleMap,
  Marker,
  InfoWindow,
  DirectionsRenderer,
  useJsApiLoader,
} from "@react-google-maps/api";

/* ---------------------------------- Types --------------------------------- */

type LatLng = { lat: number; lng: number };

type TripStatus = "scheduled" | "active" | "ended";

type TripDirection = "toSchool" | "fromSchool";

type RouteMode = "morning" | "afternoon";

type TripDoc = {
  id: string;
  routeName?: string;
  busNumber?: string;
  driverId: string;
  direction: TripDirection;
  status: TripStatus;
  startedAt?: Timestamp;
  endedAt?: Timestamp;
  currentLocation?: { lat: number; lng: number; timestamp: Timestamp };
  allowDriverAsSupervisor?: boolean;
  supervisorId?: string;
};

type PassengerDoc = {
  id: string;           // studentId
  name: string;
  grade?: string;
  photoUrl?: string;
  parentPhone?: string;
  // stop coordinates (pickup/home)
  stop?: { lat: number; lng: number };
  // or legacy fields:
  pickupLat?: number;
  pickupLng?: number;

  status: "pending" | "boarded" | "dropped" | "absent";
  address?: string;
};

type StopPoint = { id: string; name: string; lat: number; lng: number };

async function buildOptimizedGMapsUrl(
  googleApiKey: string,
  origin: { lat: number; lng: number },
  students: StopPoint[],
  destination: { lat: number; lng: number },
  routeMode: "morning" | "afternoon",
  direction?: "toSchool" | "fromSchool",
  schoolId?: string,
  tripId?: string,
  userId?: string
): Promise<{ url: string; orderedIds: string[]; canSupervise?: boolean; mode?: string }> {
  // If no students, return simple route
  if (students.length === 0) {
    const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving`;
    return { url, orderedIds: [], canSupervise: true };
  }

  // If only one student, no optimization needed
  if (students.length === 1) {
    const waypoint = `${students[0].lat},${students[0].lng}`;
    const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&waypoints=${encodeURIComponent(waypoint)}&travelmode=driving`;
    return { url, orderedIds: [students[0].id], canSupervise: true };
  }

  try {
    // Filter out students with invalid coordinates
    const validStudents = students.filter(s => 
      typeof s.lat === 'number' && 
      typeof s.lng === 'number' && 
      !isNaN(s.lat) && 
      !isNaN(s.lng) &&
      s.lat >= -90 && s.lat <= 90 &&
      s.lng >= -180 && s.lng <= 180
    );

    // Use the enhanced navigation API endpoint
    const response = await fetch('/api/nav/prepare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: routeMode === "morning" ? "AM" : "PM",
        direction: direction || (routeMode === "morning" ? "toSchool" : "fromSchool"),
        school: destination,
        driver: origin,
        schoolId,
        tripId,
        userId,
        students: validStudents.map(s => ({
          id: s.id,
          lat: s.lat,
          lng: s.lng,
          name: s.name,
          status: "pending" // Default status for optimization
        }))
      })
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    return {
      url: data.url,
      orderedIds: data.orderedStops || validStudents.map(s => s.id),
      canSupervise: data.canSupervise,
      mode: data.mode
    };
  } catch (error) {
    console.warn('Traffic-aware optimization failed, falling back to simple route:', error);
    
    // Fallback to simple route if API fails
    const waypoints = validStudents.map(s => `${s.lat},${s.lng}`).join("|");
    const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&waypoints=${encodeURIComponent(waypoints)}&travelmode=driving`;
    return { url, orderedIds: validStudents.map(s => s.id), canSupervise: true };
  }
}

type SchoolSettings = {
  schoolGeo?: LatLng;
  name?: string;
};

/* --------------------------- Small helper utilities ------------------------ */

const asLatLng = (s: PassengerDoc): LatLng | null => {
  // Prioritize pickupLat/pickupLng first
  if (typeof s.pickupLat === "number" && typeof s.pickupLng === "number") {
    return { lat: s.pickupLat, lng: s.pickupLng };
  }
  // Fallback to existing stop coordinates
  if (s.stop && typeof s.stop.lat === "number" && typeof s.stop.lng === "number") {
    return { lat: s.stop.lat, lng: s.stop.lng };
  }
  return null;
};

const getPosForDirection = (s: any, dir: TripDirection): LatLng | null => {
  if (dir === "toSchool") {
    if (s?.pickupLocation && typeof s.pickupLocation.latitude === "number" && typeof s.pickupLocation.longitude === "number") {
      return { lat: s.pickupLocation.latitude, lng: s.pickupLocation.longitude };
    }
    if (typeof s?.pickupLat === "number" && typeof s?.pickupLng === "number") {
      return { lat: s.pickupLat, lng: s.pickupLng };
    }
    if (s?.stop && typeof s.stop.lat === "number" && typeof s.stop.lng === "number") {
      return { lat: s.stop.lat, lng: s.stop.lng };
    }
    return null;
  } else {
    if (s?.dropLocation && typeof s.dropLocation.latitude === "number" && typeof s.dropLocation.longitude === "number") {
      return { lat: s.dropLocation.latitude, lng: s.dropLocation.longitude };
    }
    if (typeof s?.homeLat === "number" && typeof s?.homeLng === "number") {
      return { lat: s.homeLat, lng: s.homeLng };
    }
    if (s?.stop && typeof s.stop.lat === "number" && typeof s.stop.lng === "number") {
      return { lat: s.stop.lat, lng: s.stop.lng };
    }
    if (typeof s?.pickupLat === "number" && typeof s?.pickupLng === "number") {
      return { lat: s.pickupLat, lng: s.pickupLng };
    }
    return null;
  }
};

function toSafeName(student: any, fallback?: string) {
  const firstLast =
    [student?.firstName, student?.lastName].filter(Boolean).join(" ").trim();
  return (student?.name ?? student?.displayName ?? firstLast) || fallback || "Student";
}

const toDriverLatLng = (geo?: { latitude: number; longitude: number } | null): LatLng | undefined =>
  geo ? { lat: geo.latitude, lng: geo.longitude } : undefined;

const fmtTime = (ts?: Timestamp) =>
  ts ? new Date(ts.toDate()).toLocaleTimeString() : "—";

// Haversine distance calculation in kilometers
const haversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

/* --------------------------------- Page ----------------------------------- */

export default function DriverRoutePage() {
  const router = useRouter();
  const { user, profile, loading: profileLoading } = useProfile(); // expects { schoolId, role, ... }
  const { toast } = useToast();

  // Firestore data
  const [school, setSchool] = useState<SchoolSettings | null>(null);
  const [trip, setTrip] = useState<TripDoc | null>(null);
  
  // Debug: Track trip state changes
  useEffect(() => {
    console.log("[RoutePage] Trip state changed:", trip ? {
      id: trip.id,
      status: trip.status,
      endedAt: trip.endedAt,
      startedAt: trip.startedAt
    } : "null");
  }, [trip]);
  const [passengers, setPassengers] = useState<PassengerDoc[]>([]);
  // Offline queue for passenger status updates
  const STATUS_QUEUE_KEY = 'rm_passenger_status_queue';
  type QueuedStatusUpdate = {
    schoolId: string;
    tripId: string;
    studentId: string;
    status: 'pending' | 'boarded' | 'dropped' | 'absent';
    location?: { lat: number; lng: number } | null;
    at: number;
  };
  const readStatusQueue = (): QueuedStatusUpdate[] => {
    try {
      const raw = localStorage.getItem(STATUS_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as QueuedStatusUpdate[]) : [];
    } catch {
      return [];
    }
  };
  const writeStatusQueue = (items: QueuedStatusUpdate[]) => {
    try {
      const MAX_QUEUE = 300;
      localStorage.setItem(STATUS_QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUE)));
      window.dispatchEvent(new Event('rm_status_queue_updated'));
    } catch {}
  };
  const enqueueStatusUpdate = (item: QueuedStatusUpdate) => {
    const q = readStatusQueue();
    q.push(item);
    writeStatusQueue(q);
  };
  // Overlay queued statuses from shared localStorage for cross-component sync
  const overlayQueuedStatuses = useCallback(() => {
    if (!profile?.schoolId || !trip?.id) return;
    const q = readStatusQueue();
    if (!q.length) return;
    const relevant = q.filter(i => i.schoolId === profile.schoolId && i.tripId === trip.id);
    if (!relevant.length) return;
    const latestByStudent = new Map<string, QueuedStatusUpdate>();
    for (const item of relevant) {
      const prev = latestByStudent.get(item.studentId);
      if (!prev || (item.at > prev.at)) latestByStudent.set(item.studentId, item);
    }
    setPassengers(prev => prev.map(p => {
      const sid = p.studentId || p.id;
      const queued = sid ? latestByStudent.get(String(sid)) : undefined;
      if (queued && p.status !== queued.status) {
        return { ...p, status: queued.status };
      }
      return p;
    }));
  }, [profile?.schoolId, trip?.id]);
  const statusFlushingRef = useRef(false);
  const statusFlushTimerRef = useRef<NodeJS.Timeout | null>(null);
  const statusBackoffRef = useRef(1000);
  const MAX_STATUS_BACKOFF_MS = 60_000;
  const scheduleStatusFlush = () => {
    if (!navigator.onLine) return;
    if (statusFlushTimerRef.current) return;
    const delay = statusBackoffRef.current;
    statusFlushTimerRef.current = setTimeout(() => {
      statusFlushTimerRef.current = null;
      flushStatusQueue();
    }, delay);
  };
  const flushStatusQueue = async () => {
    if (statusFlushingRef.current) return;
    if (!navigator.onLine || !profile?.schoolId) return;
    let q = readStatusQueue();
    if (!q.length) return;
    statusFlushingRef.current = true;
    try {
      while (q.length) {
        const item = q[0];
        try {
          // Prefer Cloud Function to apply business rules, fallback to Firestore on transient errors
          const action = item.status === 'boarded' ? 'board' : item.status === 'dropped' ? 'drop' : 'absent';
          try {
            await validateScanAndApply({
              schoolId: item.schoolId,
              tripId: item.tripId,
              passengerId: item.studentId,
              studentId: item.studentId,
              action,
            });
          } catch (fnErr: any) {
            const codeMsg = fnErr?.code || fnErr?.message || '';
            const transient = typeof codeMsg === 'string' && (codeMsg.includes('internal') || codeMsg.includes('unavailable') || codeMsg.includes('deadline'));
            if (!transient) throw fnErr;
            const pRef = doc(db, 'schools', item.schoolId, 'trips', item.tripId, 'passengers', item.studentId);
            await updateDoc(pRef, { status: item.status });
          }

          // Best-effort event log
          const logStatus = item.status === 'boarded' ? 'boarded' : item.status === 'dropped' ? 'dropped' : 'absent';
          const loc = item.location ? { location: item.location } : undefined;
          try { await logPassengerEvent(item.schoolId, item.tripId, item.studentId, logStatus, loc); } catch {}

          // Remove processed item and notify listeners
          q.shift();
          writeStatusQueue(q);
          statusBackoffRef.current = 1000;
        } catch (err) {
          statusBackoffRef.current = Math.min(statusBackoffRef.current * 2, MAX_STATUS_BACKOFF_MS);
          scheduleStatusFlush();
          break;
        }
      }
    } finally {
      statusFlushingRef.current = false;
    }
  };
  useEffect(() => {
    const onOnline = () => {
      statusBackoffRef.current = 1000;
      flushStatusQueue();
    };
    window.addEventListener('online', onOnline);
    // Try an immediate flush on mount
    flushStatusQueue();
    return () => window.removeEventListener('online', onOnline);
  }, [profile?.schoolId]);

  useEffect(() => {
    const onQueueUpdated = () => overlayQueuedStatuses();
    window.addEventListener('rm_status_queue_updated', onQueueUpdated as EventListener);
    // Overlay once on mount and whenever passengers refresh
    overlayQueuedStatuses();
    return () => window.removeEventListener('rm_status_queue_updated', onQueueUpdated as EventListener);
  }, [overlayQueuedStatuses, passengers]);

  const [absentTodaySet, setAbsentTodaySet] = useState<Set<string>>(new Set());
  const absenceListenerIdRef = useRef<string | null>(null);
  const [tripPassengersSet, setTripPassengersSet] = useState<Set<string>>(new Set());
  const absenceFallbackRanRef = useRef(false);

  // Geolocation
  const [driverGeo, setDriverGeo] = useState<{ latitude: number; longitude: number } | null>(null);
  const geoWatchIdRef = useRef<number | null>(null);

  // UI state
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [isPassengersOpen, setIsPassengersOpen] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "boarded" | "dropped" | "absent">("all");

  // QR Scanner refs
  const lastScanRef = useRef<{ id: string; at: number } | null>(null);

  // Supervisor mode ref for auto-opening drawer
  const openedBySupervisorRef = useRef(false);

  // Route state
  const [showRoute, setShowRoute] = useState(false);
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [routing, setRouting] = useState(false);
  const [routeMode, setRouteMode] = useState<RouteMode>("morning");
  const isRoutingRef = useRef(false);
  const autoDrawRanRef = useRef(false);
  
  // Navigation state for resume functionality
  const [orderedStops, setOrderedStops] = useState<string[]>([]);
  const [isNavigating, setIsNavigating] = useState(false);
  const [lastNavUrl, setLastNavUrl] = useState<string>("");
  const [navigationMode, setNavigationMode] = useState<string | null>(null);
  const [canSuperviseNav, setCanSuperviseNav] = useState<boolean>(true);

  // Proximity modal state (TP4)
  const [isProximityModalOpen, setIsProximityModalOpen] = useState(false);
  const [proximityStudent, setProximityStudent] = useState<PassengerDoc | null>(null);
  const [lastProximityNotify, setLastProximityNotify] = useState<number>(0);
  const [wakeLock, setWakeLock] = useState<WakeLockSentinel | null>(null);
  const proximityIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Preferences state (Goal 3)
  const [mapTheme, setMapTheme] = useState<"light" | "dark" | "auto">(() => 
    (localStorage.getItem("driver.mapTheme") as any) || "auto" 
  );
  const [haptics, setHaptics] = useState(true);
  const [sound, setSound] = useState(true);
  const [bgLocation, setBgLocation] = useState(true);

  // Location tracking refs (Goal 4)
  const locationWriteCountRef = useRef(0);
  const lastLocationWriteRef = useRef<number>(0);
  const visibilityIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Map reference
  const [mapRef, setMapRef] = useState<google.maps.Map | null>(null);

  // Google Maps
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  const { isLoaded } = useJsApiLoader({
    id: "driver-route-map",
    googleMapsApiKey: apiKey,
  });

  const filteredPassengers = useMemo(() => {
    if (statusFilter === "all") return passengers;
    return passengers.filter(p => p.status === statusFilter);
  }, [passengers, statusFilter]);

  // Map theme persistence
  useEffect(() => { 
    localStorage.setItem("driver.mapTheme", mapTheme); 
  }, [mapTheme]);

  // Map style arrays
  const LIGHT_STYLE: google.maps.MapTypeStyle[] = [ 
    { featureType:"poi", elementType:"labels", stylers:[{visibility:"off"}] } 
  ]; 
  const DARK_STYLE: google.maps.MapTypeStyle[] = [ 
    { elementType:"geometry", stylers:[{color:"#242f3e"}]}, 
    { elementType:"labels.text.stroke", stylers:[{color:"#242f3e"}]}, 
    { elementType:"labels.text.fill", stylers:[{color:"#746855"}]}, 
    { featureType:"poi", elementType:"labels", stylers:[{visibility:"off"}]} 
  ];

  // Resolve effective theme
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches; 
  const effectiveTheme = mapTheme === "auto" ? (prefersDark ? "dark" : "light") : mapTheme;

  /* -------------------------- Derived counters/state ------------------------ */

  const counts = useMemo(() => {
    const c = { pending: 0, boarded: 0, dropped: 0, absent: 0 };
    for (const p of passengers) {
      if (p.status in c) (c as any)[p.status] += 1;
      else c.pending += 1;
    }
    return c;
  }, [passengers]);

  const studentsWithCoords = useMemo(() => {
    const rawDir = trip?.direction || (routeMode === "morning" ? "toSchool" : "fromSchool");
    const currentDirection = rawDir === "to_school" ? "toSchool" : rawDir === "from_school" ? "fromSchool" : rawDir;

    const withCoords = passengers.filter(p => getPosForDirection(p, currentDirection as TripDirection) !== null).length;

    const nonAbsentWithCoords = passengers.filter(p => {
      const pos = getPosForDirection(p, currentDirection as TripDirection);
      return !!pos && p.status !== "absent";
    });

    const eligibleWithCoords = (currentDirection === "toSchool")
      ? nonAbsentWithCoords.filter(p => p.status !== "boarded").length
      : nonAbsentWithCoords.filter(p => p.status !== "dropped").length;

    const total = passengers.length;
    return { withCoords, total, eligibleWithCoords };
  }, [passengers, routeMode, trip?.direction]);

  const driverLatLng = toDriverLatLng(driverGeo);

  const schoolCenter: LatLng | null =
    school?.schoolGeo && typeof school.schoolGeo.lat === "number" && typeof school.schoolGeo.lng === "number"
      ? school.schoolGeo
      : null;

  const mapCenter: LatLng =
    driverLatLng || schoolCenter || { lat: 32.8872, lng: 13.1913 }; // Tripoli fallback

  const tripStarted = trip?.status === "active";

  // Derived canSupervise logic (centralized)
  const canSupervise = canSuperviseTrip(profile, trip || undefined, user?.uid);

  // useEffect for canSupervise toggle with toast notifications and auto-open drawer
  useEffect(() => {
    toast({
      title: canSupervise ? "Supervisor mode ON" : "Supervisor mode OFF",
      description: canSupervise ? "You can board/drop now." : "Board/Drop hidden."
    });

    // Auto-open Passengers drawer when canSupervise && tripStarted (only once)
    if (canSupervise && tripStarted && !openedBySupervisorRef.current) {
      setIsPassengersOpen(true);
      openedBySupervisorRef.current = true;
    }

    // Reset the ref when supervisor mode is turned off
    if (!canSupervise) {
      openedBySupervisorRef.current = false;
    }
  }, [canSupervise, tripStarted, toast]);

  // Apply map styles when effectiveTheme changes
  useEffect(() => { 
    if (!mapRef) return; 
    mapRef.setOptions({ styles: effectiveTheme === "dark" ? DARK_STYLE : LIGHT_STYLE }); 
  }, [mapRef, effectiveTheme]);

  // Load navigation mode from localStorage
  useEffect(() => {
    const savedMode = localStorage.getItem('navigationMode');
    const savedCanSupervise = localStorage.getItem('canSupervise');
    
    if (savedMode) {
      setNavigationMode(savedMode);
    }
    if (savedCanSupervise) {
      setCanSuperviseNav(savedCanSupervise === 'true');
    }
  }, []);

  // Next stop calculation (Goal 5)
  const nextStopId = useMemo(() => {
    if (!driverLatLng) return null;
    
    // Filter students based on route mode and status (never include "absent")
    const validStudents = passengers.filter(p => {
      if (p.status === "absent" || !asLatLng(p)) return false;
      if (routeMode === "morning") {
        return p.status === "pending" || p.status === "boarded";
      } else {
        return p.status === "pending";
      }
    });
    
    if (validStudents.length === 0) return null;

    // If we have directions, use the first leg's end location to match student
    if (directions && directions.routes[0]?.legs[0]?.end_location) {
      const firstLegEnd = directions.routes[0].legs[0].end_location;
      let closestStudent = validStudents[0];
      let minDistance = Infinity;
      
      for (const student of validStudents) {
        const studentPos = asLatLng(student);
        if (!studentPos) continue;
        
        const distance = haversineDistance(
          firstLegEnd.lat(),
          firstLegEnd.lng(),
          studentPos.lat,
          studentPos.lng
        );
        
        if (distance < minDistance) {
          minDistance = distance;
          closestStudent = student;
        }
      }
      
      return closestStudent.id;
    }

    // Fallback: find nearest valid stop to driver using haversine
    let nearestStudent = validStudents[0];
    let minDistance = Infinity;

    for (const student of validStudents) {
      const studentPos = asLatLng(student);
      if (!studentPos) continue;

      const distance = haversineDistance(
        driverLatLng.lat,
        driverLatLng.lng,
        studentPos.lat,
        studentPos.lng
      );

      if (distance < minDistance) {
        minDistance = distance;
        nearestStudent = student;
      }
    }

    return nearestStudent.id;
  }, [driverLatLng, passengers, directions, routeMode]);

  /* ---------------------------- Firestore listeners ------------------------- */

  // Load school settings (school geo) from config/profile
  useEffect(() => {
    if (!profile?.schoolId) return;
    const ref = doc(db, "schools", profile.schoolId, "config", "profile");
    getDoc(ref)
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setSchool({
            schoolGeo: (typeof data.latitude === "number" && typeof data.longitude === "number") 
              ? { lat: data.latitude, lng: data.longitude }
              : undefined,
            name: data.name || "School"
          });
        } else {
          setSchool({ schoolGeo: undefined, name: "School" });
        }
      })
      .catch((err) => {
        console.error("School settings error:", err);
        toast({
          variant: "destructive",
          title: "School location error",
          description: (err?.message || "Missing or insufficient permissions"),
        });
      });
  }, [profile?.schoolId, toast]);

  // Subscribe to today's trip via shared hook, then listen to passengers
  const { trip: todayTrip } = useTodayTrip(profile?.schoolId, user?.uid);
  useEffect(() => {
    setTrip((prev) => {
      const a = todayTrip;
      if (!a && !prev) return prev; // both null, no-op
      if (a && prev && a.id === prev.id && (a.status ?? "") === (prev.status ?? "")) return prev; // unchanged
      return a ?? null;
    });
  }, [todayTrip]);

  // Listen to today's approved absences and maintain a set of absent studentIds
  useEffect(() => {
    if (!profile?.schoolId) return;

    // Cleanup any existing listener
    if (absenceListenerIdRef.current) {
      try { FirebaseService.removeRealtimeListener(absenceListenerIdRef.current); } catch {}
      absenceListenerIdRef.current = null;
    }

    const listenerId = AbsenceService.createAbsenceListener(
      profile.schoolId,
      { status: "approved", date: new Date() },
      (absences) => {
        const ids = absences.map(a => a.studentId).filter(Boolean);
        setAbsentTodaySet(new Set(ids));
      }
    );
    absenceListenerIdRef.current = listenerId;

    return () => {
      if (absenceListenerIdRef.current) {
        try { FirebaseService.removeRealtimeListener(absenceListenerIdRef.current); } catch {}
        absenceListenerIdRef.current = null;
      }
    };
  }, [profile?.schoolId]);

  // Fallback: populate absences when realtime query returns none (index/type issues)
  useEffect(() => {
    const runFallback = async () => {
      if (!profile?.schoolId) return;
      if (absenceFallbackRanRef.current) return;
      if (absentTodaySet && absentTodaySet.size > 0) return;

      try {
        const absencesRef = collection(db, "schools", profile.schoolId, "absences");
        // Simple equality filter to avoid composite index issues
        const q = query(absencesRef, where("status", "==", "approved"));
        const snap = await getDocs(q);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const ids: string[] = [];
        for (const docSnap of snap.docs) {
          const data: any = docSnap.data();
          const rawDate = data?.date;
          let d: Date | null = null;
          if (rawDate?.toDate) {
            d = rawDate.toDate();
          } else if (rawDate instanceof Date) {
            d = rawDate;
          } else if (typeof rawDate === "string") {
            const parsed = new Date(rawDate);
            d = isNaN(parsed.getTime()) ? new Date(`${rawDate}T00:00:00`) : parsed;
          }
          if (d) {
            const sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
            if (sameDay && data?.studentId) ids.push(data.studentId);
          }
        }

        if (ids.length > 0) {
          setAbsentTodaySet(new Set(ids));
        }
      } catch (err) {
        console.warn("[Absences Fallback] Failed to load today's approved absences:", err);
      } finally {
        absenceFallbackRanRef.current = true;
      }
    };

    runFallback();
  }, [profile?.schoolId, absentTodaySet]);

  // Subscribe to trip doc to keep root-level passengers list (for union)
  useEffect(() => {
    if (!profile?.schoolId || !todayTrip?.id) {
      setTripPassengersSet(new Set());
      return;
    }
    const tripRef = doc(db, "schools", profile.schoolId, "trips", todayTrip.id);
    const unsub = onSnapshot(tripRef, (snap) => {
      const td = snap.data() as any;
      const ids: string[] = Array.isArray(td?.passengers) ? td.passengers : [];
      // Only update if the set contents actually change to avoid unnecessary re-renders
      setTripPassengersSet((prev) => {
        const next = new Set(ids);
        if (prev.size === next.size) {
          // Compare contents
          let same = true;
          for (const id of prev) {
            if (!next.has(id)) { same = false; break; }
          }
          if (same) return prev;
        }
        return next;
      });
    }, (err) => {
      console.debug("[Trip passengers] Listener error (ignored):", err?.message || err);
    });
    return () => unsub();
  }, [profile?.schoolId, todayTrip?.id]);

  useEffect(() => {
    if (!profile?.schoolId || !todayTrip?.id) {
      setPassengers([]);
      return;
    }

    const passQ = collection(db, "schools", profile.schoolId, "trips", todayTrip.id, "passengers");
    const unsubPass = onSnapshot(passQ, async (ps) => {
      const passengerDocs = ps.docs.map((pd) => ({ id: pd.id, ...(pd.data() as any) }));

      const enrichedPassengers: PassengerDoc[] = [];
      for (const passenger of passengerDocs) {
        try {
          // Prefer explicit studentId on passenger docs; fall back to doc id
          const studentLookupId = (passenger as any).studentId || passenger.id;
          const studentRef = doc(db, "schools", profile.schoolId, "students", studentLookupId);
          const studentSnap = await getDoc(studentRef);

          if (studentSnap.exists()) {
            const s = studentSnap.data();
            enrichedPassengers.push({
              ...passenger,
              name: toSafeName(s, passenger.name),
              pickupLat: s.pickupLat,
              pickupLng: s.pickupLng,
              stop: s.stop,
              address: s.address,
              grade: s.grade,
              photoUrl: s.photoUrl,
              parentPhone: s.parentPhone,
            });
          } else {
            enrichedPassengers.push({
              ...passenger,
              name: passenger.name || "Student",
            });
          }
        } catch (error) {
          console.error(`Error fetching student data for ${passenger.id}:`, error);
          enrichedPassengers.push(passenger);
        }
      }

      // Note: absence overlay is now applied in a dedicated effect to avoid
      // stale closures and render flicker. We keep base passenger statuses here
      // and let the overlay effect update view state when absences change.

      // Include virtual passengers for absent students missing from the subcollection
      // Use studentId if present; otherwise fall back to doc id to avoid key mismatches
      const presentKeys = new Set<string>();
      for (const p of enrichedPassengers) {
        const key = (p as any).studentId || p.id;
        if (key) presentKeys.add(key);
      }
      for (const studentId of Array.from(tripPassengersSet)) {
        if (absentTodaySet.has(studentId) && !presentKeys.has(studentId)) {
          try {
            const studentRef = doc(db, "schools", profile.schoolId, "students", studentId);
            const studentSnap = await getDoc(studentRef);
            const s = studentSnap.exists() ? studentSnap.data() : null;
            enrichedPassengers.push({
              id: studentId,
              name: toSafeName(s, "Student"),
              pickupLat: s?.pickupLat,
              pickupLng: s?.pickupLng,
              stop: s?.stop,
              address: s?.address,
              grade: s?.grade,
              photoUrl: s?.photoUrl,
              parentPhone: s?.parentPhone,
              status: "absent",
            } as PassengerDoc);
          } catch (err) {
            console.error(`[Passengers] Failed to add virtual absent passenger ${studentId}:`, err);
            enrichedPassengers.push({ id: studentId, name: "Student", status: "absent" } as PassengerDoc);
          }
        }
      }

      // Apply absence overlay immediately during enrichment to avoid flicker
      const overlayedPassengers = (!absentTodaySet || absentTodaySet.size === 0)
        ? enrichedPassengers
        : enrichedPassengers.map((p) => {
            const lookupId = (p as any).studentId || p.id;
            const shouldOverlay = (!p.status || p.status === "pending") && lookupId && absentTodaySet.has(lookupId);
            return shouldOverlay && p.status !== "absent" ? { ...p, status: "absent" } as PassengerDoc : p;
          });

      setPassengers(overlayedPassengers);
    }, (err) => {
      // Ignore transient errors that self-recover
      import("@/lib/firestoreUtils").then(({ isTransientFirestoreError, describeFirestoreError }) => {
        if (isTransientFirestoreError(err)) {
          console.debug("[Passengers] Transient Firestore error (ignored):", describeFirestoreError(err));
          return;
        }
        console.error("[Passengers] Firestore error:", describeFirestoreError(err));
        toast({
          variant: "destructive",
          title: "Live data error",
          description: "Please refresh or check your connection.",
        });
      });
    });
    return () => unsubPass();
  }, [profile?.schoolId, todayTrip?.id]);

  // Apply absence overlay after base passengers update
  useEffect(() => {
    if (!absentTodaySet || absentTodaySet.size === 0) return;
    setPassengers((prev) => {
      let changed = false;
      const next = prev.map((p) => {
        const lookupId = (p as any).studentId || p.id;
        const shouldOverlay = (!p.status || p.status === "pending") && lookupId && absentTodaySet.has(lookupId);
        if (shouldOverlay && p.status !== "absent") {
          changed = true;
          return { ...p, status: "absent" } as typeof p;
        }
        return p;
      });
      return changed ? next : prev;
    });
  }, [absentTodaySet, passengers]);

  // Ensure absent students in today's trip appear even if missing from passenger subcollection
  useEffect(() => {
    const run = async () => {
      if (!profile?.schoolId) return;
      if (!absentTodaySet || absentTodaySet.size === 0) return;
      if (!tripPassengersSet || tripPassengersSet.size === 0) return;

      // Build a set of present keys using explicit studentId if available
      const presentKeys = new Set<string>();
      for (const p of passengers) {
        const key = (p as any).studentId || p.id;
        if (key) presentKeys.add(key);
      }

      const toAddIds = Array.from(tripPassengersSet).filter(
        (id) => absentTodaySet.has(id) && !presentKeys.has(id)
      );

      if (toAddIds.length === 0) return;

      const newVirtuals: PassengerDoc[] = [];
      for (const studentId of toAddIds) {
        try {
          const studentRef = doc(db, "schools", profile.schoolId, "students", studentId);
          const studentSnap = await getDoc(studentRef);
          const s = studentSnap.exists() ? (studentSnap.data() as any) : null;
          newVirtuals.push({
            id: studentId,
            name: toSafeName(s, "Student"),
            pickupLat: s?.pickupLat,
            pickupLng: s?.pickupLng,
            stop: s?.stop,
            address: s?.address,
            grade: s?.grade,
            photoUrl: s?.photoUrl,
            parentPhone: s?.parentPhone,
            status: "absent",
          } as PassengerDoc);
        } catch (err) {
          console.error(`[Passengers] Failed to add virtual absent passenger ${studentId}:`, err);
          newVirtuals.push({ id: studentId, name: "Student", status: "absent" } as PassengerDoc);
        }
      }

      // Append new virtuals, guarding against duplicates
      setPassengers((prev) => {
        const prevKeys = new Set<string>();
        for (const p of prev) {
          const key = (p as any).studentId || p.id;
          if (key) prevKeys.add(key);
        }
        const filtered = newVirtuals.filter((v) => {
          const key = (v as any).studentId || v.id;
          return key && !prevKeys.has(key);
        });
        return filtered.length ? [...prev, ...filtered] : prev;
      });
    };

    run();
  }, [profile?.schoolId, tripPassengersSet, absentTodaySet, passengers]);

  // Real-time absence handling (P8)
  useEffect(() => {
    if (!profile?.schoolId || !trip?.id) return;

    // Listen for today's absences
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Start of day
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1); // Start of next day
    
    const absencesQ = query(
      collection(db, "schools", profile.schoolId, "absences"),
      where("status", "==", "approved"),
      where("date", ">=", Timestamp.fromDate(today)),
      where("date", "<", Timestamp.fromDate(tomorrow))
    );

    const unsubAbsences = onSnapshot(absencesQ, async (snapshot) => {
      // Process new absences
      for (const change of snapshot.docChanges()) {
        if (change.type === "added") {
          const absenceData = change.doc.data();
          const studentId = absenceData.studentId;
          
          if (!studentId) continue;

          // Check if this student is in the current trip
          const currentPassenger = passengers.find(p => (((p as any).studentId) || p.id) === studentId);
          if (!currentPassenger) continue;

          try {
            if (trip.direction === "toSchool") {
              // For To School trips: skip the student's home (they're already filtered from navigation)
              // Just show a toast notification
              toast({
                title: "Student Absent",
                description: `${currentPassenger.name || 'Student'} marked absent - home will be skipped`,
                variant: "default"
              });
              try {
                if (profile?.schoolId) {
                  await logBell(profile.schoolId, user?.uid || trip.driverId, {
                    title: "Absence Approved",
                    body: `${currentPassenger.name || 'Student'} marked absent for today`,
                    data: { kind: "absenceApproved", studentId }
                  });
                }
              } catch (_) {}
            } else if (trip.direction === "fromSchool") {
              // For From School trips: mark pending students as absent
              if (currentPassenger.status === "pending") {
                // Use the existing markAbsent function
                const { markAbsent } = await import("@/lib/roster");
                await markAbsent(profile.schoolId, trip.id, studentId, user?.uid || 'driver');
                
                toast({
                  title: "Student Marked Absent",
                  description: `${currentPassenger.name || 'Student'} marked absent for pickup`,
                  variant: "default"
                });
                try {
                  if (profile?.schoolId) {
                    await logBell(profile.schoolId, user?.uid || trip.driverId, {
                      title: "Student Marked Absent",
                      body: `${currentPassenger.name || 'Student'} absent for pickup`,
                      data: { kind: "studentAbsent", studentId }
                    });
                  }
                } catch (_) {}
              } else {
                // Student already boarded/dropped, just notify
                toast({
                  title: "Student Absent",
                  description: `${currentPassenger.name || 'Student'} marked absent (already ${currentPassenger.status})`,
                  variant: "default"
                });
                try {
                  if (profile?.schoolId) {
                    await logBell(profile.schoolId, user?.uid || trip.driverId, {
                      title: "Student Absent",
                      body: `${currentPassenger.name || 'Student'} absent (already ${currentPassenger.status})`,
                      data: { kind: "studentAbsent", studentId }
                    });
                  }
                } catch (_) {}
              }
            }
          } catch (error) {
            console.error("Error handling real-time absence:", error);
            toast({
              title: "Absence Update Failed",
              description: "Could not process absence update",
              variant: "destructive"
            });
          }
        }
      }
    });

    return () => unsubAbsences();
  }, [profile?.schoolId, trip?.id, trip?.direction, passengers, toast]);

  /* ---------------------------- Geolocation watch --------------------------- */

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast({
        variant: "destructive",
        title: "Geolocation unavailable",
        description: "Your browser does not support geolocation.",
      });
      return;
    }
    // Start watching when page mounts
    geoWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setDriverGeo({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied."
            : err.code === err.POSITION_UNAVAILABLE
            ? "Location unavailable."
            : err.code === err.TIMEOUT
            ? "Location request timed out."
            : "Location error.";
        toast({ variant: "destructive", title: "Geolocation", description: msg });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );

    return () => {
      if (geoWatchIdRef.current != null) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
    };
  }, [toast]);

  // Load preferences from localStorage (Goal 3)
  useEffect(() => {
    const savedRouteMode = localStorage.getItem("routeMode") as RouteMode;
    const savedMapTheme = localStorage.getItem("mapTheme") as "light" | "dark";
    const savedHaptics = localStorage.getItem("haptics");
    const savedSound = localStorage.getItem("sound");
    const savedBgLocation = localStorage.getItem("bgLocation");
    const savedOrderedStops = localStorage.getItem("orderedStops");

    if (savedRouteMode && (savedRouteMode === "morning" || savedRouteMode === "afternoon")) {
      setRouteMode(savedRouteMode);
    }
    if (savedMapTheme && (savedMapTheme === "light" || savedMapTheme === "dark")) {
      setMapTheme(savedMapTheme);
    }
    if (savedHaptics !== null) {
      setHaptics(savedHaptics === "true");
    }
    if (savedSound !== null) {
      setSound(savedSound === "true");
    }
    if (savedBgLocation !== null) {
      setBgLocation(savedBgLocation === "true");
    }
    if (savedOrderedStops) {
      try {
        setOrderedStops(JSON.parse(savedOrderedStops));
      } catch (e) {
        console.error("Failed to parse saved ordered stops:", e);
      }
    }
  }, []);

  // Save preferences to localStorage when they change (Goal 3)
  useEffect(() => {
    localStorage.setItem("routeMode", routeMode);
  }, [routeMode]);

  useEffect(() => {
    localStorage.setItem("mapTheme", mapTheme);
  }, [mapTheme]);

  useEffect(() => {
    localStorage.setItem("haptics", haptics.toString());
  }, [haptics]);

  useEffect(() => {
    localStorage.setItem("sound", sound.toString());
  }, [sound]);

  useEffect(() => {
    localStorage.setItem("bgLocation", bgLocation.toString());
  }, [bgLocation]);

  // Smart location tracking with visibility-based cadence (Goal 4)
  useEffect(() => {
    if (!tripStarted || !trip || !profile?.schoolId || !driverLatLng) return;

    const writeLocation = async () => {
      // Skip writes when document is hidden and bgLocation is disabled
      if (document.hidden && !bgLocation) return;

      const now = Date.now();
      const timeSinceLastWrite = now - lastLocationWriteRef.current;
      const requiredInterval = document.hidden ? 90000 : 30000; // 90s hidden, 30s visible

      if (timeSinceLastWrite < requiredInterval) return;

      try {
        await updateDoc(doc(db, "schools", profile.schoolId, "trips", trip.id), {
          currentLocation: {
            lat: driverLatLng.lat,
            lng: driverLatLng.lng,
            timestamp: serverTimestamp(),
          },
        });

        lastLocationWriteRef.current = now;
        locationWriteCountRef.current += 1;

        // Every 3rd write, also add to locationHistory and log location update
        if (locationWriteCountRef.current % 3 === 0) {
          const historyRef = collection(db, "schools", profile.schoolId, "trips", trip.id, "locationHistory");
          await setDoc(doc(historyRef, `location_${now}`), {
            lat: driverLatLng.lat,
            lng: driverLatLng.lng,
            timestamp: serverTimestamp(),
          });

          // Log location update
          await logLocationUpdate(profile.schoolId, trip.id, {
            lat: driverLatLng.lat,
            lng: driverLatLng.lng,
            source: "watch"
          });
        }
      } catch (e: any) {
        console.error("Update driver location failed:", e?.message || e);
        toast({
          variant: "destructive",
          title: "Location update failed",
          description: e?.message || "Failed to update location",
        });
      }
    };

    // Initial write
    writeLocation();

    // Set up interval
    const interval = setInterval(writeLocation, 15000); // Check every 15s, but write based on visibility

    return () => clearInterval(interval);
  }, [tripStarted, driverLatLng, trip, profile?.schoolId, bgLocation, toast]);

  // Proximity detection for approaching/arrived events
  useEffect(() => {
    if (!tripStarted || !trip || !profile?.schoolId || !driverLatLng || passengers.length === 0) return;

    const checkProximity = async () => {
      // Only check for pending students (not yet boarded/dropped)
      const pendingStudents = passengers.filter(p => {
        if (p.status !== "pending") return false;
        const pos = asLatLng(p);
        return pos !== null;
      });

      for (const student of pendingStudents) {
        const studentPos = asLatLng(student);
        if (!studentPos) continue;

        const distanceM = haversineDistance(
          driverLatLng.lat,
          driverLatLng.lng,
          studentPos.lat,
          studentPos.lng
        ) * 1000; // Convert km to meters

        try {
          // Emit "arrived" event when within 60m
          if (distanceM <= 60) {
            await TripEvents.arrived(db, profile.schoolId, trip.id, student.id, Math.round(distanceM));
          }
          // Emit "approaching" event when within 1000m or ETA <= 5 min
          else if (distanceM <= 1000) {
            // Simple ETA calculation: assume 30 km/h average speed in residential areas
            const etaMins = Math.round((distanceM / 1000) / 30 * 60); // Convert to minutes
            if (etaMins <= 5) {
              await TripEvents.approaching(db, profile.schoolId, trip.id, student.id, etaMins, Math.round(distanceM));
            }
          }
        } catch (eventError) {
          console.error(`Failed to emit proximity event for student ${student.id}:`, eventError);
          // Continue checking other students even if one fails
        }
      }
    };

    // Check proximity every 30 seconds
    const proximityInterval = setInterval(checkProximity, 30000);
    
    // Initial check
    checkProximity();

    return () => clearInterval(proximityInterval);
  }, [tripStarted, driverLatLng, trip, profile?.schoolId, passengers, db]);

  // Auto-restore route on mount (Goal 1)
  useEffect(() => {
    const restore = localStorage.getItem("routeDrawn") === "true";
    if (restore && !directions && !routing && !autoDrawRanRef.current && isLoaded) {
      autoDrawRanRef.current = true;
      handleShowRoute();
    }
  }, [isLoaded]); // Only depend on isLoaded to avoid infinite loops

  // Cleanup effect for performance (Goal 7)
  useEffect(() => {
    return () => {
      // Clear any remaining intervals
      if (visibilityIntervalRef.current) {
        clearInterval(visibilityIntervalRef.current);
      }
      
      // Clear geolocation watcher if it exists
      if (geoWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
      }
    };
  }, []);

  /* ------------------------------- Handlers -------------------------------- */

  const handleStartTrip = useCallback(async () => {
    if (!trip || !profile?.schoolId) {
      toast({
        variant: "destructive",
        title: "Cannot Start Trip",
        description: "No trip loaded or school information missing.",
      });
      return;
    }
    if (!driverLatLng) {
      toast({
        variant: "destructive",
        title: "Cannot Start Trip",
        description: "Driver location unavailable. Please enable location services.",
      });
      return;
    }
    try {
      await updateDoc(doc(db, "schools", profile.schoolId, "trips", trip.id), {
        status: "active",
        startedAt: serverTimestamp(),
        currentLocation: { lat: driverLatLng.lat, lng: driverLatLng.lng, timestamp: serverTimestamp() },
      });
      
      // Emit trip started event
      try {
        await TripEvents.tripStarted(db, profile.schoolId, trip.id);
      } catch (eventError) {
        console.error("Failed to emit trip started event:", eventError);
        // Don't fail the trip start if event emission fails
      }
      
      toast({ title: "Trip Started", description: "Route is now active. Safe driving!" });
    } catch (e: any) {
      console.error("Start trip error:", e);
      
      let errorMessage = "Failed to start trip.";
      if (e?.code === "permission-denied") {
        errorMessage = "You don't have permission to start this trip.";
      } else if (e?.code === "unavailable") {
        errorMessage = "Network error. Please check your connection and try again.";
      } else if (e?.code === "not-found") {
        errorMessage = "Trip not found. Please refresh and try again.";
      }
      
      toast({ 
        variant: "destructive", 
        title: "Start Trip Failed", 
        description: errorMessage 
      });
    }
  }, [trip, profile?.schoolId, driverLatLng, toast]);

  const handleEndTrip = useCallback(async () => {
    if (!trip || !profile?.schoolId) {
      toast({
        variant: "destructive",
        title: "Cannot End Trip",
        description: "No active trip found.",
      });
      return;
    }
    
    try {
      await updateDoc(doc(db, "schools", profile.schoolId, "trips", trip.id), {
        status: "ended",
        endedAt: serverTimestamp(),
      });
      
      // Emit trip ended event
      try {
        await TripEvents.tripEnded(db, profile.schoolId, trip.id);
      } catch (eventError) {
        console.error("Failed to emit trip ended event:", eventError);
        // Don't fail the trip end if event emission fails
      }
      
      toast({ title: "Trip Ended", description: "Trip has been successfully ended." });
      
      // Navigate back to main driver page
      router.push("/driver");
    } catch (e: any) {
      console.error("End trip error:", e);
      
      let errorMessage = "Failed to end trip.";
      if (e?.code === "permission-denied") {
        errorMessage = "You don't have permission to end this trip.";
      } else if (e?.code === "unavailable") {
        errorMessage = "Network error. Please check your connection and try again.";
      } else if (e?.code === "not-found") {
        errorMessage = "Trip not found. Please refresh and try again.";
      }
      
      toast({ 
        variant: "destructive", 
        title: "End Trip Failed", 
        description: errorMessage 
      });
    }
  }, [trip, profile?.schoolId, toast, router]);

  const handleStatusUpdate = useCallback(
    async (studentId: string, action: "board" | "drop") => {
      if (!trip || !profile?.schoolId) {
        toast({
          variant: "destructive",
          title: "Update Failed",
          description: "No active trip or school information available.",
        });
        return;
      }

      if (!canSupervise) {
        toast({
          variant: "destructive",
          title: "Permission Denied",
          description: "You don't have permission to update student status.",
        });
        return;
      }

      const student = passengers.find(p => p.id === studentId);
      const studentName = student?.name || "Student";

      if (!student) {
        toast({
          variant: "destructive",
          title: "Student Not Found",
          description: "Could not find student information.",
        });
        return;
      }

      // Direction-specific status transitions
      let newStatus: PassengerDoc["status"];
      let actionDescription: string;

      if (trip.direction === "toSchool") {
        // To School: Board at home, Drop at school
        if (action === "board") {
          if (student.status === "pending") {
            newStatus = "boarded";
            actionDescription = "boarded at pickup location";
          } else {
            toast({
              variant: "destructive",
              title: "Invalid Action",
              description: `${studentName} is already ${student.status}. Cannot board again.`,
            });
            return;
          }
        } else { // action === "drop"
          if (student.status === "boarded") {
            newStatus = "dropped";
            actionDescription = "dropped at school";
          } else {
            toast({
              variant: "destructive",
              title: "Invalid Action",
              description: `${studentName} must be boarded before being dropped off.`,
            });
            return;
          }
        }
      } else { // trip.direction === "fromSchool"
        // From School: Board at school, Drop at home
        if (action === "board") {
          if (student.status === "pending") {
            newStatus = "boarded";
            actionDescription = "boarded at school";
          } else {
            toast({
              variant: "destructive",
              title: "Invalid Action",
              description: `${studentName} is already ${student.status}. Cannot board again.`,
            });
            return;
          }
        } else { // action === "drop"
          if (student.status === "boarded") {
            newStatus = "dropped";
            actionDescription = "dropped at home";
          } else {
            toast({
              variant: "destructive",
              title: "Invalid Action",
              description: `${studentName} must be boarded before being dropped off.`,
            });
            return;
          }
        }
      }

      try {
        await updateDoc(doc(db, "schools", profile.schoolId, "trips", trip.id, "passengers", studentId), {
          status: newStatus,
        });

        // Log passenger event
        const logStatus = newStatus === "boarded" ? "boarded" : newStatus === "dropped" ? "dropped" : "absent";
        await logPassengerEvent(
          profile.schoolId,
          trip.id,
          studentId,
          logStatus,
          driverLatLng ? { location: driverLatLng } : undefined
        );

        // Emit board/drop events
        try {
          if (newStatus === "boarded") {
            await TripEvents.boarded(db, profile.schoolId, trip.id, studentId);
          } else if (newStatus === "dropped") {
            await TripEvents.dropped(db, profile.schoolId, trip.id, studentId);
          }
        } catch (eventError) {
          console.error(`Failed to emit ${newStatus} event:`, eventError);
          // Don't fail the status update if event emission fails
        }
        
        toast({
          title: "Status Updated",
          description: `${studentName} ${actionDescription}`,
        });
      } catch (e: any) {
        console.error("Status update error:", e);
        const code = e?.code || '';
        const isTransient = code === 'internal' || code === 'unavailable' || code === 'deadline-exceeded' || !navigator.onLine;
        if (isTransient) {
          // Optimistic UI update and queue for retry
          setPassengers((prev) => prev.map((s) => (s.id === studentId ? { ...s, status: newStatus } : s)));
          enqueueStatusUpdate({
            schoolId: profile.schoolId,
            tripId: trip.id,
            studentId,
            status: newStatus,
            location: driverLatLng || null,
            at: Date.now(),
          });
          scheduleStatusFlush();
          toast({
            title: "Queued",
            description: `${studentName} ${actionDescription} (will sync when online)`,
          });
        } else {
          let errorMessage = "Failed to update student status.";
          if (e?.code === "permission-denied") {
            errorMessage = "You don't have permission to update this student.";
          } else if (e?.code === "not-found") {
            errorMessage = "Student record not found.";
          } else if (e?.code === "invalid-argument") {
            errorMessage = "Invalid request. Please check your action.";
          }
          toast({
            variant: "destructive",
            title: "Update Failed",
            description: errorMessage,
          });
        }
      }
    },
    [trip, profile?.schoolId, canSupervise, passengers, driverLatLng, toast]
  );

  const handleCallParent = useCallback(async (phone?: string, studentId?: string) => {
    // If phone number is provided directly, use it
    if (phone) {
      window.location.href = `tel:${phone}`;
      return;
    }
    
    // If no phone but studentId is provided, try to get linked parents
    if (studentId && profile?.schoolId) {
      try {
        const linkedParents = await getLinkedParentsByStudent(profile.schoolId, studentId);
        
        // Check if there are no linked parents with phone numbers
        if (linkedParents.length === 0) {
          toast({
            variant: "destructive",
            title: "No Phone Number",
            description: "No linked parent phone for this student.",
          });
          return;
        }
        
        // Use the first available parent phone number
        const parentPhone = linkedParents[0].phoneNumber;
        if (parentPhone) {
          window.location.href = `tel:${parentPhone}`;
          
          // Show which parent is being called
          toast({
            title: "Calling Parent",
            description: `Calling ${linkedParents[0].name} at ${parentPhone}`,
          });
        }
      } catch (error) {
        console.error('Error getting parent contacts:', error);
        toast({
          variant: "destructive",
          title: "Call Failed",
          description: "Unable to retrieve parent contact information.",
        });
      }
    }
  }, [profile?.schoolId, toast]);

  const handleNavigateTo = useCallback((target: LatLng) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}&travelmode=driving`;
    window.open(url, "_blank");
  }, []);



  // Route handling
  const handleDrawFullRoute = useCallback(async () => {
    if (!isLoaded || !schoolCenter || routing) return;

    // Exclude absent students and apply direction-aware eligibility
    const currentDirection = trip?.direction || (routeMode === "morning" ? "toSchool" : "fromSchool");
    const eligibleStudents = passengers.filter(p => {
      const pos = asLatLng(p);
      if (!pos) return false;
      if (p.status === "absent") return false;
      if (currentDirection === "toSchool") {
        // Morning pickups: include pending or already boarded
        return p.status === "pending" || p.status === "boarded";
      }
      // Afternoon drop-offs: include boarded (on bus now)
      return p.status === "boarded";
    });

    if (eligibleStudents.length === 0) {
      toast({
        variant: "destructive",
        title: "No Route Available",
        description: "No eligible students with valid coordinates found.",
      });
      return;
    }

    setRouting(true);
    
    try {
      const directionsService = new google.maps.DirectionsService();
      
      // Determine origin and destination based on trip direction
      const tripDirection = trip?.direction || (routeMode === "morning" ? "toSchool" : "fromSchool");
      let origin: LatLng;
      let destination: LatLng;
      
      if (tripDirection === "toSchool") {
        // To School: start from driver location, end at school
        origin = driverLatLng || schoolCenter;
        destination = schoolCenter;
      } else {
        // From School: start from school, end at last student or driver location
        origin = schoolCenter;
        destination = driverLatLng || asLatLng(eligibleStudents[eligibleStudents.length - 1]) || schoolCenter;
      }

      // Create waypoints (up to 23 students with coordinates)
      const waypoints = eligibleStudents
        .slice(0, 23)
        .map(student => {
          const pos = asLatLng(student);
          return pos ? { location: pos, stopover: true } : null;
        })
        .filter(Boolean) as google.maps.DirectionsWaypoint[];

      const request: google.maps.DirectionsRequest = {
        origin,
        destination,
        waypoints,
        optimizeWaypoints: true,
        travelMode: google.maps.TravelMode.DRIVING,
      };

      directionsService.route(request, (result, status) => {
        setRouting(false);
        
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirections(result);
          localStorage.setItem("routeDrawn", "true");
          toast({
            title: "Route Generated",
            description: `Optimized route with ${waypoints.length} stops created.`,
          });
        } else {
          console.error("Directions request failed:", status);
          
          let errorMessage = "Unable to generate route. You can still navigate to individual stops.";
          let errorTitle = "Route Generation Failed";
          
          switch (status) {
            case google.maps.DirectionsStatus.NOT_FOUND:
              errorMessage = "No route could be found between the specified locations.";
              break;
            case google.maps.DirectionsStatus.ZERO_RESULTS:
              errorMessage = "No route could be found for the given waypoints.";
              break;
            case google.maps.DirectionsStatus.MAX_WAYPOINTS_EXCEEDED:
              errorMessage = "Too many waypoints in the request. Maximum 23 stops allowed.";
              break;
            case google.maps.DirectionsStatus.INVALID_REQUEST:
              errorMessage = "Invalid route request. Please check student locations.";
              break;
            case google.maps.DirectionsStatus.OVER_QUERY_LIMIT:
              errorMessage = "Google Maps quota exceeded. Please try again later.";
              errorTitle = "Service Temporarily Unavailable";
              break;
            case google.maps.DirectionsStatus.REQUEST_DENIED:
              errorMessage = "Route request denied. Please check API permissions.";
              errorTitle = "Permission Denied";
              break;
            case google.maps.DirectionsStatus.UNKNOWN_ERROR:
              errorMessage = "Unknown error occurred. Please try again.";
              break;
          }
          
          toast({
            variant: "destructive",
            title: errorTitle,
            description: errorMessage,
          });
        }
      });
    } catch (error) {
      setRouting(false);
      console.error("Route generation error:", error);
      
      let errorMessage = "Unable to generate route. You can still navigate to individual stops.";
      let errorTitle = "Route Generation Error";
      
      if (error instanceof Error) {
        if (error.message.includes("network") || error.message.includes("fetch")) {
          errorMessage = "Network error. Please check your internet connection and try again.";
          errorTitle = "Network Error";
        } else if (error.message.includes("quota") || error.message.includes("limit")) {
          errorMessage = "Google Maps quota exceeded. Please try again later.";
          errorTitle = "Service Temporarily Unavailable";
        } else if (error.message.includes("permission") || error.message.includes("denied")) {
          errorMessage = "Permission denied. Please check API configuration.";
          errorTitle = "Permission Error";
        }
      }
      
      toast({
        variant: "destructive",
        title: errorTitle,
        description: errorMessage,
      });
    }
  }, [isLoaded, schoolCenter, driverLatLng, passengers, routeMode, routing, toast]);



  const handleNavigate = useCallback(async () => {
    if (!trip || !school?.schoolGeo || !profile?.schoolId) {
      toast({ variant:"destructive", title:"Navigation Error", description:"Missing trip or school info." });
      return;
    }
    if (!driverLatLng) {
      toast({ variant:"destructive", title:"No GPS", description:"Driver location not available yet." });
      return;
    }

    setIsNavigating(true);
    try {
      const active = passengers
        .filter(s => s.status !== "absent")
        .filter(s => routeMode === "afternoon" ? s.status !== "dropped" : s.status !== "boarded")
        .map(s => ({ id:s.id, name:s.name, ...asLatLng(s)! }))
        .filter(p => p.lat && p.lng);

      if (active.length === 0) {
        toast({ title:"No Active Stops", description:"All done or no valid coordinates." });
        return;
      }

      // Use trip direction to determine origin and destination
      const tripDirection = trip?.direction || (routeMode === "morning" ? "toSchool" : "fromSchool");
      
      // For "fromSchool": origin should be school, destination should be the last student
      // For "toSchool": origin should be driver location, destination should be the school
      const origin = tripDirection === "fromSchool" 
        ? school.schoolGeo! 
        : driverLatLng;
        
      const destination = tripDirection === "fromSchool" 
        ? active[active.length - 1] || school.schoolGeo! // fallback to school if no students
        : school.schoolGeo!;

      const { url, orderedIds, canSupervise, mode } = await buildOptimizedGMapsUrl(
        apiKey,
        origin,
        active,
        destination,
        routeMode,
        tripDirection,
        profile?.schoolId,
        trip?.id,
        profile?.id
      );

      setOrderedStops(orderedIds);
      setLastNavUrl(url);
      
      // Store navigation metadata for UI updates
      if (mode) {
        localStorage.setItem('navigationMode', mode);
      }
      if (canSupervise !== undefined) {
        localStorage.setItem('canSupervise', canSupervise.toString());
      }
      
      window.location.href = url;
    } catch (e:any) {
      console.error(e);
      toast({ variant:"destructive", title:"Navigation Failed", description:e?.message || "Directions error" });
    } finally {
      setIsNavigating(false);
    }
  }, [trip, school?.schoolGeo, profile?.schoolId, driverLatLng, passengers, routeMode, apiKey, toast]);

  const handleResumeNavigation = useCallback(async () => {
    if (!trip || !school?.schoolGeo || !profile?.schoolId) {
      toast({ variant:"destructive", title:"Navigation Error", description:"Missing trip or school info." });
      return;
    }
    if (!driverLatLng) {
      toast({ variant:"destructive", title:"No GPS", description:"Driver location not available yet." });
      return;
    }

    // Load saved ordered stops
    const savedStops = localStorage.getItem('orderedStops');
    const stopIds = savedStops ? JSON.parse(savedStops) : orderedStops;
    
    if (!stopIds || stopIds.length === 0) {
      toast({ variant:"destructive", title:"No Saved Route", description:"No previous route found to resume." });
      return;
    }

    setIsNavigating(true);
    try {
      // Filter remaining students using orderedStops
      const remaining = stopIds
        .map((stopId: string) => passengers.find(p => p.id === stopId))
        .filter((p: PassengerDoc | undefined) => {
          if (!p) return false;
          const pos = asLatLng(p);
          if (!pos) return false;
          
          // Only include students that still need service
          if (routeMode === "morning") {
            return p.status === "pending";
          } else {
            return p.status === "boarded";
          }
        })
        .map((p: PassengerDoc) => {
          const pos = asLatLng(p)!;
          return { id: p.id, name: p.name, lat: pos.lat, lng: pos.lng };
        });

      if (remaining.length === 0) {
        toast({ title:"Route Complete", description:"All students have been serviced." });
        return;
      }

      // Use trip direction to determine origin and destination
      const tripDirection = trip?.direction || (routeMode === "morning" ? "toSchool" : "fromSchool");
      
      // For "fromSchool": origin should be school, destination should be the last student
      // For "toSchool": origin should be driver location, destination should be the school
      const origin = tripDirection === "fromSchool" 
        ? school.schoolGeo! 
        : driverLatLng;
        
      const destination = tripDirection === "fromSchool" 
        ? remaining[remaining.length - 1] || school.schoolGeo! // fallback to school if no students
        : school.schoolGeo!;

      const { url, orderedIds, canSupervise, mode } = await buildOptimizedGMapsUrl(
        apiKey,
        origin,
        remaining,
        destination,
        routeMode,
        tripDirection,
        profile?.schoolId,
        trip?.id,
        profile?.id
      );

      setOrderedStops(orderedIds);
      setLastNavUrl(url);
      
      // Store navigation metadata for UI updates
      if (mode) {
        localStorage.setItem('navigationMode', mode);
      }
      if (canSupervise !== undefined) {
        localStorage.setItem('canSupervise', canSupervise.toString());
      }
      
      window.location.href = url;
      
      toast({ title:"Navigation Resumed", description:`Continuing route with ${remaining.length} remaining stops` });
    } catch (e:any) {
      console.error(e);
      toast({ variant:"destructive", title:"Resume Failed", description:e?.message || "Directions error" });
    } finally {
      setIsNavigating(false);
    }
  }, [trip, school?.schoolGeo, profile?.schoolId, driverLatLng, orderedStops, passengers, routeMode, apiKey, toast]);

  const handleRecenter = useCallback(() => {
    if (!mapRef) return;
    
    if (driverLatLng) {
      // Pan to driver location
      mapRef.panTo(driverLatLng);
      mapRef.setZoom(14);
      toast({ title: "Map Recentered", description: "Map centered on your current location." });
    } else {
      // Fit bounds to school + students
      const bounds = new google.maps.LatLngBounds();
      if (schoolCenter) bounds.extend(schoolCenter);
      
      passengers.forEach(p => {
        const pos = asLatLng(p);
        if (pos) bounds.extend(pos);
      });
      
      if (!bounds.isEmpty()) {
        mapRef.fitBounds(bounds);
        toast({ title: "Map Recentered", description: "Map fitted to show all locations." });
      } else {
        // Fallback to default location
        const center = { lat: 32.8872, lng: 13.1913 };
        mapRef.panTo(center);
        mapRef.setZoom(14);
        toast({ title: "Map Recentered", description: "Map centered on default location." });
      }
    }
  }, [driverLatLng, schoolCenter, passengers, toast, mapRef]);

  // Route management handlers (Goal 1)
  const handleShowRoute = useCallback(async () => {
    if (routing || isRoutingRef.current || !isLoaded) return;

    setRouting(true);
    isRoutingRef.current = true;

    try {
      const rawDir = trip?.direction || (routeMode === "morning" ? "toSchool" : "fromSchool");
      const tripDirection: TripDirection = rawDir === "to_school"
        ? "toSchool"
        : rawDir === "from_school"
          ? "fromSchool"
          : (rawDir as TripDirection);

      // Build the same active set used by Navigate
      const active: StopPoint[] = passengers
        .filter(s => s.status !== "absent")
        .filter(s => tripDirection === "fromSchool" ? s.status !== "dropped" : s.status !== "boarded")
        .map(s => {
          const pos = getPosForDirection(s, tripDirection);
          return pos ? { id: s.id, name: s.name, lat: pos.lat, lng: pos.lng } : null;
        })
        .filter(Boolean) as StopPoint[];

      if (active.length === 0) {
        toast({ variant: "destructive", title: "No Route Available", description: "No students with valid coordinates found." });
        return;
      }

      const directionsService = new google.maps.DirectionsService();

      // Call the same nav prepare API to get ordered stops and mode
      const originForApi = driverLatLng || schoolCenter || { lat: 32.8872, lng: 13.1913 };
      const schoolForApi = schoolCenter || { lat: 32.8872, lng: 13.1913 };

      const { url, orderedIds, mode } = await buildOptimizedGMapsUrl(
        apiKey,
        originForApi,
        active,
        schoolForApi,
        routeMode,
        tripDirection,
        profile?.schoolId,
        trip?.id,
        profile?.id
      );

      // Persist ordered stops like Navigate does
      if (orderedIds && orderedIds.length > 0) {
        setOrderedStops(orderedIds);
        localStorage.setItem("orderedStops", JSON.stringify(orderedIds));
      }
      if (url) setLastNavUrl(url);

      // Map orderedIds back to coordinates
      const idToPoint = new Map(active.map(s => [s.id, s]));
      const orderedPoints: StopPoint[] = (orderedIds && orderedIds.length > 0)
        ? orderedIds.map(id => idToPoint.get(id)).filter(Boolean) as StopPoint[]
        : active;

      // Build DirectionsRequest that mirrors Navigate URL
      let origin: LatLng;
      let destination: LatLng;
      let waypoints: google.maps.DirectionsWaypoint[] = [];

      if (tripDirection === "toSchool") {
        // Origin: driver, Destination: school, Waypoints: ordered pickups
        origin = driverLatLng || originForApi;
        destination = schoolForApi;
        waypoints = orderedPoints.slice(0, 23).map(p => ({ location: { lat: p.lat, lng: p.lng }, stopover: true }));
      } else {
        // From School: use mode to decide if we include school hop
        const last = orderedPoints[orderedPoints.length - 1] || null;
        if (mode === "far") {
          // Far mode: driver -> school -> homes (ordered)
          origin = driverLatLng || originForApi;
          destination = last ? { lat: last.lat, lng: last.lng } : schoolForApi;
          const homesSliced = orderedPoints.slice(0, -1).slice(0, 22);
          waypoints = [
            { location: schoolForApi, stopover: true },
            ...homesSliced.map(p => ({ location: { lat: p.lat, lng: p.lng }, stopover: true }))
          ];
        } else {
          // Near/default mode: school -> homes (ordered)
          origin = schoolForApi;
          destination = last ? { lat: last.lat, lng: last.lng } : schoolForApi;
          const homesNear = orderedPoints.slice(0, -1).slice(0, 23);
          waypoints = homesNear.map(p => ({ location: { lat: p.lat, lng: p.lng }, stopover: true }));
        }
      }

      const request: google.maps.DirectionsRequest = {
        origin,
        destination,
        waypoints,
        optimizeWaypoints: false, // preserve API’s optimized order exactly
        travelMode: google.maps.TravelMode.DRIVING,
      };

      directionsService.route(request, (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirections(result);
          setShowRoute(true);
          localStorage.setItem("routeDrawn", "true");
          toast({ title: "Route Displayed", description: "Route calculated and displayed on map." });
        } else {
          toast({ variant: "destructive", title: "Route Error", description: `Failed to calculate route: ${status}` });
        }
      });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Route Error", description: error?.message || "Failed to calculate route" });
    } finally {
      setRouting(false);
      isRoutingRef.current = false;
    }
  }, [routing, passengers, schoolCenter, driverLatLng, routeMode, isLoaded, toast, apiKey, trip, profile?.schoolId, profile?.id]);

  const handleClearRoute = useCallback(() => {
    setDirections(null);
    setShowRoute(false);
    localStorage.removeItem("routeDrawn");
    autoDrawRanRef.current = true;
    toast({ title: "Route Cleared", description: "Route removed from map." });
  }, [toast]);

  const handleMapLoad = useCallback((map: google.maps.Map) => {
    setMapRef(map);
  }, []);

  // Memoized student markers for performance (Goal 7)
  const studentMarkers = useMemo(() => {
    return passengers.map((p) => {
      const pos = asLatLng(p);
      if (!pos) return null;
      
      // Highlight next stop with green marker
      const isNextStop = p.id === nextStopId;
      const icon = p.status === "absent"
        ? "https://maps.google.com/mapfiles/ms/icons/gray-dot.png"
        : (isNextStop
            ? "https://maps.google.com/mapfiles/ms/icons/green-dot.png"
            : "https://maps.google.com/mapfiles/ms/icons/red-dot.png");
      
      return (
        <Marker
          key={`${p.id}-${p.status}-${pos.lat}-${pos.lng}`}
          position={pos}
          title={p.name}
          icon={icon}
          onClick={() => setSelectedStudentId(p.id)}
        />
      );
    }).filter(Boolean);
  }, [passengers, nextStopId]);

  // QR Scanner effect
  useEffect(() => {
    if (!isQrOpen || !tripStarted || !canSupervise) return;
    let stop = false;
    let qrScanner: any = null;
    const el = document.getElementById("qr-area");
    if (!el) return;

    const handleScan = async (code: string) => {
      if (stop) return;
      
      let studentId = "";
      try {
        const parsed = JSON.parse(code);
        studentId = parsed?.studentId || code;
      } catch { studentId = code; }

      const now = Date.now();
      if (lastScanRef.current && lastScanRef.current.id === studentId && now - lastScanRef.current.at < 5000) {
        return;
      }
      lastScanRef.current = { id: studentId, at: now };

      const match = passengers.find(p => p.id === studentId);
      if (!match) {
        toast({ variant: "destructive", title: "Unknown code", description: studentId });
      } else {
        // Direction-specific QR scanning logic
        let action: "board" | "drop";
        if (trip?.direction === "to_school") {
          // To School: QR scan should board students at pickup locations
          action = "board";
        } else {
          // From School: QR scan should drop students at home locations
          action = "drop";
        }
        
        await handleStatusUpdate(studentId, action);
        const actionText = action === "board" ? "boarded" : "dropped";
        toast({ title: "Updated", description: `${match.name} → ${actionText}` });
      }
    };

    // Try BarcodeDetector first (Chrome/Edge)
    if ((window as any).BarcodeDetector) {
      const detector = new (window as any).BarcodeDetector({ formats: ["qr_code", "code_128"] });
      const video = document.createElement("video");
      video.playsInline = true;
      video.autoplay = true;
      video.muted = true;
      video.style.width = "100%";
      video.style.maxHeight = "50vh";
      el.innerHTML = "";
      el.appendChild(video);

      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        .then(stream => {
          if (stop) { stream.getTracks().forEach(t => t.stop()); return; }
          video.srcObject = stream;
          const loop = async () => {
            if (stop) return;
            try {
              const codes = await detector.detect(video);
              const code = codes?.[0]?.rawValue;
              if (code) {
                await handleScan(code);
              }
            } catch {}
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        })
        .catch(() => { el.textContent = "Camera permission denied."; });

      return () => {
        stop = true;
        try {
          const stream = (video.srcObject as MediaStream | null);
          stream?.getTracks().forEach(t => t.stop());
        } catch {}
      };
    } else {
      // Fallback to qr-scanner library
      import('qr-scanner').then(({ default: QrScanner }) => {
        if (stop) return;
        
        const video = document.createElement("video");
        video.playsInline = true;
        video.autoplay = true;
        video.muted = true;
        video.style.width = "100%";
        video.style.maxHeight = "50vh";
        el.innerHTML = "";
        el.appendChild(video);

        qrScanner = new QrScanner(
          video,
          (result: any) => handleScan(result.data),
          {
            preferredCamera: 'environment',
            highlightScanRegion: true,
            highlightCodeOutline: true,
          }
        );

        qrScanner.start().catch((error: any) => {
          console.error('QR Scanner error:', error);
          el.textContent = "Camera permission denied or not available.";
        });
      }).catch(() => {
        el.textContent = "QR Scanner not available.";
      });

      return () => {
        stop = true;
        if (qrScanner) {
          qrScanner.destroy();
        }
      };
    }
  }, [isQrOpen, tripStarted, canSupervise, passengers, routeMode, handleStatusUpdate, toast]);

  // Proximity polling for supervisors (TP4)
  useEffect(() => {
    if (!canSupervise || !tripStarted || !driverLatLng) {
      // Clear interval if conditions not met
      if (proximityIntervalRef.current) {
        clearInterval(proximityIntervalRef.current);
        proximityIntervalRef.current = null;
      }
      return;
    }

    const checkProximity = () => {
      // Find next pending stop
      const nextStudent = passengers.find(p => {
        if (p.status !== "pending") return false;
        const pos = asLatLng(p);
        if (!pos) return false;
        
        // Check if within 60m
        const distance = haversineDistance(
          driverLatLng.lat,
          driverLatLng.lng,
          pos.lat,
          pos.lng
        );
        
        return distance <= 60; // 60 meters
      });

      if (nextStudent) {
        const now = Date.now();
        const timeSinceLastNotify = now - lastProximityNotify;
        
        // Only notify if last notification was more than 3 minutes ago
        if (timeSinceLastNotify > 3 * 60 * 1000) {
          setProximityStudent(nextStudent);
          setIsProximityModalOpen(true);
          setLastProximityNotify(now);
          
          // Request wake lock if available
          if ('wakeLock' in navigator) {
            navigator.wakeLock.request('screen').then((lock) => {
              setWakeLock(lock);
            }).catch((err) => {
              console.log('Wake lock failed:', err);
            });
          }
        }
      }
    };

    // Start polling every 10 seconds
    proximityIntervalRef.current = setInterval(checkProximity, 10000);
    
    // Initial check
    checkProximity();

    return () => {
      if (proximityIntervalRef.current) {
        clearInterval(proximityIntervalRef.current);
        proximityIntervalRef.current = null;
      }
    };
  }, [canSupervise, tripStarted, driverLatLng, passengers, lastProximityNotify]);

  // Handle proximity modal close
  const handleProximityModalClose = useCallback(() => {
    setIsProximityModalOpen(false);
    setProximityStudent(null);
    
    // Release wake lock
    if (wakeLock) {
      wakeLock.release();
      setWakeLock(null);
    }
  }, [wakeLock]);

  // Handle student boarding from proximity modal
  const handleProximityBoard = useCallback(async () => {
    if (!proximityStudent) return;
    
    await handleStatusUpdate(proximityStudent.id, "board");
    handleProximityModalClose();
  }, [proximityStudent, handleStatusUpdate, handleProximityModalClose]);

  /* --------------------------------- UI ------------------------------------ */

  if (profileLoading) {
    return (
      <div className="flex items-center justify-center min-h-[70vh]">
        <div className="text-sm opacity-70">Loading…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6">
            <div className="text-sm">Please sign in to view your route.</div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[calc(100vh-0px)] overflow-hidden">
      {/* Header badge card */}
      <Card className="absolute top-3 left-3 right-3 z-20 shadow-md">
        <CardContent className="p-3">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <Route className="h-4 w-4 opacity-70" />
              <div className="text-sm font-medium">
                {trip?.routeName || "Route"}
                {trip?.busNumber ? <span className="ml-2 opacity-70">• Bus {trip.busNumber}</span> : null}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={tripStarted ? "default" : "secondary"}>
                {tripStarted ? "Active" : (trip?.status ?? "—")}
              </Badge>
              {trip?.startedAt && <Badge variant="outline">Started {fmtTime(trip.startedAt)}</Badge>}
            </div>
          </div>
          {/* Direction Banner */}
          {trip?.direction && (
            <div className="flex justify-center gap-2">
              <Badge 
                variant="outline" 
                className={`px-3 py-1 text-xs font-medium ${
                  trip.direction === "toSchool" 
                    ? "bg-blue-50 text-blue-700 border-blue-200" 
                    : "bg-orange-50 text-orange-700 border-orange-200"
                }`}
              >
                {trip.direction === "toSchool" ? (
                  <>
                    <School className="h-3 w-3 mr-1" />
                    To School
                  </>
                ) : (
                  <>
                    <MapPin className="h-3 w-3 mr-1" />
                    From School
                  </>
                )}
              </Badge>
              {/* At School Badge for From School trips in near mode */}
              {trip.direction === "fromSchool" && navigationMode === "near" && (
                <Badge 
                  variant="outline" 
                  className="px-3 py-1 text-xs font-medium bg-green-50 text-green-700 border-green-200"
                >
                  <School className="h-3 w-3 mr-1" />
                  At School
                </Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Floating counts */}
      <div className="absolute top-3 right-3 z-30">
        <div className="bg-white/90 backdrop-blur rounded-lg shadow p-2 flex gap-2 text-xs">
          <Badge variant="outline">Pending: {counts.pending}</Badge>
          <Badge variant="outline">Boarded: {counts.boarded}</Badge>
          <Badge variant="outline">Dropped: {counts.dropped}</Badge>
          <Badge variant="outline">Absent: {counts.absent}</Badge>
          {canSupervise ? (
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
              Supervisor Mode
            </Badge>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                    View-only
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Board/Drop requires supervisor assignment or driver supervisor mode.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </div>

      {/* Diagnostic chip for students with coordinates */}
      <div className="absolute top-16 right-3 z-30">
        <div className="bg-white/90 backdrop-blur rounded-lg shadow p-2">
          <Badge variant="outline" className="text-xs">
            Students with coords: {studentsWithCoords.withCoords}/{studentsWithCoords.total}
          </Badge>
        </div>
      </div>

      {/* Start/End & Route controls */}
      <div className="absolute top-20 left-3 z-30 flex gap-2 flex-wrap">
        {!tripStarted ? (
          <Button onClick={handleStartTrip}>
            <Play className="h-4 w-4 mr-2" />
            Start Trip
          </Button>
        ) : (
          <Button variant="destructive" onClick={handleEndTrip}>
            <Square className="h-4 w-4 mr-2" />
            End Trip
          </Button>
        )}
        
        {/* Route controls */}
        {!directions ? (
          <Button 
            onClick={handleShowRoute} 
            disabled={routing || (studentsWithCoords.eligibleWithCoords ?? 0) === 0}
            variant="outline"
          >
            <Route className="h-4 w-4 mr-2" />
            {routing ? "Routing..." : "Show Route"}
          </Button>
        ) : (
          <Button onClick={handleClearRoute} variant="outline">
            <Route className="h-4 w-4 mr-2" />
            Clear Route
          </Button>
        )}

        {/* Optimized Navigation */}
        <Button 
          onClick={handleNavigate}
          disabled={counts.pending === 0 && counts.boarded === 0}
          variant="outline"
        >
          <Navigation className="h-4 w-4 mr-2" />
          Navigate Route
        </Button>

        {/* Resume Navigation */}
        <Button 
          onClick={handleResumeNavigation}
          disabled={orderedStops.length === 0 && !localStorage.getItem('orderedStops')}
          variant="outline"
        >
          <Navigation className="h-4 w-4 mr-2" />
          Resume Navigation
        </Button>

        {/* Morning/Afternoon Toggle */}
        <Button 
          onClick={() => setRouteMode(routeMode === "morning" ? "afternoon" : "morning")}
          variant="outline"
          size="sm"
        >
          {routeMode === "morning" ? <Sun className="h-4 w-4 mr-1" /> : <Moon className="h-4 w-4 mr-1" />}
          {routeMode === "morning" ? "Morning" : "Afternoon"}
        </Button>
      </div>

      {/* Next Stop Banner */}
      {(() => {
        const nextStudent = passengers.find(p => p.id === nextStopId);
        const pos = nextStudent ? asLatLng(nextStudent) : null;
        if (!nextStudent || !pos) return null;
        return (
          <Card className="absolute top-32 left-3 right-3 z-30 shadow-md">
            <CardContent className="p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-blue-700" />
                  <div className="text-sm font-medium">Next Stop</div>
                </div>
                <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">Upcoming</Badge>
              </div>
              <div className="mt-2 flex items-center gap-3">
                {nextStudent.photoUrl ? (
                  <img src={nextStudent.photoUrl} alt={nextStudent.name} className="h-10 w-10 rounded-full object-cover border-2 border-gray-200" />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-gray-200 flex items-center justify-center border-2 border-gray-300">
                    <Users className="h-5 w-5 text-gray-500" />
                  </div>
                )}
                <div className="flex-1">
                  <div className="font-semibold text-gray-900">{nextStudent.name}</div>
                  {nextStudent.address && (
                    <div className="text-xs text-gray-600">{nextStudent.address}</div>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => handleNavigateTo(pos)} className="flex items-center gap-1">
                  <Navigation className="h-3 w-3" />
                  Navigate
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* Bottom-left button cluster */}
      <div className="absolute bottom-6 left-3 z-30 flex gap-2">
        <Button onClick={handleRecenter} variant="outline" size="sm">
          <RotateCcw className="h-4 w-4 mr-2" />
          Recenter
        </Button>
        {!directions ? (
          <Button size="sm" onClick={handleShowRoute} disabled={routing || (studentsWithCoords.eligibleWithCoords ?? 0) === 0}>
            <Route className="h-4 w-4 mr-2" />
            {routing ? "Routing..." : "Show Route"}
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={handleClearRoute}>
            <Route className="h-4 w-4 mr-2" />
            Clear Route
          </Button>
        )}
      </div>

      {/* Floating buttons */}
      <div className="absolute bottom-6 right-3 z-30 flex flex-col gap-3">
        <Button className="rounded-full w-14 h-14 shadow" onClick={() => setIsPassengersOpen(true)}>
          <Users className="h-6 w-6" />
        </Button>
        <Button className="rounded-full w-14 h-14 shadow" variant="outline" onClick={() => {
          if (!tripStarted || !canSupervise) {
            toast({
              variant: "destructive",
              title: "QR Scanner Unavailable",
              description: "Requires active trip and supervisor permission.",
            });
            return;
          }
          setIsQrOpen(true);
        }}>
          <QrCode className="h-6 w-6" />
        </Button>
        <Button className="rounded-full w-14 h-14 shadow" variant="outline" onClick={() => setShowSettings(true)}>
          <Settings className="h-6 w-6" />
        </Button>
      </div>

      {/* Map */}
      <div className="w-full h-full">
        {!apiKey ? (
          <div className="p-4 text-sm">Google Maps API key missing (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY).</div>
        ) : !isLoaded ? (
          <div className="p-4 text-sm">Loading map…</div>
        ) : (
          <GoogleMap
            mapContainerStyle={{ width: "100%", height: "100%" }}
            center={mapCenter}
            zoom={14}
            onLoad={handleMapLoad}
            options={{
              disableDefaultUI: true,
              zoomControl: true,
              gestureHandling: "greedy",
            }}
          >
            {/* Directions Renderer */}
            {directions && (
              <DirectionsRenderer 
                directions={directions}
                options={{
                  suppressMarkers: true,
                  polylineOptions: {
                    strokeColor: "#2563eb",
                    strokeWeight: 4,
                    strokeOpacity: 0.8,
                  },
                }}
              />
            )}

            {/* School marker */}
            {schoolCenter && (
              <Marker
                position={schoolCenter}
                title={school?.name || "School"}
                icon={{
                  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
                    <svg width="40" height="40" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <filter id="school-shadow" x="-50%" y="-50%" width="200%" height="200%">
                          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="rgba(0,0,0,0.3)"/>
                        </filter>
                        <linearGradient id="schoolGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" style="stop-color:#3b82f6;stop-opacity:1" />
                          <stop offset="100%" style="stop-color:#1e40af;stop-opacity:1" />
                        </linearGradient>
                      </defs>
                      <!-- Shadow circle -->
                      <circle cx="20" cy="20" r="20" fill="rgba(0,0,0,0.1)" filter="url(#school-shadow)"/>
                      <!-- Border circle -->
                      <circle cx="20" cy="20" r="19" fill="#1e40af"/>
                      <!-- Background circle -->
                      <circle cx="20" cy="20" r="16" fill="white"/>
                      <!-- School building -->
                      <g transform="translate(6, 8)">
                        <!-- Main building -->
                        <rect x="4" y="12" width="20" height="16" fill="url(#schoolGradient)" stroke="#1e40af" stroke-width="0.5"/>
                        <!-- Roof -->
                        <polygon points="4,12 14,4 24,12" fill="#dc2626" stroke="#991b1b" stroke-width="0.5"/>
                        <!-- Bell tower -->
                        <rect x="12" y="6" width="4" height="6" fill="url(#schoolGradient)" stroke="#1e40af" stroke-width="0.5"/>
                        <polygon points="12,6 14,2 16,6" fill="#dc2626" stroke="#991b1b" stroke-width="0.5"/>
                        <!-- Bell -->
                        <circle cx="14" cy="8" r="1" fill="#fbbf24"/>
                        <!-- Windows -->
                        <rect x="6" y="14" width="3" height="4" fill="#93c5fd" stroke="#1e40af" stroke-width="0.3"/>
                        <rect x="10" y="14" width="3" height="4" fill="#93c5fd" stroke="#1e40af" stroke-width="0.3"/>
                        <rect x="15" y="14" width="3" height="4" fill="#93c5fd" stroke="#1e40af" stroke-width="0.3"/>
                        <rect x="19" y="14" width="3" height="4" fill="#93c5fd" stroke="#1e40af" stroke-width="0.3"/>
                        <!-- Door -->
                        <rect x="12" y="20" width="4" height="8" fill="#7c2d12" stroke="#451a03" stroke-width="0.5"/>
                        <circle cx="15" cy="24" r="0.5" fill="#fbbf24"/>
                        <!-- Steps -->
                        <rect x="10" y="28" width="8" height="1" fill="#6b7280"/>
                        <!-- Flag pole -->
                        <rect x="26" y="8" width="0.5" height="12" fill="#374151"/>
                        <!-- Flag -->
                        <rect x="26.5" y="8" width="4" height="3" fill="#dc2626"/>
                      </g>
                    </svg>
                  `)}`,
                  scaledSize: new google.maps.Size(40, 40),
                  anchor: new google.maps.Point(20, 40)
                }}
              />
            )}

            {/* Driver marker */}
            {driverLatLng && (
              <Marker
                position={driverLatLng}
                title="You"
                icon={{
                  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
                    <svg width="48" height="48" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <filter id="bus-shadow" x="-50%" y="-50%" width="200%" height="200%">
                          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="rgba(0,0,0,0.4)"/>
                        </filter>
                        <linearGradient id="busGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" style="stop-color:#fbbf24;stop-opacity:1" />
                          <stop offset="100%" style="stop-color:#f59e0b;stop-opacity:1" />
                        </linearGradient>
                      </defs>
                      <!-- Shadow circle -->
                      <circle cx="24" cy="24" r="24" fill="rgba(0,0,0,0.15)" filter="url(#bus-shadow)"/>
                      <!-- Border circle -->
                      <circle cx="24" cy="24" r="22" fill="#f59e0b"/>
                      <!-- Background circle -->
                      <circle cx="24" cy="24" r="18" fill="white"/>
                      <!-- School bus -->
                      <g transform="translate(8, 12)">
                        <!-- Bus body with gradient -->
                        <rect x="2" y="8" width="28" height="14" rx="3" fill="url(#busGradient)" stroke="#f59e0b" stroke-width="1"/>
                        <!-- Bus front -->
                        <rect x="0" y="10" width="4" height="10" rx="2" fill="url(#busGradient)" stroke="#f59e0b" stroke-width="1"/>
                        <!-- Windows -->
                        <rect x="4" y="10" width="5" height="4" rx="1" fill="#93c5fd" stroke="#1e40af" stroke-width="0.5"/>
                        <rect x="10" y="10" width="5" height="4" rx="1" fill="#93c5fd" stroke="#1e40af" stroke-width="0.5"/>
                        <rect x="16" y="10" width="5" height="4" rx="1" fill="#93c5fd" stroke="#1e40af" stroke-width="0.5"/>
                        <rect x="22" y="10" width="5" height="4" rx="1" fill="#93c5fd" stroke="#1e40af" stroke-width="0.5"/>
                        <!-- Door -->
                        <rect x="28" y="12" width="2" height="8" rx="1" fill="#374151"/>
                        <!-- Wheels -->
                        <circle cx="8" cy="22" r="3" fill="#374151" stroke="#1f2937" stroke-width="1"/>
                        <circle cx="24" cy="22" r="3" fill="#374151" stroke="#1f2937" stroke-width="1"/>
                        <!-- Wheel centers -->
                        <circle cx="8" cy="22" r="1.5" fill="#6b7280"/>
                        <circle cx="24" cy="22" r="1.5" fill="#6b7280"/>
                        <!-- Headlights -->
                        <circle cx="2" cy="12" r="1" fill="#fef3c7"/>
                        <circle cx="2" cy="18" r="1" fill="#fef3c7"/>
                      </g>
                      <!-- YOU label -->
                      <rect x="12" y="32" width="24" height="8" rx="4" fill="#1e40af"/>
                      <text x="24" y="37" font-family="Arial" font-size="6" fill="white" text-anchor="middle" font-weight="bold">YOU</text>
                    </svg>
                  `)}`,
                  scaledSize: new google.maps.Size(48, 48),
                  anchor: new google.maps.Point(24, 48)
                }}
              />
            )}

            {/* Student markers */}
            {studentMarkers}

            {/* Student InfoWindow */}
            {selectedStudentId && (() => {
              const s = passengers.find((x) => x.id === selectedStudentId);
              const pos = s ? asLatLng(s) : null;
              if (!s || !pos) return null;
              
              const canBoard = tripStarted && canSupervise && s.status === "pending";
              const canDrop = tripStarted && canSupervise && s.status === "boarded";
              
              return (
                <InfoWindow position={pos} onCloseClick={() => setSelectedStudentId(null)}>
                  <div className="min-w-[250px] p-2">
                    <div className="flex items-center gap-3 mb-3">
                      {s.photoUrl ? (
                        <img src={s.photoUrl} alt={s.name} className="h-14 w-14 rounded-full object-cover border-2 border-gray-200" />
                      ) : (
                        <div className="h-14 w-14 rounded-full bg-gray-200 flex items-center justify-center border-2 border-gray-300">
                          <Users className="h-7 w-7 text-gray-500" />
                        </div>
                      )}
                      <div className="flex-1">
                        <div className="font-semibold text-lg text-gray-900">{s.name}</div>
                        {s.grade && <div className="text-sm text-gray-600 font-medium">Grade {s.grade}</div>}
                        <div className="flex items-center gap-2 mt-1">
                          <Badge 
                            variant="outline" 
                            className={`text-xs ${
                              s.status === 'pending' ? 'bg-yellow-100 text-yellow-800 border-yellow-300' :
                              s.status === 'boarded' ? 'bg-green-100 text-green-800 border-green-300' :
                              s.status === 'dropped' ? 'bg-gray-100 text-gray-800 border-gray-300' :
                              s.status === 'absent' ? 'bg-red-100 text-red-800 border-red-300' :
                              'bg-gray-100 text-gray-800 border-gray-300'
                            }`}
                          >
                            {s.status.charAt(0).toUpperCase() + s.status.slice(1)}
                          </Badge>
                          {s.id === nextStopId && (
                            <Badge variant="default" className="text-xs bg-blue-100 text-blue-800 border-blue-300">Next Stop</Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {s.address && <div className="text-sm text-gray-600 mb-3 p-2 bg-gray-50 rounded">{s.address}</div>}

                    <div className="flex flex-wrap gap-2 mb-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCallParent(s.parentPhone, s.id)}
                        className="flex items-center gap-1"
                      >
                        <Phone className="h-3 w-3" />
                        Call Parent
                      </Button>
                      <Button 
                        size="sm" 
                        variant="outline" 
                        onClick={() => handleNavigateTo(pos)}
                        className="flex items-center gap-1"
                      >
                        <Navigation className="h-3 w-3" />
                        Navigate
                      </Button>
                    </div>

                    {tripStarted && canSupervise && (
                      <>
                        <div className="text-sm font-medium text-gray-700 mb-2">Quick Actions:</div>
                        <div className="flex gap-2">
                          <Button 
                            size="sm" 
                            onClick={() => handleStatusUpdate(s.id, "board")}
                            disabled={!canBoard}
                            className={`flex items-center gap-1 ${canBoard ? 'bg-green-600 hover:bg-green-700 text-white' : 'opacity-50 cursor-not-allowed'}`}
                          >
                            <UserCheck className="h-3 w-3" />
                            Board
                          </Button>
                          <Button 
                            size="sm" 
                            variant="secondary" 
                            onClick={() => handleStatusUpdate(s.id, "drop")}
                            disabled={!canDrop}
                            className={`flex items-center gap-1 ${canDrop ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'opacity-50 cursor-not-allowed'}`}
                          >
                            <UserX className="h-3 w-3" />
                            Drop
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </InfoWindow>
              );
            })()}
          </GoogleMap>
        )}
      </div>

      {/* Passenger Sheet */}
      <Sheet open={isPassengersOpen} onOpenChange={setIsPassengersOpen}>
        <SheetContent side="bottom" className="h-[75vh] overflow-hidden">
          <SheetHeader>
            <SheetTitle>Passengers ({passengers.length})</SheetTitle>
          </SheetHeader>
          <div className="mt-3 flex items-center gap-3">
            <div className="text-sm text-gray-600">Filter:</div>
            <Select value={statusFilter} onValueChange={(value: any) => setStatusFilter(value)}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="boarded">Boarded</SelectItem>
                <SelectItem value="dropped">Dropped</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="mt-4 h-full overflow-auto space-y-2">
            {filteredPassengers.map(p => {
              const pos = asLatLng(p);
              const canBoard = tripStarted && canSupervise && p.status === "pending";
              const canDrop = tripStarted && canSupervise && p.status === "boarded";
              
              // Status color mapping
              const getStatusColor = (status: string) => {
                switch (status) {
                  case "pending": return "bg-yellow-100 text-yellow-800 border-yellow-300";
                  case "boarded": return "bg-green-100 text-green-800 border-green-300";
                  case "dropped": return "bg-gray-100 text-gray-800 border-gray-300";
                  case "absent": return "bg-red-100 text-red-800 border-red-300";
                  default: return "bg-gray-100 text-gray-800 border-gray-300";
                }
              };

              const getStatusIcon = (status: string) => {
                switch (status) {
                  case "pending": return <Clock className="h-3 w-3" />;
                  case "boarded": return <UserCheck className="h-3 w-3" />;
                  case "dropped": return <UserX className="h-3 w-3" />;
                  case "absent": return <AlertTriangle className="h-3 w-3" />;
                  default: return <Clock className="h-3 w-3" />;
                }
              };

              return (
                <div key={p.id} className="flex items-center justify-between p-4 border rounded-lg bg-white shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-3">
                    {p.photoUrl 
                      ? <img src={p.photoUrl} className="h-12 w-12 rounded-full object-cover border-2 border-gray-200" alt={p.name} /> 
                      : <div className="h-12 w-12 rounded-full bg-gray-200 flex items-center justify-center border-2 border-gray-300">
                          <Users className="h-6 w-6 text-gray-500" />
                        </div>
                    }
                    <div>
                      <div className="font-medium text-gray-900">{p.name}</div>
                      <div className="text-sm text-gray-500">
                        {p.grade ? `Grade ${p.grade}` : ""} {p.address ? `• ${p.address}` : ""}
                      </div>
                      <Badge 
                        variant="outline" 
                        className={`mt-1 text-xs ${getStatusColor(p.status)} flex items-center gap-1 w-fit`}
                      >
                        {getStatusIcon(p.status)}
                        {p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleCallParent(p.parentPhone, p.id)}
                      className="flex items-center gap-1"
                    >
                      <Phone className="h-3 w-3" />
                      Call
                    </Button>
                    {pos && (
                      <Button 
                        size="sm" 
                        variant="outline" 
                        onClick={() => handleNavigateTo(pos)}
                        className="flex items-center gap-1"
                      >
                        <Navigation className="h-3 w-3" />
                        Nav
                      </Button>
                    )}
                    <div className="flex gap-1">
                      <Button 
                        size="sm" 
                        onClick={() => handleStatusUpdate(p.id, "board")}
                        disabled={!canBoard}
                        className={`flex items-center gap-1 ${canBoard ? 'bg-green-600 hover:bg-green-700 text-white' : 'opacity-50 cursor-not-allowed'}`}
                      >
                        <UserCheck className="h-3 w-3" />
                        Board
                      </Button>
                      <Button 
                        size="sm" 
                        variant="secondary" 
                        onClick={() => handleStatusUpdate(p.id, "drop")}
                        disabled={!canDrop}
                        className={`flex items-center gap-1 ${canDrop ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'opacity-50 cursor-not-allowed'}`}
                      >
                        <UserX className="h-3 w-3" />
                        Drop
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      {/* QR Scanner Sheet */}
      <Sheet open={isQrOpen} onOpenChange={setIsQrOpen}>
        <SheetContent side="bottom" className="h-[70vh]">
          <SheetHeader><SheetTitle>QR Scanner</SheetTitle></SheetHeader>
          {!tripStarted || !canSupervise ? (
            <div className="mt-4 text-sm text-gray-600">Scanner available only when trip is active and you have supervisor permissions.</div>
          ) : <div id="qr-area" className="mt-4"></div>}
        </SheetContent>
      </Sheet>

      {/* Settings Sheet */}
      <Sheet open={showSettings} onOpenChange={setShowSettings}>
        <SheetContent side="bottom" className="h-[50vh]">
          <SheetHeader><SheetTitle>Settings</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-6">
            {/* Map Theme */}
            <div>
              <h3 className="text-sm font-medium mb-3">Map Theme</h3>
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input type="radio" name="mapTheme" checked={mapTheme==="auto"} onChange={()=>setMapTheme("auto")} />
                  Auto (system)
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="mapTheme" checked={mapTheme==="light"} onChange={()=>setMapTheme("light")} />
                  Light
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="mapTheme" checked={mapTheme==="dark"} onChange={()=>setMapTheme("dark")} />
                  Dark
                </label>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Proximity Modal (TP4) */}
      <Sheet open={isProximityModalOpen} onOpenChange={handleProximityModalClose}>
        <SheetContent side="bottom" className="h-[50vh]">
          <SheetHeader>
            <SheetTitle>Student Nearby</SheetTitle>
            {!canSupervise && (
              <div className="text-xs text-amber-600 mb-2">
                Boarding is handled by the supervisor. You cannot scan.
              </div>
            )}
          </SheetHeader>
          {proximityStudent && (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-4">
                {proximityStudent.photoUrl ? (
                  <img 
                    src={proximityStudent.photoUrl} 
                    alt={proximityStudent.name} 
                    className="h-16 w-16 rounded-full object-cover" 
                  />
                ) : (
                  <div className="h-16 w-16 rounded-full bg-gray-200 flex items-center justify-center">
                    <Users className="h-8 w-8 text-gray-500" />
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-semibold">{proximityStudent.name}</h3>
                  {proximityStudent.grade && (
                    <p className="text-sm text-gray-600">Grade {proximityStudent.grade}</p>
                  )}
                  <Badge variant="outline" className="mt-1">Within 60m</Badge>
                </div>
              </div>

              <div className="flex gap-3">
                <Button 
                  onClick={() => handleCallParent(proximityStudent.parentPhone, proximityStudent.id)}
                  variant="outline"
                  className="flex-1"
                >
                  <Phone className="h-4 w-4 mr-2" />
                  Call Parent
                </Button>
                <Button 
                  onClick={() => {
                    if (!tripStarted || !canSupervise) {
                      toast({
                        variant: "destructive",
                        title: "QR Scanner Unavailable",
                        description: "Requires active trip and supervisor permission.",
                      });
                      return;
                    }
                    setIsQrOpen(true);
                  }}
                  variant="outline"
                  className="flex-1"
                >
                  <QrCode className="h-4 w-4 mr-2" />
                  Scan QR
                </Button>
              </div>

              <Button 
                onClick={handleProximityBoard}
                className="w-full"
                size="lg"
              >
                Mark as Boarded
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
