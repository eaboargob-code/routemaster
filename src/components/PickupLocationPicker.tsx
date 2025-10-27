'use client';

import { useState, useCallback, useRef } from 'react';
import { GoogleMap, Marker, useJsApiLoader } from '@react-google-maps/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { MapPin, Search, Save, X, Loader2 } from 'lucide-react';

interface PickupLocationPickerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationSelect: (lat: number, lng: number) => void;
  onCancel: () => void;
  isSaving?: boolean;
}

const mapContainerStyle = {
  width: '100%',
  height: '300px',
};

const defaultCenter = {
  lat: 24.7136, // Riyadh, Saudi Arabia
  lng: 46.6753,
};

export function PickupLocationPicker({
  initialLat,
  initialLng,
  onLocationSelect,
  onCancel,
  isSaving = false,
}: PickupLocationPickerProps) {
  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
  });

  const [selectedLocation, setSelectedLocation] = useState<{lat: number, lng: number} | null>(
    initialLat && initialLng ? { lat: initialLat, lng: initialLng } : null,
  );
  const [searchAddress, setSearchAddress] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const mapRef = useRef<google.maps.Map | null>(null);

  const center = selectedLocation || 
    (initialLat && initialLng ? { lat: initialLat, lng: initialLng } : defaultCenter);

  const onMapClick = useCallback((event: google.maps.MapMouseEvent) => {
    if (event.latLng) {
      const lat = event.latLng.lat();
      const lng = event.latLng.lng();
      setSelectedLocation({ lat, lng });
    }
  }, []);

  const onMapLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
  }, []);

  const handleSearch = async () => {
    if (!searchAddress.trim() || !window.google) return;
    
    setIsSearching(true);
    try {
      const geocoder = new google.maps.Geocoder();
      const result = await geocoder.geocode({ address: searchAddress });
      
      if (result.results && result.results.length > 0) {
        const location = result.results[0].geometry.location;
        const lat = location.lat();
        const lng = location.lng();
        
        setSelectedLocation({ lat, lng });
        
        // Pan map to the new location
        if (mapRef.current) {
          mapRef.current.panTo({ lat, lng });
          mapRef.current.setZoom(15);
        }
      } else {
        alert('Location not found. Please try a different search term.');
      }
    } catch (error) {
      console.error('Geocoding error:', error);
      alert('Error searching for location. Please try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSave = () => {
    if (selectedLocation) {
      onLocationSelect(selectedLocation.lat, selectedLocation.lng);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  if (!isLoaded) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <span className="ml-2 text-muted-foreground">Loading map...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        {/* Instructions */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <h5 className="text-sm font-medium text-blue-800 mb-2">Select pickup location:</h5>
          <p className="text-xs text-blue-700">
            Search for an address or tap anywhere on the map to set your pickup location.
          </p>
        </div>

        {/* Search */}
        <div className="flex gap-3">
          <Input
            placeholder="Search for address..."
            value={searchAddress}
            onChange={(e) => setSearchAddress(e.target.value)}
            onKeyPress={handleKeyPress}
            className="flex-1 text-sm h-10"
          />
          <Button 
            onClick={handleSearch} 
            disabled={isSearching || !searchAddress.trim()}
            variant="outline"
            className="h-10 px-4 min-w-[48px] touch-manipulation"
          >
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Selected coordinates display */}
        {selectedLocation && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <div className="flex items-center gap-2 text-sm text-green-800">
              <MapPin className="h-4 w-4" />
              <span className="font-medium">Selected:</span>
              <span>{selectedLocation.lat.toFixed(6)}, {selectedLocation.lng.toFixed(6)}</span>
            </div>
          </div>
        )}

        {/* Map */}
        <div className="rounded-lg overflow-hidden border">
          <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={center}
            zoom={selectedLocation ? 15 : 10}
            onClick={onMapClick}
            onLoad={onMapLoad}
            options={{
              disableDefaultUI: false,
              zoomControl: true,
              streetViewControl: false,
              mapTypeControl: false,
              fullscreenControl: false,
            }}
          >
            {selectedLocation && (
              <Marker
                position={selectedLocation}
                animation={google.maps.Animation.DROP}
              />
            )}
          </GoogleMap>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-2">
          <Button
            onClick={handleSave}
            disabled={!selectedLocation || isSaving}
            className="flex-1 h-12 gap-2 text-base font-medium touch-manipulation"
          >
            <Save className="h-5 w-5" />
            {isSaving ? 'Saving...' : 'Save Location'}
          </Button>
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isSaving}
            className="h-12 px-6 gap-2 min-w-[100px] touch-manipulation"
          >
            <X className="h-5 w-5" />
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
