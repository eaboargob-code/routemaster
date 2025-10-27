// src/lib/googleMapsLoader.ts

interface GoogleMapsLoaderOptions {
  apiKey: string;
  libraries?: string[];
  version?: string;
  language?: string;
  region?: string;
}

class GoogleMapsLoader {
  private static instance: GoogleMapsLoader;
  private loadPromise: Promise<void> | null = null;
  private isLoaded = false;

  static getInstance(): GoogleMapsLoader {
    if (!GoogleMapsLoader.instance) {
      GoogleMapsLoader.instance = new GoogleMapsLoader();
    }
    return GoogleMapsLoader.instance;
  }

  /**
   * Load Google Maps JavaScript API
   */
  async load(options: GoogleMapsLoaderOptions): Promise<void> {
    // Return existing promise if already loading
    if (this.loadPromise) {
      return this.loadPromise;
    }

    // Return immediately if already loaded
    if (this.isLoaded && window.google?.maps) {
      return Promise.resolve();
    }

    this.loadPromise = this.loadGoogleMapsScript(options);
    return this.loadPromise;
  }

  private async loadGoogleMapsScript(options: GoogleMapsLoaderOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      // Check if Google Maps is already loaded
      if (window.google?.maps) {
        this.isLoaded = true;
        resolve();
        return;
      }

      // Create script element
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.async = true;
      script.defer = true;

      // Build URL with parameters
      const params = new URLSearchParams({
        key: options.apiKey,
        libraries: (options.libraries || ['geometry', 'places']).join(','),
        v: options.version || 'weekly',
        callback: 'initGoogleMaps',
      });

      if (options.language) {
        params.set('language', options.language);
      }

      if (options.region) {
        params.set('region', options.region);
      }

      script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;

      // Set up callback
      (window as any).initGoogleMaps = () => {
        this.isLoaded = true;
        delete (window as any).initGoogleMaps;
        resolve();
      };

      // Handle errors
      script.onerror = (error) => {
        delete (window as any).initGoogleMaps;
        this.loadPromise = null;
        reject(new Error(`Failed to load Google Maps API: ${error}`));
      };

      // Add script to document
      document.head.appendChild(script);

      // Timeout after 10 seconds
      setTimeout(() => {
        if (!this.isLoaded) {
          delete (window as any).initGoogleMaps;
          this.loadPromise = null;
          reject(new Error('Google Maps API loading timeout'));
        }
      }, 10000);
    });
  }

  /**
   * Check if Google Maps API is loaded
   */
  isGoogleMapsLoaded(): boolean {
    return this.isLoaded && !!window.google?.maps;
  }

  /**
   * Reset the loader state (for testing)
   */
  reset(): void {
    this.loadPromise = null;
    this.isLoaded = false;
  }
}

// Export singleton instance
export const googleMapsLoader = GoogleMapsLoader.getInstance();

/**
 * Convenience function to load Google Maps API
 */
export async function loadGoogleMaps(apiKey: string, libraries?: string[]): Promise<void> {
  if (!apiKey || apiKey === 'your_google_maps_api_key_here') {
    throw new Error('Valid Google Maps API key is required');
  }

  return googleMapsLoader.load({
    apiKey,
    libraries: libraries || ['geometry', 'places'],
  });
}

/**
 * Check if Google Maps API is available
 */
export function isGoogleMapsAvailable(): boolean {
  return googleMapsLoader.isGoogleMapsLoaded();
}
