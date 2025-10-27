
'use client';

import React, { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { Separator } from '@/components/ui/separator';
import { 
  Users, 
  CheckCircle, 
  XCircle, 
  Trash2, 
  Download,
  RefreshCw,
  Plus,
  Filter,
  MoreHorizontal,
  UserX,
} from 'lucide-react';
import { useAbsences } from '@/hooks/useAbsences';
import { AbsenceCard } from '@/components/admin/absences/AbsenceCard';
import { AbsenceFilters } from '@/components/admin/absences/AbsenceFilters';
import { AbsenceStats } from '@/components/admin/absences/AbsenceStats';
import { EarlyDepartureDialog } from '@/components/admin/absences/EarlyDepartureDialog';
import { type Absence } from '@/services/admin/AbsenceService';
import { useAuth } from '@/shared/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export default function AbsencesPage(): JSX.Element {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [showBulkApprovalDialog, setShowBulkApprovalDialog] = useState(false);
  const [showBulkDenialDialog, setShowBulkDenialDialog] = useState(false);
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const [bulkNotes, setBulkNotes] = useState('');
  const [selectedAbsence, setSelectedAbsence] = useState<Absence | null>(null);

  const {
    absences,
    stats,
    loading,
    error,
    hasMore,
    filters,
    setFilters,
    clearFilters,
    loadMore,
    refresh,
    updateAbsenceStatus,
    bulkUpdateStatus,
    deleteAbsence,
    bulkDelete,
    selectedAbsences,
    toggleSelection,
    selectAll,
    clearSelection,
    isSelected,
  } = useAbsences({
    pageSize: 20,
    enableRealtime: true,
    autoRefresh: true,
    refreshInterval: 30000,
  });

  const handleApprove = useCallback(async (absenceId: string, notes?: string) => {
    try {
      await updateAbsenceStatus(absenceId, 'approved', notes);
      toast({ title: 'Success', description: 'Absence approved successfully' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to approve absence' });
    }
  }, [updateAbsenceStatus]);

  const handleDeny = useCallback(async (absenceId: string, notes?: string) => {
    try {
      await updateAbsenceStatus(absenceId, 'denied', notes);
      toast({ title: 'Success', description: 'Absence denied' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to deny absence' });
    }
  }, [updateAbsenceStatus]);

  const handleDelete = useCallback(async (absenceId: string) => {
    try {
      await deleteAbsence(absenceId);
      toast({ title: 'Success', description: 'Absence deleted successfully' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to delete absence' });
    }
  }, [deleteAbsence]);

  const handleBulkApprove = async () => {
    if (selectedAbsences.length === 0) return;
    
    try {
      await bulkUpdateStatus(selectedAbsences, 'approved', bulkNotes.trim() || undefined);
      setShowBulkApprovalDialog(false);
      setBulkNotes('');
      toast({ title: 'Success', description: `${selectedAbsences.length} absences approved` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to approve absences' });
    }
  };

  const handleBulkDeny = async () => {
    if (selectedAbsences.length === 0) return;
    
    try {
      await bulkUpdateStatus(selectedAbsences, 'denied', bulkNotes.trim() || undefined);
      setShowBulkDenialDialog(false);
      setBulkNotes('');
      toast({ title: 'Success', description: `${selectedAbsences.length} absences denied` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to deny absences' });
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedAbsences.length === 0) return;
    
    try {
      await bulkDelete(selectedAbsences);
      setShowBulkDeleteDialog(false);
      toast({ title: 'Success', description: `${selectedAbsences.length} absences deleted` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to delete absences' });
    }
  };

  const handleExport = () => {
    // TODO: Implement export functionality
    toast({ title: 'Info', description: 'Export functionality coming soon' });
  };

  const handleViewDetails = (absence: Absence) => {
    setSelectedAbsence(absence);
    // TODO: Open detailed view modal
    toast({ title: 'Info', description: 'Detailed view coming soon' });
  };

  const pendingAbsences = absences.filter(absence => absence.status === 'pending');
  const selectedPendingCount = selectedAbsences.filter(id => 
    absences.find(absence => absence.id === id)?.status === 'pending',
  ).length;

  if (!profile?.schoolId) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="flex items-center justify-center py-8">
            <p className="text-gray-500">Access denied. School ID required.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Absence Management</h1>
          <p className="text-gray-600 mt-1">
            Review and manage student absence requests
          </p>
        </div>
        
        <div className="flex items-center space-x-2">
          <EarlyDepartureDialog>
            <Button
              variant="outline"
              className="bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100"
            >
              <UserX className="h-4 w-4 mr-2" />
              Early Departure
            </Button>
          </EarlyDepartureDialog>
          <Button
            variant="outline"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4">
            <p className="text-red-800">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Statistics */}
      <AbsenceStats stats={stats} loading={loading} />

      {/* Filters */}
      <AbsenceFilters
        filters={filters}
        onFiltersChange={setFilters}
        onClearFilters={clearFilters}
        onRefresh={refresh}
        onExport={handleExport}
        loading={loading}
      />

      {/* Bulk Actions */}
      {selectedAbsences.length > 0 && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                  {selectedAbsences.length} selected
                </Badge>
                
                {selectedPendingCount > 0 && (
                  <span className="text-sm text-blue-700">
                    {selectedPendingCount} pending review
                  </span>
                )}
              </div>
              
              <div className="flex items-center space-x-2">
                {selectedPendingCount > 0 && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => setShowBulkApprovalDialog(true)}
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      Approve ({selectedPendingCount})
                    </Button>
                    
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowBulkDenialDialog(true)}
                    >
                      <XCircle className="h-4 w-4 mr-1" />
                      Deny ({selectedPendingCount})
                    </Button>
                  </>
                )}
                
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowBulkDeleteDialog(true)}
                  className="text-red-600 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Delete
                </Button>
                
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={clearSelection}
                >
                  Clear
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Absence List */}
      <div className="space-y-4">
        {/* List Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Absence Requests
            </h2>
            {absences.length > 0 && (
              <Badge variant="outline">
                {absences.length} {absences.length === 1 ? 'request' : 'requests'}
              </Badge>
            )}
          </div>
          
          {absences.length > 0 && (
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={selectedAbsences.length === absences.length ? clearSelection : selectAll}
              >
                {selectedAbsences.length === absences.length ? 'Deselect All' : 'Select All'}
              </Button>
            </div>
          )}
        </div>

        {/* Absence Cards */}
        {loading && absences.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="h-3 bg-gray-200 rounded"></div>
                    <div className="h-3 bg-gray-200 rounded w-2/3"></div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : absences.length === 0 ? (
          <Card>
            <CardContent className="flex items-center justify-center py-12">
              <div className="text-center">
                <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No absences found
                </h3>
                <p className="text-gray-500">
                  No absence requests match your current filters.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {absences.map((absence) => (
                <AbsenceCard
                  key={absence.id}
                  absence={absence}
                  isSelected={isSelected(absence.id)}
                  onSelect={toggleSelection}
                  onApprove={handleApprove}
                  onDeny={handleDeny}
                  onDelete={handleDelete}
                  onView={handleViewDetails}
                  showSelection={true}
                />
              ))}
            </div>
            
            {/* Load More */}
            {hasMore && (
              <div className="flex justify-center pt-6">
                <Button
                  variant="outline"
                  onClick={loadMore}
                  disabled={loading}
                >
                  {loading ? 'Loading...' : 'Load More'}
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bulk Approval Dialog */}
      <AlertDialog open={showBulkApprovalDialog} onOpenChange={setShowBulkApprovalDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve Selected Absences</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to approve {selectedPendingCount} absence{selectedPendingCount !== 1 ? 's' : ''}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="bulk-approval-notes">Notes (optional)</Label>
            <Textarea
              id="bulk-approval-notes"
              placeholder="Add any notes for these approvals..."
              value={bulkNotes}
              onChange={(e) => setBulkNotes(e.target.value)}
              className="mt-2"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkApprove}>
              Approve {selectedPendingCount} Absence{selectedPendingCount !== 1 ? 's' : ''}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Denial Dialog */}
      <AlertDialog open={showBulkDenialDialog} onOpenChange={setShowBulkDenialDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deny Selected Absences</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to deny {selectedPendingCount} absence{selectedPendingCount !== 1 ? 's' : ''}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="bulk-denial-notes">Reason for denial *</Label>
            <Textarea
              id="bulk-denial-notes"
              placeholder="Please provide a reason for denying these absences..."
              value={bulkNotes}
              onChange={(e) => setBulkNotes(e.target.value)}
              className="mt-2"
              required
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleBulkDeny}
              disabled={!bulkNotes.trim()}
              className="bg-red-600 hover:bg-red-700"
            >
              Deny {selectedPendingCount} Absence{selectedPendingCount !== 1 ? 's' : ''}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Dialog */}
      <AlertDialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Selected Absences</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {selectedAbsences.length} absence record{selectedAbsences.length !== 1 ? 's' : ''}? 
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleBulkDeleteConfirm}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete {selectedAbsences.length} Record{selectedAbsences.length !== 1 ? 's' : ''}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
