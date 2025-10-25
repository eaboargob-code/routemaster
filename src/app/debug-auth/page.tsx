'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/shared/contexts/AuthContext';
import { getIdTokenResult } from 'firebase/auth';
import { canAccessSuperAdmin } from '@/lib/roles';

export default function DebugAuthPage(): JSX.Element {
  const { user, profile, loading, error } = useAuth();
  const [customClaims, setCustomClaims] = useState<any>(null);
  const [tokenLoading, setTokenLoading] = useState(false);

  useEffect(() => {
    if (user) {
      setTokenLoading(true);
      getIdTokenResult(user, true)
        .then((result) => {
          setCustomClaims(result.claims);
        })
        .catch((err) => {
          console.error('Error getting token:', err);
        })
        .finally(() => {
          setTokenLoading(false);
        });
    }
  }, [user]);

  const superAdminAccess = canAccessSuperAdmin(profile);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">Authentication Debug Page</h1>
      
      <div className="grid gap-6">
        {/* Firebase Auth State */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Firebase Auth State</h2>
          {loading ? (
            <p>Loading auth state...</p>
          ) : error ? (
            <p className="text-red-600">Auth Error: {error.message}</p>
          ) : user ? (
            <div className="space-y-2">
              <p><strong>UID:</strong> {user.uid}</p>
              <p><strong>Email:</strong> {user.email}</p>
              <p><strong>Email Verified:</strong> {user.emailVerified ? 'Yes' : 'No'}</p>
              <p><strong>Display Name:</strong> {user.displayName || 'None'}</p>
            </div>
          ) : (
            <p>No user authenticated</p>
          )}
        </div>

        {/* Custom Claims */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Firebase Custom Claims</h2>
          {tokenLoading ? (
            <p>Loading token...</p>
          ) : customClaims ? (
            <pre className="bg-gray-100 p-4 rounded text-sm overflow-auto">
              {JSON.stringify(customClaims, null, 2)}
            </pre>
          ) : (
            <p>No custom claims or not authenticated</p>
          )}
        </div>

        {/* Profile Data */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Profile Data</h2>
          {loading ? (
            <p>Loading profile...</p>
          ) : error ? (
            <p className="text-red-600">Profile Error: {error.message}</p>
          ) : profile ? (
            <div className="space-y-2">
              <p><strong>UID:</strong> {profile.uid}</p>
              <p><strong>Email:</strong> {profile.email}</p>
              <p><strong>Role:</strong> {profile.role}</p>
              <p><strong>School ID:</strong> {profile.schoolId}</p>
              <p><strong>School Name:</strong> {profile.schoolName}</p>
              <p><strong>Active:</strong> {profile.active ? 'Yes' : 'No'}</p>
              <p><strong>Pending:</strong> {profile.pending ? 'Yes' : 'No'}</p>
            </div>
          ) : (
            <p>No profile data</p>
          )}
        </div>

        {/* SuperAdmin Access Check */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">SuperAdmin Access Check</h2>
          <p><strong>Can Access SuperAdmin:</strong> {superAdminAccess ? 'Yes' : 'No'}</p>
          
          {/* Feature Flags */}
          <div className="mt-4">
            <h3 className="font-semibold">Feature Flags:</h3>
            <p><strong>NEXT_PUBLIC_FEATURE_SUPER_ADMIN:</strong> {process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN}</p>
            <p><strong>NEXT_PUBLIC_FEATURE_SUPER_ADMIN_WRITES:</strong> {process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN_WRITES}</p>
          </div>
        </div>

        {/* Raw Data */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Raw Data</h2>
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold">User Object:</h3>
              <pre className="bg-gray-100 p-4 rounded text-sm overflow-auto">
                {user ? JSON.stringify({
                  uid: user.uid,
                  email: user.email,
                  emailVerified: user.emailVerified,
                  displayName: user.displayName,
                  photoURL: user.photoURL,
                  phoneNumber: user.phoneNumber,
                }, null, 2) : 'null'}
              </pre>
            </div>
            
            <div>
              <h3 className="font-semibold">Profile Object:</h3>
              <pre className="bg-gray-100 p-4 rounded text-sm overflow-auto">
                {profile ? JSON.stringify(profile, null, 2) : 'null'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
