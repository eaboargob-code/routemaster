/**
 * Virtual Scrolling List Component
 * Efficiently renders large lists by only rendering visible items
 */

import React, { 
  useState, 
  useEffect, 
  useRef, 
  useMemo, 
  useCallback,
  memo, 
} from 'react';
import { trackSync } from '../monitoring/PerformanceMonitor';

export interface VirtualScrollListProps<T> {
  items: T[];
  itemHeight: number;
  containerHeight: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  overscan?: number;
  onScroll?: (scrollTop: number) => void;
  className?: string;
  loading?: boolean;
  loadingComponent?: React.ReactNode;
  emptyComponent?: React.ReactNode;
  getItemKey?: (item: T, index: number) => string | number;
}

export interface VirtualScrollState {
  scrollTop: number;
  startIndex: number;
  endIndex: number;
  visibleItems: any[];
}

/**
 * Virtual Scroll List Component
 */
export const VirtualScrollList = memo(<T,>({
  items,
  itemHeight,
  containerHeight,
  renderItem,
  overscan = 5,
  onScroll,
  className = '',
  loading = false,
  loadingComponent,
  emptyComponent,
  getItemKey = (item: T, index: number) => index,
}: VirtualScrollListProps<T>) => {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollElementRef = useRef<HTMLDivElement>(null);

  // Calculate visible range
  const visibleRange = useMemo(() => {
    return trackSync('virtualScroll:calculateRange', 'component', () => {
      const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
      const endIndex = Math.min(
        items.length - 1,
        Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan,
      );
      
      return { startIndex, endIndex };
    });
  }, [scrollTop, itemHeight, containerHeight, items.length, overscan]);

  // Get visible items
  const visibleItems = useMemo(() => {
    return trackSync('virtualScroll:getVisibleItems', 'component', () => {
      if (!Array.isArray(items)) return [];
      return items.slice(visibleRange.startIndex, visibleRange.endIndex + 1);
    });
  }, [items, visibleRange.startIndex, visibleRange.endIndex]);

  // Handle scroll
  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    const newScrollTop = event.currentTarget.scrollTop;
    setScrollTop(newScrollTop);
    onScroll?.(newScrollTop);
  }, [onScroll]);

  // Total height of all items
  const totalHeight = useMemo(() => items.length * itemHeight, [items.length, itemHeight]);

  // Offset for visible items
  const offsetY = useMemo(() => visibleRange.startIndex * itemHeight, [visibleRange.startIndex, itemHeight]);

  // Loading component
  if (loading) {
    return (
      <div className={`flex justify-center items-center ${className}`} style={{ height: containerHeight }}>
        {loadingComponent || (
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        )}
      </div>
    );
  }

  // Empty component
  if (items.length === 0) {
    return (
      <div className={`flex justify-center items-center ${className}`} style={{ height: containerHeight }}>
        {emptyComponent || (
          <div className="text-gray-500 text-center">
            <p>No items to display</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`overflow-auto ${className}`}
      style={{ height: containerHeight }}
      onScroll={handleScroll}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <div
          ref={scrollElementRef}
          style={{
            transform: `translateY(${offsetY}px)`,
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
          }}
        >
          {Array.isArray(visibleItems) && visibleItems.map((item, index) => {
            const actualIndex = visibleRange.startIndex + index;
            const key = getItemKey(item, actualIndex);
            
            return (
              <div
                key={key}
                style={{ height: itemHeight }}
                className="virtual-scroll-item"
              >
                {renderItem(item, actualIndex)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}) as <T>(props: VirtualScrollListProps<T>) => JSX.Element;

/**
 * Virtual Grid Component for grid layouts
 */
export interface VirtualGridProps<T> {
  items: T[];
  itemWidth: number;
  itemHeight: number;
  containerWidth: number;
  containerHeight: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  gap?: number;
  overscan?: number;
  onScroll?: (scrollTop: number) => void;
  className?: string;
  loading?: boolean;
  loadingComponent?: React.ReactNode;
  emptyComponent?: React.ReactNode;
  getItemKey?: (item: T, index: number) => string | number;
}

export const VirtualGrid = memo(<T,>({
  items,
  itemWidth,
  itemHeight,
  containerWidth,
  containerHeight,
  renderItem,
  gap = 0,
  overscan = 5,
  onScroll,
  className = '',
  loading = false,
  loadingComponent,
  emptyComponent,
  getItemKey = (item: T, index: number) => index,
}: VirtualGridProps<T>) => {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Calculate columns per row
  const columnsPerRow = useMemo(() => {
    return Math.floor((containerWidth + gap) / (itemWidth + gap));
  }, [containerWidth, itemWidth, gap]);

  // Calculate total rows
  const totalRows = useMemo(() => {
    return Math.ceil(items.length / columnsPerRow);
  }, [items.length, columnsPerRow]);

  // Calculate visible range
  const visibleRange = useMemo(() => {
    return trackSync('virtualGrid:calculateRange', 'component', () => {
      const rowHeight = itemHeight + gap;
      const startRow = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
      const endRow = Math.min(
        totalRows - 1,
        Math.ceil((scrollTop + containerHeight) / rowHeight) + overscan,
      );
      
      const startIndex = startRow * columnsPerRow;
      const endIndex = Math.min(items.length - 1, (endRow + 1) * columnsPerRow - 1);
      
      return { startRow, endRow, startIndex, endIndex };
    });
  }, [scrollTop, itemHeight, gap, containerHeight, totalRows, columnsPerRow, items.length, overscan]);

  // Get visible items
  const visibleItems = useMemo(() => {
    return trackSync('virtualGrid:getVisibleItems', 'component', () => {
      return items.slice(visibleRange.startIndex, visibleRange.endIndex + 1);
    });
  }, [items, visibleRange.startIndex, visibleRange.endIndex]);

  // Handle scroll
  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    const newScrollTop = event.currentTarget.scrollTop;
    setScrollTop(newScrollTop);
    onScroll?.(newScrollTop);
  }, [onScroll]);

  // Total height
  const totalHeight = useMemo(() => totalRows * (itemHeight + gap) - gap, [totalRows, itemHeight, gap]);

  // Offset for visible items
  const offsetY = useMemo(() => visibleRange.startRow * (itemHeight + gap), [visibleRange.startRow, itemHeight, gap]);

  // Loading component
  if (loading) {
    return (
      <div className={`flex justify-center items-center ${className}`} style={{ height: containerHeight }}>
        {loadingComponent || (
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        )}
      </div>
    );
  }

  // Empty component
  if (items.length === 0) {
    return (
      <div className={`flex justify-center items-center ${className}`} style={{ height: containerHeight }}>
        {emptyComponent || (
          <div className="text-gray-500 text-center">
            <p>No items to display</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`overflow-auto ${className}`}
      style={{ height: containerHeight }}
      onScroll={handleScroll}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <div
          style={{
            transform: `translateY(${offsetY}px)`,
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: gap,
          }}
        >
          {visibleItems.map((item, index) => {
            const actualIndex = visibleRange.startIndex + index;
            const key = getItemKey(item, actualIndex);
            
            return (
              <div
                key={key}
                style={{ 
                  width: itemWidth, 
                  height: itemHeight,
                  flexShrink: 0,
                }}
                className="virtual-grid-item"
              >
                {renderItem(item, actualIndex)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}) as <T>(props: VirtualGridProps<T>) => JSX.Element;

/**
 * Hook for virtual scrolling state management
 */
export const useVirtualScroll = (
  itemCount: number,
  itemHeight: number,
  containerHeight: number,
  overscan: number = 5,
) => {
  const [scrollTop, setScrollTop] = useState(0);

  const visibleRange = useMemo(() => {
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const endIndex = Math.min(
      itemCount - 1,
      Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan,
    );
    
    return { startIndex, endIndex };
  }, [scrollTop, itemHeight, containerHeight, itemCount, overscan]);

  const totalHeight = useMemo(() => itemCount * itemHeight, [itemCount, itemHeight]);
  const offsetY = useMemo(() => visibleRange.startIndex * itemHeight, [visibleRange.startIndex, itemHeight]);

  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(event.currentTarget.scrollTop);
  }, []);

  return {
    scrollTop,
    visibleRange,
    totalHeight,
    offsetY,
    handleScroll,
    setScrollTop,
  };
};

/**
 * Specialized Virtual List for Students
 */
export interface VirtualStudentListProps {
  students: Array<{
    id: string;
    name: string;
    grade: string;
    parentIds: string[];
    routeId?: string;
    busId?: string;
  }>;
  onStudentSelect?: (studentId: string) => void;
  onStudentEdit?: (studentId: string) => void;
  selectedStudents?: string[];
  containerHeight?: number;
  loading?: boolean;
  className?: string;
}

export const VirtualStudentList = memo<VirtualStudentListProps>(({
  students,
  onStudentSelect,
  onStudentEdit,
  selectedStudents = [],
  containerHeight = 400,
  loading = false,
  className = '',
}) => {
  const renderStudent = useCallback((student: any, index: number) => (
    <div
      className={`p-3 border-b border-gray-200 hover:bg-gray-50 cursor-pointer ${
        selectedStudents.includes(student.id) ? 'bg-blue-50' : ''
      }`}
      onClick={() => onStudentSelect?.(student.id)}
    >
      <div className="flex justify-between items-center">
        <div>
          <h4 className="font-medium text-gray-900">{student.name}</h4>
          <p className="text-sm text-gray-600">Grade: {student.grade}</p>
          <p className="text-xs text-gray-500">
            {student.routeId ? `Route: ${student.routeId}` : 'No route assigned'}
          </p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onStudentEdit?.(student.id);
          }}
          className="text-blue-600 hover:text-blue-800 text-sm"
        >
          Edit
        </button>
      </div>
    </div>
  ), [onStudentSelect, onStudentEdit, selectedStudents]);

  return (
    <VirtualScrollList
      items={students}
      itemHeight={80}
      containerHeight={containerHeight}
      renderItem={renderStudent}
      loading={loading}
      className={className}
      getItemKey={(student) => student.id}
      emptyComponent={
        <div className="text-center py-8 text-gray-500">
          <p>No students found</p>
        </div>
      }
    />
  );
});

VirtualScrollList.displayName = 'VirtualScrollList';
VirtualGrid.displayName = 'VirtualGrid';
VirtualStudentList.displayName = 'VirtualStudentList';
