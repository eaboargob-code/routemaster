/**
 * Absence Management Service
 * 
 * Handles student absence tracking, filtering, and bulk operations.
 * Provides real-time updates and comprehensive absence management.
 */

import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit,
  startAfter,
  getDocs,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  DocumentSnapshot,
  addDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { FirebaseService } from '@/services/shared/FirebaseService';
import { featureFlags } from '@/config/featureFlags';

// Function to mark student absent in active trips
async function markStudentAbsentInTrips(
  schoolId: string,
  studentId: string,
  startDate: Date,
  endDate: Date,
  reviewedBy: string,
) {
  try {
    // Query for active or scheduled trips that overlap with the absence period
    const tripsQuery = query(
      collection(db, `schools/${schoolId}/trips`),
      // Firestore supports "in" for equality comparisons
      where('status', 'in', ['active', 'scheduled']), 
    );

    const tripsSnapshot = await getDocs(tripsQuery);
    
    for (const tripDoc of tripsSnapshot.docs) {
      const tripData = tripDoc.data();
      
      // Check if trip overlaps with absence period
      const tripStartDate = tripData.startedAt?.toDate();
      const tripEndDate = tripData.endedAt?.toDate();
      
      // For active/scheduled trips, check if they overlap with the absence period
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
        const passengerSnap = await getDocs(passengerQuery);
        
        if (!passengerSnap.empty) {
          // Mark student as absent in this trip
          const passengerDoc = passengerSnap.docs[0];
          await updateDoc(passengerDoc.ref, {
            status: 'absent',
            absentReason: 'approved_request',
            absentAt: Timestamp.now(),
            absentBy: reviewedBy,
          });
        } else {
          // If no passenger doc exists (likely scheduled trip), create one marked absent
          // Use the studentId as the passenger document ID for consistency across the app
          const passengerRef = doc(passengersRef, studentId);
          await setDoc(passengerRef, {
            studentId,
            status: 'absent',
            updatedAt: Timestamp.now(),
            absentReason: 'approved_request',
            absentAt: Timestamp.now(),
            absentBy: reviewedBy,
          }, { merge: true });
        }
      }
    }
  } catch (error) {
    console.error('Error marking student absent in trips:', error);
    throw error;
  }
}

// Function to revert student absence in overlapping trips
async function unmarkStudentAbsentInTrips(
  schoolId: string,
  studentId: string,
  startDate: Date,
  endDate: Date,
) {
  try {
    const tripsQuery = query(
      collection(db, `schools/${schoolId}/trips`),
      where('status', 'in', ['active', 'scheduled']), 
    );

    const tripsSnapshot = await getDocs(tripsQuery);
    for (const tripDoc of tripsSnapshot.docs) {
      const tripData = tripDoc.data();
      const tripStartDate = tripData.startedAt?.toDate();
      const tripEndDate = tripData.endedAt?.toDate();

      let tripOverlaps = false;
      if (tripStartDate) {
        if (!tripEndDate) {
          tripOverlaps = tripStartDate <= endDate;
        } else {
          tripOverlaps = tripStartDate <= endDate && tripEndDate >= startDate;
        }
      }

      if (tripOverlaps) {
        const passengersRef = collection(db, `schools/${schoolId}/trips/${tripDoc.id}/passengers`);
        const passengerQuery = query(passengersRef, where('studentId', '==', studentId));
        const passengerSnap = await getDocs(passengerQuery);

        if (!passengerSnap.empty) {
          const passengerDoc = passengerSnap.docs[0];
          const passData = passengerDoc.data();
          // Only revert if currently absent due to approved/parent request
          if ((passData.status === 'absent')) {
            await updateDoc(passengerDoc.ref, {
              status: 'pending',
              updatedAt: Timestamp.now(),
              absentReason: null,
              absentAt: null,
              absentBy: null,
            });
          }
        }
      }
    }
  } catch (error) {
    console.error('Error unmarking student absent in trips:', error);
    throw error;
  }
}

export interface Absence {
  id: string;
  studentId: string;
  studentName: string;
  parentId?: string;
  parentName?: string;
  parentEmail?: string;
  parentPhone?: string;
  date: Date;
  reason?: string;
  type: 'sick' | 'family' | 'appointment' | 'other';
  status: 'pending' | 'approved' | 'denied';
  submittedAt: Date;
  submittedBy: string; // parent or admin
  reviewedAt?: Date;
  reviewedBy?: string;
  notes?: string;
  schoolId: string;
}

export interface AbsenceFilters {
  date?: Date;
  dateRange?: { start: Date; end: Date };
  status?: 'pending' | 'approved' | 'denied' | 'all';
  type?: 'sick' | 'family' | 'appointment' | 'other' | 'all';
  studentId?: string;
  parentId?: string;
  searchTerm?: string;
}

export interface AbsenceStats {
  total: number;
  pending: number;
  approved: number;
  denied: number;
  byType: Record<string, number>;
  byDate: Record<string, number>;
}

export class AbsenceService {
  /**
   * Get absences with filtering and pagination
   */
  static async getAbsences(
    schoolId: string,
    filters: AbsenceFilters = {},
    pageSize: number = 50,
    lastDoc?: DocumentSnapshot,
  ): Promise<{ absences: Absence[]; lastDoc?: DocumentSnapshot; hasMore: boolean }> {
    try {
      const absencesRef = collection(db, 'schools', schoolId, 'absences');
      let q = query(absencesRef);

      // Apply filters
      if (filters.status && filters.status !== 'all') {
        q = query(q, where('status', '==', filters.status));
      }

      if (filters.type && filters.type !== 'all') {
        q = query(q, where('type', '==', filters.type));
      }

      if (filters.studentId) {
        q = query(q, where('studentId', '==', filters.studentId));
      }

      if (filters.parentId) {
        q = query(q, where('parentId', '==', filters.parentId));
      }

      if (filters.date) {
        const startOfDay = new Date(filters.date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(filters.date);
        endOfDay.setHours(23, 59, 59, 999);
        
        q = query(
          q, 
          where('date', '>=', Timestamp.fromDate(startOfDay)),
          where('date', '<=', Timestamp.fromDate(endOfDay)),
        );
      }

      if (filters.dateRange) {
        q = query(
          q,
          where('date', '>=', Timestamp.fromDate(filters.dateRange.start)),
          where('date', '<=', Timestamp.fromDate(filters.dateRange.end)),
        );
      }

      // Order by date (most recent first)
      q = query(q, orderBy('date', 'desc'));

      // Add pagination
      if (lastDoc) {
        q = query(q, startAfter(lastDoc));
      }
      q = query(q, limit(pageSize));

      const snapshot = await getDocs(q);
      const absences: Absence[] = [];

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const absence: Absence = {
          id: docSnap.id,
          studentId: data.studentId,
          studentName: data.studentName || 'Unknown Student',
          parentId: data.parentId,
          parentName: data.parentName,
          parentEmail: data.parentEmail,
          parentPhone: data.parentPhone,
          date: data.date?.toDate() || new Date(),
          reason: data.reason,
          type: data.type || 'other',
          status: data.status || 'pending',
          submittedAt: data.submittedAt?.toDate() || new Date(),
          submittedBy: data.submittedBy || 'unknown',
          reviewedAt: data.reviewedAt?.toDate(),
          reviewedBy: data.reviewedBy,
          notes: data.notes,
          schoolId: data.schoolId || schoolId,
        };

        // Apply text search filter
        if (filters.searchTerm) {
          const searchLower = filters.searchTerm.toLowerCase();
          const matchesSearch = 
            absence.studentName.toLowerCase().includes(searchLower) ||
            absence.parentName?.toLowerCase().includes(searchLower) ||
            absence.reason?.toLowerCase().includes(searchLower) ||
            absence.notes?.toLowerCase().includes(searchLower);
          
          if (matchesSearch) {
            absences.push(absence);
          }
        } else {
          absences.push(absence);
        }
      }

      return {
        absences,
        lastDoc: snapshot.docs[snapshot.docs.length - 1],
        hasMore: snapshot.docs.length === pageSize,
      };

    } catch (error) {
      console.error('[AbsenceService] Error getting absences:', error);
      throw error;
    }
  }

  /**
   * Get today's absences
   */
  static async getTodaysAbsences(schoolId: string): Promise<Absence[]> {
    const today = new Date();
    const { absences } = await this.getAbsences(schoolId, { date: today });
    return absences;
  }

  /**
   * Get absence statistics
   */
  static async getAbsenceStats(
    schoolId: string,
    dateRange?: { start: Date; end: Date },
  ): Promise<AbsenceStats> {
    try {
      const filters: AbsenceFilters = dateRange ? { dateRange } : {};
      const { absences } = await this.getAbsences(schoolId, filters, 1000); // Get more for stats

      const stats: AbsenceStats = {
        total: absences.length,
        pending: 0,
        approved: 0,
        denied: 0,
        byType: {},
        byDate: {},
      };

      absences.forEach(absence => {
        // Count by status
        stats[absence.status]++;

        // Count by type
        stats.byType[absence.type] = (stats.byType[absence.type] || 0) + 1;

        // Count by date
        const dateKey = absence.date.toISOString().split('T')[0];
        stats.byDate[dateKey] = (stats.byDate[dateKey] || 0) + 1;
      });

      return stats;

    } catch (error) {
      console.error('[AbsenceService] Error getting absence stats:', error);
      throw error;
    }
  }

  /**
   * Create a new absence
   */
  static async createAbsence(
    schoolId: string,
    absenceData: Omit<Absence, 'id' | 'submittedAt' | 'schoolId'>,
  ): Promise<string> {
    try {
      const absencesRef = collection(db, 'schools', schoolId, 'absences');
      const newAbsenceRef = doc(absencesRef);

      const absence = {
        ...absenceData,
        schoolId,
        submittedAt: serverTimestamp(),
        // Always approve requests upon creation
        status: 'approved',
        type: absenceData.type || 'other',
      };

      await setDoc(newAbsenceRef, absence);

      // Immediately mark student absent in overlapping trips
      const startDate: Date = (absence as any).startDate instanceof Date
        ? (absence as any).startDate
        : absence.date;
      const endDate: Date = (absence as any).endDate instanceof Date
        ? (absence as any).endDate
        : absence.date;

      if (absence.studentId && startDate && endDate) {
        const reviewer = (absence as any).submittedBy || (absence as any).parentId || 'system';
        await markStudentAbsentInTrips(schoolId, absence.studentId, startDate, endDate, reviewer);
      }

      return newAbsenceRef.id;

    } catch (error) {
      console.error('[AbsenceService] Error creating absence:', error);
      throw error;
    }
  }

  /**
   * Update absence status
   */
  static async updateAbsenceStatus(
    schoolId: string,
    absenceId: string,
    status: 'approved' | 'denied',
    reviewedBy: string,
    notes?: string,
  ): Promise<void> {
    try {
      const absenceRef = doc(db, 'schools', schoolId, 'absences', absenceId);
      
      // Get the absence data before updating to extract student and date info
      const absenceSnap = await getDoc(absenceRef);
      if (!absenceSnap.exists()) {
        throw new Error('Absence not found');
      }
      
      const absenceData = absenceSnap.data();
      
      // Update the absence status
      await updateDoc(absenceRef, {
        status,
        reviewedBy,
        reviewedAt: serverTimestamp(),
        notes: notes || '',
      });

      // If approving the absence, mark student absent in active trips
      if (status === 'approved') {
        const startDate = absenceData.startDate?.toDate() || absenceData.date?.toDate();
        const endDate = absenceData.endDate?.toDate() || absenceData.date?.toDate();
        
        if (startDate && endDate && absenceData.studentId) {
          await markStudentAbsentInTrips(
            schoolId,
            absenceData.studentId,
            startDate,
            endDate,
            reviewedBy,
          );
        }
      }

    } catch (error) {
      console.error('[AbsenceService] Error updating absence status:', error);
      throw error;
    }
  }

  /**
   * Bulk update absence statuses
   */
  static async bulkUpdateAbsences(
    schoolId: string,
    absenceIds: string[],
    updates: {
      status?: 'approved' | 'denied';
      reviewedBy?: string;
      notes?: string;
    },
  ): Promise<void> {
    if (!featureFlags.bulkOperations) {
      throw new Error('Bulk operations are disabled');
    }

    try {
      // If approving absences, we need to get absence data first to mark students absent in trips
      if (updates.status === 'approved') {
        for (const absenceId of absenceIds) {
          const absenceRef = doc(db, 'schools', schoolId, 'absences', absenceId);
          const absenceSnap = await getDoc(absenceRef);
          
          if (absenceSnap.exists()) {
            const absenceData = absenceSnap.data();
            
            // Update the absence status
            await updateDoc(absenceRef, {
              ...updates,
              reviewedAt: serverTimestamp(),
            });
            
            // Mark student absent in active trips
            const startDate = absenceData.startDate?.toDate() || absenceData.date?.toDate();
            const endDate = absenceData.endDate?.toDate() || absenceData.date?.toDate();
            
            if (startDate && endDate && absenceData.studentId && updates.reviewedBy) {
              await markStudentAbsentInTrips(
                schoolId,
                absenceData.studentId,
                startDate,
                endDate,
                updates.reviewedBy,
              );
            }
          }
        }
      } else {
        // For non-approval updates, use batch operations
        const operations = absenceIds.map(absenceId => ({
          type: 'update' as const,
          collection: `schools/${schoolId}/absences`,
          docId: absenceId,
          data: {
            ...updates,
            reviewedAt: serverTimestamp(),
          },
        }));

        await FirebaseService.batchWrite(operations);
      }

    } catch (error) {
      console.error('[AbsenceService] Error bulk updating absences:', error);
      throw error;
    }
  }

  /**
   * Delete absence
   */
  static async deleteAbsence(schoolId: string, absenceId: string): Promise<void> {
    try {
      const absenceRef = doc(db, 'schools', schoolId, 'absences', absenceId);
      const absenceSnap = await getDoc(absenceRef);
      if (absenceSnap.exists()) {
        const data = absenceSnap.data();
        const startDate: Date = data.startDate?.toDate?.() || data.date?.toDate?.() || new Date();
        const endDate: Date = data.endDate?.toDate?.() || data.date?.toDate?.() || startDate;
        if (data.studentId && startDate && endDate) {
          await unmarkStudentAbsentInTrips(schoolId, data.studentId, startDate, endDate);
        }
      }
      await deleteDoc(absenceRef);

    } catch (error) {
      console.error('[AbsenceService] Error deleting absence:', error);
      throw error;
    }
  }

  /**
   * Bulk delete absences
   */
  static async bulkDeleteAbsences(schoolId: string, absenceIds: string[]): Promise<void> {
    if (!featureFlags.bulkOperations) {
      throw new Error('Bulk operations are disabled');
    }

    try {
      for (const absenceId of absenceIds) {
        const absenceRef = doc(db, 'schools', schoolId, 'absences', absenceId);
        const absenceSnap = await getDoc(absenceRef);
        if (absenceSnap.exists()) {
          const data = absenceSnap.data();
          const startDate: Date = data.startDate?.toDate?.() || data.date?.toDate?.() || new Date();
          const endDate: Date = data.endDate?.toDate?.() || data.date?.toDate?.() || startDate;
          if (data.studentId && startDate && endDate) {
            await unmarkStudentAbsentInTrips(schoolId, data.studentId, startDate, endDate);
          }
        }
        await deleteDoc(absenceRef);
      }

    } catch (error) {
      console.error('[AbsenceService] Error bulk deleting absences:', error);
      throw error;
    }
  }

  /**
   * Create realtime listener for absences
   */
  static createAbsenceListener(
    schoolId: string,
    filters: AbsenceFilters,
    callback: (absences: Absence[]) => void,
  ): string {
    const path = `schools/${schoolId}/absences`;
    const constraints = [];

    // Add query constraints based on filters
    if (filters.status && filters.status !== 'all') {
      constraints.push(where('status', '==', filters.status));
    }

    if (filters.date) {
      const startOfDay = new Date(filters.date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(filters.date);
      endOfDay.setHours(23, 59, 59, 999);
      
      constraints.push(
        where('date', '>=', Timestamp.fromDate(startOfDay)),
        where('date', '<=', Timestamp.fromDate(endOfDay)),
      );
    }

    constraints.push(orderBy('date', 'desc'));
    constraints.push(limit(100));

    return FirebaseService.createRealtimeListener(
      path,
      constraints,
      (data) => {
        const absences = data.map((item: any) => ({
          id: item.id,
          studentId: item.studentId,
          studentName: item.studentName || 'Unknown Student',
          parentId: item.parentId,
          parentName: item.parentName,
          parentEmail: item.parentEmail,
          parentPhone: item.parentPhone,
          date: item.date?.toDate() || new Date(),
          reason: item.reason,
          type: item.type || 'other',
          status: item.status || 'pending',
          submittedAt: item.submittedAt?.toDate() || new Date(),
          submittedBy: item.submittedBy || 'unknown',
          reviewedAt: item.reviewedAt?.toDate(),
          reviewedBy: item.reviewedBy,
          notes: item.notes,
          schoolId: item.schoolId || schoolId,
        }));
        callback(absences);
      },
    );
  }
}
