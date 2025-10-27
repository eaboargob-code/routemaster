'use client';

import { useEffect, useState, useRef } from 'react';
import { collection, onSnapshot, query, orderBy, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { StudentCard } from './StudentCard';
import { boardStudent, dropStudent, markAbsent } from '@/lib/roster';
import { listStudentsForSchool } from '@/lib/firestoreQueries';
import { toast } from '@/hooks/use-toast';
import { AbsenceService } from '@/services/admin/AbsenceService';
import { FirebaseService } from '@/services/shared/FirebaseService';

interface Student {
  id: string;
  studentName: string;
  photoURL?: string;
  status: 'pending' | 'boarded' | 'dropped' | 'absent';
  studentId?: string;
}

interface StudentRosterProps {
  tripId?: string; // Made optional since we want to show students even without a trip
  schoolId: string;
  canEdit: boolean;
  routeId?: string; // Optional route filter
  busId?: string; // Optional bus filter
  markedBy?: string; // user identifier for absence tracking
}

export function StudentRoster({ tripId, schoolId, canEdit, routeId, busId, markedBy }: StudentRosterProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [absentTodaySet, setAbsentTodaySet] = useState<Set<string>>(new Set());
  const absenceListenerIdRef = useRef<string | null>(null);

  useEffect(() => {
    const loadStudents = async () => {
      try {
        setLoading(true);
        console.log('[StudentRoster] Loading students for school:', schoolId, 'route:', routeId, 'bus:', busId);
        
        // Load all students for the school
        const allStudents = await listStudentsForSchool(schoolId);
        console.log('[StudentRoster] All students loaded:', allStudents.length);
        
        // Filter students by route or bus assignment
        const filteredStudents = allStudents.filter((student: any) => {
          if (routeId && student.assignedRouteId === routeId) return true;
          if (busId && student.assignedBusId === busId) return true;
          if (!routeId && !busId) return true; // Show all students if no filter
          return false;
        });
        
        console.log('[StudentRoster] Filtered students:', filteredStudents.length);
        
        // Get passenger status from trip if tripId is provided
        const studentStatusMap = new Map<string, any>();
        if (tripId) {
          try {
            const passengersRef = collection(db, 'schools', schoolId, 'trips', tripId, 'passengers');
            const passengersSnapshot = await getDocs(passengersRef);
            passengersSnapshot.forEach((doc) => {
              const data = doc.data();
              studentStatusMap.set(data.studentId || doc.id, {
                status: data.status || 'pending',
                passengerId: doc.id,
              });
            });
            console.log('[StudentRoster] Loaded passenger statuses:', studentStatusMap.size);
          } catch (error) {
            console.warn('[StudentRoster] Could not load passenger data:', error);
          }
        }
        
        // Map students to the format expected by StudentCard
        const studentData: Student[] = filteredStudents.map((student: any) => {
          const passengerInfo = studentStatusMap.get(student.id);
          return {
            id: passengerInfo?.passengerId || student.id, // Use passenger ID if available for trip operations
            studentName: student.name || student.displayName || student.fullName || 'Unknown Student',
            photoURL: student.photoUrl || student.photoURL,
            status: passengerInfo?.status || 'pending',
            studentId: student.id, // Keep original student ID
          };
        });
        
        // Sort by student name
        studentData.sort((a, b) => a.studentName.localeCompare(b.studentName));
        
        console.log('[StudentRoster] Final student data:', studentData);
        setStudents(studentData);
        
        // Set up real-time listener for passenger status updates if we have a trip
        if (tripId && studentData.length > 0) {
          const passengersRef = collection(db, 'schools', schoolId, 'trips', tripId, 'passengers');
          const unsubscribe = onSnapshot(passengersRef, (snapshot) => {
            console.log('[StudentRoster] Passenger status update received');
            const updatedStatusMap = new Map<string, any>();
            snapshot.forEach((doc) => {
              const data = doc.data();
              updatedStatusMap.set(data.studentId || doc.id, {
                status: data.status || 'pending',
                passengerId: doc.id,
              });
            });
            
            // Update student statuses
            setStudents(prevStudents => 
              prevStudents.map(student => {
                const passengerInfo = updatedStatusMap.get(student.studentId || student.id);
                const key = student.studentId || student.id;
                const baseStatus = passengerInfo?.status || 'pending';
                const overlaidStatus = (!passengerInfo?.status || baseStatus === 'pending') && key && absentTodaySet.has(key)
                  ? 'absent'
                  : baseStatus;
                return {
                  ...student,
                  id: passengerInfo?.passengerId || student.studentId || student.id,
                  status: overlaidStatus,
                };
              }),
            );
          });
          
          return unsubscribe;
        }

      } catch (error) {
        console.error('[StudentRoster] Error loading students:', error);
        toast({
          variant: 'destructive',
          title: 'Error loading students',
          description: 'Could not load student data. Please try again.',
        });
      } finally {
        setLoading(false);
      }
    };

    loadStudents();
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

  // Apply absence overlay when set updates
  useEffect(() => {
    if (!absentTodaySet || absentTodaySet.size === 0) return;
    setStudents(prev => prev.map(s => {
      const current = s.status;
      const shouldOverlay = !current || current === 'pending';
      const key = s.studentId || s.id;
      if (shouldOverlay && key && absentTodaySet.has(key)) {
        return { ...s, status: 'absent' };
      }
      return s;
    }));
  }, [absentTodaySet]);

  const handleBoard = async (studentId: string) => {
    try {
      await boardStudent(schoolId, tripId, studentId);
      toast({
        title: 'Student boarded',
        description: 'Student has been marked as boarded.',
        className: 'bg-accent text-accent-foreground border-0',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to board student',
      });
    }
  };

  const handleDrop = async (studentId: string) => {
    try {
      await dropStudent(schoolId, tripId, studentId);
      toast({
        title: 'Student dropped off',
        description: 'Student has been marked as dropped off.',
        className: 'bg-accent text-accent-foreground border-0',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to drop off student',
      });
    }
  };

  const handleMarkAbsent = async (studentId: string) => {
    try {
      await markAbsent(schoolId, tripId, studentId, markedBy);
      toast({
        title: 'Student marked absent',
        description: 'Student has been marked as absent.',
        className: 'bg-accent text-accent-foreground border-0',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to mark student absent',
      });
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="animate-pulse">
            <div className="bg-gray-200 rounded-lg h-64"></div>
          </div>
        ))}
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">No students assigned to this trip.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {students.map((student) => (
        <StudentCard
          key={student.id}
          student={student}
          canEdit={canEdit}
          onBoard={handleBoard}
          onDrop={handleDrop}
          onMarkAbsent={handleMarkAbsent}
        />
      ))}
    </div>
  );
}
