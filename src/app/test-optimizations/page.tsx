'use client';

// Development Testing Page for Route Optimization
// This page provides a simple interface to test the route optimization algorithms
// with mock data to ensure the optimization functions work correctly.

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

// Using old working optimization approach
import { 
  optimizeRouteWithDriverLocation,
  calculateDistance,
  type StudentLocation,
  type DriverLocation,
  type SchoolLocation,
} from '@/lib/routeOptimization';

// Mock data for old optimization approach
const mockStudents: StudentLocation[] = [
  { id: 'student1', name: 'Alice Johnson', latitude: 40.7158, longitude: -74.0090, status: 'pending' },
  { id: 'student2', name: 'Bob Smith', latitude: 40.7098, longitude: -74.0030, status: 'pending' },
  { id: 'student3', name: 'Carol Davis', latitude: 40.7148, longitude: -74.0020, status: 'pending' },
  { id: 'student4', name: 'David Wilson', latitude: 40.7108, longitude: -74.0080, status: 'pending' },
];

const mockDriverLocation: DriverLocation = {
  latitude: 40.7128,
  longitude: -74.0060,
};

const mockSchoolLocation: SchoolLocation = {
  latitude: 40.7200,
  longitude: -74.0100,
};

export default function TestOptimizationsPage(): JSX.Element {
  const [result, setResult] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const testRouteOptimization = () => {
    setIsLoading(true);
    setResult('Testing route optimization...');
    
    try {
      console.log('Testing route optimization with old approach...');
      
      // Use the old, simple optimization function
      const optimizedStops = optimizeRouteWithDriverLocation(
        mockStudents,
        mockDriverLocation,
        mockSchoolLocation,
      );
      
      console.log('Optimization completed:', optimizedStops);
      
      const totalDistance = optimizedStops.reduce((sum, stop) => sum + stop.distanceFromSchool, 0);
      
      setResult(`✅ Route optimized successfully! 
${optimizedStops.length} stops processed
Total distance: ${totalDistance.toFixed(2)}km

Optimized route order:
${optimizedStops.map((stop, index) => 
    `${index + 1}. ${stop.student.name} (${stop.distanceFromSchool.toFixed(2)}km from school)`,
  ).join('\n')}`);
      
    } catch (error) {
      console.error('Route optimization error:', error);
      setResult(`❌ Route optimization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle>Route Optimization Test</CardTitle>
            <CardDescription>
              Testing the old, working route optimization approach
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="font-semibold mb-2">Test Data:</h3>
              <div className="text-sm text-gray-600 space-y-1">
                <p><strong>Driver Location:</strong> {mockDriverLocation.latitude}, {mockDriverLocation.longitude}</p>
                <p><strong>School Location:</strong> {mockSchoolLocation.latitude}, {mockSchoolLocation.longitude}</p>
                <p><strong>Students:</strong></p>
                <ul className="ml-4 space-y-1">
                  {mockStudents.map(student => (
                    <li key={student.id}>
                      {student.name}: {student.latitude}, {student.longitude}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            
            <Button 
              onClick={testRouteOptimization} 
              disabled={isLoading}
              className="w-full"
            >
              {isLoading ? 'Testing...' : 'Test Route Optimization'}
            </Button>
            
            {result && (
              <div className="mt-4 p-4 bg-gray-100 rounded-lg">
                <pre className="whitespace-pre-wrap text-sm">{result}</pre>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
