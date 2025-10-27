/**
 * Date utility functions
 */

import { Timestamp } from 'firebase/firestore';
import { formatDistanceToNow, format, startOfDay, endOfDay, isToday, isTomorrow, isYesterday } from 'date-fns';

/**
 * Converts various timestamp formats to a JavaScript Date
 * @param v - Timestamp value (Firestore Timestamp, Date, number, or null)
 * @returns Date object or null
 */
export function fromAnyTimestamp(v?: Timestamp | { toMillis: () => number } | Date | number | null): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  // Firestore Timestamp or anything with toMillis
  if (typeof (v as any)?.toMillis === 'function') {
    return new Date((v as any).toMillis());
  }
  if (typeof v === 'number') return new Date(v);
  return null;
}

/**
 * Formats a timestamp as a relative time string (e.g., "2 hours ago")
 * @param v - Timestamp value
 * @returns Relative time string
 */
export function formatRelativeTime(v?: Timestamp | { toMillis: () => number } | Date | number | null): string {
  const date = fromAnyTimestamp(v);
  if (!date) return '';
  
  const ms = Date.now() - date.getTime();
  if (ms < 60_000) return 'just now';
  
  return formatDistanceToNow(date, { addSuffix: true });
}

/**
 * Gets the start of today as a Firestore Timestamp
 * @returns Firestore Timestamp for start of today
 */
export function getStartOfToday(): Timestamp {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return Timestamp.fromDate(date);
}

/**
 * Gets the end of today as a Firestore Timestamp
 * @returns Firestore Timestamp for end of today
 */
export function getEndOfToday(): Timestamp {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return Timestamp.fromDate(date);
}

/**
 * Gets the start of a specific date as a Firestore Timestamp
 * @param date - The date to get start of
 * @returns Firestore Timestamp for start of date
 */
export function getStartOfDate(date: Date): Timestamp {
  return Timestamp.fromDate(startOfDay(date));
}

/**
 * Gets the end of a specific date as a Firestore Timestamp
 * @param date - The date to get end of
 * @returns Firestore Timestamp for end of date
 */
export function getEndOfDate(date: Date): Timestamp {
  return Timestamp.fromDate(endOfDay(date));
}

/**
 * Formats a date in YYYY-MM-DD format
 * @param date - Date to format
 * @returns Date string in YYYY-MM-DD format
 */
export function formatDateISO(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Formats a date in a human-readable format
 * @param date - Date to format
 * @param formatString - Format string (default: 'MMM dd, yyyy')
 * @returns Formatted date string
 */
export function formatDate(date: Date, formatString: string = 'MMM dd, yyyy'): string {
  return format(date, formatString);
}

/**
 * Formats a time in HH:mm format
 * @param date - Date to extract time from
 * @returns Time string in HH:mm format
 */
export function formatTime(date: Date): string {
  return format(date, 'HH:mm');
}

/**
 * Formats a date and time in a human-readable format
 * @param date - Date to format
 * @returns Formatted date and time string
 */
export function formatDateTime(date: Date): string {
  return format(date, 'MMM dd, yyyy HH:mm');
}

/**
 * Gets a smart date label (Today, Tomorrow, Yesterday, or formatted date)
 * @param date - Date to get label for
 * @returns Smart date label
 */
export function getSmartDateLabel(date: Date): string {
  if (isToday(date)) return 'Today';
  if (isTomorrow(date)) return 'Tomorrow';
  if (isYesterday(date)) return 'Yesterday';
  return formatDate(date);
}

/**
 * Calculates the difference between two dates in minutes
 * @param start - Start date
 * @param end - End date
 * @returns Difference in minutes
 */
export function getDifferenceInMinutes(start: Date, end: Date): number {
  return Math.floor((end.getTime() - start.getTime()) / (1000 * 60));
}

/**
 * Adds minutes to a date
 * @param date - Base date
 * @param minutes - Minutes to add
 * @returns New date with added minutes
 */
export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

/**
 * Checks if a date is within a time range
 * @param date - Date to check
 * @param start - Start of range
 * @param end - End of range
 * @returns True if date is within range
 */
export function isDateInRange(date: Date, start: Date, end: Date): boolean {
  return date >= start && date <= end;
}
