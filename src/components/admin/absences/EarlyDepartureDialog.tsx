'use client';

import { useState, useEffect } from 'react';
import { useProfile } from '@/lib/useProfileSimple';
import { addDoc, Timestamp, collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { scol } from '@/lib/schoolPath';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { UserX, Clock, AlertTriangle, CheckCircle, Search } from 'lucide-react';

interface Student {
  id: string;
  name: string;
  schoolId: string;
  parentId?: string;
  parentName?: string;
  parentEmail?: string;
  parentPhone?: string;
  grade?: string;
  class?: string;
}

interface Trip {
  id: string;
  direction: 'to_school' | 'from_school';
  status: 'active' | 'ended';
  startedAt?: any;
  endedAt?: any;
}

interface EarlyDepartureDialogProps {
  children: React.ReactNode;
}

export function EarlyDepartureDialog({ children }: EarlyDepartureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [activeFromSchoolTrips, setActiveFromSchoolTrips] = useState<Trip[]>([]);
  const { profile } = useProfile();
  const { toast } = useToast();

  // Load students when dialog opens
  useEffect(() => {
    if (!isOpen || !profile?.schoolId) return;

    const loadStudents = async () => {
      setLoadingStudents(true);
      try {
        const studentsQuery = query(collection(db, `schools/${profile.schoolId}/students`));
        const studentsSnap = await getDocs(studentsQuery);
        
        const studentsData = studentsSnap.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as Student[];

        setStudents(studentsData);
      } catch (error) {
        console.error('Error loading students:', error);
        toast({
          title: 'Error',
          description: 'Failed to load students list',
          variant: 'destructive',
        });
      } finally {
        setLoadingStudents(false);
      }
    };

    loadStudents();
  }, [isOpen, profile?.schoolId, toast]);

  // Check for active from_school trips
  useEffect(() => {
    if (!isOpen || !profile?.schoolId) return;

    const tripsQuery = query(
      collection(db, `schools/${profile.schoolId}/trips`),
      where('direction', '==', 'from_school'),
      where('status', '==', 'active'),
    );

    const unsubscribe = onSnapshot(tripsQuery, (snapshot) => {
      const trips = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as Trip[];

      setActiveFromSchoolTrips(trips);
    });

    return unsubscribe;
  }, [isOpen, profile?.schoolId]);

  // Filter students based on search term
  const filteredStudents = students.filter(student =>
    student.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    student.id.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedStudent || !reason.trim()) {
      toast({
        title: 'Missing Information',
        description: 'Please select a student and provide a reason for early departure.',
        variant: 'destructive',
      });
      return;
    }

    if (!profile?.uid) {
      toast({
        title: 'Authentication Error',
        description: 'Please log in to mark early departure.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Create absence record for return trip
      const today = new Date();
      const startOfDay = new Date(today);
      startOfDay.setHours(0, 0, 0, 0);
      
      const endOfDay = new Date(today);
      endOfDay.setHours(23, 59, 59, 999);

      const absenceData = {
        studentId: selectedStudent.id,
        studentName: selectedStudent.name,
        parentId: selectedStudent.parentId || '',
        parentName: selectedStudent.parentName || 'Unknown Parent',
        date: Timestamp.fromDate(today),
        startDate: Timestamp.fromDate(startOfDay),
        endDate: Timestamp.fromDate(endOfDay),
        reason: reason.trim(),
        status: 'approved', // Admin marking is automatically approved
        type: 'early_departure',
        absenceType: 'early_departure',
        isMultiDay: false,
        notes: notes.trim() || 'Student left school early and will miss return trip',
        submittedAt: Timestamp.now(),
        submittedBy: profile.uid,
        reviewedAt: Timestamp.now(),
        reviewedBy: profile.uid,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        schoolId: profile.schoolId,
        // Mark specifically for return trip
        tripDirection: 'from_school',
        markedByAdmin: true,
      };

      const absencesCollection = scol(profile.schoolId, 'absences');
      await addDoc(absencesCollection, absenceData);

      // If there are active from_school trips, also mark the student absent in those trips
      if (activeFromSchoolTrips.length > 0) {
        const { markAbsent } = await import('@/lib/roster');
        
        for (const trip of activeFromSchoolTrips) {
          try {
            await markAbsent(profile.schoolId, trip.id, selectedStudent.id, profile.uid);
          } catch (error) {
            console.warn(`Could not mark student absent in trip ${trip.id}:`, error);
          }
        }
      }

      toast({
        title: 'Early Departure Marked',
        description: `${selectedStudent.name} has been marked absent for the return trip due to early departure.`,
        className: 'bg-green-50 text-green-900 border-green-200',
      });

      // Reset form and close dialog
      setSelectedStudent(null);
      setReason('');
      setNotes('');
      setSearchTerm('');
      setIsOpen(false);
    } catch (error: any) {
      console.error('Error marking early departure:', error);
      toast({
        title: 'Submission Failed',
        description: error.message || 'Failed to mark early departure. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setSelectedStudent(null);
    setReason('');
    setNotes('');
    setSearchTerm('');
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      setIsOpen(open);
      if (!open) resetForm();
    }}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserX className="h-5 w-5" />
            Mark Early Departure Absence
          </DialogTitle>
          <DialogDescription>
            Mark a student as absent for the return trip when they leave school early.
            This will notify the driver/supervisor that the student won't be on the bus home.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Active Trips Info */}
          {activeFromSchoolTrips.length > 0 && (
            <Alert className="border-blue-200 bg-blue-50">
              <CheckCircle className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-800">
                <strong>Active return trips found:</strong> Student will be automatically marked absent in {activeFromSchoolTrips.length} active return trip{activeFromSchoolTrips.length > 1 ? 's' : ''}.
              </AlertDescription>
            </Alert>
          )}

          {/* Student Selection */}
          <div className="space-y-2">
            <Label htmlFor="student-search" className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              Select Student
            </Label>
            <Input
              id="student-search"
              type="text"
              placeholder="Search by student name or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full"
            />
            
            {searchTerm && (
              <div className="max-h-40 overflow-y-auto border rounded-md bg-white">
                {loadingStudents ? (
                  <div className="p-3 text-center text-gray-500">Loading students...</div>
                ) : filteredStudents.length === 0 ? (
                  <div className="p-3 text-center text-gray-500">No students found</div>
                ) : (
                  filteredStudents.slice(0, 10).map((student) => (
                    <button
                      key={student.id}
                      type="button"
                      className="w-full p-3 text-left hover:bg-gray-50 border-b last:border-b-0 focus:outline-none focus:bg-blue-50"
                      onClick={() => {
                        setSelectedStudent(student);
                        setSearchTerm(student.name);
                      }}
                    >
                      <div className="font-medium">{student.name}</div>
                      <div className="text-sm text-gray-500">ID: {student.id}</div>
                    </button>
                  ))
                )}
              </div>
            )}

            {selectedStudent && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-md">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-green-800">{selectedStudent.name}</div>
                    <div className="text-sm text-green-600">ID: {selectedStudent.id}</div>
                  </div>
                  <Badge variant="secondary" className="bg-green-100 text-green-800">
                    Selected
                  </Badge>
                </div>
              </div>
            )}
          </div>

          {/* Reason */}
          <div className="space-y-2">
            <Label htmlFor="departure-reason">
              Reason for Early Departure *
            </Label>
            <Select value={reason} onValueChange={setReason} required>
              <SelectTrigger>
                <SelectValue placeholder="Select a reason for early departure" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="medical_appointment">Medical Appointment</SelectItem>
                <SelectItem value="family_emergency">Family Emergency</SelectItem>
                <SelectItem value="parent_pickup">Parent Pickup</SelectItem>
                <SelectItem value="illness">Student Illness</SelectItem>
                <SelectItem value="dental_appointment">Dental Appointment</SelectItem>
                <SelectItem value="family_event">Family Event</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Additional Notes */}
          <div className="space-y-2">
            <Label htmlFor="departure-notes">
              Additional Notes (Optional)
            </Label>
            <Textarea
              id="departure-notes"
              placeholder="Add any additional notes about the early departure..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-[80px] resize-none"
              maxLength={500}
            />
            <p className="text-xs text-muted-foreground">
              {notes.length}/500 characters
            </p>
          </div>

          {/* Warning */}
          <Alert className="border-orange-200 bg-orange-50">
            <AlertTriangle className="h-4 w-4 text-orange-600" />
            <AlertDescription className="text-orange-800">
              <strong>Important:</strong> This will mark the student as absent for today's return trip. 
              The driver/supervisor will be notified that this student should not be expected on the bus home.
            </AlertDescription>
          </Alert>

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
              disabled={isSubmitting || !selectedStudent || !reason.trim()}
            >
              {isSubmitting ? 'Marking Absent...' : 'Mark Early Departure'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
