"use client";

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { 
  Search, Phone, MapPin, Clock, AlertTriangle, User
} from 'lucide-react';
import { useVirtualScrolling } from '@/hooks/useVirtualScrolling';

export interface Student {
  id: string;
  name: string;
  grade?: string;
  photoUrl?: string;
  photoUrlThumb?: string;
  assignedRouteId?: string | null;
  assignedBusId?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  schoolId: string;
  parentPhone?: string;
  address?: string;
  coordinates?: { lat: number; lng: number };
  pickupTime?: string;
  dropoffTime?: string;
  specialNeeds?: string;
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
  };
  medicalInfo?: string;
  busRoute?: string;
}

export interface PassengerStatus {
  studentId: string;
  status: "pending" | "boarded" | "dropped" | "absent" | "no_show";
  timestamp?: any;
  location?: { lat: number; lng: number };
  method?: "qr" | "manual" | "auto";
  notes?: string;
}

export interface VirtualizedPassengerListProps {
  students: Student[];
  passengerStatuses: PassengerStatus[];
  onStatusUpdate: (studentId: string, status: PassengerStatus['status'], method?: string) => void;
  onCallParent: (studentId: string, phoneNumber?: string) => void;
  currentLocation?: { lat: number; lng: number };
  tripActive: boolean;
  containerHeight?: number;
}

const ITEM_HEIGHT = 120; // Approximate height of each student card

const StudentItem = React.memo(function StudentItem({
  student,
  status,
  onStatusUpdate,
  onCallParent,
  tripActive,
  style
}: {
  student: Student;
  status: PassengerStatus['status'];
  onStatusUpdate: (studentId: string, status: PassengerStatus['status'], method?: string) => void;
  onCallParent: (studentId: string, phoneNumber?: string) => void;
  tripActive: boolean;
  style: React.CSSProperties;
}) {
  const getStatusColor = (status: PassengerStatus['status']) => {
    switch (status) {
      case 'boarded':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'dropped':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'absent':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'no_show':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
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

  return (
    <div style={style} className="px-2 py-1">
      <Card className="w-full">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Avatar className="h-12 w-12">
                <AvatarImage src={student.photoUrlThumb || student.photoUrl} />
                <AvatarFallback className="bg-blue-100 text-blue-600">
                  {getInitials(student.name)}
                </AvatarFallback>
              </Avatar>
              
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-gray-900 truncate">
                  {student.name}
                </h3>
                <div className="flex items-center space-x-2 text-sm text-gray-500">
                  {student.grade && (
                    <span className="flex items-center">
                      <User className="h-3 w-3 mr-1" />
                      Grade {student.grade}
                    </span>
                  )}
                  {student.pickupTime && (
                    <span className="flex items-center">
                      <Clock className="h-3 w-3 mr-1" />
                      {student.pickupTime}
                    </span>
                  )}
                </div>
                {student.address && (
                  <div className="flex items-center text-xs text-gray-400 mt-1">
                    <MapPin className="h-3 w-3 mr-1" />
                    <span className="truncate">{student.address}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col items-end space-y-2">
              <Badge className={getStatusColor(status)}>
                {status.replace('_', ' ').toUpperCase()}
              </Badge>
              
              {tripActive && status === 'pending' && (
                <div className="flex space-x-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onStatusUpdate(student.id, 'boarded', 'manual')}
                    className="text-xs px-2 py-1"
                  >
                    Board
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onStatusUpdate(student.id, 'absent', 'manual')}
                    className="text-xs px-2 py-1"
                  >
                    Absent
                  </Button>
                </div>
              )}
              
              {tripActive && status === 'boarded' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onStatusUpdate(student.id, 'dropped', 'manual')}
                  className="text-xs px-2 py-1"
                >
                  Drop Off
                </Button>
              )}
              
              {student.parentPhone && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onCallParent(student.id, student.parentPhone)}
                  className="text-xs px-2 py-1"
                >
                  <Phone className="h-3 w-3 mr-1" />
                  Call
                </Button>
              )}
            </div>
          </div>
          
          {student.specialNeeds && (
            <div className="mt-2 flex items-center text-xs text-amber-600 bg-amber-50 p-2 rounded">
              <AlertTriangle className="h-3 w-3 mr-1" />
              {student.specialNeeds}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
});

const VirtualizedPassengerList: React.FC<VirtualizedPassengerListProps> = React.memo(({
  students,
  passengerStatuses,
  onStatusUpdate,
  onCallParent,
  currentLocation,
  tripActive,
  containerHeight = 600
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTab, setSelectedTab] = useState('all');

  // Get student status from passengerStatuses
  const getStudentStatus = (studentId: string): PassengerStatus['status'] => {
    const status = passengerStatuses.find(ps => ps.studentId === studentId);
    return status?.status || 'pending';
  };

  // Filter and sort students based on search and tab
  const filteredStudents = useMemo(() => {
    let filtered = students.filter(student => 
      student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.grade?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.address?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (selectedTab !== 'all') {
      filtered = filtered.filter(student => {
        const status = getStudentStatus(student.id);
        return status === selectedTab;
      });
    }

    // Sort by status priority and then by name
    return filtered.sort((a, b) => {
      const statusA = getStudentStatus(a.id);
      const statusB = getStudentStatus(b.id);
      
      const statusPriority = { pending: 0, boarded: 1, dropped: 2, absent: 3, no_show: 4 };
      const priorityDiff = statusPriority[statusA] - statusPriority[statusB];
      
      if (priorityDiff !== 0) return priorityDiff;
      return a.name.localeCompare(b.name);
    });
  }, [students, searchTerm, selectedTab, passengerStatuses]);

  // Virtual scrolling
  const { virtualItems, containerProps, innerProps } = useVirtualScrolling(
    filteredStudents,
    {
      itemHeight: ITEM_HEIGHT,
      containerHeight,
      overscan: 5
    }
  );

  // Calculate status counts
  const statusCounts = useMemo(() => {
    const counts = { all: students.length, pending: 0, boarded: 0, dropped: 0, absent: 0, no_show: 0 };
    students.forEach(student => {
      const status = getStudentStatus(student.id);
      counts[status]++;
    });
    return counts;
  }, [students, passengerStatuses]);

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Passengers ({filteredStudents.length})</span>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
            <Input
              placeholder="Search passengers..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 w-64"
            />
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="all">All ({statusCounts.all})</TabsTrigger>
            <TabsTrigger value="pending">Pending ({statusCounts.pending})</TabsTrigger>
            <TabsTrigger value="boarded">Boarded ({statusCounts.boarded})</TabsTrigger>
            <TabsTrigger value="dropped">Dropped ({statusCounts.dropped})</TabsTrigger>
            <TabsTrigger value="absent">Absent ({statusCounts.absent})</TabsTrigger>
            <TabsTrigger value="no_show">No Show ({statusCounts.no_show})</TabsTrigger>
          </TabsList>
          
          <TabsContent value={selectedTab} className="mt-4">
            {filteredStudents.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                {searchTerm ? 'No passengers match your search.' : 'No passengers found.'}
              </div>
            ) : (
              <div {...containerProps}>
                <div {...innerProps}>
                  {virtualItems.map(({ index, item: student, offsetTop }) => (
                    <StudentItem
                      key={student.id}
                      student={student}
                      status={getStudentStatus(student.id)}
                      onStatusUpdate={onStatusUpdate}
                      onCallParent={onCallParent}
                      tripActive={tripActive}
                      style={{
                        position: 'absolute',
                        top: offsetTop,
                        left: 0,
                        right: 0,
                        height: ITEM_HEIGHT,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
});

export default VirtualizedPassengerList;
