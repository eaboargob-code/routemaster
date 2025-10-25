// src/lib/adapters/GoogleMapsAdapter.ts

import { 
  MapAdapter, 
  Coordinates, 
  MarkerConfig, 
  RouteConfig, 
  MapViewport, 
  DirectionsResult 
} from '../mapAdapter';
import { 
  isValidLocation, 
  getMarkerColor, 
  calculateBounds,
  isInNewYorkArea 
} from '../mapHelpers';
import { loadGoogleMaps } from '../googleMapsLoader';

declare global {
  interface Window {
    google: typeof google;
  }
}

export class GoogleMapsAdapter extends MapAdapter {
  private map: google.maps.Map | null = null;
  private directionsService: google.maps.DirectionsService | null = null;
  private directionsRenderer: google.maps.DirectionsRenderer | null = null;
  private ready = false;

  constructor(private apiKey: string) {
    super();
  }

  async initialize(container: HTMLElement, viewport: MapViewport = { center: { lat: 0, lng: 0 }, zoom: 10 }): Promise<void> {
    this.mapContainer = container;

    // Load Google Maps API first
    try {
      await loadGoogleMaps(this.apiKey, ['geometry', 'places']);
    } catch (error) {
      throw new Error(`Failed to load Google Maps API: ${error}`);
    }

    // Validate viewport center
    if (!isValidLocation(viewport.center)) {
      throw new Error('Invalid viewport center coordinates');
    }

    // Warn if center is in New York area (debugging)
    if (isInNewYorkArea(viewport.center)) {
      console.warn('[GoogleMapsAdapter] 🗽 WARNING: Map center is in New York area!', viewport.center);
    }

    // Initialize Google Maps
    this.map = new google.maps.Map(container, {
      center: viewport.center,
      zoom: viewport.zoom,
      mapTypeId: google.maps.MapTypeId.ROADMAP,
      disableDefaultUI: false,
      zoomControl: true,
      mapTypeControl: false,
      scaleControl: true,
      streetViewControl: false,
      rotateControl: false,
      fullscreenControl: true
    });

    // Initialize directions service and renderer
    this.directionsService = new google.maps.DirectionsService();
    this.directionsRenderer = new google.maps.DirectionsRenderer({
      suppressMarkers: true, // We'll handle markers ourselves
      polylineOptions: {
        strokeColor: '#3b82f6',
        strokeWeight: 4,
        strokeOpacity: 0.8
      }
    });

    this.directionsRenderer.setMap(this.map);
    this.ready = true;
  }

  setViewport(viewport: MapViewport): void {
    if (!this.map) return;

    if (viewport.bounds) {
      const bounds = new google.maps.LatLngBounds(
        { lat: viewport.bounds.south, lng: viewport.bounds.west },
        { lat: viewport.bounds.north, lng: viewport.bounds.east }
      );
      this.map.fitBounds(bounds);
    } else {
      this.map.setCenter(viewport.center);
      this.map.setZoom(viewport.zoom);
    }
  }

  addMarker(config: MarkerConfig): void {
    if (!this.map || !isValidLocation(config.position)) return;

    // Remove existing marker if it exists
    this.removeMarker(config.id);

    let marker: google.maps.marker.AdvancedMarkerElement | google.maps.Marker;

    // Use AdvancedMarkerElement if available (newer API)
    if (google.maps.marker && google.maps.marker.AdvancedMarkerElement) {
      marker = new google.maps.marker.AdvancedMarkerElement({
        map: this.map,
        position: config.position,
        title: config.title
      });
    } else {
      // Fallback to classic Marker
      const iconUrl = this.getMarkerIconUrl(config.type, config.status);
      marker = new google.maps.Marker({
        map: this.map,
        position: config.position,
        title: config.title,
        icon: {
          url: iconUrl,
          scaledSize: new google.maps.Size(40, 40),
          anchor: new google.maps.Point(20, 20)
        }
      });
    }

    // Add click listener if provided
    if (config.onClick) {
      marker.addListener('click', config.onClick);
    }

    // Add info window if content is provided
    if (config.content) {
      const infoWindow = new google.maps.InfoWindow({
        content: config.content
      });

      marker.addListener('click', () => {
        infoWindow.open(this.map, marker);
      });
    }

    this.markers.set(config.id, marker);
  }

  removeMarker(markerId: string): void {
    const marker = this.markers.get(markerId);
    if (marker) {
      marker.setMap(null);
      this.markers.delete(markerId);
    }
  }

  clearMarkers(): void {
    this.markers.forEach(marker => {
      marker.setMap(null);
    });
    this.markers.clear();
  }

  addRoute(config: RouteConfig): void {
    if (!this.map || config.waypoints.length < 2) return;

    const path = config.waypoints.filter(isValidLocation);
    if (path.length < 2) return;

    const polyline = new google.maps.Polyline({
      path: path,
      geodesic: true,
      strokeColor: config.strokeColor || '#3b82f6',
      strokeOpacity: config.strokeOpacity || 0.8,
      strokeWeight: config.strokeWeight || 4
    });

    polyline.setMap(this.map);
    this.routes.push(polyline);
  }

  clearRoutes(): void {
    this.routes.forEach(route => {
      route.setMap(null);
    });
    this.routes = [];

    // Also clear directions renderer
    if (this.directionsRenderer) {
      this.directionsRenderer.setDirections({ routes: [] } as any);
    }
  }

  async calculateDirections(
    origin: Coordinates,
    destination: Coordinates,
    waypoints?: Coordinates[]
  ): Promise<DirectionsResult> {
    if (!this.directionsService) {
      throw new Error('Directions service not initialized');
    }

    if (!isValidLocation(origin) || !isValidLocation(destination)) {
      throw new Error('Invalid origin or destination coordinates');
    }

    const request: google.maps.DirectionsRequest = {
      origin: origin,
      destination: destination,
      waypoints: waypoints?.filter(isValidLocation).map(wp => ({
        location: wp,
        stopover: true
      })) || [],
      travelMode: google.maps.TravelMode.DRIVING
    };

    return new Promise((resolve, reject) => {
      this.directionsService!.route(request, (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          // Display the route on the map
          this.directionsRenderer!.setDirections(result);

          // Convert to our standard format
          const convertedResult: DirectionsResult = {
            routes: result.routes.map(route => ({
              legs: route.legs.map(leg => ({
                distance: leg.distance!,
                duration: leg.duration!,
                start_location: leg.start_location.toJSON(),
                end_location: leg.end_location.toJSON()
              })),
              overview_path: route.overview_path.map(point => point.toJSON())
            }))
          };

          resolve(convertedResult);
        } else {
          let errorMessage = 'Failed to calculate directions';
          
          switch (status) {
            case google.maps.DirectionsStatus.NOT_FOUND:
              errorMessage = 'One or more locations could not be found';
              break;
            case google.maps.DirectionsStatus.ZERO_RESULTS:
              errorMessage = 'No route could be found between the locations';
              break;
            case google.maps.DirectionsStatus.MAX_WAYPOINTS_EXCEEDED:
              errorMessage = 'Too many waypoints in the request';
              break;
            case google.maps.DirectionsStatus.INVALID_REQUEST:
              errorMessage = 'Invalid directions request';
              break;
            case google.maps.DirectionsStatus.OVER_QUERY_LIMIT:
              errorMessage = 'Google Maps quota exceeded. Please try again later.';
              break;
            case google.maps.DirectionsStatus.REQUEST_DENIED:
              errorMessage = 'Directions request was denied';
              break;
            case google.maps.DirectionsStatus.UNKNOWN_ERROR:
              errorMessage = 'Unknown error occurred while calculating directions';
              break;
          }

          reject(new Error(errorMessage));
        }
      });
    });
  }

  fitToMarkers(): void {
    if (!this.map || this.markers.size === 0) return;

    const bounds = new google.maps.LatLngBounds();
    let hasValidMarkers = false;

    this.markers.forEach(marker => {
      const position = marker.getPosition?.() || (marker as any).position;
      if (position) {
        bounds.extend(position);
        hasValidMarkers = true;
      }
    });

    if (hasValidMarkers) {
      this.map.fitBounds(bounds);
      
      // Ensure minimum zoom level
      const listener = google.maps.event.addListenerOnce(this.map, 'bounds_changed', () => {
        if (this.map!.getZoom()! > 15) {
          this.map!.setZoom(15);
        }
      });
    }
  }

  getCenter(): Coordinates {
    if (!this.map) return { lat: 0, lng: 0 };
    
    const center = this.map.getCenter();
    return center ? center.toJSON() : { lat: 0, lng: 0 };
  }

  getZoom(): number {
    return this.map?.getZoom() || 10;
  }

  destroy(): void {
    this.clearMarkers();
    this.clearRoutes();
    
    if (this.directionsRenderer) {
      this.directionsRenderer.setMap(null);
      this.directionsRenderer = null;
    }
    
    this.directionsService = null;
    this.map = null;
    this.mapContainer = null;
    this.ready = false;
  }

  isReady(): boolean {
    return this.ready && this.map !== null;
  }

  getNativeMap(): google.maps.Map | null {
    return this.map;
  }

  private getMarkerIconUrl(
    type: 'school' | 'student' | 'driver' | 'stop',
    status?: 'pending' | 'boarded' | 'dropped' | 'absent' | 'current'
  ): string {
    // Use Google's default marker icons with different colors
    const baseUrl = 'https://maps.google.com/mapfiles/ms/icons/';
    
    switch (type) {
      case 'school':
        return `${baseUrl}blue-dot.png`;
      case 'driver':
        return `${baseUrl}bus.png`;
      case 'student':
        switch (status) {
          case 'boarded':
            return `${baseUrl}green-dot.png`;
          case 'dropped':
            return `${baseUrl}gray-dot.png`;
          case 'absent':
            return `${baseUrl}red-dot.png`;
          case 'current':
            return `${baseUrl}purple-dot.png`;
          default:
            return `${baseUrl}yellow-dot.png`; // pending
        }
      case 'stop':
        return status === 'current' 
          ? `${baseUrl}purple-dot.png` 
          : `${baseUrl}gray-dot.png`;
      default:
        return `${baseUrl}red-dot.png`;
    }
  }
}
