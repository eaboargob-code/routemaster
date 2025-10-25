"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UserCheck, UserX, UserMinus } from "lucide-react";

interface Student {
  id: string;
  studentName: string;
  photoURL?: string;
  status: "pending" | "boarded" | "dropped" | "absent";
}

interface StudentCardProps {
  student: Student;
  canEdit: boolean;
  onBoard?: (studentId: string) => void;
  onDrop?: (studentId: string) => void;
  onMarkAbsent?: (studentId: string) => void;
}

export const StudentCard = React.memo(function StudentCard({ 
  student, 
  canEdit, 
  onBoard, 
  onDrop, 
  onMarkAbsent 
}: StudentCardProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case "boarded":
        return "bg-green-100 text-green-800 border-green-200";
      case "dropped":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "absent":
        return "bg-red-100 text-red-800 border-red-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getInitials = (studentName: string) => {
    return studentName
      .split(" ")
      .map(n => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <Card className="w-full max-w-sm mx-auto hover:shadow-md transition-shadow">
      <CardContent className="p-6">
        <div className="flex flex-col items-center space-y-4">
          {/* Student Avatar */}
          <Avatar className="w-20 h-20">
            <AvatarImage src={student.photoURL} alt={student.studentName} />
            <AvatarFallback className="text-lg font-semibold">
              {getInitials(student.studentName)}
            </AvatarFallback>
          </Avatar>

          {/* Student Name */}
          <div className="text-center">
            <h3 className="font-semibold text-lg text-gray-900">
              {student.studentName}
            </h3>
          </div>

          {/* Status Badge */}
          <Badge 
            variant="outline" 
            className={`${getStatusColor(student.status)} font-medium`}
          >
            {student.status.charAt(0).toUpperCase() + student.status.slice(1)}
          </Badge>

          {/* Action Buttons */}
          {canEdit && (
            <div className="flex gap-2 w-full">
              {student.status === "pending" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-green-600 border-green-200 hover:bg-green-50"
                    onClick={() => onBoard?.(student.id)}
                  >
                    <UserCheck className="w-4 h-4 mr-1" />
                    Board
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => onMarkAbsent?.(student.id)}
                  >
                    <UserMinus className="w-4 h-4 mr-1" />
                    Absent
                  </Button>
                </>
              )}
              
              {student.status === "boarded" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-blue-600 border-blue-200 hover:bg-blue-50"
                    onClick={() => onDrop?.(student.id)}
                  >
                    <UserX className="w-4 h-4 mr-1" />
                    Drop Off
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => onMarkAbsent?.(student.id)}
                  >
                    <UserMinus className="w-4 h-4 mr-1" />
                    Mark as Absent
                  </Button>
                </>
              )}
              
              {(student.status === "dropped" || student.status === "absent") && (
                <div className="w-full text-center text-sm text-gray-500 py-2">
                  {student.status === "dropped" ? "Dropped off" : "Marked absent"}
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
});
