'use client';

import React, { useEffect, useState } from 'react';
import { useProfile } from '@/lib/useProfileSimple';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { User } from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getRouteById } from '@/lib/firestoreQueries';
import { Bus, Route as RouteIcon } from 'lucide-react';

export default function DriverProfilePage(): JSX.Element {
  const { user, profile, loading: profileLoading } = useProfile();
  const [isDark, setIsDark] = useState<boolean>(false);
  
  interface BusDoc {
    id: string;
    busCode: string;
    plate?: string;
    assignedRouteId?: string;
    schoolId: string;
  }
  
  interface RouteInfo {
    id: string;
    name: string;
    schoolId: string;
  }
  
  const [bus, setBus] = useState<BusDoc | null>(null);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  
  useEffect(() => {
    const load = async () => {
      if (!user?.uid || !profile?.schoolId) return;
      const busQ = query(
        collection(db, 'schools', profile.schoolId, 'buses'),
        where('driverId', '==', user.uid),
        limit(1),
      );
      const busSnap = await getDocs(busQ);
      if (busSnap.empty) {
        setBus(null);
        setRoute(null);
        return;
      }
      const foundBus = {
        id: busSnap.docs[0].id,
        ...busSnap.docs[0].data(),
      } as BusDoc;
      setBus(foundBus);
      if (foundBus.assignedRouteId) {
        const routeData = await getRouteById(profile.schoolId, foundBus.assignedRouteId);
        setRoute(routeData ? (routeData as RouteInfo) : null);
      } else {
        setRoute(null);
      }
    };
    load();
  }, [user?.uid, profile?.schoolId]);
  // Initialize theme from localStorage or system preference
  useEffect(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('theme') : null;
      const systemPrefersDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const defaultDark = saved ? saved === 'dark' : systemPrefersDark;
      setIsDark(defaultDark);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', defaultDark);
      }
    } catch {}
  }, []);

  // Apply theme on change and persist
  useEffect(() => {
    try {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', isDark);
      }
      if (typeof window !== 'undefined') {
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
      }
    } catch {}
  }, [isDark]);

  if (profileLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-20 w-20 rounded-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!profile) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Access Denied</AlertTitle>
        <AlertDescription>
          You don't have permission to access this page.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">My Profile</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Driver Profile</CardTitle>
          <CardDescription>
            Your profile information is managed by the school administrator.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Appearance / Theme */}
          <div className="space-y-2">
            <Label htmlFor="theme-switch">Appearance</Label>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div className="space-y-0.5">
                <div className="text-sm font-medium">Dark mode</div>
                <div className="text-xs text-muted-foreground">Toggle app theme. Persisted to this device.</div>
              </div>
              <Switch id="theme-switch" checked={isDark} onCheckedChange={setIsDark} aria-label="Toggle dark mode" />
            </div>
          </div>

          {/* Profile Photo Section */}
          <div className="space-y-4">
            <Label>Profile Photo</Label>
            <div className="flex items-center gap-4">
              <Avatar className="h-20 w-20">
                <AvatarImage 
                  src={profile.photoUrl} 
                  alt={profile.displayName || 'Profile'} 
                />
                <AvatarFallback>
                  <User className="h-8 w-8" />
                </AvatarFallback>
              </Avatar>
            </div>
          </div>

          {/* Profile Information */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Display Name</Label>
              <p className="text-sm py-2 px-3 bg-muted rounded-md">
                {profile.displayName || 'Not set'}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Email</Label>
              <p className="text-sm py-2 px-3 bg-muted rounded-md">
                {profile.email}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Phone Number</Label>
              <p className="text-sm py-2 px-3 bg-muted rounded-md">
                {profile.phoneNumber || 'Not set'}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Role</Label>
              <p className="text-sm py-2 px-3 bg-muted rounded-md capitalize">
                {profile.role}
              </p>
            </div>
          </div>

          <Alert>
            <AlertTitle>Note</AlertTitle>
            <AlertDescription>
              To update your profile information or photo, please contact your school administrator.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Vehicle & Route</CardTitle>
          <CardDescription>Your assigned bus and route details.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Bus Information */}
            <div className="border p-4 rounded-lg space-y-3">
              <div className="flex items-center gap-2">
                <Bus className="h-5 w-5 text-blue-600" />
                <h3 className="font-semibold">Your Bus</h3>
              </div>
              {bus ? (
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Code:</span>
                    <span className="font-medium">{bus.busCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Plate:</span>
                    <span className="font-medium">{bus.plate || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Capacity:</span>
                    <span className="font-medium">{(bus as any).capacity || 'N/A'} seats</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Status:</span>
                    <span className={`font-medium ${((bus as any).active ? 'text-green-600' : 'text-red-600')}`}>
                      {(bus as any).active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No bus assigned</p>
              )}
            </div>
  
            {/* Route Information */}
            <div className="border p-4 rounded-lg space-y-3">
              <div className="flex items-center gap-2">
                <RouteIcon className="h-5 w-5 text-green-600" />
                <h3 className="font-semibold">Your Route</h3>
              </div>
              {route ? (
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Name:</span>
                    <span className="font-medium">{route.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Stops:</span>
                    <span className="font-medium">{(route as any).stops?.length || 0} stops</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Status:</span>
                    <span className={`font-medium ${((route as any).active ? 'text-green-600' : 'text-red-600')}`}>
                      {(route as any).active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No route assigned</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
