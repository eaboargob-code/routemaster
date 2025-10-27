// src/lib/adapters/OpenStreetMapAdapter.ts

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { 
  MapAdapter, 
  Coordinates, 
  MarkerConfig, 
  RouteConfig, 
  MapViewport, 
  DirectionsResult, 
} from '../mapAdapter';
import { 
  isValidLocation, 
  getMarkerColor, 
  getMarkerIcon,
  haversineDistance,
  calculateBounds, 
} from '../mapHelpers';

// Fix for default markers in Leaflet with Next.js
if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  });
}

export class OpenStreetMapAdapter extends MapAdapter {
  private map: L.Map | null = null;
  private ready = false;
  private polylines: L.Polyline[] = [];

  constructor() {
    super();
  }

  async initialize(container: HTMLElement, viewport: MapViewport): Promise<void> {
    this.mapContainer = container;

    // Validate viewport center
    if (!isValidLocation(viewport.center)) {
      throw new Error('Invalid viewport center coordinates');
    }

    // Initialize Leaflet map
    this.map = L.map(container, {
      center: [viewport.center.lat, viewport.center.lng],
      zoom: viewport.zoom,
      zoomControl: true,
      attributionControl: true,
    });

    // Add OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.ready = true;
  }

  setViewport(viewport: MapViewport): void {
    if (!this.map) return;

    if (viewport.bounds) {
      const bounds = L.latLngBounds(
        [viewport.bounds.south, viewport.bounds.west],
        [viewport.bounds.north, viewport.bounds.east],
      );
      this.map.fitBounds(bounds);
    } else {
      this.map.setView([viewport.center.lat, viewport.center.lng], viewport.zoom);
    }
  }

  addMarker(config: MarkerConfig): void {
    if (!this.map || !isValidLocation(config.position)) return;

    // Remove existing marker if it exists
    this.removeMarker(config.id);

    // Create custom icon
    const icon = this.createCustomIcon(config.type, config.status);
    
    // Create marker
    const marker = L.marker([config.position.lat, config.position.lng], {
      icon: icon,
      title: config.title,
    }).addTo(this.map);

    // Add popup if content is provided
    if (config.content) {
      marker.bindPopup(config.content);
    }

    // Add click listener if provided
    if (config.onClick) {
      marker.on('click', config.onClick);
    }

    this.markers.set(config.id, marker);
  }

  removeMarker(markerId: string): void {
    const marker = this.markers.get(markerId);
    if (marker && this.map) {
      this.map.removeLayer(marker);
      this.markers.delete(markerId);
    }
  }

  clearMarkers(): void {
    if (!this.map) return;

    this.markers.forEach(marker => {
      this.map!.removeLayer(marker);
    });
    this.markers.clear();
  }

  addRoute(config: RouteConfig): void {
    if (!this.map || config.waypoints.length < 2) return;

    const validWaypoints = config.waypoints.filter(isValidLocation);
    if (validWaypoints.length < 2) return;

    const latLngs: L.LatLngExpression[] = validWaypoints.map(wp => [wp.lat, wp.lng]);

    const polyline = L.polyline(latLngs, {
      color: config.strokeColor || '#3b82f6',
      weight: config.strokeWeight || 4,
      opacity: config.strokeOpacity || 0.8,
    }).addTo(this.map);

    this.polylines.push(polyline);
    this.routes.push(polyline);
  }

  clearRoutes(): void {
    if (!this.map) return;

    this.polylines.forEach(polyline => {
      this.map!.removeLayer(polyline);
    });
    this.polylines = [];
    this.routes = [];
  }

  async calculateDirections(
    origin: Coordinates,
    destination: Coordinates,
    waypoints?: Coordinates[],
  ): Promise<DirectionsResult> {
    if (!isValidLocation(origin) || !isValidLocation(destination)) {
      throw new Error('Invalid origin or destination coordinates');
    }

    // For OpenStreetMap, we'll use a simple straight-line calculation
    // In a real implementation, you might use OSRM or another routing service
    
    const allPoints = [origin, ...(waypoints || []), destination].filter(isValidLocation);
    
    let totalDistance = 0;
    let totalDuration = 0;
    const legs = [];

    for (let i = 0; i < allPoints.length - 1; i++) {
      const start = allPoints[i];
      const end = allPoints[i + 1];
      
      const distance = haversineDistance(start.lat, start.lng, end.lat, end.lng);
      const duration = distance * 1.5; // Rough estimate: 1.5 minutes per km
      
      totalDistance += distance;
      totalDuration += duration;

      legs.push({
        distance: {
          text: `${distance.toFixed(1)} km`,
          value: Math.round(distance * 1000), // meters
        },
        duration: {
          text: `${Math.round(duration)} min`,
          value: Math.round(duration * 60), // seconds
        },
        start_location: start,
        end_location: end,
      });
    }

    // Create a simple route visualization
    this.addRoute({
      waypoints: allPoints,
      strokeColor: '#3b82f6',
      strokeWeight: 4,
      strokeOpacity: 0.8,
    });

    return {
      routes: [{
        legs: legs,
        overview_path: allPoints,
      }],
    };
  }

  fitToMarkers(): void {
    if (!this.map || this.markers.size === 0) return;

    const coordinates: Coordinates[] = [];
    
    this.markers.forEach(marker => {
      const latLng = marker.getLatLng();
      coordinates.push({ lat: latLng.lat, lng: latLng.lng });
    });

    if (coordinates.length > 0) {
      const bounds = calculateBounds(coordinates);
      const leafletBounds = L.latLngBounds(
        [bounds.south, bounds.west],
        [bounds.north, bounds.east],
      );
      
      this.map.fitBounds(leafletBounds, { padding: [20, 20] });
      
      // Ensure minimum zoom level
      if (this.map.getZoom() > 15) {
        this.map.setZoom(15);
      }
    }
  }

  getCenter(): Coordinates {
    if (!this.map) return { lat: 0, lng: 0 };
    
    const center = this.map.getCenter();
    return { lat: center.lat, lng: center.lng };
  }

  getZoom(): number {
    return this.map?.getZoom() || 10;
  }

  destroy(): void {
    this.clearMarkers();
    this.clearRoutes();
    
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    
    this.mapContainer = null;
    this.ready = false;
  }

  isReady(): boolean {
    return this.ready && this.map !== null;
  }

  getNativeMap(): L.Map | null {
    return this.map;
  }

  private createCustomIcon(
    type: 'school' | 'student' | 'driver' | 'stop',
    status?: 'pending' | 'boarded' | 'dropped' | 'absent' | 'current',
  ): L.DivIcon {
    const color = getMarkerColor(type, status);
    const iconEmoji = getMarkerIcon(type);
    
    return L.divIcon({
      html: `<div style="
        background-color: ${color}; 
        border-radius: 50%; 
        width: 30px; 
        height: 30px; 
        display: flex; 
        align-items: center; 
        justify-content: center; 
        border: 2px solid white; 
        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
        font-size: 14px;
      ">${iconEmoji}</div>`,
      className: 'custom-marker',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -15],
    });
  }
}
