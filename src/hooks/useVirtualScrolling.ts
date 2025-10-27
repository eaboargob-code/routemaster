import { useState, useEffect, useMemo, useCallback } from 'react';

interface VirtualScrollingOptions {
  itemHeight: number;
  containerHeight: number;
  overscan?: number;
}

interface VirtualScrollingResult<T> {
  virtualItems: Array<{
    index: number;
    item: T;
    offsetTop: number;
  }>;
  totalHeight: number;
  scrollToIndex: (index: number) => void;
  containerProps: {
    style: React.CSSProperties;
    onScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  };
  innerProps: {
    style: React.CSSProperties;
  };
}

export function useVirtualScrolling<T>(
  items: T[],
  options: VirtualScrollingOptions,
): VirtualScrollingResult<T> {
  const { itemHeight, containerHeight, overscan = 5 } = options;
  const [scrollTop, setScrollTop] = useState(0);

  const totalHeight = items.length * itemHeight;
  const visibleCount = Math.ceil(containerHeight / itemHeight);
  
  const virtualItems = useMemo(() => {
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const endIndex = Math.min(
      items.length - 1,
      startIndex + visibleCount + overscan * 2,
    );

    const result = [];
    for (let i = startIndex; i <= endIndex; i++) {
      result.push({
        index: i,
        item: items[i],
        offsetTop: i * itemHeight,
      });
    }
    return result;
  }, [items, scrollTop, itemHeight, visibleCount, overscan]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const scrollToIndex = useCallback((index: number) => {
    const element = document.querySelector('[data-virtual-container]') as HTMLElement;
    if (element) {
      element.scrollTop = index * itemHeight;
    }
  }, [itemHeight]);

  const containerProps = {
    style: {
      height: containerHeight,
      overflow: 'auto' as const,
    },
    onScroll: handleScroll,
    'data-virtual-container': true,
  };

  const innerProps = {
    style: {
      height: totalHeight,
      position: 'relative' as const,
    },
  };

  return {
    virtualItems,
    totalHeight,
    scrollToIndex,
    containerProps,
    innerProps,
  };
}

// Hook for dynamic item heights (more complex but handles variable heights)
interface DynamicVirtualScrollingOptions {
  estimatedItemHeight: number;
  containerHeight: number;
  overscan?: number;
  getItemHeight?: (index: number) => number;
}

export function useDynamicVirtualScrolling<T>(
  items: T[],
  options: DynamicVirtualScrollingOptions,
) {
  const { estimatedItemHeight, containerHeight, overscan = 5, getItemHeight } = options;
  const [scrollTop, setScrollTop] = useState(0);
  const [itemHeights, setItemHeights] = useState<Map<number, number>>(new Map());

  const getHeight = useCallback((index: number) => {
    if (getItemHeight) {
      return getItemHeight(index);
    }
    return itemHeights.get(index) || estimatedItemHeight;
  }, [getItemHeight, itemHeights, estimatedItemHeight]);

  const { virtualItems, totalHeight } = useMemo(() => {
    let totalHeight = 0;
    const offsets: number[] = [];
    
    for (let i = 0; i < items.length; i++) {
      offsets[i] = totalHeight;
      totalHeight += getHeight(i);
    }

    const startIndex = Math.max(0, 
      offsets.findIndex(offset => offset + getHeight(offsets.indexOf(offset)) > scrollTop) - overscan,
    );
    
    const endIndex = Math.min(
      items.length - 1,
      offsets.findIndex(offset => offset > scrollTop + containerHeight) + overscan,
    );

    const virtualItems = [];
    for (let i = startIndex; i <= endIndex; i++) {
      if (i >= 0 && i < items.length) {
        virtualItems.push({
          index: i,
          item: items[i],
          offsetTop: offsets[i],
          height: getHeight(i),
        });
      }
    }

    return { virtualItems, totalHeight };
  }, [items, scrollTop, containerHeight, overscan, getHeight]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const measureItem = useCallback((index: number, height: number) => {
    setItemHeights(prev => {
      const newMap = new Map(prev);
      newMap.set(index, height);
      return newMap;
    });
  }, []);

  return {
    virtualItems,
    totalHeight,
    measureItem,
    containerProps: {
      style: {
        height: containerHeight,
        overflow: 'auto' as const,
      },
      onScroll: handleScroll,
    },
    innerProps: {
      style: {
        height: totalHeight,
        position: 'relative' as const,
      },
    },
  };
}
