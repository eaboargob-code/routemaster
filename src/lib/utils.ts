import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatRelativeTime, timestampToDate } from '@/shared/utils';
import type { Timestamp } from 'firebase/firestore';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelative(ts?: Timestamp | null) {
  const date = timestampToDate(ts);
  return date ? formatRelativeTime(date) : '';
}
