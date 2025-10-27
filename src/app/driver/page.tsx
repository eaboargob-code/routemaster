
'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  doc,
  setDoc,
  Timestamp,
  limit,
  orderBy,
  serverTimestamp,
  onSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { app, db } from '@/lib/firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useProfile } from '@/lib/useProfileSimple';
import { useToast } from '@/hooks/use-toast';
import { registerDriverFcmToken } from '@/lib/notifications';
import { seedPassengersForTrip } from '@/lib/roster';
import { getRouteById, startOfToday, getSchoolUsersByIds, listStudentsForSchool } from '@/lib/firestoreQueries';
import { sdoc, scol } from '@/lib/schoolPath';
import { TripEvents } from '@/lib/events';
import { logLocationUpdate } from '@/lib/tripLogger';
import { useTodayTrip } from '@/lib/useTodayTrip';
import { canSuperviseTrip } from '@/lib/roles';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Bus,
  Route as RouteIcon,
  PlayCircle,
  StopCircle,
  Info,
  AlertTriangle,
  Send,
  Users,
  UserCheck,
  Eye,
  User,
  Map as MapIcon,
  Bell,
  HelpCircle,
  Settings,
  Navigation,
  QrCode,
  Menu,
} from 'lucide-react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { format, formatDistanceToNow } from 'date-fns';
import { PassengerList } from '@/components/PassengerList';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DriverAppBar } from '@/components/DriverAppBar';
import { DriverDrawer } from '@/components/DriverDrawer';
import RosterSheet from '@/components/RosterSheet';
import { BottomTabs } from '@/components/BottomTabs';
import OnlineIndicator from '@/components/OnlineIndicator';
import { TripFAB } from '@/components/TripFAB';
import { ConfirmModal } from '@/components/ConfirmModal';
import { ToastAction } from '@/components/ui/toast';
import { useNotifications } from '@/hooks/useNotifications';
import { onForegroundNotification, logBell } from '@/lib/notifications';

// Tab content components
import TripControls from './route/components/TripControls';
import PassengerRoster from './route/components/PassengerRoster';
import RouteMap from './route/components/RouteMap';

/* -------------------- Utilities -------------------- */

// Haversine distance calculation in kilometers
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Movement/time gating constants for geolocation updates
const MIN_DISTANCE_KM = 0.05; // 50 meters
const MIN_TIME_MS = 30_000; // 30 seconds
const MAX_TIME_MS = 2 * 60_000; // 2 minutes forced update
const MAX_BACKOFF_MS = 5 * 60_000; // cap backoff to 5 minutes

/* -------------------- Types -------------------- */

interface BusDoc extends DocumentData {
  id: string;
  busCode: string;
  plate?: string;
  assignedRouteId?: string;
  supervisorId?: string | null;
  schoolId: string;
}

interface RouteInfo extends DocumentData {
  id: string;
  name: string;
  schoolId: string;
}

interface Trip extends DocumentData {
  id: string;
  busId: string;
  routeId: string;
  driverId: string;
  startedAt: Timestamp;
  endedAt?: Timestamp;
  status: 'active' | 'ended';
  supervisorId?: string | null;
  allowDriverAsSupervisor?: boolean;
  driverSupervisionLocked?: boolean;
  direction?: 'toSchool' | 'fromSchool';
  schoolId: string;
  passengers: string[];
  counts?: {
    pending: number;
    boarded: number;
    absent: number;
    dropped: number;
  };
}

interface Supervisor extends DocumentData {
  id: string;
  displayName?: string;
  email?: string;
}

type UiState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'empty' }
  | { status: 'error'; errorMessage: string };

/* -------------------- Skeleton -------------------- */

function LoadingState() {
  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </CardHeader>
      <CardContent className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </CardContent>
      <CardFooter>
        <Skeleton className="h-10 w-24" />
      </CardFooter>
    </Card>
  );
}

/* -------------------- Page -------------------- */

export default function DriverPage(): JSX.Element {
  const { user, profile, loading: profileLoading } = useProfile();
  const { toast } = useToast();
  const { items: notifications, unreadCount, markAllRead } = useNotifications();

  const [bus, setBus] = useState<BusDoc | null>(null);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [supervisor, setSupervisor] = useState<Supervisor | null>(null);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  
  // Debug: Track activeTrip state changes (dev-only)
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.log('[DriverPage] ActiveTrip state changed:', activeTrip ? {
        id: activeTrip.id,
        status: activeTrip.status,
        endedAt: activeTrip.endedAt,
        startedAt: activeTrip.startedAt,
      } : 'null');
    }
  }, [activeTrip]);
  const [uiState, setUiState] = useState<UiState>({ status: 'loading' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterPreview, setRosterPreview] = useState<{ id: string; name: string; photoURL?: string | null; grade?: string | null }[]>([]);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [tripProgressPct, setTripProgressPct] = useState(0);
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  
  // Direction selector state with default based on time
  const getDefaultDirection = () => {
    const currentHour = new Date().getHours();
    return currentHour < 12 ? 'toSchool' : 'fromSchool';
  };
  const [tripDirection, setTripDirection] = useState<'toSchool' | 'fromSchool'>(getDefaultDirection());
  const [showDirectionModal, setShowDirectionModal] = useState(false);
  const [tripDuration, setTripDuration] = useState<string>('');
  const [showTripSummary, setShowTripSummary] = useState(false);
  const [showConfirmStart, setShowConfirmStart] = useState(false);
  const [showConfirmEnd, setShowConfirmEnd] = useState(false);
  const [actionPrompt, setActionPrompt] = useState<{ title: string; body: string; studentId?: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'map' | 'roster'>('dashboard');
  
  // Scan event dispatcher for opening scanner with student context
  const handleOpenScanner = useCallback((studentId?: string) => {
    // Dispatch custom event to open scanner in PassengerList
    const event = new CustomEvent('rm_open_scanner', { 
      detail: { studentId }, 
    });
    window.dispatchEvent(event);
  }, []);
  
  const locationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastLocationCoordRef = useRef<{ lat: number; lng: number } | null>(null);
  // Geolocation watch and throttling helpers
  const geoWatchIdRef = useRef<number | null>(null);
  const lastUpdateAtRef = useRef<number | null>(null);
  const backoffRef = useRef<number>(1000); // ms, exponential backoff starting at 1s
  const flushingRef = useRef<boolean>(false);
  const flushTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Register FCM token (guarded for capability to avoid noisy errors)
  useEffect(() => {
    if (user?.uid && profile?.schoolId) {
      const canUseSW = typeof window !== 'undefined'
        && 'serviceWorker' in navigator
        && (((window as any).isSecureContext) || window.location.hostname === 'localhost')
        && 'PushManager' in window
        && 'Notification' in window;

      if (canUseSW) {
        registerDriverFcmToken(user.uid, profile.schoolId).catch((error) => {
          const errorMessage = error?.toString() || '';
          // Only log non-expected errors
          if (!errorMessage.includes('push service not available') && 
              !errorMessage.includes('Registration failed') &&
              !errorMessage.includes('permission-blocked')) {
            console.warn('[FCM] Driver token registration failed:', error);
          }
        });
      } else {
        console.info('[FCM] Skipping driver token registration: unsupported environment');
      }
    }
  }, [user?.uid, profile?.schoolId]);

  // Foreground notifications: actionable popups for driver actions, otherwise toast + history
  useEffect(() => {
    if (!user?.uid) return;
    const unsubscribe = onForegroundNotification((notification) => {
      const kind = notification.data?.kind as string | undefined;
      if (kind === 'driverAction') {
        setActionPrompt({
          title: notification.title || 'Action Required',
          body: notification.body || 'Please scan board or drop',
          studentId: (notification.data?.studentId as string | undefined),
        });
      } else {
        toast({ title: notification.title, description: notification.body });
      }
      if (profile?.schoolId) {
        logBell(profile.schoolId, user.uid, {
          title: notification.title || 'New Notification',
          body: notification.body || '',
          data: notification.data,
        });
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [user?.uid, toast]);

  const fetchInitialData = useCallback(async () => {
    if (!user || !profile) {
      console.log('[DriverPage] fetchInitialData: Missing user or profile', { user: !!user, profile: !!profile });
      return;
    }
    
    console.log('[DriverPage] fetchInitialData: Starting with', {
      userId: user.uid,
      userEmail: user.email,
      profileRole: profile.role,
      schoolId: profile.schoolId,
    });
    
    setUiState({ status: 'loading' });

    try {
      // 1) Find the bus assigned to this driver (scoped to school)
      console.log('[DriverPage] Step 1: Querying buses for driver', user.uid, 'in school', profile.schoolId);
      const busQ = query(
        collection(db, 'schools', profile.schoolId, 'buses'),
        where('driverId', '==', user.uid),
        limit(1),
      );
      const busSnap = await getDocs(busQ);
      console.log('[DriverPage] Step 1 complete: Found', busSnap.size, 'buses');

      if (busSnap.empty) {
        console.log('[DriverPage] No buses found for driver, setting empty state');
        setBus(null);
        setRoute(null);
        setSupervisor(null);
        setActiveTrip(null);
        setUiState({ status: 'empty' });
        return;
      }
      const foundBus = {
        id: busSnap.docs[0].id,
        ...busSnap.docs[0].data(),
      } as BusDoc;
      setBus(foundBus);
      console.log('[DriverPage] Found bus:', { id: foundBus.id, busCode: foundBus.busCode });

      // 2) Related route + supervisor (parallel). Both must be school-scoped.
      console.log('[DriverPage] Step 2: Fetching route and supervisor data');
      const [routeData, supervisorData] = await Promise.all([
        foundBus.assignedRouteId
          ? getRouteById(profile.schoolId, foundBus.assignedRouteId)
          : Promise.resolve(null),
        foundBus.supervisorId
          ? getDoc(sdoc(profile.schoolId, 'users', foundBus.supervisorId))
          : Promise.resolve(null),
      ]);
      console.log('[DriverPage] Step 2 complete: Route data:', !!routeData, 'Supervisor data:', !!supervisorData);

      setRoute(routeData ? (routeData as RouteInfo) : null);
      setSupervisor(
        supervisorData && supervisorData.exists()
          ? ({ id: foundBus.supervisorId, ...supervisorData.data() } as Supervisor)
          : null,
      );

      console.log('[DriverPage] fetchInitialData completed successfully');
      setUiState({ status: 'ready' });
    } catch (e: any) {
      console.error('[DriverPage] Fetch initial data error:', e);
      console.error('[DriverPage] Error details:', {
        code: e.code,
        message: e.message,
        stack: e.stack,
      });
      setUiState({
        status: 'error',
        errorMessage: e.message || 'Could not load your assignment.',
      });
    }
  }, [user, profile]);

  // Initial data fetch
  useEffect(() => {
    if (!profileLoading && user && profile) {
      fetchInitialData();
    }
  }, [profileLoading, user, profile, fetchInitialData]);

  // Today-trip subscription via shared hook
  const { trip: todayTrip } = useTodayTrip(profile?.schoolId, user?.uid);
  useEffect(() => {
    setActiveTrip(todayTrip ?? null);
  }, [todayTrip]);

  // Centralized supervision gating
  const canSupervise = canSuperviseTrip(profile, activeTrip || undefined, user?.uid);
  
  // Load a small roster preview for Home
  useEffect(() => {
    let alive = true;
    async function loadPreview() {
      try {
        if (!profile?.schoolId) return;
        const all = await listStudentsForSchool(profile.schoolId);
        const filtered = all.filter((s: any) => {
          if (route?.id && s.assignedRouteId) return s.assignedRouteId === route.id;
          if (bus?.id && s.assignedBusId) return s.assignedBusId === bus.id;
          return true;
        });
        const mapped = filtered.slice(0, 3).map((s: any) => ({
          id: s.id,
          name: s.name || s.fullName || s.displayName || `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Student',
          photoURL: s.photoURL || s.photoUrl || null,
          grade: s.grade || s.gradeLevel || s.class || s.year || null,
        }));
        if (alive) setRosterPreview(mapped);
      } catch (e) {
        // ignore preview errors
      }
    }
    loadPreview();
    return () => { alive = false; };
  }, [profile?.schoolId, route?.id, bus?.id]);
  
  // Offline queue (single key) helpers for location updates
  const QUEUE_KEY = 'rm_location_queue';
  type LocationQueueItem = {
    schoolId: string;
    tripId: string;
    payload: QueuedLocationUpdate;
  };
  const readQueue = (): LocationQueueItem[] => {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      return raw ? JSON.parse(raw) as LocationQueueItem[] : [];
    } catch {
      return [];
    }
  };
  const writeQueue = (items: LocationQueueItem[]) => {
    try {
      const MAX_QUEUE = 300;
      localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUE)));
    } catch {}
  };
  const enqueueUpdate = (schoolId: string, tripId: string, payload: QueuedLocationUpdate) => {
    const q = readQueue();
    q.push({ schoolId, tripId, payload });
    writeQueue(q);
  };
  const scheduleFlush = () => {
    if (!navigator.onLine) return;
    if (flushTimerRef.current) return;
    const delay = backoffRef.current;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      flushLocationQueue();
    }, delay);
  };
  const flushLocationQueue = useCallback(async () => {
    if (flushingRef.current) return;
    if (!navigator.onLine) return;
    const q = readQueue();
    if (!q.length) return;
    flushingRef.current = true;
    try {
      while (q.length) {
        const item = q[0];
        try {
          const tripRef = doc(db, 'schools', item.schoolId, 'trips', item.tripId);
          await updateDoc(tripRef, {
            currentLocation: { lat: item.payload.lat, lng: item.payload.lng, timestamp: serverTimestamp() },
          });
          await logLocationUpdate(item.schoolId, item.tripId, {
            lat: item.payload.lat,
            lng: item.payload.lng,
            accuracy: item.payload.accuracy ?? null,
            heading: item.payload.heading ?? null,
            speed: item.payload.speed ?? null,
            source: item.payload.source,
          });
          q.shift();
          writeQueue(q);
          backoffRef.current = 1000; // reset on success
        } catch (err) {
          backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF_MS);
          scheduleFlush();
          break;
        }
      }
    } finally {
      flushingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const onOnline = () => {
      backoffRef.current = 1000;
      flushLocationQueue();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushLocationQueue]);

  const handlePositionUpdate = useCallback(async (position: GeolocationPosition, source: 'watch' | 'manual' = 'watch') => {
    if (!activeTrip || !profile) return;
    const { latitude, longitude, accuracy, heading, speed } = position.coords as GeolocationCoordinates;
    const now = Date.now();
    const lastAt = lastUpdateAtRef.current || 0;
    const last = lastLocationCoordRef.current;
    const distKm = last ? haversineDistance(last.lat, last.lng, latitude, longitude) : Infinity;
    const elapsed = now - lastAt;

    const movedEnough = distKm >= MIN_DISTANCE_KM;
    const timeEnough = elapsed >= MIN_TIME_MS;
    if (!movedEnough && !timeEnough) {
      if (source === 'manual') {
        toast({
          title: 'Location unchanged',
          description: 'Movement too small, update skipped.',
          className: 'bg-accent text-accent-foreground border-0',
        });
      }
      return;
    }

    const payload: QueuedLocationUpdate = {
      lat: latitude,
      lng: longitude,
      accuracy: typeof accuracy === 'number' ? accuracy : null,
      heading: typeof heading === 'number' ? heading : null,
      speed: typeof speed === 'number' ? speed : null,
      at: now,
      source,
    };

    if (!navigator.onLine) {
      enqueueUpdate(profile.schoolId, activeTrip.id, payload);
      scheduleFlush();
      if (source === 'manual') {
        toast({ title: 'Saved offline', description: 'Will sync when online.', className: 'bg-accent text-accent-foreground border-0' });
      }
      lastLocationCoordRef.current = { lat: latitude, lng: longitude };
      lastUpdateAtRef.current = now;
      return;
    }

    try {
      const tripRef = doc(db, 'schools', profile.schoolId, 'trips', activeTrip.id);
      await updateDoc(tripRef, {
        currentLocation: { lat: latitude, lng: longitude, timestamp: serverTimestamp() },
      });
      await logLocationUpdate(profile.schoolId, activeTrip.id, {
        lat: latitude,
        lng: longitude,
        accuracy: payload.accuracy,
        heading: payload.heading,
        speed: payload.speed,
        source,
      });
      lastLocationCoordRef.current = { lat: latitude, lng: longitude };
      lastUpdateAtRef.current = now;
      if (source === 'manual') {
        toast({
          title: 'Location Sent!',
          description: `Coordinates: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
          className: 'bg-accent text-accent-foreground border-0',
        });
      }
      // Attempt to flush any queued items after a successful send
      flushLocationQueue();
    } catch (error) {
      enqueueUpdate(profile.schoolId, activeTrip.id, payload);
      scheduleFlush();
      if (source === 'manual') {
        toast({ variant: 'destructive', title: 'Failed to Send Location', description: (error as Error).message });
      }
    }
  }, [activeTrip?.id, profile?.schoolId, toast, flushLocationQueue]);

  const handleSendLocation = useCallback((isAuto: boolean = false) => {
    if (!activeTrip || !profile) {
      if (!isAuto) {
        toast({
          variant: 'destructive',
          title: 'No Active Trip',
          description: 'You must start a trip to send your location.',
        });
      }
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        await handlePositionUpdate(position, isAuto ? 'watch' : 'manual');
      },
      (error) => {
        if (!isAuto) {
          toast({ variant: 'destructive', title: 'Geolocation Error', description: error.message });
        }
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    );
  }, [activeTrip, profile, toast, handlePositionUpdate]);

  // Effect to manage automatic location sending
  useEffect(() => {
    if (activeTrip?.status === 'active') {
      // Start watchPosition for continuous tracking
      try {
        geoWatchIdRef.current = navigator.geolocation.watchPosition(
          (position) => {
            handlePositionUpdate(position, 'watch');
          },
          (error) => {
            console.warn('[DriverPage] watchPosition error:', error);
          },
          { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
        );
      } catch (err) {
        console.warn('[DriverPage] Failed to start geolocation watch:', err);
      }
      // Send one immediate location update on trip start
      handleSendLocation(true);
    }

    // Cleanup on trip end or dependency change
    return () => {
      if (geoWatchIdRef.current !== null) {
        try {
          navigator.geolocation.clearWatch(geoWatchIdRef.current);
        } catch {}
        geoWatchIdRef.current = null;
      }
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
        locationIntervalRef.current = null;
      }
    };
  }, [activeTrip?.status, handlePositionUpdate, handleSendLocation]);

  // Trip duration tracking (use startedAt consistently)
  useEffect(() => {
    if (activeTrip?.startedAt) {
      const updateDuration = () => {
        const start = activeTrip.startedAt.toDate();
        const now = new Date();
        const diff = now.getTime() - start.getTime();

        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        if (hours > 0) {
          setTripDuration(`${hours}h ${minutes}m ${seconds}s`);
        } else if (minutes > 0) {
          setTripDuration(`${minutes}m ${seconds}s`);
        } else {
          setTripDuration(`${seconds}s`);
        }

        const targetMinutes = typeof (route as any)?.estimatedTime === 'number'
          ? Math.max(1, Math.round(((route as any).estimatedTime || 0) / 60))
          : 60;
        const targetMs = targetMinutes * 60 * 1000;
        const pct = Math.min(100, Math.max(0, Math.round((diff / targetMs) * 100)));
        setTripProgressPct(pct);
      };

      updateDuration();
      durationIntervalRef.current = setInterval(updateDuration, 1000);
    } else {
      setTripDuration('');
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
    }

    return () => {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
    };
  }, [activeTrip?.startedAt]);

  // Monitor supervisor assignment changes and adjust driver supervisor mode
  useEffect(() => {
    if (!bus || !profile || !user?.uid) return;

    // If no supervisor is assigned, ensure driver supervisor mode is always on and can't be changed
    if (!bus.supervisorId && profile.supervisorMode !== true) {
      const userRef = doc(db, 'schools', profile.schoolId, 'users', user.uid);
      setDoc(userRef, { supervisorMode: true }, { merge: true }).catch(console.error);
    }
  }, [bus?.supervisorId, profile?.supervisorMode, profile?.schoolId, user?.uid]);

  // Real-time listener for bus supervisor assignment changes
  useEffect(() => {
    if (!bus?.id || !profile?.schoolId || !user?.uid) return;

    console.log('[DriverPage] Setting up bus supervisor listener for bus:', bus.id);
    
    const busRef = doc(db, 'schools', profile.schoolId, 'buses', bus.id);
    const unsubscribe = onSnapshot(busRef, async (busDoc) => {
      if (!busDoc.exists()) {
        console.log('[DriverPage] Bus document no longer exists');
        return;
      }

      const updatedBusData = { id: busDoc.id, ...busDoc.data() } as BusDoc;
      const oldSupervisorId = bus.supervisorId;
      const newSupervisorId = updatedBusData.supervisorId;

      console.log('[DriverPage] Bus supervisor change detected:', {
        old: oldSupervisorId,
        new: newSupervisorId,
      });

      // Update bus state
      setBus(updatedBusData);

      // Update supervisor data if supervisor changed
      if (oldSupervisorId !== newSupervisorId) {
        if (newSupervisorId) {
          // Fetch new supervisor data
          try {
            const supervisorDoc = await getDoc(doc(db, 'schools', profile.schoolId, 'users', newSupervisorId));
            if (supervisorDoc.exists()) {
              setSupervisor({ id: newSupervisorId, ...supervisorDoc.data() } as Supervisor);
            } else {
              setSupervisor(null);
            }
          } catch (error) {
            console.error('[DriverPage] Error fetching supervisor:', error);
            setSupervisor(null);
          }
        } else {
          // No supervisor assigned
          setSupervisor(null);
        }

        // Adjust driver supervisor mode based on new assignment
        const shouldEnableSupervisorMode = !newSupervisorId; // Enable if no supervisor assigned
        const userRef = doc(db, 'schools', profile.schoolId, 'users', user.uid);
        
        try {
          await setDoc(userRef, { supervisorMode: shouldEnableSupervisorMode }, { merge: true });
          console.log('[DriverPage] Updated driver supervisor mode to:', shouldEnableSupervisorMode);
          
          toast({
            title: newSupervisorId ? 'Supervisor Assigned' : 'Supervisor Removed',
            description: newSupervisorId 
              ? 'A supervisor has been assigned to your bus. Your supervisor mode has been disabled.'
              : 'Supervisor has been removed from your bus. You are now required to supervise.',
            className: 'bg-accent text-accent-foreground border-0',
          });
        } catch (error) {
          console.error('[DriverPage] Error updating supervisor mode:', error);
        }
      }
    }, (error) => {
      console.error('[DriverPage] Bus listener error:', error);
    });

    return () => {
      console.log('[DriverPage] Cleaning up bus supervisor listener');
      unsubscribe();
    };
  }, [bus?.id, profile?.schoolId, user?.uid, bus?.supervisorId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
      }
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
      }
      if (geoWatchIdRef.current !== null) {
        try { navigator.geolocation.clearWatch(geoWatchIdRef.current); } catch {}
        geoWatchIdRef.current = null;
      }
    };
  }, []);

  /* -------------------- Actions -------------------- */

  const handleSetActingAsSupervisor = async (acting: boolean) => {
    if (!activeTrip || !profile || !user?.uid) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: 'Missing trip, profile, or user information',
      });
      return;
    }

    // If no supervisor is assigned, driver must always supervise
    if (!bus?.supervisorId && !acting) {
      toast({
        variant: 'destructive',
        title: 'Cannot disable supervision',
        description: 'You must supervise when no supervisor is assigned to this bus',
      });
      return;
    }

    // Check if admin has allowed driver supervision for this trip
    if (!activeTrip.allowDriverAsSupervisor) {
      const message = bus?.supervisorId 
        ? 'Admin has not enabled driver supervision for this trip'
        : 'Driver supervision is not available';
      toast({
        variant: 'destructive',
        title: 'Permission denied',
        description: message,
      });
      return;
    }
    
    try {
      const ref = doc(db, 'schools', profile.schoolId, 'users', user.uid);
      await setDoc(ref, { supervisorMode: acting }, { merge: true });
      
      const modeType = bus?.supervisorId ? 'supervision' : 'automatic supervision';
      toast({
        title: `Driver ${modeType} ${acting ? 'enabled' : 'disabled'}.`,
        className: 'bg-accent text-accent-foreground border-0',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: e.message,
      });
    }
  };

  const handleStartTrip = () => {
    if (!user || !profile || !bus) return;
    setShowDirectionModal(true);
  };

  const handleStartTripWithDirection = async (direction: 'toSchool' | 'fromSchool') => {
    if (!user || !profile || !bus) return;
    setIsSubmitting(true);
    setShowDirectionModal(false);

    try {
      const functions = getFunctions(app, 'us-central1');
      const startTripFn = httpsCallable(functions, 'startTrip');

      const res: any = await startTripFn({
        schoolId: profile.schoolId,
        driverId: user.uid,
        busId: bus.id,
        routeId: route?.id || null,
        direction,
      });

      const rawTrip: any = res?.data?.trip ?? res?.data;
      const trip: Trip = rawTrip as Trip;
      if (!trip || !trip.id) {
        throw new Error('StartTrip function did not return a trip');
      }

      const normalizeTimestampToClient = (value: any): Timestamp => {
        try {
          if (!value) return Timestamp.now();
          if (typeof value?.toDate === 'function') return value as Timestamp;
          if (typeof value === 'number') return Timestamp.fromMillis(value);
          if (typeof value === 'string') return Timestamp.fromDate(new Date(value));
          if (typeof value === 'object') {
            const sec = (value as any).seconds ?? (value as any)._seconds;
            const nano = (value as any).nanoseconds ?? (value as any)._nanoseconds ?? 0;
            if (typeof sec === 'number') {
              return Timestamp.fromMillis(sec * 1000 + Math.floor(nano / 1_000_000));
            }
          }
        } catch {}
        return Timestamp.now();
      };

      const normalizedTrip = {
        ...trip,
        startedAt: normalizeTimestampToClient(rawTrip?.startedAtMillis ?? rawTrip?.startedAt),
      } as Trip;

      setActiveTrip(normalizedTrip);

      toast({
        title: 'Trip Started!',
        description: `Your trip is now active${trip.direction ? ` - ${trip.direction === 'toSchool' ? 'To School' : 'From School'}` : ''}.`,
        className: 'bg-accent text-accent-foreground border-0',
      });
      try {
        if (profile?.schoolId) {
          await logBell(profile.schoolId, user.uid, {
            title: 'Trip Started',
            body: trip.direction === 'toSchool' ? 'To School' : 'From School',
            data: { kind: 'tripStarted', tripId: normalizedTrip.id },
          });
        }
      } catch (_) {}

      const undoStart = toast({
        title: 'Trip Started',
        description: 'Tap Undo to end the trip.',
        action: (
          <ToastAction altText="Undo" onClick={() => handleEndTrip()}>
            Undo
          </ToastAction>
        ),
      });
      setTimeout(() => undoStart.dismiss(), 8000);

      const pendingCount = trip?.counts?.pending ?? trip?.passengers?.length ?? 0;
      if (pendingCount > 0) {
        toast({
          title: 'Roster Ready!',
          description: `${pendingCount} passengers have been added to your roster.`,
          className: 'bg-accent text-accent-foreground border-0',
        });
      }
      setIsSubmitting(false);
      return;
      const seedOptions = {
        schoolId: profile.schoolId,
        routeId: route?.id || null,
        busId: bus.id,
        direction: direction,
        tripDate: new Date(), // Pass current date for absence checking
      };

      // First, get the count of passengers to be seeded.
      const { passengerData } = await seedPassengersForTrip({ ...seedOptions, mode: 'count' });
      const initialPendingCount = passengerData.length;
      const passengerIds = passengerData.map(p => p.id);

      // If no supervisor is assigned to the bus, automatically allow driver to supervise
      // Always allow driver supervision by default - admin can control this via admin controls
      const allowDriverAsSupervisor = true;

      const newTripData: Omit<Trip, 'id'> = {
        driverId: user.uid,
        busId: bus.id,
        routeId: route?.id || '',
        schoolId: profile.schoolId,
        startedAt: Timestamp.now(),
        status: 'active',
        supervisorId: bus.supervisorId || null,
        allowDriverAsSupervisor,
        driverSupervisionLocked: false,
        direction: direction,
        passengers: passengerIds,
        counts: { 
          pending: initialPendingCount, 
          boarded: 0, 
          absent: 0, 
          dropped: 0, 
        },
      };

      const docRef = await addDoc(scol(profile.schoolId, 'trips'), newTripData);
      const finalTrip = { id: docRef.id, ...newTripData } as Trip;
      setActiveTrip(finalTrip);

      // Set supervisor mode based on supervisor assignment
      // If no supervisor is assigned, driver must supervise (ON and disabled in UI)
      // If supervisor is assigned, driver supervision defaults to OFF (can be toggled)
      const supervisorMode = !bus.supervisorId; // ON if no supervisor, OFF if supervisor assigned
      const userRef = doc(db, 'schools', profile.schoolId, 'users', user.uid);
      await setDoc(userRef, { supervisorMode }, { merge: true });

      toast({
        title: 'Trip Started!',
        description: 'Your trip is now active.',
        className: 'bg-accent text-accent-foreground border-0',
      });
      try {
        if (profile?.schoolId) {
          await logBell(profile.schoolId, user.uid, {
            title: 'Trip Started',
            body: direction === 'toSchool' ? 'To School' : 'From School',
            data: { kind: 'tripStarted', tripId: finalTrip.id },
          });
        }
      } catch (_) {}

      const undoStart2 = toast({
        title: 'Trip Started',
        description: 'Tap Undo to end the trip.',
        action: (
          <ToastAction altText="Undo" onClick={() => handleEndTrip()}>
                  Undo
          </ToastAction>
        ),
      });
      setTimeout(() => undoStart2.dismiss(), 8000);

      // Now, seed the roster for real.
      if (initialPendingCount > 0) {
        await seedPassengersForTrip({ 
          ...seedOptions, 
          tripId: finalTrip.id,
          mode: 'write', 
          passengerData, 
        });
        toast({
          title: 'Roster Ready!',
          description: `${initialPendingCount} passengers have been added to your roster.`,
          className: 'bg-accent text-accent-foreground border-0',
        });
      } else {
        toast({
          title: 'Empty Roster',
          description: 'No students are assigned to this route or bus.',
        });
      }
      
    } catch (error) {
      console.error('[start trip]', error);
      try {
        const seedOptions = {
          schoolId: profile.schoolId,
          routeId: route?.id || null,
          busId: bus.id,
          direction: direction,
          tripDate: new Date(),
        };

        const { passengerData } = await seedPassengersForTrip({ ...seedOptions, mode: 'count' });
        const initialPendingCount = passengerData.length;
        const passengerIds = passengerData.map(p => p.id);

        const allowDriverAsSupervisor = true;

        const newTripData: Omit<Trip, 'id'> = {
          driverId: user.uid,
          busId: bus.id,
          routeId: route?.id || '',
          schoolId: profile.schoolId,
          startedAt: Timestamp.now(),
          status: 'active',
          supervisorId: bus.supervisorId || null,
          allowDriverAsSupervisor,
          driverSupervisionLocked: false,
          direction: direction,
          passengers: passengerIds,
          counts: {
            pending: initialPendingCount,
            boarded: 0,
            absent: 0,
            dropped: 0,
          },
        };

        const docRef = await addDoc(scol(profile.schoolId, 'trips'), newTripData);
        const finalTrip = { id: docRef.id, ...newTripData } as Trip;
        setActiveTrip(finalTrip);

        const supervisorMode = !bus.supervisorId;
        const userRef = doc(db, 'schools', profile.schoolId, 'users', user.uid);
        await setDoc(userRef, { supervisorMode }, { merge: true });

        toast({
          title: 'Trip Started!',
          description: `Your trip is now active${direction ? ` - ${direction === 'toSchool' ? 'To School' : 'From School'}` : ''}.`,
          className: 'bg-accent text-accent-foreground border-0',
        });

        if (initialPendingCount > 0) {
          await seedPassengersForTrip({
            ...seedOptions,
            tripId: finalTrip.id,
            mode: 'write',
            passengerData,
          });
          toast({
            title: 'Roster Ready!',
            description: `${initialPendingCount} passengers have been added to your roster.`,
            className: 'bg-accent text-accent-foreground border-0',
          });
        } else {
          toast({
            title: 'Empty Roster',
            description: 'No students are assigned to this route or bus.',
          });
        }

        await TripEvents.tripStarted(db, profile.schoolId, finalTrip.id);
      } catch (fallbackErr) {
        console.error('[start trip fallback]', fallbackErr);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Could not start a new trip.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndTrip = async () => {
    if (!activeTrip || !profile?.schoolId) {
      toast({
        variant: 'destructive',
        title: 'Cannot End Trip',
        description: 'No active trip found.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const functions = getFunctions(app, 'us-central1');
      const endTripFn = httpsCallable(functions, 'endTrip');

      await endTripFn({
        schoolId: profile.schoolId,
        tripId: activeTrip.id,
      });

      setActiveTrip(null);
      toast({ title: 'Trip Ended', description: 'Trip has been successfully ended.' });
      try {
        if (profile?.schoolId) {
          await logBell(profile.schoolId, user.uid, {
            title: 'Trip Ended',
            body: `Trip ${activeTrip.direction === 'toSchool' ? 'To School' : 'From School'}`,
            data: { kind: 'tripEnded', tripId: activeTrip.id },
          });
        }
      } catch (_) {}
      const undoEnd = toast({
        title: 'Trip Ended',
        description: 'Tap Undo to restart the trip.',
        action: (
          <ToastAction altText="Undo" onClick={() => handleStartTrip()}>
            Undo
          </ToastAction>
        ),
      });
      setTimeout(() => undoEnd.dismiss(), 8000);
    } catch (e: any) {
      console.error('End trip error:', e);
      // Fallback: write directly to Firestore if the Cloud Function fails
      try {
        await updateDoc(doc(db, 'schools', profile.schoolId, 'trips', activeTrip.id), {
          status: 'ended',
          endedAt: serverTimestamp(),
        });
        try {
          await TripEvents.tripEnded(db, profile.schoolId, activeTrip.id);
        } catch (eventError) {
          console.error('Failed to emit trip ended event:', eventError);
        }
        setActiveTrip(null);
        toast({ title: 'Trip Ended', description: 'Trip has been successfully ended.' });
        try {
          if (profile?.schoolId) {
            await logBell(profile.schoolId, user.uid, {
              title: 'Trip Ended',
              body: `Trip ${activeTrip.direction === 'toSchool' ? 'To School' : 'From School'}`,
              data: { kind: 'tripEnded', tripId: activeTrip.id },
            });
          }
        } catch (_) {}
        const undoEnd2 = toast({
          title: 'Trip Ended',
          description: 'Tap Undo to restart the trip.',
          action: (
            <ToastAction altText="Undo" onClick={() => handleStartTrip()}>
              Undo
            </ToastAction>
          ),
        });
        setTimeout(() => undoEnd2.dismiss(), 8000);
      } catch (fallbackErr) {
        console.error('[end trip fallback]', fallbackErr);
        let errorMessage = 'Failed to end trip.';
        if (e?.code === 'permission-denied') {
          errorMessage = "You don't have permission to end this trip.";
        } else if (e?.code === 'unavailable') {
          errorMessage = 'Network error. Please check your connection and try again.';
        } else if (e?.code === 'not-found') {
          errorMessage = 'Trip not found. Please refresh and try again.';
        }
        toast({
          variant: 'destructive',
          title: 'End Trip Failed',
          description: errorMessage,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };


  /* -------------------- UI helpers -------------------- */
  function ProgressRing({ size = 40, stroke = 4, progress = 0, color = '#22c55e' }: { size?: number; stroke?: number; progress?: number; color?: string }) {
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (Math.min(100, Math.max(0, progress)) / 100) * circumference;
    return (
      <svg width={size} height={size}>
        <circle
          stroke="rgba(34,197,94,0.2)"
          fill="transparent"
          strokeWidth={stroke}
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
        <circle
          stroke={color}
          fill="transparent"
          strokeWidth={stroke}
          r={radius}
          cx={size / 2}
          cy={size / 2}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>
    );
  }


  const getSupervisorContent = () => {
    const supervisorLabel = supervisor?.displayName || supervisor?.email || bus?.supervisorId || 'No supervisor assigned';
    
    if (canSupervise) {
      return (
        <div className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">You are acting as supervisor</h3>
        </div>
      );
    }
    
    return (
      <div className="flex items-center gap-2">
        <Eye className="h-5 w-5 text-primary" />
        <div>
          <h3 className="font-semibold">Your Supervisor</h3>
          <p className="pl-0">{supervisorLabel}</p>
        </div>
      </div>
    );
  };

  /* -------------------- Render -------------------- */

  if (profileLoading || uiState.status === 'loading') return <LoadingState />;

  if (uiState.status === 'error') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Error Loading Data</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Could not load your assignment</AlertTitle>
            <AlertDescription>{uiState.errorMessage}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  if (uiState.status === 'empty') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>No Assignment Found</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <Info className="h-4 w-4" />
            <AlertTitle>No Assigned Bus</AlertTitle>
            <AlertDescription>
              You have not been assigned to a bus yet. Please contact your
              administrator.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {/* App Shell: Top App Bar + Drawer */}
      <DriverAppBar
        onOpenDrawer={() => setNavOpen(true)}
        onBellClick={() => { setNotifOpen(true); markAllRead(); }}
        unreadCount={unreadCount}
        name={profile?.displayName || 'Driver'}
        avatarUrl={profile?.photoUrl || user?.photoURL || undefined}
        isOnline={isOnline}
      />
      <DriverDrawer
        open={navOpen}
        onOpenChange={setNavOpen}
        unreadCount={unreadCount}
        onSelectNotifications={() => { setNavOpen(false); setNotifOpen(true); }}
      />

      {/* Notifications Sheet */}
      <Sheet open={notifOpen} onOpenChange={(o) => { setNotifOpen(o); if (o) markAllRead(); }}>
        <SheetContent side="right" className="w-80 sm:w-96">
          <SheetHeader>
            <SheetTitle>Notifications</SheetTitle>
          </SheetHeader>
          <div className="space-y-3">
            <div className="text-xs text-muted-foreground">Grouped by date</div>
            <div className="space-y-4 mt-2">
              {notifications.length > 0 ? (
                Object.entries(
                  notifications.reduce((acc: Record<string, typeof notifications>, n) => {
                    const dt = (n.createdAt && typeof (n.createdAt as any)?.toDate === 'function')
                      ? (n.createdAt as any).toDate()
                      : new Date();
                    const key = format(dt, 'PPP');
                    (acc[key] ||= []).push(n);
                    return acc;
                  }, {}),
                ).map(([date, items]) => (
                  <div key={date} className="space-y-2">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">{date}</div>
                    <div className="space-y-2">
                      {items.map(n => (
                        <div key={n.id} className={`rounded-md border p-3 ${n.read ? 'opacity-70' : ''}`}>
                          <div className="flex items-center justify-between">
                            <div className="font-semibold">{n.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {n.createdAt && typeof (n.createdAt as any)?.toDate === 'function' 
                                ? formatDistanceToNow((n.createdAt as any).toDate(), { addSuffix: true }) 
                                : ''}
                            </div>
                          </div>
                          <div className="text-sm text-muted-foreground">{n.body}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-sm text-muted-foreground">No new notifications</div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Actionable Notification Dialog */}
      <Dialog open={!!actionPrompt} onOpenChange={(o) => { if (!o) setActionPrompt(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{actionPrompt?.title || 'Action Required'}</DialogTitle>
            <DialogDescription>{actionPrompt?.body}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <div className="flex gap-2">
              <Button onClick={() => { handleOpenScanner(actionPrompt?.studentId); setActionPrompt(null); }}>Scan Board</Button>
              <Button variant="secondary" onClick={() => { handleOpenScanner(actionPrompt?.studentId); setActionPrompt(null); }}>Scan Drop</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-4">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="roster">Roster</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-6 pb-24 pt-0">
        {/* Compact Summary Card */}
        <div className="grid grid-cols-1 gap-4">
          <Card>
            <CardContent className="py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className={`w-2 h-2 rounded-full ${activeTrip ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground'}`} />
                  <div>
                    <div className="text-sm font-medium">Hello, {profile?.displayName || 'Driver'}</div>
                    <div className="text-xs text-muted-foreground">
                      {activeTrip ? `Active · ${activeTrip.direction === 'toSchool' ? 'To School' : 'From School'}` : 'Idle'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <ProgressRing size={32} stroke={4} progress={tripProgressPct} />
                  {isOnline ? (
                    <Badge variant="outline" className="text-green-700 border-green-200">Online</Badge>
                  ) : (
                    <Badge variant="destructive">Offline</Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Trip Controls */}
        <TripControls />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-8">
            <Card>
              <CardHeader>
                <CardTitle>Welcome, {profile?.displayName || 'Driver'}!</CardTitle>
                <CardDescription>Here is your assignment for today.</CardDescription>
              
                {/* Trip Status Indicator */}
                {activeTrip && (
                  <div className="mt-4 flex items-center justify-between rounded-lg border bg-gradient-to-r from-green-50 via-green-50/60 to-transparent p-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                      <span className="text-sm font-medium text-green-700">
        Active · {activeTrip.direction === 'toSchool' ? 'To School' : 'From School'}
                      </span>
                      {!isOnline && (
                        <Badge variant="destructive" className="ml-2">Offline</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <ProgressRing size={36} stroke={4} progress={tripProgressPct} />
                      <span className="text-sm text-green-700 font-mono">{tripDuration}</span>
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 hidden">
                  {/* Bus Information */}
                  <div className="border p-4 rounded-lg space-y-3">
                    <div className="flex items-center gap-2">
                      <Bus className="h-5 w-5 text-blue-600" />
                      <h3 className="font-semibold">Your Bus</h3>
                    </div>
                    {bus ? (
                      <div className="space-y-2">
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Code:</span>
                          <span className="font-medium">{bus.busCode}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Plate:</span>
                          <span className="font-medium">{bus.plate || 'N/A'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Capacity:</span>
                          <span className="font-medium">{bus.capacity || 'N/A'} seats</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Status:</span>
                          <span className={`font-medium ${bus.active ? 'text-green-600' : 'text-red-600'}`}>
                            {bus.active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        {bus.supervisorId && (
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Supervisor:</span>
                            <span className="font-medium text-blue-600">Assigned</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No bus assigned</p>
                    )}
                  </div>

                  {/* Route Information */}
                  <div className="border p-4 rounded-lg space-y-3">
                    <div className="flex items-center gap-2">
                      <RouteIcon className="h-5 w-5 text-green-600" />
                      <h3 className="font-semibold">Your Route</h3>
                    </div>
                    {route ? (
                      <div className="space-y-2">
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Name:</span>
                          <span className="font-medium">{route.name}</span>
                        </div>
                        {route.description && (
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Description:</span>
                            <span className="font-medium text-sm">{route.description}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Stops:</span>
                          <span className="font-medium">{route.stops?.length || 0} stops</span>
                        </div>
                        <div className="flex justify-between">
                          <span className={'text-sm text-muted-foreground'}>Status:</span>
                          <span className={`font-medium ${route.active ? 'text-green-600' : 'text-red-600'}`}>
                            {route.active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No route assigned</p>
                    )}
                  </div>
                </div>

                {activeTrip && (
                  <div className="border p-4 rounded-lg space-y-2">
                    {getSupervisorContent()}
                  </div>
                )}

                {/* Roster Preview Panel */}
                <div className="border p-4 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-gray-600" />
                      <h3 className="font-semibold">Roster Preview</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link href="/driver/route" className="inline-flex" aria-label="Open route map">
                        <Button size="sm" className="rounded-full">Go to Route Map</Button>
                      </Link>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div
                      role="button"
                      tabIndex={0}
                      className="w-full text-left"
                      onClick={() => setRosterOpen(true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setRosterOpen(true);
                        }
                      }}
                      aria-label="Open roster preview"
                    >
                      <div className="flex items-center gap-3 flex-wrap">
                        {rosterPreview.length > 0 ? (
                          rosterPreview.map((s) => (
                            <div key={s.id} className="flex items-center gap-2 group">
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center text-xs font-medium">
                                {s.photoURL ? (
                                  <img src={s.photoURL} alt={s.name} className="w-full h-full object-cover" />
                                ) : (
                                  (s.name || '').split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground truncate max-w-[120px]">
                                {s.name}{s.grade ? ` • ${s.grade}` : ''}
                              </div>
                              {activeTrip && canSupervise && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenScanner(s.id);
                                  }}
                                  className="opacity-0 group-hover:opacity-100 transition-opacity ml-1 p-1 rounded-full hover:bg-blue-100 text-blue-600"
                                  aria-label={`Scan QR for ${s.name}`}
                                  title={`Scan QR for ${s.name}`}
                                >
                                  <QrCode className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="text-xs text-muted-foreground">Tap to view roster</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Actions Panel */}
                <div className="border p-4 rounded-lg space-y-3">
                  <div className="flex items-center gap-2">
                    <Settings className="h-5 w-5 text-gray-600" />
                    <h3 className="font-semibold">Quick Actions</h3>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <button className="group rounded-xl border p-3 hover:bg-blue-50 transition" onClick={() => setRosterOpen(true)} aria-label="Open roster">
                      <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-blue-100 text-blue-600">
                        <Users className="h-5 w-5" />
                      </span>
                      <span className="mt-2 block text-xs">Roster</span>
                    </button>
                    <Link href="/driver/route" className="group rounded-xl border p-3 hover:bg-violet-50 transition" aria-label="Open route map">
                      <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-violet-100 text-violet-600">
                        <MapIcon className="h-5 w-5" />
                      </span>
                      <span className="mt-2 block text-xs">Route Map</span>
                    </Link>
                    <button className="group rounded-xl border p-3 hover:bg-amber-50 transition" onClick={() => setNotifOpen(true)} aria-label="Open notifications">
                      <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-100 text-amber-600">
                        <Bell className="h-5 w-5" />
                      </span>
                      <span className="mt-2 block text-xs">Notifications</span>
                    </button>
                    <button className="group rounded-xl border p-3 hover:bg-gray-50 transition" onClick={() => toast({ title: 'Help & Support', description: 'Contact support at support@routemaster.com' })} aria-label="Open help and support">
                      <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gray-100 text-gray-600">
                        <HelpCircle className="h-5 w-5" />
                      </span>
                      <span className="mt-2 block text-xs">Help</span>
                    </button>
                  </div>
                </div>

                {activeTrip && (
                  <Alert variant="default" className="bg-blue-50 border-blue-200">
                    <Info className="h-4 w-4 !text-blue-700" />
                    <AlertTitle className="text-blue-800">Trip in Progress</AlertTitle>
                    <AlertDescription className="text-blue-700">
                    Started at: {format(activeTrip.startedAt.toDate(), 'HH:mm')}
                    </AlertDescription>
                  </Alert>
                )}


              </CardContent>

              {/* CardFooter actions replaced by floating TripFAB */}
            </Card>
          </div>

          {profile && (bus || route) && (
            <Card className="lg:col-span-1" data-student-roster>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-primary" />
                  Student Roster
                  </div>
                  {activeTrip && (
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="driver-supervisor-mode"
                        checked={!!profile?.supervisorMode}
                        onCheckedChange={handleSetActingAsSupervisor}
                        disabled={activeTrip.driverSupervisionLocked || !activeTrip.allowDriverAsSupervisor || !bus?.supervisorId}
                      />
                      <Label htmlFor="driver-supervisor-mode" className="text-sm">
                        {!bus?.supervisorId 
                          ? 'Supervise (Required)'
                          : (activeTrip.allowDriverAsSupervisor ? 'Supervise' : 'Supervise (Admin Required)')}
                      </Label>
                    </div>
                  )}
                </CardTitle>
                <CardDescription>
                  {activeTrip 
                    ? 'Manage student check-ins and check-outs.' 
                    : 'View students assigned to your route/bus.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PassengerList
                  tripId={activeTrip?.id}
                  schoolId={profile.schoolId}
                  canEdit={!!activeTrip && canSupervise}
                  tripStarted={!!activeTrip}
                  canSupervise={canSupervise}
                  routeMode={activeTrip?.direction || tripDirection}
                  routeId={route?.id || bus?.assignedRouteId}
                  busId={bus?.id}
                  profileId={profile.id}
                />
              </CardContent>
            </Card>
          )}
        </div>

        {/* Direction Selection Modal */}
        <Dialog open={showDirectionModal} onOpenChange={setShowDirectionModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Select Trip Direction</DialogTitle>
              <DialogDescription>
                Please select the direction for this trip.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Button
                  onClick={() => handleStartTripWithDirection('toSchool')}
                  disabled={isSubmitting}
                  className="h-20 flex flex-col items-center justify-center"
                >
                  <div className="text-lg font-semibold">To School</div>
                  <div className="text-sm opacity-80">Morning Route</div>
                </Button>
                <Button
                  onClick={() => handleStartTripWithDirection('fromSchool')}
                  disabled={isSubmitting}
                  variant="outline"
                  className="h-20 flex flex-col items-center justify-center"
                >
                  <div className="text-lg font-semibold">From School</div>
                  <div className="text-sm opacity-80">Afternoon Route</div>
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowDirectionModal(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      {/* Trip Summary Modal */}
      <Dialog open={showTripSummary} onOpenChange={setShowTripSummary}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trip Summary</DialogTitle>
            <DialogDescription>Quick overview of your current trip.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Status</span>
              <span className="font-medium">{activeTrip ? 'Active' : 'Idle'}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Direction</span>
              <span className="font-medium">
                {activeTrip ? (activeTrip.direction === 'toSchool' ? 'To School' : 'From School') : '—'}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Start Time</span>
              <span className="font-medium">
                {activeTrip?.startedAt ? new Date(activeTrip.startedAt.seconds * 1000).toLocaleTimeString() : '—'}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Duration</span>
              <span className="font-medium">{activeTrip ? tripDuration : '—'}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Students</span>
              <span className="font-medium">{activeTrip?.counts?.pending ?? activeTrip?.passengers?.length ?? 0}</span>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setShowTripSummary(false)} variant="default">Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Floating FAB for Start/End */}
      <TripFAB
        isActive={!!activeTrip}
        onStart={() => setShowConfirmStart(true)}
        onEnd={() => setShowConfirmEnd(true)}
        progress={tripProgressPct}
        onScan={() => handleOpenScanner()}
        canScan={!!activeTrip && canSupervise}
      />

      {/* Confirm Start Trip */}
      <ConfirmModal
        open={showConfirmStart}
        title="Start Trip"
        description="Are you ready to start the trip? You'll choose direction next."
        confirmLabel="Start"
        onConfirm={() => { setShowConfirmStart(false); handleStartTrip(); }}
        onCancel={() => setShowConfirmStart(false)}
      />

      {/* Confirm End Trip */}
      <ConfirmModal
        open={showConfirmEnd}
        title="End Trip"
        description="End the current trip? Make sure all passengers are accounted for."
        confirmLabel="End Trip"
        variant="destructive"
        onConfirm={() => { setShowConfirmEnd(false); handleEndTrip(); }}
        onCancel={() => setShowConfirmEnd(false)}
      />

      <RosterSheet
        open={rosterOpen}
        onOpenChange={setRosterOpen}
        schoolId={profile?.schoolId || ''}
        tripId={activeTrip?.id}
        routeId={route?.id || bus?.assignedRouteId}
        busId={bus?.id}
        canEdit={!!activeTrip && canSupervise}
        markedBy={profile?.id || null}
        tripStarted={!!activeTrip}
        canSupervise={canSupervise}
        routeMode={activeTrip?.direction || tripDirection}
        profileId={profile?.id || null}
        supervisorMode={!!profile?.supervisorMode}
        superviseToggleDisabled={!!(activeTrip?.driverSupervisionLocked || !activeTrip?.allowDriverAsSupervisor || !bus?.supervisorId)}
        onToggleSupervise={handleSetActingAsSupervisor}
      />
        </TabsContent>

        <TabsContent value="map" className="space-y-6 pb-24 pt-0">
          <RouteMap />
        </TabsContent>

        <TabsContent value="roster" className="space-y-6 pb-24 pt-0">
          <PassengerRoster />
        </TabsContent>
      </Tabs>

      <OnlineIndicator isSyncing={isSubmitting} />

      <BottomTabs onNotifications={() => setNotifOpen(true)} />
    </>
  );
}

type QueuedLocationUpdate = {
  lat: number;
  lng: number;
  accuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  at: number; // epoch ms
  source: 'watch' | 'manual';
};
