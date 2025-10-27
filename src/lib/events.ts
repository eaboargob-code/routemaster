// src/lib/events.ts
import { 
  collection, 
  doc, 
  setDoc, 
  serverTimestamp,
  query,
  where,
  getDocs,
  Timestamp,
  type Firestore, 
} from 'firebase/firestore';
import { auth } from './firebase';
import { AbsenceService } from '@/services/admin/AbsenceService';

/**
 * Event types for trip tracking
 */
export type TripEventType = 
  | 'trip_started' 
  | 'approaching' 
  | 'arrived' 
  | 'boarded' 
  | 'dropped' 
  | 'trip_ended';

/**
 * Event payload interface
 */
export interface TripEventPayload {
  studentId?: string;
  etaMins?: number;
  distanceM?: number;
  [key: string]: any;
}

/**
 * Complete event document structure
 */
export interface TripEvent {
  type: TripEventType;
  studentId?: string;
  etaMins?: number;
  distanceM?: number;
  actorUid: string;
  createdAt: any; // serverTimestamp
}

/**
 * Emit a trip event to Firestore
 * Path: /schools/{sid}/trips/{tripId}/events/{autoId}
 */
export async function emitTripEvent(
  db: Firestore, 
  sid: string, 
  tripId: string, 
  type: TripEventType, 
  payload: TripEventPayload = {},
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('User must be authenticated to emit events');
  }

  const eventsCollection = collection(db, 'schools', sid, 'trips', tripId, 'events');
  const eventRef = doc(eventsCollection);
  
  const eventData: TripEvent = {
    type,
    actorUid: auth.currentUser.uid,
    createdAt: serverTimestamp(),
    ...payload,
  };

  await setDoc(eventRef, eventData);
}

/**
 * De-duplication helper using localStorage
 * Prevents duplicate events for the same student within 15 minutes
 */
class EventDeduplicator {
  private static STORAGE_KEY = 'routemaster_event_dedup';
  private static DEDUP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

  private static getStoredEvents(): Record<string, number> {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }

  private static setStoredEvents(events: Record<string, number>): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
    } catch {
      // Ignore localStorage errors
    }
  }

  private static cleanupOldEvents(events: Record<string, number>): Record<string, number> {
    const now = Date.now();
    const cleaned: Record<string, number> = {};
    
    for (const [key, timestamp] of Object.entries(events)) {
      if (now - timestamp < this.DEDUP_WINDOW_MS) {
        cleaned[key] = timestamp;
      }
    }
    
    return cleaned;
  }

  static shouldEmit(tripId: string, type: TripEventType, studentId?: string): boolean {
    const key = studentId ? `${tripId}_${type}_${studentId}` : `${tripId}_${type}`;
    const events = this.cleanupOldEvents(this.getStoredEvents());
    
    if (events[key]) {
      return false; // Already emitted recently
    }
    
    // Mark as emitted
    events[key] = Date.now();
    this.setStoredEvents(events);
    return true;
  }

  static markEmitted(tripId: string, type: TripEventType, studentId?: string): void {
    const key = studentId ? `${tripId}_${type}_${studentId}` : `${tripId}_${type}`;
    const events = this.cleanupOldEvents(this.getStoredEvents());
    events[key] = Date.now();
    this.setStoredEvents(events);
  }

  static clearAll(): void {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch {
      // Ignore localStorage errors
    }
  }
}

/**
 * Emit trip event with automatic de-duplication
 */
export async function emitTripEventDeduped(
  db: Firestore,
  sid: string,
  tripId: string,
  type: TripEventType,
  payload: TripEventPayload = {},
): Promise<boolean> {
  const shouldEmit = EventDeduplicator.shouldEmit(tripId, type, payload.studentId);
  
  if (!shouldEmit) {
    console.log(`Event ${type} for trip ${tripId} already emitted recently, skipping`);
    return false;
  }

  try {
    await emitTripEvent(db, sid, tripId, type, payload);
    console.log(`Emitted event: ${type} for trip ${tripId}`, payload);
    return true;
  } catch (error) {
    console.error(`Failed to emit event ${type}:`, error);
    throw error;
  }
}

/**
 * Helper functions for specific event types
 */
export const TripEvents = {
  /**
   * Emit trip started event and auto-process pending same-day absences
   */
  async tripStarted(db: Firestore, sid: string, tripId: string): Promise<boolean> {
    try {
      console.log(`🚌 Trip started for school ${sid}, trip ${tripId}`);
      
      // First emit the trip started event
      const eventEmitted = await emitTripEventDeduped(db, sid, tripId, 'trip_started');
      console.log(`📡 Trip started event emitted: ${eventEmitted}`);
      
      // Auto-process pending same-day absences
      console.log(`🔄 Starting auto-processing of pending absences for school ${sid}`);
      await this.autoProcessPendingAbsences(db, sid);
      console.log(`✅ Auto-processing completed for school ${sid}`);
      
      return eventEmitted;
    } catch (error) {
      console.error('❌ Error in tripStarted:', error);
      throw error;
    }
  },

  /**
   * Auto-approve pending same-day absences and process approved advance absences when trip starts
   */
  async autoProcessPendingAbsences(db: Firestore, schoolId: string): Promise<void> {
    try {
      console.log('🔍 Checking authentication for auto-processing absences...');
      if (!auth.currentUser) {
        console.warn('⚠️ No authenticated user for auto-processing absences');
        return;
      }
      console.log(`👤 Authenticated user: ${auth.currentUser.uid}`);

      // Get today's date range
      const today = new Date();
      const startOfDay = new Date(today);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(today);
      endOfDay.setHours(23, 59, 59, 999);
      
      console.log(`📅 Searching for absences between ${startOfDay.toISOString()} and ${endOfDay.toISOString()}`);

      const absencesRef = collection(db, 'schools', schoolId, 'absences');

      // Process pending same-day absences (auto-approve them)
      const pendingAbsencesQuery = query(
        absencesRef,
        where('status', '==', 'pending'),
        where('date', '>=', Timestamp.fromDate(startOfDay)),
        where('date', '<=', Timestamp.fromDate(endOfDay)),
      );

      console.log(`🔎 Executing query for pending absences in school ${schoolId}...`);
      const pendingSnapshot = await getDocs(pendingAbsencesQuery);
      
      if (!pendingSnapshot.empty) {
        console.log(`📋 Found ${pendingSnapshot.docs.length} pending same-day absences to auto-approve`);

        // Auto-approve each pending same-day absence
        for (const docSnap of pendingSnapshot.docs) {
          try {
            const absenceData = docSnap.data();
            console.log(`🔄 Auto-approving absence ${docSnap.id} for student ${absenceData.studentName || absenceData.studentId}`);
            
            await AbsenceService.updateAbsenceStatus(
              schoolId,
              docSnap.id,
              'approved',
              auth.currentUser.uid,
              'Auto-approved: Trip started',
            );
            console.log(`✅ Auto-approved absence ${docSnap.id} for student ${absenceData.studentName || absenceData.studentId}`);
          } catch (error) {
            console.error(`❌ Failed to auto-approve absence ${docSnap.id}:`, error);
          }
        }
      } else {
        console.log('📭 No pending same-day absences to process');
      }

      // Process approved advance absences for today (mark students absent in active trips)
      const approvedAbsencesQuery = query(
        absencesRef,
        where('status', '==', 'approved'),
        where('date', '>=', Timestamp.fromDate(startOfDay)),
        where('date', '<=', Timestamp.fromDate(endOfDay)),
      );

      console.log(`🔎 Executing query for approved absences in school ${schoolId}...`);
      const approvedSnapshot = await getDocs(approvedAbsencesQuery);
      
      if (!approvedSnapshot.empty) {
        console.log(`📋 Found ${approvedSnapshot.docs.length} approved absences for today to process in active trips`);

        // Process each approved absence to mark students absent in active trips
        for (const docSnap of approvedSnapshot.docs) {
          try {
            const absenceData = docSnap.data();
            console.log(`🔄 Processing approved absence ${docSnap.id} for student ${absenceData.studentName || absenceData.studentId} in active trips`);
            
            // Mark student absent in active trips
            const startDate = absenceData.startDate?.toDate() || absenceData.date?.toDate();
            const endDate = absenceData.endDate?.toDate() || absenceData.date?.toDate();
            
            if (startDate && endDate && absenceData.studentId) {
              await this.markStudentAbsentInActiveTrips(
                db,
                schoolId,
                absenceData.studentId,
                startDate,
                endDate,
                auth.currentUser.uid,
              );
              console.log(`✅ Marked student ${absenceData.studentName || absenceData.studentId} absent in active trips`);
            }
          } catch (error) {
            console.error(`❌ Failed to process approved absence ${docSnap.id}:`, error);
          }
        }
      } else {
        console.log('📭 No approved absences for today to process');
      }

      const totalProcessed = pendingSnapshot.docs.length + approvedSnapshot.docs.length;
      console.log(`🎉 Completed auto-processing of ${totalProcessed} absences (${pendingSnapshot.docs.length} pending, ${approvedSnapshot.docs.length} approved)`);
    } catch (error) {
      console.error('❌ Error auto-processing absences:', error);
      // Don't throw here to avoid breaking trip start
    }
  },

  /**
   * Helper function to mark student absent in active trips
   */
  async markStudentAbsentInActiveTrips(
    db: Firestore,
    schoolId: string,
    studentId: string,
    startDate: Date,
    endDate: Date,
    reviewedBy: string,
  ): Promise<void> {
    try {
      // Query for active trips that overlap with the absence period
      const tripsQuery = query(
        collection(db, `schools/${schoolId}/trips`),
        where('status', '==', 'active'),
      );

      const tripsSnapshot = await getDocs(tripsQuery);
      
      for (const tripDoc of tripsSnapshot.docs) {
        const tripData = tripDoc.data();
        
        // Check if trip is active and overlaps with absence period
        const tripStartDate = tripData.startedAt?.toDate();
        const tripEndDate = tripData.endedAt?.toDate();
        
        // For active trips, check if they overlap with the absence period
        let tripOverlaps = false;
        if (tripStartDate) {
          // If trip has no end date (still active), check if it started before or during absence period
          if (!tripEndDate) {
            tripOverlaps = tripStartDate <= endDate;
          } else {
            // If trip has ended, check if there's any overlap
            tripOverlaps = tripStartDate <= endDate && tripEndDate >= startDate;
          }
        }
        
        if (tripOverlaps) {
          // Check if student is in this trip's passengers
          const passengersRef = collection(db, `schools/${schoolId}/trips/${tripDoc.id}/passengers`);
          const passengerQuery = query(passengersRef, where('studentId', '==', studentId));
          const passengerSnapshot = await getDocs(passengerQuery);
          
          if (!passengerSnapshot.empty) {
            // Mark student as absent in this trip
            for (const passengerDoc of passengerSnapshot.docs) {
              await setDoc(doc(db, `schools/${schoolId}/trips/${tripDoc.id}/passengers`, passengerDoc.id), {
                ...passengerDoc.data(),
                status: 'absent',
                absentReason: 'Pre-approved absence',
                markedAbsentBy: reviewedBy,
                markedAbsentAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }, { merge: true });
              
              console.log(`🚌 Marked student ${studentId} absent in trip ${tripDoc.id}`);
            }
          }
        }
      }
    } catch (error) {
      console.error(`❌ Error marking student ${studentId} absent in active trips:`, error);
      throw error;
    }
  },

  /**
   * Auto-process pending same-day absences when they're created during active trips
   * This extends the auto-processing to work for absences submitted while trip is active
   */
  async autoProcessActiveTripAbsences(db: Firestore, schoolId: string, studentId: string, absenceDate: Date): Promise<void> {
    try {
      console.log(`[TripEvents] Auto-processing active trip absence for student ${studentId} on ${absenceDate.toDateString()}`);
      
      // Check if there's an active trip for today that includes this student
      const today = new Date();
      const isToday = absenceDate.toDateString() === today.toDateString();
      
      if (!isToday) {
        console.log('[TripEvents] Absence is not for today, skipping auto-processing');
        return;
      }

      // Query for active trips that include this student
      const tripsRef = collection(db, 'schools', schoolId, 'trips');
      const activeTripQuery = query(
        tripsRef,
        where('status', '==', 'active'),
        where('students', 'array-contains', studentId),
      );

      const activeTripSnapshot = await getDocs(activeTripQuery);
      
      if (activeTripSnapshot.empty) {
        console.log(`[TripEvents] No active trips found for student ${studentId}, skipping auto-processing`);
        return;
      }

      console.log(`[TripEvents] Found ${activeTripSnapshot.size} active trip(s) for student ${studentId}`);

      // Query for pending absences for this student and date
      const startOfDay = new Date(absenceDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(absenceDate);
      endOfDay.setHours(23, 59, 59, 999);

      const absencesRef = collection(db, 'schools', schoolId, 'absences');
      const pendingAbsencesQuery = query(
        absencesRef,
        where('studentId', '==', studentId),
        where('status', '==', 'pending'),
        where('date', '>=', Timestamp.fromDate(startOfDay)),
        where('date', '<=', Timestamp.fromDate(endOfDay)),
      );

      const pendingAbsencesSnapshot = await getDocs(pendingAbsencesQuery);
      
      if (pendingAbsencesSnapshot.empty) {
        console.log(`[TripEvents] No pending absences found for student ${studentId} on ${absenceDate.toDateString()}`);
        return;
      }

      console.log(`[TripEvents] Found ${pendingAbsencesSnapshot.size} pending absence(s) for student ${studentId}`);

      // Auto-approve each pending absence
      for (const absenceDoc of pendingAbsencesSnapshot.docs) {
        const absenceId = absenceDoc.id;
        const absenceData = absenceDoc.data();
        
        console.log(`[TripEvents] Auto-approving absence ${absenceId} for student ${absenceData.studentName || studentId}`);
        
        try {
          await AbsenceService.updateAbsenceStatus(
            schoolId,
            absenceId,
            'approved',
            'Auto-approved: Absence submitted during active trip',
          );
          
          console.log(`[TripEvents] Successfully auto-approved absence ${absenceId}`);
        } catch (error) {
          console.error(`[TripEvents] Failed to auto-approve absence ${absenceId}:`, error);
        }
      }

      console.log(`[TripEvents] Completed auto-processing for student ${studentId}`);
    } catch (error) {
      console.error('[TripEvents] Error in autoProcessActiveTripAbsences:', error);
    }
  },

  /**
   * Emit approaching event with ETA and distance
   */
  async approaching(
    db: Firestore, 
    sid: string, 
    tripId: string, 
    studentId: string, 
    etaMins?: number, 
    distanceM?: number,
  ): Promise<boolean> {
    return emitTripEventDeduped(db, sid, tripId, 'approaching', {
      studentId,
      etaMins,
      distanceM,
    });
  },

  /**
   * Emit arrived event
   */
  async arrived(
    db: Firestore, 
    sid: string, 
    tripId: string, 
    studentId: string, 
    distanceM?: number,
  ): Promise<boolean> {
    return emitTripEventDeduped(db, sid, tripId, 'arrived', {
      studentId,
      distanceM,
    });
  },

  /**
   * Emit boarded event
   */
  async boarded(
    db: Firestore, 
    sid: string, 
    tripId: string, 
    studentId: string,
  ): Promise<boolean> {
    return emitTripEventDeduped(db, sid, tripId, 'boarded', { studentId });
  },

  /**
   * Emit dropped event
   */
  async dropped(
    db: Firestore, 
    sid: string, 
    tripId: string, 
    studentId: string,
  ): Promise<boolean> {
    return emitTripEventDeduped(db, sid, tripId, 'dropped', { studentId });
  },

  /**
   * Emit trip ended event
   */
  async tripEnded(db: Firestore, sid: string, tripId: string): Promise<boolean> {
    return emitTripEventDeduped(db, sid, tripId, 'trip_ended');
  },
};

/**
 * Clear all event deduplication data (useful for testing or reset)
 */
export function clearEventDeduplication(): void {
  EventDeduplicator.clearAll();
}
