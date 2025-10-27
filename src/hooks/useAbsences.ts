/**
 * useAbsences Hook
 * 
 * React hook for managing absence data with filtering, pagination,
 * and real-time updates. Provides a clean interface for absence management.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { AbsenceService, type Absence, type AbsenceFilters, type AbsenceStats } from '@/services/admin/AbsenceService';
import { FirebaseService } from '@/services/shared/FirebaseService';
import { useAuth } from '@/shared/contexts/AuthContext';
import { DocumentSnapshot } from 'firebase/firestore';

interface UseAbsencesOptions {
  pageSize?: number;
  enableRealtime?: boolean;
  autoRefresh?: boolean;
  refreshInterval?: number;
}

interface UseAbsencesReturn {
  // Data
  absences: Absence[];
  stats: AbsenceStats | null;
  
  // State
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  
  // Filters
  filters: AbsenceFilters;
  setFilters: (filters: AbsenceFilters) => void;
  clearFilters: () => void;
  
  // Actions
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  updateAbsenceStatus: (absenceId: string, status: 'approved' | 'denied', notes?: string) => Promise<void>;
  bulkUpdateStatus: (absenceIds: string[], status: 'approved' | 'denied', notes?: string) => Promise<void>;
  deleteAbsence: (absenceId: string) => Promise<void>;
  bulkDelete: (absenceIds: string[]) => Promise<void>;
  
  // Selection
  selectedAbsences: string[];
  toggleSelection: (absenceId: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  isSelected: (absenceId: string) => boolean;
}

const defaultFilters: AbsenceFilters = {
  status: 'all',
  type: 'all',
  date: new Date(), // Default to today
};

export const useAbsences = (options: UseAbsencesOptions = {}): UseAbsencesReturn => {
  const {
    pageSize = 50,
    enableRealtime = true,
    autoRefresh = false,
    refreshInterval = 30000, // 30 seconds
  } = options;

  const { user, profile } = useAuth();
  const schoolId = profile?.schoolId;

  // State
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [stats, setStats] = useState<AbsenceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [filters, setFiltersState] = useState<AbsenceFilters>(defaultFilters);
  const [selectedAbsences, setSelectedAbsences] = useState<string[]>([]);

  // Refs
  const lastDocRef = useRef<DocumentSnapshot | undefined>();
  const realtimeListenerRef = useRef<string | null>(null);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Load absences with current filters
   */
  const loadAbsences = useCallback(async (reset: boolean = false) => {
    if (!schoolId) return;

    try {
      setLoading(true);
      setError(null);

      const lastDoc = reset ? undefined : lastDocRef.current;
      const result = await AbsenceService.getAbsences(schoolId, filters, pageSize, lastDoc);

      if (reset) {
        setAbsences(result.absences);
      } else {
        setAbsences(prev => [...prev, ...result.absences]);
      }

      setHasMore(result.hasMore);
      lastDocRef.current = result.lastDoc;

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load absences');
      console.error('[useAbsences] Error loading absences:', err);
    } finally {
      setLoading(false);
    }
  }, [schoolId, filters, pageSize]);

  /**
   * Load absence statistics
   */
  const loadStats = useCallback(async () => {
    if (!schoolId) return;

    try {
      const dateRange = filters.dateRange || (filters.date ? {
        start: new Date(filters.date.getFullYear(), filters.date.getMonth(), filters.date.getDate()),
        end: new Date(filters.date.getFullYear(), filters.date.getMonth(), filters.date.getDate(), 23, 59, 59),
      } : undefined);

      const statsData = await AbsenceService.getAbsenceStats(schoolId, dateRange);
      setStats(statsData);

    } catch (err) {
      console.error('[useAbsences] Error loading stats:', err);
    }
  }, [schoolId, filters.date, filters.dateRange]);

  /**
   * Set up realtime listener
   */
  const setupRealtimeListener = useCallback(() => {
    if (!schoolId || !enableRealtime) return;

    // Clean up existing listener
    if (realtimeListenerRef.current) {
      FirebaseService.removeRealtimeListener(realtimeListenerRef.current);
    }

    // Create new listener
    realtimeListenerRef.current = AbsenceService.createAbsenceListener(
      schoolId,
      filters,
      (realtimeAbsences) => {
        setAbsences(realtimeAbsences);
        setLoading(false);
      },
    );
  }, [schoolId, filters, enableRealtime]);

  /**
   * Public API methods
   */
  const setFilters = useCallback((newFilters: AbsenceFilters) => {
    setFiltersState(newFilters);
    lastDocRef.current = undefined; // Reset pagination
    setSelectedAbsences([]); // Clear selection
  }, []);

  const clearFilters = useCallback(() => {
    setFilters(defaultFilters);
  }, [setFilters]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading) return;
    await loadAbsences(false);
  }, [hasMore, loading, loadAbsences]);

  const refresh = useCallback(async () => {
    lastDocRef.current = undefined;
    await Promise.all([
      loadAbsences(true),
      loadStats(),
    ]);
  }, [loadAbsences, loadStats]);

  const updateAbsenceStatus = useCallback(async (
    absenceId: string,
    status: 'approved' | 'denied',
    notes?: string,
  ) => {
    if (!schoolId || !user?.uid) return;

    try {
      await AbsenceService.updateAbsenceStatus(schoolId, absenceId, status, user.uid, notes);
      await refresh(); // Refresh data after update
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update absence');
      throw err;
    }
  }, [schoolId, user?.uid, refresh]);

  const bulkUpdateStatus = useCallback(async (
    absenceIds: string[],
    status: 'approved' | 'denied',
    notes?: string,
  ) => {
    if (!schoolId || !user?.uid) return;

    try {
      await AbsenceService.bulkUpdateAbsences(schoolId, absenceIds, {
        status,
        reviewedBy: user.uid,
        notes,
      });
      setSelectedAbsences([]); // Clear selection
      await refresh(); // Refresh data after update
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to bulk update absences');
      throw err;
    }
  }, [schoolId, user?.uid, refresh]);

  const deleteAbsence = useCallback(async (absenceId: string) => {
    if (!schoolId) return;

    try {
      await AbsenceService.deleteAbsence(schoolId, absenceId);
      await refresh(); // Refresh data after deletion
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete absence');
      throw err;
    }
  }, [schoolId, refresh]);

  const bulkDelete = useCallback(async (absenceIds: string[]) => {
    if (!schoolId) return;

    try {
      await AbsenceService.bulkDeleteAbsences(schoolId, absenceIds);
      setSelectedAbsences([]); // Clear selection
      await refresh(); // Refresh data after deletion
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to bulk delete absences');
      throw err;
    }
  }, [schoolId, refresh]);

  // Selection methods
  const toggleSelection = useCallback((absenceId: string) => {
    setSelectedAbsences(prev => 
      prev.includes(absenceId)
        ? prev.filter(id => id !== absenceId)
        : [...prev, absenceId],
    );
  }, []);

  const selectAll = useCallback(() => {
    setSelectedAbsences(absences.map(absence => absence.id));
  }, [absences]);

  const clearSelection = useCallback(() => {
    setSelectedAbsences([]);
  }, []);

  const isSelected = useCallback((absenceId: string) => {
    return selectedAbsences.includes(absenceId);
  }, [selectedAbsences]);

  // Effects
  useEffect(() => {
    if (enableRealtime) {
      setupRealtimeListener();
    } else {
      loadAbsences(true);
    }
    loadStats();
  }, [enableRealtime, setupRealtimeListener, loadAbsences, loadStats]);

  // Auto-refresh effect
  useEffect(() => {
    if (autoRefresh && refreshInterval > 0) {
      refreshIntervalRef.current = setInterval(refresh, refreshInterval);
      return () => {
        if (refreshIntervalRef.current) {
          clearInterval(refreshIntervalRef.current);
        }
      };
    }
  }, [autoRefresh, refreshInterval, refresh]);

  // Cleanup effect
  useEffect(() => {
    return () => {
      if (realtimeListenerRef.current) {
        FirebaseService.removeRealtimeListener(realtimeListenerRef.current);
      }
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, []);

  return {
    // Data
    absences,
    stats,
    
    // State
    loading,
    error,
    hasMore,
    
    // Filters
    filters,
    setFilters,
    clearFilters,
    
    // Actions
    loadMore,
    refresh,
    updateAbsenceStatus,
    bulkUpdateStatus,
    deleteAbsence,
    bulkDelete,
    
    // Selection
    selectedAbsences,
    toggleSelection,
    selectAll,
    clearSelection,
    isSelected,
  };
};
