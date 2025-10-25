"use client";

import { useState, useEffect } from "react";
import { useProfile } from "@/lib/useProfileSimple";
import { Timestamp, collection, query, where, onSnapshot, getDocs } from "firebase/firestore";
import { scol } from "@/lib/schoolPath";
import { useToast } from "@/hooks/use-toast";
import { db, auth } from "@/lib/firebase";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Calendar, UserX, Clock, AlertTriangle, Phone, CheckCircle } from "lucide-react";
import { TripEvents } from "@/lib/events";
import { AbsenceService } from "@/services/admin/AbsenceService";

// Parent requests are always auto-approved; trip marking handled by AbsenceService.

interface Student {
  id: string;
  name: string;
  schoolId: string;
}

interface AbsenceRequestDialogProps {
  student: Student;
  children: React.ReactNode;
}

interface Trip {
  id: string;
  status: "active" | "ended";
  startedAt?: any;
  endedAt?: any;
  students: string[];
}

export function AbsenceRequestDialog({ student, children }: AbsenceRequestDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [isMultiDay, setIsMultiDay] = useState(false);
  const [hasActiveTripToday, setHasActiveTripToday] = useState(false);
  const [activeTripStarted, setActiveTripStarted] = useState(false);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [acknowledgeCall, setAcknowledgeCall] = useState(false);
  const { profile } = useProfile();
  const { toast } = useToast();

  // Get today's date
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  
  // Get tomorrow's date as minimum selectable date for advance requests
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDate = tomorrow.toISOString().split('T')[0];

  // Get max date (30 days from now)
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 30);
  const maxDateStr = maxDate.toISOString().split('T')[0];

  // Check for active trips when dialog opens
  useEffect(() => {
    if (!isOpen || !profile?.schoolId) return;

    const startOfToday = () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return Timestamp.fromDate(today);
    };

    // Query for active trips today that include this student
    const tripsQuery = query(
      collection(db, `schools/${profile.schoolId}/trips`),
      where("startedAt", ">=", startOfToday())
    );

    const unsubscribe = onSnapshot(tripsQuery, async (snapshot) => {
      let hasActiveTrip = false;
      let tripStarted = false;

      for (const tripDoc of snapshot.docs) {
        const tripData = tripDoc.data() as Trip;
        
        // Check if trip is active and not ended
        if (tripData.status === "active" && !tripData.endedAt) {
          // Check if this student is in the trip's passengers
          const passengersRef = collection(db, `schools/${profile.schoolId}/trips/${tripDoc.id}/passengers`);
          const passengerQuery = query(passengersRef, where("studentId", "==", student.id));
          const passengerSnap = await getDocs(passengerQuery);
          
          if (!passengerSnap.empty) {
            hasActiveTrip = true;
            // Check if the trip has actually started (has startedAt timestamp)
            tripStarted = !!tripData.startedAt;
            break;
          }
        }
      }

      setHasActiveTripToday(hasActiveTrip);
      setActiveTripStarted(tripStarted);
    });

    return unsubscribe;
  }, [isOpen, profile?.schoolId, student.id]);

  // Determine if approval is required based on selected date, active trip, and trip start status
  useEffect(() => {
    if (!selectedDate) {
      setRequiresApproval(false);
      return;
    }

    const selectedDateObj = new Date(selectedDate);
    const isToday = selectedDateObj.toDateString() === today.toDateString();
    
    // Same-day absence during active trip requires approval only if trip has actually started
    setRequiresApproval(isToday && hasActiveTripToday && activeTripStarted);
  }, [selectedDate, hasActiveTripToday, activeTripStarted]);

  const getAbsenceType = () => {
    if (!selectedDate) return "advance";
    
    const selectedDateObj = new Date(selectedDate);
    const isToday = selectedDateObj.toDateString() === today.toDateString();
    
    if (isToday && hasActiveTripToday) {
      // Check if trip has actually started (has startedAt timestamp)
      if (activeTripStarted) {
        return "same_day_active_trip_started"; // Trip already started, needs approval
      } else {
        return "same_day_active_trip_before_start"; // Trip not started yet, auto-approve
      }
    } else if (isToday) {
      return "same_day_no_trip";
    } else {
      return "advance";
    }
  };

  const getStatusForAbsenceType = (_type: string) => "approved";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('🔄 [AbsenceRequest] Starting absence request submission...');
    console.log('🔄 [AbsenceRequest] Form data:', {
      selectedDate,
      reason,
      acknowledgeCall,
      student: student?.name || student?.id
    });

    if (!selectedDate) {
      toast({ variant: "destructive", title: "Error", description: "Please select a date" });
      console.log('❌ [AbsenceRequest] No date selected');
      return;
    }

    if (!reason.trim()) {
      toast({ variant: "destructive", title: "Error", description: "Please provide a reason for the absence" });
      console.log('❌ [AbsenceRequest] No reason provided');
      return;
    }

    // No approval gating; requests are auto-approved

    if (!auth.currentUser) {
      toast({ variant: "destructive", title: "Error", description: "You must be logged in to request an absence" });
      console.log('❌ [AbsenceRequest] User not authenticated');
      return;
    }

    if (!student?.id) {
      toast({ variant: "destructive", title: "Error", description: "Student information is missing" });
      console.log('❌ [AbsenceRequest] Student ID missing');
      return;
    }

    if (!profile?.schoolId) {
      toast({ variant: "destructive", title: "Error", description: "School information is missing" });
      console.log('❌ [AbsenceRequest] School ID missing');
      return;
    }

    setIsSubmitting(true);
    console.log('🔄 [AbsenceRequest] Setting isSubmitting to true');

    try {
      const absenceType = getAbsenceType();
      const status = 'approved';
      
      console.log('📊 [AbsenceRequest] Absence type determined:', {
        absenceType,
        status,
        selectedDate,
        hasActiveTripToday,
        activeTripStarted
      });

      const absenceData = {
        studentId: student.id,
        studentName: student.name,
        parentId: auth.currentUser.uid,
        parentName: profile.name || 'Unknown Parent',
        date: new Date(selectedDate),
        reason: reason.trim(),
        status,
        requestedBy: auth.currentUser.uid,
        requestedAt: new Date()
      };

      console.log('📝 [AbsenceRequest] Submitting absence data:', absenceData);

      // Submit the absence request
      const absenceId = await AbsenceService.createAbsence(profile.schoolId, absenceData);
      
      console.log('✅ [AbsenceRequest] Absence created successfully in Firestore with ID:', absenceId);

      // Handle multi-day absences
      if (isMultiDay && endDate) {
        console.log('🔄 [AbsenceRequest] Processing multi-day absence...');
        const currentDate = new Date(selectedDate);
        const finalDate = new Date(endDate);
        
        while (currentDate < finalDate) {
          currentDate.setDate(currentDate.getDate() + 1);
          const dayStatus = 'approved';
          
          const dayAbsenceData = {
            ...absenceData,
            date: new Date(currentDate),
            status: dayStatus
          };
          
          console.log(`📝 [AbsenceRequest] Creating absence for ${currentDate.toDateString()}:`, dayAbsenceData);
          await AbsenceService.createAbsence(profile.schoolId, dayAbsenceData);
        }
        
        console.log('✅ [AbsenceRequest] Multi-day absence processing completed');
        
        // Trigger auto-processing for multi-day absences
        console.log('🔄 [AbsenceRequest] Triggering auto-processing for multi-day absence...');
        await TripEvents.autoProcessPendingAbsences(profile.schoolId);
      }

      // If this is a same-day absence and there's an active trip that has started, trigger auto-processing
      // No pending workflow required; AbsenceService handles trip marking immediately.

      console.log('🎉 [AbsenceRequest] All processing completed successfully');
      
      toast({ title: "Success", description: "Absence request submitted successfully" });
      setIsOpen(false);
      
    } catch (error) {
      console.error('❌ [AbsenceRequest] Error submitting absence request:', error);
      toast({ variant: "destructive", title: "Error", description: "Failed to submit absence request. Please try again." });
    } finally {
        setIsSubmitting(false);
        console.log('🔄 [AbsenceRequest] Setting isSubmitting to false');
      }
  };

  const getDialogDescription = () => {
    const absenceType = getAbsenceType();
    
    switch (absenceType) {
      case "same_day_active_trip":
        return "Same-day absence request. This will be automatically approved and reflected in trip status.";
      case "same_day_no_trip":
        return "Same-day absence request. This will be automatically approved.";
      case "advance":
        return "Advance absence request. This will be automatically approved and drivers will be notified.";
      default:
        return "Submit an absence request for your child.";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserX className="h-5 w-5" />
            Request Absence for {student.name}
          </DialogTitle>
          <DialogDescription>
            {getDialogDescription()}
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Multi-day option */}
          <div className="flex items-center space-x-2">
            <Checkbox
              id="multi-day"
              checked={isMultiDay}
              onCheckedChange={(checked) => setIsMultiDay(checked as boolean)}
            />
            <Label htmlFor="multi-day" className="text-sm font-medium">
              Multi-day absence request
            </Label>
          </div>

          {/* Start Date */}
          <div className="space-y-2">
            <Label htmlFor="absence-date" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              {isMultiDay ? "Start Date" : "Absence Date"}
            </Label>
            <Input
              id="absence-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              min={todayStr} // Allow same-day requests
              max={maxDateStr}
              required
              className="w-full"
            />
            <p className="text-xs text-muted-foreground">
              {isMultiDay 
                ? "Select the first day of absence. Multi-day requests are automatically approved."
                : "You can request absences for today (if trip is active, requires call) or future dates (auto-approved)."
              }
            </p>
          </div>

          {/* End Date for multi-day */}
          {isMultiDay && (
            <div className="space-y-2">
              <Label htmlFor="end-date" className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                End Date
              </Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                min={selectedDate || todayStr}
                max={maxDateStr}
                required
                className="w-full"
              />
            </div>
          )}

          {/* Warning for same-day active trip */}
          {/* Auto-approval notice */}
          {selectedDate && (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                <strong>Auto-approved:</strong> This absence request will be automatically approved and reflected in trips.
              </AlertDescription>
            </Alert>
          )}

          {/* Auto-approval notice */}
          {!requiresApproval && selectedDate && (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                <strong>Auto-approved:</strong> This absence request will be automatically approved and the driver will be notified.
              </AlertDescription>
            </Alert>
          )}

          {/* No approval acknowledgment required */}

          {/* Reason */}
          <div className="space-y-2">
            <Label htmlFor="absence-reason">
              Reason for Absence
            </Label>
            <Textarea
              id="absence-reason"
              placeholder="Please provide a reason for the absence (e.g., medical appointment, family emergency, etc.)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="min-h-[80px] resize-none"
              maxLength={500}
            />
            <p className="text-xs text-muted-foreground">
              {reason.length}/500 characters
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !selectedDate || !reason.trim() || (isMultiDay && !endDate)}
            >
              {isSubmitting ? "Submitting..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
