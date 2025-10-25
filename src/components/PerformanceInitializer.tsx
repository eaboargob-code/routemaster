'use client';

import { useEffect } from 'react';
import { initializePerformanceMonitoring } from '@/lib/performanceMonitoring';

export default function PerformanceInitializer() {
  useEffect(() => {
    // Initialize performance monitoring on the client side
    initializePerformanceMonitoring();
  }, []);

  return null; // This component doesn't render anything
}