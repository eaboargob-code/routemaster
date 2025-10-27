'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { collection, onSnapshot, query, orderBy, where, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { 
  UserCheck, 
  UserX, 
  UserMinus, 
  Phone, 
  Navigation, 
  Clock, 
  AlertTriangle,
  Users,
  QrCode,
} from 'lucide-react';
import { listStudentsForSchool, getLinkedParentsByStudent } from '@/lib/firestoreQueries';
import { toast } from '@/hooks/use-toast';
import { useProfile } from '@/lib/useProfileSimple';
import { AbsenceService } from '@/services/admin/AbsenceService';
import { FirebaseService } from '@/services/shared/FirebaseService';
import { useAppContext } from '@/components/AppProvider';
import { validateScanAndApply as callValidateScanAndApply } from '@/lib/superadmin/functions';
import { logPassengerEvent } from '@/lib/tripLogger';

interface Passenger {
  id: string;
  name: string;
  grade?: string;
  address?: string;
  photoUrl?: string;
  parentPhone?: string;
  status: 'pending' | 'boarded' | 'dropped' | 'absent';
  studentId?: string;
  lat?: number;
  lng?: number;
}

interface PassengerListProps {
  tripId?: string;
  schoolId: string;
  canEdit: boolean;
  routeId?: string;
  busId?: string;
  profileId?: string;
  tripStarted?: boolean;
  canSupervise?: boolean;
  routeMode?: string;
}

export const PassengerList = React.memo(function PassengerList({ 
  tripId, 
  schoolId, 
  canEdit, 
  routeId, 
  busId,
  profileId,
  tripStarted = false,
  canSupervise = false,
  routeMode = 'to_school',
}: PassengerListProps) {
  const { user, profile } = useProfile();
  const { isOnline } = useAppContext();
  const [passengers, setPassengers] = useState<Passenger[]>([]);
  const [loading, setLoading] = useState(true);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [absentTodaySet, setAbsentTodaySet] = useState<Set<string>>(new Set());
  const absenceListenerIdRef = useRef<string | null>(null);
  
  // QR Scanner refs
  const lastScanRef = useRef<{ id: string; at: number } | null>(null);
  const [targetStudentId, setTargetStudentId] = useState<string | null>(null);
  
  // Offline queue management
  const [queuedScans, setQueuedScans] = useState<Array<{
    id: string;
    passengerId: string;
    studentId: string;
    action: 'board' | 'drop' | 'absent';
    timestamp: number;
    routeMode: string;
  }>>([]);

  // Shared queue for cross-component sync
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
      window.dispatchEvent(new CustomEvent('rm_status_queue_updated'));
    } catch {}
  };
  const pushToSharedQueue = (item: { schoolId: string; tripId: string; studentId: string; status: 'pending' | 'boarded' | 'dropped' | 'absent'; at: number; location?: { lat: number; lng: number } | null }) => {
    try {
      const arr = readStatusQueue();
      const next = [...arr, item].slice(-300);
      writeStatusQueue(next as any);
    } catch {}
  };
  // Overlay queued statuses from shared localStorage for cross-component sync
  const overlayQueuedStatuses = useCallback(() => {
    if (!schoolId || !tripId) return;
    const q = readStatusQueue();
    if (!q.length) return;
    const relevant = q.filter(i => i.schoolId === schoolId && i.tripId === String(tripId));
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
  }, [schoolId, tripId]);
  // Status queue flushing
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
    if (!navigator.onLine || !schoolId || !tripId) return;
    let q = readStatusQueue();
    if (!q.length) return;
    // Only process items for current school/trip
    q = q.filter(i => i.schoolId === schoolId && i.tripId === String(tripId));
    if (!q.length) return;
    statusFlushingRef.current = true;
    try {
      while (q.length) {
        const item = q[0];
        try {
          const action = item.status === 'boarded' ? 'board' : item.status === 'dropped' ? 'drop' : 'absent';
          try {
            const res = await callValidateScanAndApply({
              schoolId: item.schoolId,
              tripId: item.tripId,
              passengerId: item.studentId,
              studentId: item.studentId,
              action,
            });
            if (!res.ok) throw new Error(res.error || 'internal');
          } catch (fnErr: any) {
            const msg = String(fnErr?.code || fnErr?.message || '');
            const transient = msg.includes('internal') || msg.includes('unavailable') || msg.includes('deadline');
            if (!transient) throw fnErr;
            const pRef = doc(db, 'schools', item.schoolId, 'trips', item.tripId, 'passengers', item.studentId);
            await updateDoc(pRef, { status: item.status });
          }
          // Best-effort event log
          const logStatus = item.status === 'boarded' ? 'boarded' : item.status === 'dropped' ? 'dropped' : 'absent';
          const loc = item.location ? { location: item.location } : undefined;
          try { await logPassengerEvent(item.schoolId, item.tripId, item.studentId, logStatus, loc as any); } catch {}
          // Remove processed item from global queue
          const full = readStatusQueue();
          const idx = full.findIndex(x => x.at === item.at && x.studentId === item.studentId && x.tripId === item.tripId);
          if (idx >= 0) {
            full.splice(idx, 1);
            writeStatusQueue(full);
          }
          statusBackoffRef.current = 1000;
        } catch (err) {
          statusBackoffRef.current = Math.min(statusBackoffRef.current * 2, MAX_STATUS_BACKOFF_MS);
          scheduleStatusFlush();
          break;
        }
        // shift processed item from local filtered queue
        q.shift();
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
  }, [schoolId, tripId]);
  useEffect(() => {
    const onQueueUpdated = () => overlayQueuedStatuses();
    window.addEventListener('rm_status_queue_updated', onQueueUpdated as EventListener);
    // Overlay once on mount and whenever passengers refresh
    overlayQueuedStatuses();
    return () => window.removeEventListener('rm_status_queue_updated', onQueueUpdated as EventListener);
  }, [overlayQueuedStatuses, passengers]);
  // Listen for global scanner open events
  // Listen for global scanner open events
  useEffect(() => {
    const handleOpenScanner = (event: CustomEvent) => {
      const { studentId } = event.detail || {};
      setTargetStudentId(studentId || null);
      setIsQrOpen(true);
    };

    window.addEventListener('rm_open_scanner', handleOpenScanner as EventListener);
    return () => {
      window.removeEventListener('rm_open_scanner', handleOpenScanner as EventListener);
    };
  }, []);

  // Listen for manual scan events
  useEffect(() => {
    const handleManualScan = (event: CustomEvent) => {
      const { code } = event.detail || {};
      if (code && typeof code === 'string') {
        handleScan(code);
      }
    };

    window.addEventListener('manual_scan', handleManualScan as EventListener);
    return () => {
      window.removeEventListener('manual_scan', handleManualScan as EventListener);
    };
  }, []);

  // Flush queued scans when coming back online (guarded if shared queue exists)
  useEffect(() => {
    if (!isOnline) return;
    // If shared queue has items for this school/trip, let shared flush handle them
    try {
      const sq = readStatusQueue();
      const hasSharedForTrip = sq.some(i => i.schoolId === schoolId && i.tripId === String(tripId));
      if (hasSharedForTrip) return;
    } catch {}
    if (queuedScans.length > 0) {
      console.log('[PassengerList] Coming back online, flushing', queuedScans.length, 'queued scans');
      const flushScans = async () => {
        const successfulScans: string[] = [];
        for (const queuedScan of queuedScans) {
          try {
            await handleStatusUpdate(queuedScan.passengerId, queuedScan.action, true); // true = skip queue
            successfulScans.push(queuedScan.id);
            console.log('[PassengerList] Successfully flushed scan for student:', queuedScan.studentId);
          } catch (error) {
            console.error('[PassengerList] Failed to flush scan for student:', queuedScan.studentId, error);
          }
        }
        if (successfulScans.length > 0) {
          setQueuedScans(prev => prev.filter(scan => !successfulScans.includes(scan.id)));
          toast({
            title: 'Scans Synced',
            description: `${successfulScans.length} offline scans have been synced to the server.`,
          });
        }
      };
      flushScans();
    }
  }, [isOnline, queuedScans, schoolId, tripId]);

  // Load passengers data
  useEffect(() => {
    const loadPassengers = async () => {
      try {
        setLoading(true);
        console.log('[PassengerList] Loading passengers for school:', schoolId, 'route:', routeId, 'bus:', busId);
        
        // Load all students for the school
        const allStudents = await listStudentsForSchool(schoolId);
        console.log('[PassengerList] All students loaded:', allStudents.length);
        
        // Build trip passenger set from trip doc array and subcollection, and collect statuses
        const studentStatusMap = new Map<string, any>();
        const tripPassengerIds = new Set<string>();

        if (tripId) {
          try {
            // Load passengers array on trip doc (if maintained)
            const tripDocRef = doc(db, 'schools', schoolId, 'trips', tripId);
            const tripSnap = await getDoc(tripDocRef);
            if (tripSnap.exists()) {
              const tdata = tripSnap.data() as any;
              if (Array.isArray(tdata.passengers)) {
                (tdata.passengers as string[]).forEach(id => tripPassengerIds.add(id));
              }
            }

            // Load passengers subcollection to get statuses and ensure membership
            const passengersRef = collection(db, 'schools', schoolId, 'trips', tripId, 'passengers');
            const passengersSnapshot = await getDocs(passengersRef);
            passengersSnapshot.forEach((pDoc) => {
              const data = pDoc.data();
              const sid = data.studentId || pDoc.id;
              if (sid) {
                tripPassengerIds.add(sid);
                studentStatusMap.set(sid, {
                  status: data.status || 'pending',
                  passengerId: pDoc.id,
                });
              }
            });
            console.log('[PassengerList] Trip passengers discovered:', tripPassengerIds.size);
          } catch (error) {
            console.warn('[PassengerList] Could not load trip passengers/statuses:', error);
          }
        }

        // Filter students by route/bus assignment OR explicit trip membership
        const filteredStudents = allStudents.filter((student: any) => {
          const assigned = (routeId && student.assignedRouteId === routeId) || (busId && student.assignedBusId === busId);
          const inTrip = tripPassengerIds.size > 0 ? tripPassengerIds.has(student.id) : false;
          if (routeId || busId) return assigned || inTrip;
          // If no route/bus filter, and we have trip membership, only include those in trip
          if (tripPassengerIds.size > 0) return inTrip;
          return true; // Fallback to all students when no filters and no trip info
        });

        console.log('[PassengerList] Filtered students:', filteredStudents.length);

        // Map students to passenger format
        const passengerData: Passenger[] = filteredStudents.map((student: any) => {
          const passengerInfo = studentStatusMap.get(student.id);
          return {
            id: passengerInfo?.passengerId || student.id,
            name: student.name || student.displayName || student.fullName || 'Unknown Student',
            grade: student.grade,
            address: student.address,
            photoUrl: student.photoUrl || student.photoURL,
            parentPhone: student.parentPhone,
            status: passengerInfo?.status || 'pending',
            studentId: student.id,
            lat: student.lat,
            lng: student.lng,
          };
        });
        
        // Sort by student name
        passengerData.sort((a, b) => a.name.localeCompare(b.name));
        
        console.log('[PassengerList] Final passenger data:', passengerData);
        setPassengers(passengerData);
        
        // Set up real-time listener for passenger status updates if we have a trip
        if (tripId && passengerData.length > 0) {
          const passengersRef = collection(db, 'schools', schoolId, 'trips', tripId, 'passengers');
          const unsubscribe = onSnapshot(passengersRef, (snapshot) => {
            console.log('[PassengerList] Passenger status update received');
            const updatedStatusMap = new Map<string, any>();
            snapshot.forEach((doc) => {
              const data = doc.data();
              updatedStatusMap.set(data.studentId || doc.id, {
                status: data.status || 'pending',
                passengerId: doc.id,
              });
            });
            
            // Update passenger statuses (base only; overlay handled in dedicated effect)
            setPassengers(prevPassengers => 
              prevPassengers.map(passenger => {
                const passengerInfo = updatedStatusMap.get(passenger.studentId || passenger.id);
                const baseStatus = passengerInfo?.status || 'pending';
                return {
                  ...passenger,
                  id: passengerInfo?.passengerId || passenger.studentId || passenger.id,
                  status: baseStatus,
                };
              }),
            );
          });
          
          return unsubscribe;
        }
        
      } catch (error) {
        console.error('[PassengerList] Error loading passengers:', error);
        toast({
          variant: 'destructive',
          title: 'Error loading passengers',
          description: 'Could not load passenger data. Please try again.',
        });
      } finally {
        setLoading(false);
      }
    };

    loadPassengers();
  }, [tripId, schoolId, routeId, busId]);

  // Realtime absence overlay (approved absences for today)
  useEffect(() => {
    if (!schoolId) return;

    // Clean up previous listener
    if (absenceListenerIdRef.current) {
      FirebaseService.removeRealtimeListener(absenceListenerIdRef.current);
      absenceListenerIdRef.current = null;
    }

    const today = new Date();
    absenceListenerIdRef.current = AbsenceService.createAbsenceListener(
      schoolId,
      { status: 'approved', date: today },
      (absences) => {
        const set = new Set<string>();
        absences.forEach(a => { if (a.studentId) set.add(a.studentId); });
        setAbsentTodaySet(set);
      },
    );

    return () => {
      if (absenceListenerIdRef.current) {
        FirebaseService.removeRealtimeListener(absenceListenerIdRef.current);
        absenceListenerIdRef.current = null;
      }
    };
  }, [schoolId]);

  // Apply absence overlay after base passengers update
  useEffect(() => {
    setPassengers(prev => {
      let changed = false;
      const next = prev.map(p => {
        const current = p.status;
        const shouldOverlay = (!current || current === 'pending') && (p.studentId || p.id) && absentTodaySet?.has(p.studentId || p.id);
        if (shouldOverlay && current !== 'absent') {
          changed = true;
          return { ...p, status: 'absent' };
        }
        return p;
      });
      return changed ? next : prev;
    });
  }, [absentTodaySet, passengers]);

  // Handle status updates with offline queuing support
  const handleStatusUpdate = useCallback(async (
    passengerId: string,
    action: 'board' | 'drop' | 'absent',
    skipQueue: boolean = false,
  ) => {
    if (!tripId || !schoolId) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'No active trip or school information available.',
      });
      return;
    }

    if (!canSupervise) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: "You don't have permission to update student status.",
      });
      return;
    }

    const passenger = passengers.find(p => p.id === passengerId);
    const passengerName = passenger?.name || 'Student';

    if (!passenger) {
      toast({
        variant: 'destructive',
        title: 'Student Not Found',
        description: 'Could not find student information.',
      });
      return;
    }

    // Determine new status based on action
    let newStatus: 'pending' | 'boarded' | 'dropped' | 'absent';
    let actionDescription: string;

    if (action === 'board') {
      if (passenger.status === 'pending') {
        newStatus = 'boarded';
        actionDescription = 'boarded';
      } else {
        toast({
          variant: 'destructive',
          title: 'Invalid Action',
          description: `${passengerName} is already ${passenger.status}. Cannot board again.`,
        });
        return;
      }
    } else if (action === 'drop') {
      if (passenger.status === 'boarded') {
        newStatus = 'dropped';
        actionDescription = 'dropped off';
      } else {
        toast({
          variant: 'destructive',
          title: 'Invalid Action',
          description: `${passengerName} must be boarded before being dropped off.`,
        });
        return;
      }
    } else { // action === "absent"
      newStatus = 'absent';
      actionDescription = 'marked as absent';
    }

    // Offline: queue the action and optimistically update UI
    if (!isOnline && !skipQueue) {
      const queueId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setQueuedScans(prev => [
        ...prev,
        {
          id: queueId,
          passengerId,
          studentId: passenger.studentId || passengerId,
          action,
          timestamp: Date.now(),
          routeMode,
        },
      ]);

      // Also push to shared queue so other views reflect status and a global flush can process it
      try {
        pushToSharedQueue({
          schoolId,
          tripId: String(tripId),
          studentId: passenger.studentId || passengerId,
          status: newStatus as any,
          at: Date.now(),
          location: null,
        });
      } catch {}

      setPassengers(prev => prev.map(p => (p.id === passengerId ? { ...p, status: newStatus } : p)));

      toast({
        title: 'Queued Offline',
        description: `${passengerName} ${actionDescription}. Will sync when online.`,
      });
      return;
    }

    try {
      // Call Cloud Function to validate and apply update with audit logging
      const res = await callValidateScanAndApply({
        schoolId,
        tripId,
        passengerId,
        studentId: passenger.studentId || passengerId,
        action,
      });

      if (!res.ok) {
        // If server reports an internal error, try direct Firestore update as fallback
        const isInternal = ((res.error || '').toLowerCase() === 'internal') || ((res.error || '').toLowerCase().includes('internal'));
        if (isInternal) {
          try {
            const pRef = doc(db, 'schools', schoolId, 'trips', tripId, 'passengers', passengerId);
            await updateDoc(pRef, { status: newStatus });
            // Best-effort passenger event log
            const logStatus = newStatus === 'boarded' ? 'boarded' : newStatus === 'dropped' ? 'dropped' : 'absent';
            try { await logPassengerEvent(schoolId, tripId, passenger.studentId || passengerId, logStatus, undefined as any); } catch {}
            // Update UI
            setPassengers(prev => prev.map(p => (p.id === passengerId ? { ...p, status: newStatus } : p)));
            toast({ title: 'Success', description: `${passengerName} ${actionDescription} successfully` });
            return;
          } catch (fallbackErr) {
            // Persist to component queue and shared queue
            const queueId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            setQueuedScans(prev => [
              ...prev,
              {
                id: queueId,
                passengerId,
                studentId: passenger.studentId || passengerId,
                action,
                timestamp: Date.now(),
                routeMode,
              },
            ]);

            setPassengers(prev => prev.map(p => (p.id === passengerId ? { ...p, status: newStatus } : p)));

            if (tripId && schoolId) {
              pushToSharedQueue({
                schoolId,
                tripId: String(tripId),
                studentId: passenger.studentId || passengerId,
                status: newStatus as any,
                at: Date.now(),
                location: null,
              });
            }

            toast({
              title: 'Queued',
              description: `${passengerName} ${actionDescription}. Temporary server error; will retry automatically.`,
            });
            return;
          }
        }
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: res.error || 'Failed to update passenger status',
        });
        return;
      }

      // Update local UI state to reflect the new status immediately
      setPassengers(prev => prev.map(p => (p.id === passengerId ? { ...p, status: newStatus } : p)));

      toast({
        title: 'Success',
        description: `${passengerName} ${actionDescription} successfully`,
      });
    } catch (error: any) {
      console.error('Status update error:', error);
      // If callable throws with internal/unavailable, try direct Firestore update; else queue
      if ((error?.code === 'internal') || (error?.code === 'unavailable') || (String(error?.message || '').toLowerCase().includes('internal'))) {
        try {
          const pRef = doc(db, 'schools', schoolId, 'trips', tripId, 'passengers', passengerId);
          await updateDoc(pRef, { status: newStatus });
          const logStatus = newStatus === 'boarded' ? 'boarded' : newStatus === 'dropped' ? 'dropped' : 'absent';
          try { await logPassengerEvent(schoolId, tripId, passenger.studentId || passengerId, logStatus, undefined as any); } catch {}
          setPassengers(prev => prev.map(p => (p.id === passengerId ? { ...p, status: newStatus } : p)));
          toast({ title: 'Success', description: `${passengerName} ${actionDescription} successfully` });
          return;
        } catch (fallbackErr) {
          const queueId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          setQueuedScans(prev => [
            ...prev,
            {
              id: queueId,
              passengerId,
              studentId: passenger.studentId || passengerId,
              action,
              timestamp: Date.now(),
              routeMode,
            },
          ]);
          setPassengers(prev => prev.map(p => (p.id === passengerId ? { ...p, status: newStatus } : p)));

          if (tripId && schoolId) {
            pushToSharedQueue({
              schoolId,
              tripId: String(tripId),
              studentId: passenger.studentId || passengerId,
              status: newStatus as any,
              at: Date.now(),
              location: null,
            });
          }

          toast({
            title: 'Queued',
            description: `${passengerName} ${actionDescription}. Server error; will sync when available.`,
          });
          return;
        }
      }
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'Failed to update passenger status',
      });
    }
  }, [tripId, schoolId, canSupervise, passengers, isOnline, routeMode]);

  // Handle call parent
  const handleCallParent = useCallback(async (phone?: string, studentId?: string) => {
    if (phone) {
      window.location.href = `tel:${phone}`;
      toast({
        title: 'Calling Parent',
        description: `Calling ${phone}`,
      });
      return;
    }
    
    // If no phone but studentId is provided, try to get linked parents
    if (studentId && schoolId) {
      try {
        const linkedParents = await getLinkedParentsByStudent(schoolId, studentId);
        
        // Check if there are no linked parents with phone numbers
        if (linkedParents.length === 0) {
          toast({
            variant: 'destructive',
            title: 'No Parent Contact',
            description: 'No parent contact information found for this student.',
          });
          return;
        }
        
        // Use the first available parent phone number
        const parentPhone = linkedParents[0].phoneNumber;
        if (parentPhone) {
          window.location.href = `tel:${parentPhone}`;
          toast({
            title: 'Calling Parent',
            description: `Calling ${linkedParents[0].name} at ${parentPhone}`,
          });
        } else {
          toast({
            variant: 'destructive',
            title: 'No Phone Number',
            description: 'No phone number found for this parent.',
          });
        }
      } catch (error) {
        console.error('[PassengerList] Error getting parent info:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Could not retrieve parent contact information.',
        });
      }
    } else {
      toast({
        variant: 'destructive',
        title: 'No Contact Info',
        description: 'No parent contact information available.',
      });
    }
  }, [schoolId]);

  // Handle navigation
  const handleNavigateTo = useCallback((passenger: Passenger) => {
    if (passenger.lat && passenger.lng) {
      const url = `https://www.google.com/maps/dir/?api=1&destination=${passenger.lat},${passenger.lng}`;
      window.open(url, '_blank');
      toast({
        title: 'Opening Navigation',
        description: `Navigating to ${passenger.name}'s location`,
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'No Location',
        description: 'Location not available for this student.',
      });
    }
  }, []);

  // QR Scanner effect
  useEffect(() => {
    if (!isQrOpen || !tripStarted || !canSupervise) return;

    let qrScanner: any = null;
    let stop = false;
    
    // Wait for the element to be available in the DOM
    const waitForElement = () => {
      const el = document.getElementById('qr-area');
      if (!el) {
        // Element not ready yet, try again after a short delay
        setTimeout(waitForElement, 50);
        return;
      }
      
      // Element found, proceed with initialization
      initializeQRScanner(el);
    };

    const initializeQRScanner = (el: HTMLElement) => {

      // Show loading message initially
      el.innerHTML = '<div class="flex items-center justify-center p-4 text-gray-600">Initializing camera...</div>';

      const handleScan = async (code: string) => {
        try {
          console.log('[QR] Scanned code:', code);
        
          // Extract student ID from QR code
          const studentId = code.replace(/^student_/, '');
          const now = Date.now();
        
          // Prevent duplicate scans within 5 seconds with toast notification
          if (lastScanRef.current && lastScanRef.current.id === studentId && now - lastScanRef.current.at < 5000) {
            const remainingTime = Math.ceil((5000 - (now - lastScanRef.current.at)) / 1000);
            toast({
              variant: 'destructive',
              title: 'Duplicate Scan',
              description: `Please wait ${remainingTime}s before scanning this student again.`,
            });
            return;
          }
          lastScanRef.current = { id: studentId, at: now };
        
          // If we have a target student, validate it matches
          if (targetStudentId && targetStudentId !== studentId) {
            const targetPassenger = passengers.find(p => p.studentId === targetStudentId || p.id === targetStudentId);
            toast({
              variant: 'destructive',
              title: 'Wrong Student',
              description: `Expected ${targetPassenger?.name || 'target student'}, but scanned a different student.`,
            });
            return;
          }
        
          // Find the passenger
          const currentPassenger = passengers.find(p => p.studentId === studentId || p.id === studentId);
          if (!currentPassenger) {
            toast({
              variant: 'destructive',
              title: 'Student Not Found',
              description: 'This student is not on this trip.',
            });
            return;
          }

          // Direction-specific QR scanning logic
          if (routeMode === 'toSchool' || routeMode === 'to_school') {
          // To School: QR scan should board students at pickup locations
            if (currentPassenger.status === 'pending') {
              await handleStatusUpdate(currentPassenger.id, 'board');
            } else {
              toast({
                variant: 'destructive',
                title: 'Already Processed',
                description: `${currentPassenger.name} has already been processed.`,
              });
            }
          } else {
          // From School: QR scan should drop students at home locations
            if (currentPassenger.status === 'boarded') {
              await handleStatusUpdate(currentPassenger.id, 'drop');
            } else {
              toast({
                variant: 'destructive',
                title: 'Cannot Drop',
                description: `${currentPassenger.name} is not currently boarded.`,
              });
            }
          }
        } catch (error) {
          console.error('[QR] Scan error:', error);
          toast({
            variant: 'destructive',
            title: 'QR Scan Error',
            description: 'Failed to process QR code.',
          });
        }
      };

      // Check for camera permissions first
      const initializeCamera = async () => {
        try {
        // Check if camera is available
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices.filter(device => device.kind === 'videoinput');
        
          if (videoDevices.length === 0) {
            el.innerHTML = '<div class="flex items-center justify-center p-4 text-red-600">No camera found on this device.</div>';
            return;
          }

          // Try BarcodeDetector first (Chrome/Edge)
          if ((window as any).BarcodeDetector) {
            console.log('[QR] Using BarcodeDetector API');
            const detector = new (window as any).BarcodeDetector({ formats: ['qr_code', 'code_128'] });
            const video = document.createElement('video');
            video.playsInline = true;
            video.autoplay = true;
            video.muted = true;
            video.style.width = '100%';
            video.style.maxHeight = '50vh';
            video.style.objectFit = 'cover';
          
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                  facingMode: 'environment',
                  width: { ideal: 640 },
                  height: { ideal: 480 },
                }, 
              });
            
              if (stop) { 
                stream.getTracks().forEach(t => t.stop()); 
                return; 
              }
            
              video.srcObject = stream;
              el.innerHTML = '';
              el.appendChild(video);

              // Wait for video to be ready
              video.onloadedmetadata = () => {
                video.play();
                const loop = async () => {
                  if (stop) return;
                  try {
                    const codes = await detector.detect(video);
                    const code = codes?.[0]?.rawValue;
                    if (code) {
                      await handleScan(code);
                    }
                  } catch (err) {
                  // Silent error for detection loop
                  }
                  requestAnimationFrame(loop);
                };
                requestAnimationFrame(loop);
              };

            } catch (error) {
              console.error('[QR] Camera access error:', error);
              el.innerHTML = '<div class="flex items-center justify-center p-4 text-red-600">Camera permission denied. Please allow camera access and refresh.</div>';
            }

            return () => {
              stop = true;
              try {
                const stream = (video.srcObject as MediaStream | null);
                stream?.getTracks().forEach(t => t.stop());
              } catch {}
            };
          } else {
          // Fallback to qr-scanner library
            console.log('[QR] Using qr-scanner library fallback');
            try {
              const QrScanner = await import('qr-scanner');
              if (stop) return;
            
              const video = document.createElement('video');
              video.playsInline = true;
              video.autoplay = true;
              video.muted = true;
              video.style.width = '100%';
              video.style.maxHeight = '50vh';
              video.style.objectFit = 'cover';
              el.innerHTML = '';
              el.appendChild(video);

              qrScanner = new QrScanner.default(
                video,
                (result: any) => handleScan(result.data),
                {
                  preferredCamera: 'environment',
                  highlightScanRegion: true,
                  highlightCodeOutline: true,
                },
              );

              await qrScanner.start();
            } catch (error) {
              console.error('QR Scanner error:', error);
              el.innerHTML = '<div class="flex items-center justify-center p-4 text-red-600">QR Scanner not available or camera permission denied.</div>';
            }

            return () => {
              stop = true;
              if (qrScanner) {
                qrScanner.stop();
                qrScanner.destroy();
              }
            };
          }
        } catch (error) {
          console.error('[QR] Camera initialization error:', error);
          el.innerHTML = '<div class="flex items-center justify-center p-4 text-red-600">Failed to initialize camera. Please check permissions.</div>';
        }
      };

      // Initialize camera with a small delay to ensure DOM is ready
      const timeoutId = setTimeout(initializeCamera, 100);

      return () => {
        stop = true;
        clearTimeout(timeoutId);
        if (qrScanner) {
          qrScanner.stop();
          qrScanner.destroy();
        }
      };
    };

    // Start waiting for the element
    waitForElement();

    return () => {
      stop = true;
      if (qrScanner) {
        qrScanner.stop();
        qrScanner.destroy();
      }
    };
  }, [isQrOpen, tripStarted, canSupervise, passengers, routeMode, handleStatusUpdate, toast]);

  // Status styling helpers
  const getStatusColor = (status: string) => {
    switch (status) {
    case 'pending': return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    case 'boarded': return 'bg-green-100 text-green-800 border-green-300';
    case 'dropped': return 'bg-gray-100 text-gray-800 border-gray-300';
    case 'absent': return 'bg-red-100 text-red-800 border-red-300';
    default: return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
    case 'pending': return <Clock className="h-4 w-4" />;
    case 'boarded': return <UserCheck className="h-4 w-4" />;
    case 'dropped': return <UserX className="h-4 w-4" />;
    case 'absent': return <AlertTriangle className="h-4 w-4" />;
    default: return <Clock className="h-4 w-4" />;
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="animate-pulse">
            <Card className="h-80">
              <CardContent className="p-6">
                <div className="flex flex-col items-center space-y-4">
                  <div className="w-20 h-20 bg-gray-200 rounded-full"></div>
                  <div className="w-32 h-4 bg-gray-200 rounded"></div>
                  <div className="w-20 h-6 bg-gray-200 rounded"></div>
                  <div className="flex gap-2 w-full">
                    <div className="flex-1 h-8 bg-gray-200 rounded"></div>
                    <div className="flex-1 h-8 bg-gray-200 rounded"></div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ))}
      </div>
    );
  }

  if (passengers.length === 0) {
    return (
      <div className="text-center py-8">
        <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-500 text-lg">No passengers assigned to this trip.</p>
      </div>
    );
  }

  // Check if all students are boarded (for Drop All button)
  const allStudentsBoarded = passengers.length > 0 && passengers.every(p => p.status === 'boarded' || p.status === 'dropped' || p.status === 'absent');
  const hasStudentsToDropOff = passengers.some(p => p.status === 'boarded');
  const isToSchoolTrip = routeMode === 'to_school' || routeMode === 'toSchool';

  // Handle Drop All functionality
  const handleDropAll = async () => {
    if (!tripId || !schoolId) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Trip ID or school ID not found',
      });
      return;
    }

    if (!canSupervise) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: "You don't have permission to update student status.",
      });
      return;
    }

    try {
      const boardedPassengers = passengers.filter(p => p.status === 'boarded');
      
      // Update all boarded passengers to dropped status using the same path as individual updates
      const updatePromises = boardedPassengers.map(passenger => 
        updateDoc(doc(db, 'schools', schoolId, 'trips', tripId, 'passengers', passenger.id), {
          status: 'dropped',
        }),
      );

      await Promise.all(updatePromises);

      toast({
        title: 'Success',
        description: `Dropped off ${boardedPassengers.length} student${boardedPassengers.length !== 1 ? 's' : ''}`,
      });
    } catch (error) {
      console.error('Error dropping all students:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to drop off students. Please try again.',
      });
    }
  };

  return (
    <>
      {/* Action Buttons */}
      {tripStarted && canSupervise && (
        <div className="mb-6 flex justify-center gap-4">
          <Button 
            onClick={() => setIsQrOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 px-6 py-3 rounded-full shadow-lg min-h-[48px] min-w-[48px]"
            aria-label="Open QR scanner to scan student codes"
          >
            <QrCode className="h-5 w-5" />
            Scan QR Code
          </Button>
          
          {/* Drop All Button - Only for trips to school */}
          {isToSchoolTrip && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button 
                  disabled={!allStudentsBoarded}
                  className={`flex items-center gap-2 px-6 py-3 rounded-full shadow-lg min-h-[48px] min-w-[48px] ${
                    allStudentsBoarded 
                      ? 'bg-orange-600 hover:bg-orange-700 text-white' 
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                  aria-label="Drop off all boarded students at school"
                >
                  <UserX className="h-5 w-5" />
                  Drop All
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[90vw] max-w-md">
                <AlertDialogHeader>
                  <AlertDialogTitle>Drop Off All Students</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to drop off all boarded students? This will mark all currently boarded students as dropped off at the school.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col sm:flex-row gap-2">
                  <AlertDialogCancel className="w-full sm:w-auto">Cancel</AlertDialogCancel>
                  <AlertDialogAction 
                    onClick={handleDropAll}
                    className="bg-orange-600 hover:bg-orange-700 w-full sm:w-auto"
                  >
                    Drop All Students
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      )}

      <div className="space-y-4">
        {passengers.map((passenger) => {
          const canBoard = tripStarted && canSupervise && passenger.status === 'pending';
          const canDrop = tripStarted && canSupervise && passenger.status === 'boarded';
          const canMarkAbsent = tripStarted && canSupervise && (passenger.status === 'pending' || passenger.status === 'boarded');
          
          return (
            <div key={passenger.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 border rounded-lg bg-white shadow-sm hover:shadow-md transition-shadow gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {passenger.photoUrl 
                  ? <img src={passenger.photoUrl} className="h-12 w-12 rounded-full object-cover border-2 border-gray-200 flex-shrink-0" alt={passenger.name} /> 
                  : <div className="h-12 w-12 rounded-full bg-gray-200 flex items-center justify-center border-2 border-gray-300 flex-shrink-0">
                    <Users className="h-6 w-6 text-gray-500" />
                  </div>
                }
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-gray-900 truncate">{passenger.name}</div>
                  <div className="text-sm text-gray-500 truncate">
                    {passenger.grade ? `Grade ${passenger.grade}` : ''} {passenger.address ? `• ${passenger.address}` : ''}
                  </div>
                  <Badge 
                    variant="outline" 
                    className={`mt-1 text-xs ${getStatusColor(passenger.status)} flex items-center gap-1 w-fit`}
                  >
                    {getStatusIcon(passenger.status)}
                    {passenger.status.charAt(0).toUpperCase() + passenger.status.slice(1)}
                  </Badge>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={() => handleCallParent(passenger.parentPhone, passenger.studentId)}
                  className="flex items-center gap-1 text-xs sm:text-sm min-h-[48px] min-w-[48px]"
                  aria-label={`Call parent of ${passenger.name}`}
                >
                  <Phone className="h-3 w-3" />
                  <span className="hidden xs:inline">Call</span>
                </Button>
                {(passenger.lat && passenger.lng) && (
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={() => handleNavigateTo(passenger)}
                    className="flex items-center gap-1 text-xs sm:text-sm min-h-[48px] min-w-[48px]"
                    aria-label={`Navigate to ${passenger.name}'s location`}
                  >
                    <Navigation className="h-3 w-3" />
                    <span className="hidden xs:inline">Nav</span>
                  </Button>
                )}
                {tripStarted && canSupervise && (
                  <div className="flex gap-1 flex-wrap sm:flex-nowrap">
                    {passenger.status === 'pending' && (
                      <>
                        <Button 
                          size="sm" 
                          onClick={() => handleStatusUpdate(passenger.id, 'board')}
                          className="flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm min-h-[48px] min-w-[48px]"
                          aria-label={`Board ${passenger.name} onto the bus`}
                        >
                          <UserCheck className="h-3 w-3" />
                          Board
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button 
                              size="sm" 
                              variant="outline"
                              className="flex items-center gap-1 text-red-600 border-red-200 hover:bg-red-50 text-xs sm:text-sm min-h-[48px] min-w-[48px]"
                              aria-label={`Mark ${passenger.name} as absent`}
                            >
                              <UserMinus className="h-3 w-3" />
                              <span className="hidden xs:inline">Absent</span>
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="w-[90vw] max-w-md">
                            <AlertDialogHeader>
                              <AlertDialogTitle>Mark Student as Absent</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to mark {passenger.name} as absent? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="flex-col sm:flex-row gap-2">
                              <AlertDialogCancel className="w-full sm:w-auto">Cancel</AlertDialogCancel>
                              <AlertDialogAction 
                                onClick={() => handleStatusUpdate(passenger.id, 'absent')}
                                className="bg-red-600 hover:bg-red-700 w-full sm:w-auto"
                              >
                                Mark Absent
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                    
                    {passenger.status === 'boarded' && (
                      <>
                        <Button 
                          size="sm" 
                          onClick={() => handleStatusUpdate(passenger.id, 'drop')}
                          className="flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm min-h-[48px] min-w-[48px]"
                          aria-label={`Drop off ${passenger.name} from the bus`}
                        >
                          <UserX className="h-3 w-3" />
                          Drop
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button 
                              size="sm" 
                              variant="outline"
                              className="flex items-center gap-1 text-red-600 border-red-200 hover:bg-red-50 text-xs sm:text-sm min-h-[48px] min-w-[48px]"
                              aria-label={`Mark ${passenger.name} as absent`}
                            >
                              <UserMinus className="h-3 w-3" />
                              <span className="hidden xs:inline">Absent</span>
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="w-[90vw] max-w-md">
                            <AlertDialogHeader>
                              <AlertDialogTitle>Mark Student as Absent</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to mark {passenger.name} as absent? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="flex-col sm:flex-row gap-2">
                              <AlertDialogCancel className="w-full sm:w-auto">Cancel</AlertDialogCancel>
                              <AlertDialogAction 
                                onClick={() => handleStatusUpdate(passenger.id, 'absent')}
                                className="bg-red-600 hover:bg-red-700 w-full sm:w-auto"
                              >
                                Mark Absent
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                  </div>
                )}
                {(!tripStarted || !canSupervise) && (
                  <div className="text-xs text-gray-500 px-2 text-center sm:text-left">
                    {!tripStarted ? 'Trip not started' : 'No permissions'}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* QR Scanner Sheet */}
      <Sheet open={isQrOpen} onOpenChange={(open) => {
        setIsQrOpen(open);
        if (!open) {
          setTargetStudentId(null); // Clear target when closing
        }
      }}>
        <SheetContent side="bottom" className="h-[70vh]">
          <SheetHeader>
            <div className="flex items-center justify-between gap-2">
              <SheetTitle>QR Scanner</SheetTitle>
              <div className="flex items-center gap-2">
                {targetStudentId && (
                  <Badge variant="outline" className="text-xs">
                      Target: {passengers.find(p => p.studentId === targetStudentId || p.id === targetStudentId)?.name || 'Unknown'}
                  </Badge>
                )}
                {queuedScans.length > 0 && (
                  <Badge className="text-xs" variant="secondary">
                      Queued: {queuedScans.length}
                  </Badge>
                )}
              </div>
            </div>
          </SheetHeader>
          {!tripStarted || !canSupervise ? (
            <div className="mt-4 text-sm text-gray-600">
              Scanner available only when trip is active and you have supervisor permissions.
            </div>
          ) : (
            <div className="mt-4">
              {/* QR Scanner Area */}
              <div id="qr-area" className="border rounded-lg overflow-hidden"></div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
});
