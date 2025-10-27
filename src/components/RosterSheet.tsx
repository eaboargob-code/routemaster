'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Phone, UserCheck, UserMinus, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { listStudentsForSchool, getLinkedParentsByStudent } from '@/lib/firestoreQueries';
import { boardStudent, markAbsent } from '@/lib/roster';
import { isValidPhone, formatPhoneNumber, getInitials } from '@/shared/utils/string';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { PassengerList } from '@/components/PassengerList';

export type RosterSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schoolId: string;
  tripId?: string | null;
  routeId?: string | null;
  busId?: string | null;
  canEdit?: boolean;
  markedBy?: string | null;
  // New props mirroring driver roster usage
  tripStarted?: boolean;
  canSupervise?: boolean;
  routeMode?: string;
  profileId?: string | null;
  supervisorMode?: boolean;
  superviseToggleDisabled?: boolean;
  onToggleSupervise?: (checked: boolean) => void;
};

type RosterItem = {
  id: string; // studentId (also passenger doc id)
  name: string;
  grade?: string | null;
  photoURL?: string | null;
  status: 'pending' | 'boarded' | 'dropped' | 'absent';
};

export default function RosterSheet({
  open,
  onOpenChange,
  schoolId,
  tripId,
  routeId,
  busId,
  canEdit = false,
  markedBy,
  tripStarted = false,
  canSupervise = false,
  routeMode = 'to_school',
  profileId,
  supervisorMode = false,
  superviseToggleDisabled = false,
  onToggleSupervise,
}: RosterSheetProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState<RosterItem[]>([]);
  const [callLoadingId, setCallLoadingId] = useState<string | null>(null);
  const canModify = !!tripId && canEdit;
  const mounted = useRef(false);

  // Load students for preview and sheet content
  useEffect(() => {
    let alive = true;
    async function load() {
      if (!open || !schoolId) return;
      setLoading(true);
      try {
        const all = await listStudentsForSchool(schoolId);
        // Filter by route or bus assignment if provided
        const filtered = all.filter((s: any) => {
          if (routeId && s.assignedRouteId) return s.assignedRouteId === routeId;
          if (busId && s.assignedBusId) return s.assignedBusId === busId;
          // If neither provided, include all (driver may manage multiple)
          return true;
        });

        // Base mapping
        let roster: RosterItem[] = filtered.map((s: any) => ({
          id: s.id,
          name: s.name || s.fullName || s.displayName || `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Student',
          grade: s.grade || s.gradeLevel || s.class || s.year || null,
          photoURL: s.photoURL || s.photoUrl || null,
          status: 'pending',
        }));

        // Overlay current trip passenger statuses (if trip is present)
        if (tripId) {
          const ps = await getDocs(collection(db, `schools/${schoolId}/trips/${tripId}/passengers`));
          const byId: Record<string, any> = {};
          ps.docs.forEach((d) => (byId[d.id] = d.data()));
          roster = roster.map((r) => {
            const p = byId[r.id];
            if (!p) return r;
            return { ...r, status: (p.status as RosterItem['status']) || r.status };
          });
        }

        if (!alive) return;
        setStudents(roster);
      } catch (e) {
        console.error(e);
        toast({ variant: 'destructive', title: 'Roster', description: (e as Error)?.message || 'Failed to load roster' });
      } finally {
        if (alive) setLoading(false);
      }
    }

    // Avoid reload loop when opening/closing quickly
    if (!mounted.current) mounted.current = true;
    load();
    return () => {
      alive = false;
    };
  }, [open, schoolId, routeId, busId, tripId, toast]);

  const total = students.length;
  const boarded = useMemo(() => students.filter((s) => s.status === 'boarded').length, [students]);
  const absent = useMemo(() => students.filter((s) => s.status === 'absent').length, [students]);

  function optimisticUpdate(id: string, next: RosterItem['status']) {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, status: next } : s)));
  }

  async function handleBoard(id: string) {
    if (!canModify) return;
    optimisticUpdate(id, 'boarded');
    toast({ title: 'Boarded', description: 'Student marked as boarded.' });
    try {
      await boardStudent(schoolId, String(tripId), id);
    } catch (e) {
      // revert
      optimisticUpdate(id, 'pending');
      toast({ variant: 'destructive', title: 'Failed', description: (e as Error)?.message || 'Could not board student' });
    }
  }

  async function handleAbsent(id: string) {
    if (!canModify) return;
    optimisticUpdate(id, 'absent');
    toast({ title: 'Absent', description: 'Student marked as absent.' });
    try {
      await markAbsent(schoolId, String(tripId), id, markedBy || undefined);
    } catch (e) {
      // revert
      optimisticUpdate(id, 'pending');
      toast({ variant: 'destructive', title: 'Failed', description: (e as Error)?.message || 'Could not mark absent' });
    }
  }

  async function handleCallParent(studentId: string) {
    setCallLoadingId(studentId);
    try {
      const parents = await getLinkedParentsByStudent(schoolId, studentId);
      const parent = parents.find((p: any) => isValidPhone(String(p?.phoneNumber || '')));
      if (!parent || !parent.phoneNumber) {
        toast({ variant: 'destructive', title: 'No Phone', description: 'No parent phone number found.' });
        return;
      }
      const formatted = formatPhoneNumber(parent.phoneNumber);
      toast({ title: 'Calling Parent', description: formatted });
      window.location.href = `tel:${parent.phoneNumber}`;
    } catch (e) {
      toast({ variant: 'destructive', title: 'Call Failed', description: (e as Error)?.message || 'Could not initiate call' });
    } finally {
      setCallLoadingId(null);
    }
  }

  function StatusBadge({ status }: { status: RosterItem['status'] }) {
    const color =
      status === 'boarded'
        ? 'bg-green-100 text-green-800 border-green-200'
        : status === 'dropped'
          ? 'bg-blue-100 text-blue-800 border-blue-200'
          : status === 'absent'
            ? 'bg-red-100 text-red-800 border-red-200'
            : 'bg-gray-100 text-gray-800 border-gray-200';
    const label = status.charAt(0).toUpperCase() + status.slice(1);
    return (
      <Badge variant="outline" className={`${color} font-medium`}>{label}</Badge>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[90vh] sm:h-[92vh] p-0">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-background border-b">
          <SheetHeader className="px-4 py-3">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-base flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                Student Roster
              </SheetTitle>
              <div className="flex items-center gap-4">
                {tripStarted && typeof onToggleSupervise === 'function' && (
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="driver-supervisor-mode-sheet"
                      checked={!!supervisorMode}
                      onCheckedChange={onToggleSupervise}
                      disabled={!!superviseToggleDisabled}
                    />
                    <Label htmlFor="driver-supervisor-mode-sheet" className="text-sm">
                      {superviseToggleDisabled ? 'Supervise (Admin Required)' : 'Supervise'}
                    </Label>
                  </div>
                )}
                <Button size="sm" className="rounded-full" asChild>
                  <Link href="/driver/route">Go to Route Map</Link>
                </Button>
              </div>
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {tripStarted
                ? 'Manage student check-ins and check-outs.'
                : 'View students assigned to your route/bus.'}
            </div>
          </SheetHeader>
        </div>

        {/* Content */}
        <div className="h-[calc(90vh-56px)] sm:h-[calc(92vh-56px)] overflow-y-auto">
          <div className="p-4">
            <PassengerList
              tripId={tripId || undefined}
              schoolId={schoolId}
              canEdit={!!tripId && !!canSupervise}
              tripStarted={!!tripStarted}
              canSupervise={!!canSupervise}
              routeMode={routeMode || 'to_school'}
              routeId={routeId || undefined}
              busId={busId || undefined}
              profileId={profileId || undefined}
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
