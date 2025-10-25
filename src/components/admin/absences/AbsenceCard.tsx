/**
 * AbsenceCard Component
 * 
 * Displays individual absence information with status indicators,
 * student details, and action buttons for approval/denial.
 */

import React, { useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { 
  Check, 
  X, 
  MoreVertical, 
  Calendar, 
  Clock, 
  User, 
  Phone,
  MessageSquare,
  Trash2,
  Eye
} from 'lucide-react';
import { format } from 'date-fns';
import { type Absence } from '@/services/admin/AbsenceService';
import { cn } from '@/lib/utils';

interface AbsenceCardProps {
  absence: Absence;
  isSelected?: boolean;
  onSelect?: (absenceId: string) => void;
  onApprove?: (absenceId: string, notes?: string) => Promise<void>;
  onDeny?: (absenceId: string, notes?: string) => Promise<void>;
  onDelete?: (absenceId: string) => Promise<void>;
  onView?: (absence: Absence) => void;
  showSelection?: boolean;
  className?: string;
}

export const AbsenceCard: React.FC<AbsenceCardProps> = ({
  absence,
  isSelected = false,
  onSelect,
  onApprove,
  onDeny,
  onDelete,
  onView,
  showSelection = false,
  className,
}) => {
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [showDenialDialog, setShowDenialDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'denied':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'sick':
        return 'bg-blue-100 text-blue-800';
      case 'personal':
        return 'bg-purple-100 text-purple-800';
      case 'family':
        return 'bg-orange-100 text-orange-800';
      case 'medical':
        return 'bg-red-100 text-red-800';
      case 'other':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const handleApprove = async () => {
    if (!onApprove) return;
    
    setLoading(true);
    try {
      await onApprove(absence.id, notes.trim() || undefined);
      setShowApprovalDialog(false);
      setNotes('');
    } catch (error) {
      console.error('Failed to approve absence:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeny = async () => {
    if (!onDeny) return;
    
    setLoading(true);
    try {
      await onDeny(absence.id, notes.trim() || undefined);
      setShowDenialDialog(false);
      setNotes('');
    } catch (error) {
      console.error('Failed to deny absence:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    
    setLoading(true);
    try {
      await onDelete(absence.id);
      setShowDeleteDialog(false);
    } catch (error) {
      console.error('Failed to delete absence:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date: Date) => {
    return format(date, 'MMM dd, yyyy');
  };

  const formatTime = (date: Date) => {
    return format(date, 'h:mm a');
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(part => part.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <>
      <Card className={cn(
        'transition-all duration-200 hover:shadow-md',
        isSelected && 'ring-2 ring-blue-500 ring-opacity-50',
        className
      )}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-3">
              {showSelection && onSelect && (
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => onSelect(absence.id)}
                  className="mt-1"
                />
              )}
              
              <Avatar className="h-10 w-10">
                <AvatarImage src={absence.student?.photoUrl || absence.student?.photoURL} />
                <AvatarFallback className="bg-blue-100 text-blue-600">
                  {getInitials(absence.studentName)}
                </AvatarFallback>
              </Avatar>
              
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-gray-900 truncate">
                  {absence.studentName}
                </h3>
                <p className="text-sm text-gray-500">
                  Student ID: {absence.studentId}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Badge className={getStatusColor(absence.status)}>
                {absence.status.charAt(0).toUpperCase() + absence.status.slice(1)}
              </Badge>
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {onView && (
                    <DropdownMenuItem onClick={() => onView(absence)}>
                      <Eye className="mr-2 h-4 w-4" />
                      View Details
                    </DropdownMenuItem>
                  )}
                  {absence.status === 'pending' && onApprove && (
                    <DropdownMenuItem onClick={() => setShowApprovalDialog(true)}>
                      <Check className="mr-2 h-4 w-4" />
                      Approve
                    </DropdownMenuItem>
                  )}
                  {absence.status === 'pending' && onDeny && (
                    <DropdownMenuItem onClick={() => setShowDenialDialog(true)}>
                      <X className="mr-2 h-4 w-4" />
                      Deny
                    </DropdownMenuItem>
                  )}
                  {onDelete && (
                    <DropdownMenuItem 
                      onClick={() => setShowDeleteDialog(true)}
                      className="text-red-600"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          <div className="space-y-3">
            {/* Absence Type and Date */}
            <div className="flex items-center justify-between">
              <Badge variant="outline" className={getTypeColor(absence.type)}>
                {absence.type.charAt(0).toUpperCase() + absence.type.slice(1)}
              </Badge>
              <div className="flex items-center text-sm text-gray-500">
                <Calendar className="mr-1 h-4 w-4" />
                {formatDate(absence.date)}
              </div>
            </div>

            {/* Reason */}
            {absence.reason && (
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="flex items-start space-x-2">
                  <MessageSquare className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-gray-700 leading-relaxed">
                    {absence.reason}
                  </p>
                </div>
              </div>
            )}

            {/* Parent Contact */}
            {absence.parentContact && (
              <div className="flex items-center space-x-4 text-sm text-gray-600">
                <div className="flex items-center">
                  <User className="mr-1 h-4 w-4" />
                  {absence.parentContact.name}
                </div>
                {absence.parentContact.phone && (
                  <div className="flex items-center">
                    <Phone className="mr-1 h-4 w-4" />
                    {absence.parentContact.phone}
                  </div>
                )}
              </div>
            )}

            {/* Timestamps */}
            <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t">
              <div className="flex items-center">
                <Clock className="mr-1 h-3 w-3" />
                Submitted {formatTime(absence.submittedAt)}
              </div>
              {absence.reviewedAt && (
                <div>
                  Reviewed {formatTime(absence.reviewedAt)}
                </div>
              )}
            </div>

            {/* Review Notes */}
            {absence.notes && (
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <p className="text-sm text-blue-800">
                  <strong>Admin Notes:</strong> {absence.notes}
                </p>
              </div>
            )}

            {/* Quick Actions for Pending */}
            {absence.status === 'pending' && (onApprove || onDeny) && (
              <div className="flex space-x-2 pt-2">
                {onApprove && (
                  <Button
                    size="sm"
                    onClick={() => setShowApprovalDialog(true)}
                    className="flex-1"
                  >
                    <Check className="mr-1 h-4 w-4" />
                    Approve
                  </Button>
                )}
                {onDeny && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowDenialDialog(true)}
                    className="flex-1"
                  >
                    <X className="mr-1 h-4 w-4" />
                    Deny
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Approval Dialog */}
      <AlertDialog open={showApprovalDialog} onOpenChange={setShowApprovalDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve Absence</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to approve this absence for {absence.studentName}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="approval-notes">Notes (optional)</Label>
            <Textarea
              id="approval-notes"
              placeholder="Add any notes about this approval..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-2"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleApprove} disabled={loading}>
              {loading ? 'Approving...' : 'Approve'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Denial Dialog */}
      <AlertDialog open={showDenialDialog} onOpenChange={setShowDenialDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deny Absence</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to deny this absence for {absence.studentName}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="denial-notes">Reason for denial</Label>
            <Textarea
              id="denial-notes"
              placeholder="Please provide a reason for denying this absence..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-2"
              required
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeny} 
              disabled={loading || !notes.trim()}
              className="bg-red-600 hover:bg-red-700"
            >
              {loading ? 'Denying...' : 'Deny'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Absence</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this absence record? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete} 
              disabled={loading}
              className="bg-red-600 hover:bg-red-700"
            >
              {loading ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
