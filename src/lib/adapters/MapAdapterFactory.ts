// src/lib/adapters/MapAdapterFactory.ts

import { MapAdapter, MapProvider, MapAdapterFactory } from '../mapAdapter';
import { GoogleMapsAdapter } from './GoogleMapsAdapter';
import { OpenStreetMapAdapter } from './OpenStreetMapAdapter';

export class DefaultMapAdapterFactory implements MapAdapterFactory {
  createAdapter(provider: MapProvider, apiKey?: string): MapAdapter {
    switch (provider) {
      case 'google':
        if (!apiKey) {
          throw new Error('Google Maps API key is required');
        }
        return new GoogleMapsAdapter(apiKey);
      
      case 'openstreet':
        return new OpenStreetMapAdapter();
      
      default:
        throw new Error(`Unsupported map provider: ${provider}`);
    }
  }
}

// Singleton instance
export const mapAdapterFactory = new DefaultMapAdapterFactory();

/**
 * Convenience function to create a map adapter
 */
export function createMapAdapter(provider: MapProvider, apiKey?: string): MapAdapter {
  return mapAdapterFactory.createAdapter(provider, apiKey);
}

/**
 * Get the preferred map provider based on environment configuration
 */
export function getPreferredMapProvider(): MapProvider {
  // Check if Google Maps API key is available
  const googleApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  
  if (googleApiKey && googleApiKey !== 'your_google_maps_api_key_here') {
    return 'google';
  }
  
  // Fallback to OpenStreetMap
  return 'openstreet';
}

/**
 * Create a map adapter using the preferred provider
 */
export function createPreferredMapAdapter(): MapAdapter {
  const provider = getPreferredMapProvider();
  const apiKey = provider === 'google' ? process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY : undefined;
  
  return createMapAdapter(provider, apiKey);
}
