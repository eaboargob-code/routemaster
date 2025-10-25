/**
 * Parent dashboard — robust child status.
 *
 * One-time index for this query:
 * Collection: schools/{schoolId}/trips
 * Fields:
 *   status (==)
 *   passengers (array-contains)
 *   startedAt (desc)
 */

"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from "next/navigation";
import { useProfile } from "@/lib/useProfileSimple";
import {
  query,
  where,
  getDocs,
  getDoc,
  onSnapshot,
  orderBy,
  limit,
  Timestamp,
  type DocumentData,
  collection,
} from "firebase/firestore";
import { scol, sdoc } from "@/lib/schoolPath";
import { formatRelative } from "@/lib/utils";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Users,
  Frown,
  Bus,
  Route as RouteIcon,
  Clock,
  CheckCircle,
  XCircle,
  Footprints,
  HelpCircle,
  Hourglass,
  MapPin,
  Link,
  AlertCircle,
  Edit,
  Save,
  X,
  User,
  AlertTriangle,
  UserX,
} from "lucide-react";
import { Notification } from "./layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { updateDoc } from "firebase/firestore";
import { parseLocationLink, formatCoordinates, type LocationCoordinates } from "@/lib/locationParser";
import { PickupLocationPicker } from "@/components/PickupLocationPicker";
import { AbsenceRequestDialog } from "@/components/AbsenceRequestDialog";
import { AbsenceService } from "@/services/admin/AbsenceService";

/* ---------------- types ---------------- */

type Student = {
  id: string;
  name: string;
  schoolId: string;
  assignedRouteId?: string;
  assignedBusId?: string;
  routeName?: string;
  busCode?: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  // Bus details with driver/supervisor info
  busDetails?: {
    driverId?: string | null;
    supervisorId?: string | null;
    driverName?: string;
    supervisorName?: string;
    driverPhotoUrl?: string;
    supervisorPhotoUrl?: string;
    driverPhoneNumber?: string;
    supervisorPhoneNumber?: string;
  };
};

type TripPassenger = {
  status: "boarded" | "absent" | "dropped" | "pending" | string;
  studentId: string;
  studentName?: string;
  boardedAt?: Timestamp | null;
  droppedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
};

type ChildState = {
  tripId: string | null;
  passenger: TripPassenger | null;
  lastLocationAt: Timestamp | null;
  loading: boolean;
  absence: any | null;
  absenceLoading: boolean;
};

/* --------------- helpers --------------- */

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return Timestamp.fromDate(d);
};

/* --------------- pickup location manager --------------- */

function PickupLocationManager({ student }: { student: Student }) {
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (lat: number, lng: number) => {
    setIsSaving(true);
    try {
      const studentRef = sdoc(student.schoolId, "students", student.id);
      await updateDoc(studentRef, {
        pickupLat: lat,
        pickupLng: lng,
      });

      toast({
        title: "Pickup Location Saved",
        description: `Location updated for ${student.name}`,
        className: 'bg-green-50 text-green-900 border-green-200',
      });

      setIsEditing(false);
    } catch (error: any) {
      toast({
        title: "Error Saving Location",
        description: error.message || "Failed to save pickup location",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  const hasLocation = student.pickupLat != null && student.pickupLng != null;

  return (
    <div className="space-y-3 border-t pt-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium flex items-center gap-2">
          <MapPin className="h-4 w-4" />
          Pickup Location
        </h4>
        {!isEditing && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsEditing(true)}
            className="h-9 px-4 gap-2 min-w-[80px] touch-manipulation"
          >
            <Edit className="h-4 w-4" />
            {hasLocation ? "Edit" : "Set"}
          </Button>
        )}
      </div>

      {!hasLocation && !isEditing && (
        <Alert className="border-orange-200 bg-orange-50">
          <AlertTriangle className="h-4 w-4 text-orange-600" />
          <AlertTitle className="text-orange-800">Pickup Location Required</AlertTitle>
          <AlertDescription className="text-orange-700">
            Please set your child's pickup location for route optimization to work properly. 
            This helps the school plan the most efficient bus routes.
          </AlertDescription>
        </Alert>
      )}

      {!isEditing ? (
        <div className="text-sm text-muted-foreground">
          {hasLocation ? (
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>{student.pickupLat!.toFixed(4)}, {student.pickupLng!.toFixed(4)}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <XCircle className="h-4 w-4 text-orange-500" />
              <span>Not set</span>
            </div>
          )}
        </div>
      ) : (
        <PickupLocationPicker
           initialLat={student.pickupLat}
           initialLng={student.pickupLng}
           onLocationSelect={handleSave}
           onCancel={handleCancel}
           isSaving={isSaving}
         />
      )}
    </div>
  );
}

/* --------------- child card --------------- */

function StudentCard({ student, notifications, user }: { student: Student, notifications: Notification[], user: any }) {
  const router = useRouter();
  const { toast } = useToast();
  const [state, setState] = useState<ChildState>({
    tripId: null,
    passenger: null,
    lastLocationAt: null,
    loading: true,
    absence: null,
    absenceLoading: true,
  });

  const activePassengerSource = useRef<"docId" | "query" | null>(null);

  useEffect(() => {
    if (!student.schoolId || !student.id || !user?.uid) {
      setState({ tripId: null, passenger: null, lastLocationAt: null, loading: false, absence: null, absenceLoading: false });
      return;
    }

    let unsubActiveTrip: (() => void) | null = null;
    let unsubTripDoc: (() => void) | null = null;
    let unsubPassenger: (() => void) | null = null;
    let unsubAbsence: (() => void) | null = null;
    let cancelled = false;
    let currentTripId: string | null = null;

    const cleanupPassengerSubs = () => {
        unsubPassenger?.();
        unsubPassenger = null;
    };

    const cleanupAll = () => {
      unsubActiveTrip?.();
      unsubActiveTrip = null;
      unsubTripDoc?.();
      unsubTripDoc = null;
      unsubAbsence?.();
      unsubAbsence = null;
      cleanupPassengerSubs();
    };

    setState({ tripId: null, passenger: null, lastLocationAt: null, loading: true, absence: null, absenceLoading: true });

    // LIVE: Check for approved absences for today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = Timestamp.fromDate(today);
    
    const qAbsence = query(
      scol(student.schoolId, "absences"),
      where("parentId", "==", user.uid),
      where("studentId", "==", student.id),
      where("status", "==", "approved"),
      where("date", "==", todayTimestamp)
    );

    unsubAbsence = onSnapshot(
      qAbsence,
      (qsnap) => {
        if (cancelled) return;
        
        const absenceDoc = qsnap.docs[0];
        const absence = absenceDoc ? { id: absenceDoc.id, ...absenceDoc.data() } : null;
        
        setState((prev) => ({ ...prev, absence, absenceLoading: false }));
      },
      (err) => {
        console.error("[Parent] Absence query listener error:", err);
        setState((prev) => ({ ...prev, absence: null, absenceLoading: false }));
      }
    );

    // LIVE: today's active trip that contains this student
    const qActiveCandidates = query(
      scol(student.schoolId, "trips"),
      where("status", "==", "active"),
      where("startedAt", ">=", startOfToday()),
      orderBy("startedAt", "desc")
    );

    unsubActiveTrip = onSnapshot(
      qActiveCandidates,
      async (qsnap) => {
        if (cancelled) return;

        // Find the first active trip today that has this student in passengers subcollection
        let foundTripId: string | null = null;
        for (const d of qsnap.docs) {
          const tripIdCandidate = d.id;
          const passColl = collection(sdoc(student.schoolId, "trips", tripIdCandidate), "passengers");
          const qOne = query(passColl, where("studentId", "==", student.id), limit(1));
          const qs = await getDocs(qOne);
          if (!qs.empty) {
            foundTripId = tripIdCandidate;
            break;
          }
        }

        if (!foundTripId) {
          currentTripId = null;
          cleanupPassengerSubs();
          setState((prev) => ({ ...prev, tripId: null, passenger: null, lastLocationAt: null, loading: false }));
          return;
        }

        const tripId = foundTripId;

        if (tripId !== currentTripId) {
          currentTripId = tripId;
          cleanupPassengerSubs();
          setState((prev) => ({ ...prev, tripId, passenger: null, loading: true }));

          // Trip document listener (for lastLocation + end)
          const tripRef = sdoc(student.schoolId, "trips", tripId);
          unsubTripDoc = onSnapshot(
            tripRef,
            (t) => {
              if (cancelled) return;
              const td = t.data() as DocumentData | undefined;
              const lastAt = td?.lastLocation?.at ?? null;
              const status = (td?.status as string) || "active";
              setState((prev) => ({ ...prev, lastLocationAt: lastAt }));
              if (status !== "active") {
                // trip ended: clear until a new active one appears
                currentTripId = null;
                cleanupPassengerSubs();
                setState((prev) => ({ ...prev, tripId: null, passenger: null, loading: false }));
              }
            },
            (err) => {
              console.error(`[Parent] Trip listener ${tripId} error:`, err);
            }
          );
          
          // Passenger listener: keep up-to-date passenger details
          const passColl = collection(sdoc(student.schoolId, "trips", tripId), "passengers");
          const qOne = query(passColl, where("studentId", "==", student.id), limit(1));
          unsubPassenger = onSnapshot(qOne, (qs) => {
            const d = qs.docs[0];
            setState(prev => ({ ...prev, passenger: d?.data() as TripPassenger ?? null, loading: false }));
          }, (err) => console.error("[Parent] passenger query error:", err));


        } else {
          // same trip; make sure we're not stuck loading
          setState(prev => ({ ...prev, loading: false }));
        }
      },
      (err) => {
        console.error("[Parent] Active trip query listener error:", err);
        setState((prev) => ({ ...prev, tripId: null, passenger: null, lastLocationAt: null, loading: false }));
      }
    );

    return () => {
      cancelled = true;
      cleanupAll();
    };
  }, [student.id, student.schoolId, user]);

  // ---- UI derivations ----

  const derived = useMemo(() => {
    // Find the most recent, relevant notification from the inbox
    const notification = notifications
        .filter(n => n.data?.studentId === student.id && n.data?.status)
        .sort((a,b) => b.createdAt.toMillis() - a.createdAt.toMillis())[0];
    
    // Combine live passenger data with notification data
    const p = state.passenger;
    const normStatus = (notification?.data?.status || p?.status || "").toLowerCase().trim();
    
    const isDropped = normStatus === 'dropped' || !!p?.droppedAt;
    const isBoarded = normStatus === 'boarded' || !!p?.boardedAt;
    const isAbsent = normStatus === 'absent';
    
    let badge: JSX.Element;
    let time: Timestamp | null = null;
    let label = "Updated ";

    // Priority 1: Check for approved absence first
    if (state.absenceLoading) {
      badge = <Skeleton className="h-6 w-24" />;
    } else if (state.absence) {
      const absenceType = state.absence.absenceType || 'full_day';
      const isMultiDay = state.absence.isMultiDay;
      
      if (isMultiDay) {
        const startDate = state.absence.startDate?.toDate();
        const endDate = state.absence.endDate?.toDate();
        badge = (
          <Badge variant="destructive">
            <UserX className="mr-1 h-3 w-3" />
            Absent {startDate?.toLocaleDateString()} - {endDate?.toLocaleDateString()}
          </Badge>
        );
      } else if (absenceType === 'to_school') {
        badge = (
          <Badge variant="destructive">
            <UserX className="mr-1 h-3 w-3" />
            Absent to School
          </Badge>
        );
      } else if (absenceType === 'from_school') {
        badge = (
          <Badge variant="destructive">
            <UserX className="mr-1 h-3 w-3" />
            Absent from School
          </Badge>
        );
      } else {
        badge = (
          <Badge variant="destructive">
            <UserX className="mr-1 h-3 w-3" />
            Absent Today
          </Badge>
        );
      }
      time = state.absence.createdAt || state.absence.updatedAt;
      label = "Marked absent ";
    } else if (state.loading) {
      badge = <Skeleton className="h-6 w-24" />;
    } else if (!state.tripId) {
      badge = (
        <Badge variant="outline" className="flex items-center">
          <Hourglass className="mr-1 h-3 w-3" />
          No active trip
        </Badge>
      );
    } else if (isDropped) {
      badge = (
        <Badge className="bg-green-100 text-green-800 border-green-200">
          <CheckCircle className="mr-1 h-3 w-3" />
          Dropped Off
        </Badge>
      );
      time = p?.droppedAt || notification?.createdAt || p?.updatedAt || state.lastLocationAt;
      label = "Dropped ";
    } else if (isBoarded) {
      badge = (
        <Badge className="bg-blue-100 text-blue-800 border-blue-200">
          <Bus className="mr-1 h-3 w-3" />
          On Bus
        </Badge>
      );
      time = p?.boardedAt || notification?.createdAt || p?.updatedAt || state.lastLocationAt;
      label = "Boarded ";
    } else if (isAbsent) {
      badge = (
        <Badge variant="destructive">
          <XCircle className="mr-1 h-3 w-3" />
          Marked Absent
        </Badge>
      );
      time = notification?.createdAt || p?.updatedAt || state.lastLocationAt;
      label = "Marked ";
    } else if (!p) {
        badge = (
          <Badge variant="outline" className="flex items-center">
            <HelpCircle className="mr-1 h-3 w-3" />
            No trip data
          </Badge>
        );
    } else {
      badge = (
        <Badge variant="secondary">
          <Footprints className="mr-1 h-3 w-3" />
          Awaiting Check-in
        </Badge>
      );
      time = notification?.createdAt || p?.updatedAt || state.lastLocationAt;
    }

    return { badge, time, label };
  }, [state.loading, state.tripId, state.passenger, state.lastLocationAt, state.absence, state.absenceLoading, notifications, student.id]);

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col space-y-3 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-lg sm:text-xl truncate">{student.name}</CardTitle>
            <CardDescription className="flex flex-col gap-2 mt-2">
              {!!student.busCode && (
                <span className="flex items-center gap-2 text-sm">
                  <Bus className="h-4 w-4 flex-shrink-0" /> 
                  <span className="truncate">{student.busCode}</span>
                </span>
              )}
              {!!student.routeName && (
                <span className="flex items-center gap-2 text-sm">
                  <RouteIcon className="h-4 w-4 flex-shrink-0" /> 
                  <span className="truncate">{student.routeName}</span>
                </span>
              )}
            </CardDescription>
          </div>
          <div className="flex-shrink-0 self-start">
            {derived.badge}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        {!!derived.time && (
          <div className="text-sm text-muted-foreground flex items-center gap-2 p-2 bg-muted/30 rounded-lg">
            <Clock className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">
              {derived.label}
              {formatRelative(derived.time)}
            </span>
          </div>
        )}

        {state.absence && (
          <Alert className="border-red-200 bg-red-50">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <AlertTitle className="text-red-800">Absent</AlertTitle>
            <AlertDescription className="text-red-700">
              {(() => {
                const start = state.absence.startDate?.toDate?.() || state.absence.date?.toDate?.() || null;
                const end = state.absence.endDate?.toDate?.() || start;
                if (start && end && start.toDateString() !== end.toDateString()) {
                  return `This student is absent from ${start.toLocaleDateString()} to ${end.toLocaleDateString()}.`;
                }
                if (start) {
                  return `This student is absent on ${start.toLocaleDateString()}.`;
                }
                return `This student is marked absent today.`;
              })()}
            </AlertDescription>
          </Alert>
        )}

        {/* Driver and Supervisor Information */}
        {student.busDetails && (student.busDetails.driverId || student.busDetails.supervisorId) && (
          <div className="space-y-3">
            <h4 className="text-sm font-medium text-muted-foreground">Bus Staff</h4>
            <div className="space-y-2">
              {student.busDetails.driverId && (
                <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                  <Avatar className="h-10 w-10 flex-shrink-0">
                    <AvatarImage src={student.busDetails.driverPhotoUrl} alt={student.busDetails.driverName} />
                    <AvatarFallback>
                      <User className="h-5 w-5" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">Driver</div>
                    <div className="text-sm text-muted-foreground truncate">
                      {student.busDetails.driverName || 'Unknown Driver'}
                    </div>
                    {student.busDetails.driverPhoneNumber && (
                      <div className="text-xs text-muted-foreground">
                        {student.busDetails.driverPhoneNumber}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {student.busDetails.supervisorId && (
                <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                  <Avatar className="h-10 w-10 flex-shrink-0">
                    <AvatarImage src={student.busDetails.supervisorPhotoUrl} alt={student.busDetails.supervisorName} />
                    <AvatarFallback>
                      <User className="h-5 w-5" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">Supervisor</div>
                    <div className="text-sm text-muted-foreground truncate">
                      {student.busDetails.supervisorName || 'Unknown Supervisor'}
                    </div>
                    {student.busDetails.supervisorPhoneNumber && (
                      <div className="text-xs text-muted-foreground">
                        {student.busDetails.supervisorPhoneNumber}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        
        <PickupLocationManager student={student} />
        
        {/* Action Buttons */}
        <div className="pt-4 border-t space-y-3">
          <Button 
            onClick={() => router.push(`/parent/track/${student.id}`)}
            variant="outline" 
            className="w-full h-12 flex items-center justify-center gap-2 text-base font-medium"
          >
            <MapPin className="h-5 w-5" />
            Track Location
          </Button>
          
          {state.absence ? (
            <Button
              variant="destructive"
              className="w-full h-12 flex items-center justify-center gap-2 text-base font-medium"
              onClick={async () => {
                try {
                  if (!state.absence?.id) return;
                  await AbsenceService.deleteAbsence(student.schoolId, state.absence.id);
                  toast({ title: "Absence Cancelled", description: `${student.name} is set back to normal for today.` });
                } catch (error: any) {
                  console.error("Failed to cancel absence:", error);
                  toast({ variant: "destructive", title: "Error", description: error?.message || "Failed to cancel absence" });
                }
              }}
            >
              <XCircle className="h-5 w-5" />
              Cancel Absence
            </Button>
          ) : (
            <AbsenceRequestDialog student={student}>
              <Button 
                variant="outline" 
                className="w-full h-12 flex items-center justify-center gap-2 text-base font-medium"
              >
                <UserX className="h-5 w-5" />
                Request Absence
              </Button>
            </AbsenceRequestDialog>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* --------------- skeletons --------------- */

function LoadingState() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-10 w-1/2 mb-4" />
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-1/3" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-4 w-1/2" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-1/3" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-4 w-1/2" />
        </CardContent>
      </Card>
    </div>
  );
}

/* --------------- page --------------- */

export default function ParentDashboardPage({ notifications = [] }: { notifications?: Notification[] }): JSX.Element {
  const { user, profile, loading: profileLoading } = useProfile();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchChildrenData = async () => {
      if (!user || !profile?.schoolId) return;
      setLoading(true);
      setError(null);

      try {
        // parentStudents/{parentUid}.studentIds = [studentId,...]
        const linkRef = sdoc(profile.schoolId, "parentStudents", user.uid);
        const linkSnap = await getDoc(linkRef);
        const studentIds: string[] = (linkSnap.exists() && linkSnap.data().studentIds) || [];

        if (studentIds.length === 0) {
          setStudents([]);
          setLoading(false);
          return;
        }

        const studentsQ = query(
          scol(profile.schoolId, "students"),
          where("__name__", "in", studentIds.slice(0, 30))
        );
        const studentsSnap = await getDocs(studentsQ);
        const students = studentsSnap.docs.map(
          (d) => ({ id: d.id, ...d.data(), schoolId: profile.schoolId } as Student)
        );

        // Fetch bus details for students with assigned buses
        const studentsWithBusDetails = await Promise.all(
          students.map(async (student) => {
            if (!student.assignedBusId) return student;

            try {
              // Fetch bus information
              const busRef = sdoc(profile.schoolId, "buses", student.assignedBusId);
              const busSnap = await getDoc(busRef);
              
              if (!busSnap.exists()) return student;
              
              const busData = busSnap.data();
              const driverId = busData.driverId;
              const supervisorId = busData.supervisorId;

              // Fetch driver and supervisor details
              const userPromises = [];
              if (driverId) {
                userPromises.push(getDoc(sdoc(profile.schoolId, "users", driverId)));
              }
              if (supervisorId) {
                userPromises.push(getDoc(sdoc(profile.schoolId, "users", supervisorId)));
              }

              const userSnaps = await Promise.all(userPromises);
              let driverData = null;
              let supervisorData = null;

              if (driverId && userSnaps[0]?.exists()) {
                driverData = userSnaps[0].data();
              }
              if (supervisorId) {
                const supervisorIndex = driverId ? 1 : 0;
                if (userSnaps[supervisorIndex]?.exists()) {
                  supervisorData = userSnaps[supervisorIndex].data();
                }
              }

              return {
                ...student,
                busDetails: {
                  driverId,
                  supervisorId,
                  driverName: driverData?.displayName || driverData?.email,
                  supervisorName: supervisorData?.displayName || supervisorData?.email,
                  driverPhotoUrl: driverData?.photoUrl,
                  supervisorPhotoUrl: supervisorData?.photoUrl,
                  driverPhoneNumber: driverData?.phoneNumber,
                  supervisorPhoneNumber: supervisorData?.phoneNumber,
                }
              };
            } catch (error) {
              console.error(`Error fetching bus details for student ${student.id}:`, error);
              return student;
            }
          })
        );

        setStudents(studentsWithBusDetails);
      } catch (e: any) {
        console.error("Failed to fetch parent data:", e);
        setError(e.message || "An unknown error occurred.");
      } finally {
        setLoading(false);
      }
    };

    if (!profileLoading && profile) fetchChildrenData();
  }, [user, profile, profileLoading]);

  if (loading || profileLoading) return <LoadingState />;

  // Check for students without pickup locations
  const studentsWithoutPickup = students.filter(student => 
    student.pickupLat == null || student.pickupLng == null
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-4xl">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-xl sm:text-2xl">Parent Dashboard</CardTitle>
              <CardDescription className="text-base">
                Welcome, {profile?.displayName || "Parent"}. Real-time status for your children.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                My Children
              </h2>

              {error && (
                <Alert variant="destructive">
                  <AlertTitle>Error</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {!error && students.length === 0 && (
                <div className="mt-4 border rounded-lg p-8 text-center text-muted-foreground">
                  <Frown className="mx-auto h-12 w-12" />
                  <p className="mt-4 font-semibold">No Children Found</p>
                  <p className="text-sm">No students are currently linked to your account. Please contact the school administrator.</p>
                </div>
              )}

              {/* Mobile-first responsive grid for student cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                {students.map((s) => (
                  <StudentCard key={s.id} student={s} notifications={notifications} user={user} />
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Global Pickup Location Warning */}
          {studentsWithoutPickup.length > 0 && (
            <Alert className="border-orange-200 bg-orange-50">
              <AlertTriangle className="h-4 w-4 text-orange-600" />
              <AlertTitle className="text-orange-800">Pickup Locations Required</AlertTitle>
              <AlertDescription className="text-orange-700">
                {studentsWithoutPickup.length === 1 ? (
                  <>
                    <strong>{studentsWithoutPickup[0].name}</strong> needs a pickup location set for route optimization to work properly.
                  </>
                ) : (
                  <>
                    <strong>{studentsWithoutPickup.length} students</strong> need pickup locations set: {studentsWithoutPickup.map(s => s.name).join(", ")}.
                  </>
                )}
                {" "}Please scroll down to set pickup locations for each student.
              </AlertDescription>
            </Alert>
          )}
        </div>
      </div>
    </div>
  );
}
