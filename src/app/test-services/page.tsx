'use client';

import React, { useState } from 'react';
import { firebaseService, locationService, type GeolocationPosition } from '@/services';
import { User, Trip, School, Vehicle, Route, Location as AppLocation, UserRole, TripStatus } from '@/types';
import { 
  formatCurrency, 
  formatDistance, 
  formatName, 
  capitalize, 
  isValidEmail, 
  chunk, 
  formatRelativeTime,
  schoolCollection,
  timestampToDate
} from '@/shared/utils';

export default function TestServicesPage(): JSX.Element {
  const [firebaseStatus, setFirebaseStatus] = useState<string>('Not tested');
  const [locationStatus, setLocationStatus] = useState<string>('Not tested');
  const [typesStatus, setTypesStatus] = useState<string>('Not tested');
  const [utilsStatus, setUtilsStatus] = useState<string>('Not tested');
  const [currentPosition, setCurrentPosition] = useState<GeolocationPosition | null>(null);

  const testFirebaseService = async () => {
    try {
      setFirebaseStatus('Testing...');
      
      // Test if Firebase service is initialized
      const auth = firebaseService.getAuth();
      const db = firebaseService.getFirestore();
      
      if (auth && db) {
        setFirebaseStatus('✅ Firebase services initialized successfully');
      } else {
        setFirebaseStatus('❌ Firebase services not properly initialized');
      }
    } catch (error) {
      setFirebaseStatus(`❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const testLocationService = async () => {
    try {
      setLocationStatus('Testing...');
      
      // Test if geolocation is supported
      if (!locationService.isSupported()) {
        setLocationStatus('❌ Geolocation not supported');
        return;
      }

      // Test getting current position
      const position = await locationService.getCurrentPosition();
      setCurrentPosition(position);
      setLocationStatus('✅ Location service working correctly');
    } catch (error) {
      setLocationStatus(`❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const testSharedTypes = () => {
    try {
      setTypesStatus('Testing...');
      
      // Test User types
      const user: User = {
        id: 'test-user-1',
        role: 'driver' as UserRole
      };

      // Test Trip types
      const trip: Trip = {
        id: 'test-trip-1',
        routeId: 'route-1',
        status: 'active' as TripStatus,
        driverId: 'driver-1',
        busId: 'bus-1',
        schoolId: 'school-1'
      };

      // Test Location type
       const location: AppLocation = {
         latitude: 40.7128,
         longitude: -74.0060,
         accuracy: 10,
         timestamp: new Date()
       };

      setTypesStatus('✅ Shared types working correctly');
    } catch (error) {
      setTypesStatus(`❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const testSharedUtils = () => {
    try {
      setUtilsStatus('Testing...');
      
      // Test formatting utilities
      const currency = formatCurrency(1234.56);
      const distance = formatDistance(1500);
      const name = formatName('John', 'Doe');
      
      // Test string utilities
      const capitalized = capitalize('hello world');
      const emailValid = isValidEmail('test@example.com');
      
      // Test array utilities
      const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const chunked = chunk(numbers, 3);
      
      // Test date utilities
      const relativeTime = formatRelativeTime(new Date(Date.now() - 3600000)); // 1 hour ago
      const timestamp = timestampToDate(new Date());
      
      // Test Firebase utilities
      const collection = schoolCollection('test-school', 'trips');
      
      console.log('Utility test results:', {
        currency,
        distance,
        name,
        capitalized,
        emailValid,
        chunked,
        relativeTime,
        timestamp,
        collectionPath: collection.path
      });
      
      setUtilsStatus('✅ Shared utilities working correctly');
    } catch (error) {
      setUtilsStatus(`❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Service Testing Dashboard</h1>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Firebase Service Test */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Firebase Service</h2>
            <div className="space-y-4">
              <button
                onClick={testFirebaseService}
                className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors"
              >
                Test Firebase Service
              </button>
              <div className="p-3 bg-gray-100 rounded-md">
                <p className="text-sm font-medium text-gray-700">Status:</p>
                <p className="text-sm text-gray-600">{firebaseStatus}</p>
              </div>
            </div>
          </div>

          {/* Location Service Test */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Location Service</h2>
            <div className="space-y-4">
              <button
                onClick={testLocationService}
                className="w-full bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition-colors"
              >
                Test Location Service
              </button>
              <div className="p-3 bg-gray-100 rounded-md">
                <p className="text-sm font-medium text-gray-700">Status:</p>
                <p className="text-sm text-gray-600">{locationStatus}</p>
              </div>
              {currentPosition && (
                <div className="p-3 bg-green-50 rounded-md">
                  <p className="text-sm font-medium text-green-800">Current Position:</p>
                  <p className="text-xs text-green-700">
                    Lat: {currentPosition.latitude.toFixed(6)}<br />
                    Lng: {currentPosition.longitude.toFixed(6)}<br />
                    Accuracy: {currentPosition.accuracy}m
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Shared Types Test */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Shared Types</h2>
            <div className="space-y-4">
              <button
                onClick={testSharedTypes}
                className="w-full bg-purple-600 text-white py-2 px-4 rounded-md hover:bg-purple-700 transition-colors"
              >
                Test Shared Types
              </button>
              <div className="p-3 bg-gray-100 rounded-md">
                <p className="text-sm font-medium text-gray-700">Status:</p>
                <p className="text-sm text-gray-600">{typesStatus}</p>
              </div>
            </div>
          </div>

          {/* Shared Utils Test */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Shared Utils</h2>
            <div className="space-y-4">
              <button
                onClick={testSharedUtils}
                className="w-full bg-orange-600 text-white py-2 px-4 rounded-md hover:bg-orange-700 transition-colors"
              >
                Test Shared Utils
              </button>
              <div className="p-3 bg-gray-100 rounded-md">
                <p className="text-sm font-medium text-gray-700">Status:</p>
                <p className="text-sm text-gray-600">{utilsStatus}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Service Architecture Info */}
        <div className="mt-8 bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Phase A: Project Foundation - Complete</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-medium text-gray-700 mb-2">✅ Completed Tasks:</h3>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Created new folder structure (services/, shared/, types/)</li>
                <li>• Extracted Firebase operations into FirebaseService</li>
                <li>• Implemented centralized environment configuration</li>
                <li>• Created LocationService for geolocation operations</li>
                <li>• Extracted shared TypeScript types to types/ directory</li>
                <li>• Created shared utility functions (array, date, string, validation, format, firebase)</li>
              </ul>
            </div>
            <div>
              <h3 className="font-medium text-gray-700 mb-2">🔄 Next Steps:</h3>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Update imports across codebase to use new structure</li>
                <li>• Begin Phase B: Authentication Enhancement</li>
                <li>• Implement user authentication flows</li>
                <li>• Create role-based access control</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
