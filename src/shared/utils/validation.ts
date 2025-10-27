/**
 * Validation utility functions
 */

import { UserRole } from '@/types';

/**
 * Validates if a value is not null or undefined
 * @param value - Value to check
 * @returns True if value is not null/undefined
 */
export function isNotEmpty<T>(value: T | null | undefined): value is T {
  return value != null;
}

/**
 * Validates if a string is not empty or just whitespace
 * @param str - String to validate
 * @returns True if string has content
 */
export function hasContent(str: string | null | undefined): boolean {
  return typeof str === 'string' && str.trim().length > 0;
}

/**
 * Validates if a value is a valid user role
 * @param role - Role to validate
 * @returns True if valid role
 */
export function isValidUserRole(role: string): role is UserRole {
  return ['admin', 'driver', 'supervisor', 'parent'].includes(role);
}

/**
 * Validates if coordinates are valid latitude/longitude
 * @param lat - Latitude
 * @param lng - Longitude
 * @returns True if valid coordinates
 */
export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !isNaN(lat) &&
    !isNaN(lng)
  );
}

/**
 * Validates if a string is a valid Firebase document ID
 * @param id - ID to validate
 * @returns True if valid document ID
 */
export function isValidDocumentId(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  
  // Firebase document IDs must be 1-1500 characters
  if (id.length === 0 || id.length > 1500) return false;
  
  // Cannot contain certain characters
  const invalidChars = /[\/\x00-\x1f\x7f]/;
  return !invalidChars.test(id);
}

/**
 * Validates if a URL is valid
 * @param url - URL to validate
 * @returns True if valid URL
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates if a number is within a specified range
 * @param value - Number to validate
 * @param min - Minimum value (inclusive)
 * @param max - Maximum value (inclusive)
 * @returns True if within range
 */
export function isInRange(value: number, min: number, max: number): boolean {
  return typeof value === 'number' && !isNaN(value) && value >= min && value <= max;
}

/**
 * Validates if a date is in the future
 * @param date - Date to validate
 * @returns True if date is in the future
 */
export function isFutureDate(date: Date): boolean {
  return date instanceof Date && date.getTime() > Date.now();
}

/**
 * Validates if a date is in the past
 * @param date - Date to validate
 * @returns True if date is in the past
 */
export function isPastDate(date: Date): boolean {
  return date instanceof Date && date.getTime() < Date.now();
}

/**
 * Validates if a string matches a pattern
 * @param str - String to validate
 * @param pattern - RegExp pattern to match
 * @returns True if string matches pattern
 */
export function matchesPattern(str: string, pattern: RegExp): boolean {
  return typeof str === 'string' && pattern.test(str);
}

/**
 * Validates if an array has a minimum length
 * @param arr - Array to validate
 * @param minLength - Minimum required length
 * @returns True if array meets minimum length
 */
export function hasMinLength<T>(arr: T[], minLength: number): boolean {
  return Array.isArray(arr) && arr.length >= minLength;
}

/**
 * Validates if an object has required properties
 * @param obj - Object to validate
 * @param requiredProps - Array of required property names
 * @returns True if object has all required properties
 */
export function hasRequiredProperties<T extends Record<string, any>>(
  obj: T,
  requiredProps: (keyof T)[],
): boolean {
  if (!obj || typeof obj !== 'object') return false;
  
  return requiredProps.every(prop => 
    obj.hasOwnProperty(prop) && obj[prop] != null,
  );
}

/**
 * Validates if a value is a positive number
 * @param value - Value to validate
 * @returns True if positive number
 */
export function isPositiveNumber(value: any): value is number {
  return typeof value === 'number' && !isNaN(value) && value > 0;
}

/**
 * Validates if a value is a non-negative number
 * @param value - Value to validate
 * @returns True if non-negative number
 */
export function isNonNegativeNumber(value: any): value is number {
  return typeof value === 'number' && !isNaN(value) && value >= 0;
}

/**
 * Validates if a string is a valid hex color
 * @param color - Color string to validate
 * @returns True if valid hex color
 */
export function isValidHexColor(color: string): boolean {
  const hexColorRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
  return hexColorRegex.test(color);
}
