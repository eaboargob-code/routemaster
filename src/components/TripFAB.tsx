'use client';

import React from 'react';
import { Play, StopCircle, QrCode } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export interface TripFABProps {
  isActive: boolean;
  onStart: () => void;
  onEnd: () => void;
  progress?: number; // 0-100 optional visual ring when active
  className?: string;
  onScan?: () => void; // Open scanner modal
  canScan?: boolean; // Supervisor mode or privileges
}

export function TripFAB({ isActive, onStart, onEnd, progress = 0, className, onScan, canScan = false }: TripFABProps) {
  const radius = 36; // for ring
  const stroke = 6;
  const size = 2 * (radius + stroke);
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(100, Math.max(0, progress));
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div
      className={cn(
        'fixed left-1/2 -translate-x-1/2 z-40 select-none',
        'bottom-[88px] sm:bottom-[96px] md:bottom-[104px]',
        className,
      )}
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 96px)' }}
      aria-live="polite"
    >
      <div className="relative inline-flex items-center justify-center">
        <button
          type="button"
          onClick={isActive ? onEnd : onStart}
          className={cn(
            'relative inline-flex items-center justify-center h-20 w-20 rounded-full shadow-lg border',
            'focus:outline-none focus:ring-2 focus:ring-ring',
            isActive
              ? 'bg-red-600 text-white hover:bg-red-700 border-red-700'
              : 'bg-green-600 text-white hover:bg-green-700 border-green-700',
          )}
          aria-label={isActive ? 'End Trip' : 'Start Trip'}
        >
          {isActive ? <StopCircle className="h-9 w-9" /> : <Play className="h-9 w-9" />}

          {isActive && (
            <svg
              width={size}
              height={size}
              className="absolute -inset-[10px]"
            >
              <circle
                stroke="rgba(255,255,255,0.25)"
                fill="transparent"
                strokeWidth={stroke}
                r={radius}
                cx={size / 2}
                cy={size / 2}
              />
              <circle
                stroke="#ffffff"
                fill="transparent"
                strokeWidth={stroke}
                r={radius}
                cx={size / 2}
                cy={size / 2}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={offset}
                style={{ transition: 'stroke-dashoffset 0.4s ease' }}
              />
            </svg>
          )}
        </button>

        {/* Scan QR mini button */}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={canScan && onScan ? onScan : undefined}
                className={cn(
                  'ml-4 inline-flex items-center justify-center h-12 w-12 rounded-full border shadow-md',
                  canScan
                    ? 'bg-blue-600 text-white hover:bg-blue-700 border-blue-700'
                    : 'bg-gray-300 text-gray-600 cursor-not-allowed border-gray-400',
                )}
                aria-label={canScan ? 'Open QR scanner' : 'Supervisor only'}
                aria-disabled={!canScan}
              >
                <QrCode className="h-6 w-6" />
              </button>
            </TooltipTrigger>
            {!canScan && (
              <TooltipContent>
                Supervisor only
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  );
}
