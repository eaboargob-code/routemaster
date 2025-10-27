/**
 * Formatting utility functions
 */

/**
 * Formats a number as currency
 * @param amount - Amount to format
 * @param currency - Currency code (default: 'USD')
 * @param locale - Locale for formatting (default: 'en-US')
 * @returns Formatted currency string
 */
export function formatCurrency(
  amount: number,
  currency: string = 'USD',
  locale: string = 'en-US',
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(amount);
}

/**
 * Formats a number with thousand separators
 * @param num - Number to format
 * @param locale - Locale for formatting (default: 'en-US')
 * @returns Formatted number string
 */
export function formatNumber(num: number, locale: string = 'en-US'): string {
  return new Intl.NumberFormat(locale).format(num);
}

/**
 * Formats a number as a percentage
 * @param value - Value to format (0.5 = 50%)
 * @param decimals - Number of decimal places (default: 1)
 * @param locale - Locale for formatting (default: 'en-US')
 * @returns Formatted percentage string
 */
export function formatPercentage(
  value: number,
  decimals: number = 1,
  locale: string = 'en-US',
): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Formats file size in human-readable format
 * @param bytes - Size in bytes
 * @param decimals - Number of decimal places (default: 2)
 * @returns Formatted file size string
 */
export function formatFileSize(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Formats duration in human-readable format
 * @param milliseconds - Duration in milliseconds
 * @returns Formatted duration string
 */
export function formatDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days}d ${hours % 24}h ${minutes % 60}m`;
  } else if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

/**
 * Formats distance in human-readable format
 * @param meters - Distance in meters
 * @param unit - Unit system ('metric' or 'imperial')
 * @returns Formatted distance string
 */
export function formatDistance(meters: number, unit: 'metric' | 'imperial' = 'metric'): string {
  if (unit === 'imperial') {
    const feet = meters * 3.28084;
    const miles = feet / 5280;
    
    if (miles >= 1) {
      return `${miles.toFixed(1)} mi`;
    } else {
      return `${Math.round(feet)} ft`;
    }
  } else {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    } else {
      return `${Math.round(meters)} m`;
    }
  }
}

/**
 * Formats speed in human-readable format
 * @param metersPerSecond - Speed in meters per second
 * @param unit - Unit system ('metric' or 'imperial')
 * @returns Formatted speed string
 */
export function formatSpeed(metersPerSecond: number, unit: 'metric' | 'imperial' = 'metric'): string {
  if (unit === 'imperial') {
    const mph = metersPerSecond * 2.237;
    return `${mph.toFixed(1)} mph`;
  } else {
    const kmh = metersPerSecond * 3.6;
    return `${kmh.toFixed(1)} km/h`;
  }
}

/**
 * Formats a list of items with proper conjunction
 * @param items - Array of items to format
 * @param conjunction - Conjunction word (default: 'and')
 * @returns Formatted list string
 */
export function formatList(items: string[], conjunction: string = 'and'): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  
  const lastItem = items[items.length - 1];
  const otherItems = items.slice(0, -1);
  
  return `${otherItems.join(', ')}, ${conjunction} ${lastItem}`;
}

/**
 * Formats a name for display (handles null/undefined gracefully)
 * @param firstName - First name
 * @param lastName - Last name
 * @param fallback - Fallback text if no name available
 * @returns Formatted name string
 */
export function formatName(
  firstName?: string | null,
  lastName?: string | null,
  fallback: string = 'Unknown',
): string {
  const first = firstName?.trim();
  const last = lastName?.trim();
  
  if (first && last) {
    return `${first} ${last}`;
  } else if (first) {
    return first;
  } else if (last) {
    return last;
  } else {
    return fallback;
  }
}

/**
 * Formats an address for display
 * @param address - Address object
 * @returns Formatted address string
 */
export function formatAddress(address: {
  street?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
}): string {
  const parts = [
    address.street,
    address.city,
    address.state && address.zipCode ? `${address.state} ${address.zipCode}` : address.state || address.zipCode,
    address.country,
  ].filter(Boolean);
  
  return parts.join(', ');
}

/**
 * Formats a coordinate pair for display
 * @param lat - Latitude
 * @param lng - Longitude
 * @param precision - Number of decimal places (default: 6)
 * @returns Formatted coordinates string
 */
export function formatCoordinates(lat: number, lng: number, precision: number = 6): string {
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}

/**
 * Formats a vehicle identifier (license plate or ID)
 * @param identifier - Vehicle identifier
 * @returns Formatted identifier string
 */
export function formatVehicleId(identifier: string): string {
  if (!identifier) return '';
  
  // Remove spaces and convert to uppercase for license plates
  const cleaned = identifier.replace(/\s+/g, '').toUpperCase();
  
  // If it looks like a license plate (letters and numbers), format it
  if (/^[A-Z0-9]+$/.test(cleaned) && cleaned.length <= 8) {
    // Add space every 3-4 characters for readability
    return cleaned.replace(/(.{3,4})/g, '$1 ').trim();
  }
  
  return identifier;
}
