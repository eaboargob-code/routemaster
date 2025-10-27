// Simplified useProfile hook without blocking operations
'use client';

import { useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';

export type UserRole = 'admin' | 'driver' | 'supervisor' | 'parent' | 'superadmin';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName?: string;
  role: UserRole;
  schoolId: string;
  schoolName?: string;
  schoolLocation?: string;
  active: boolean;
  pending: boolean;
  photoUrl?: string;
  phoneNumber?: string;
  supervisorMode: boolean;
}

interface UseProfileState {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: Error | null;
}

export function useProfile() {
  const [state, setState] = useState<UseProfileState>({
    user: null,
    profile: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    console.log('[useProfileSimple] Setting up auth listener');
    
    let profileUnsubscribe: (() => void) | null = null;
    
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log('[useProfileSimple] Auth state changed:', user?.uid);
      
      // Clean up previous profile listener
      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }
      
      if (!user) {
        setState({
          user: null,
          profile: null,
          loading: false,
          error: null,
        });
        return;
      }

      setState(prev => ({ ...prev, user, loading: true, error: null }));

      try {
        // Simple profile resolution - just check usersIndex
        const usersIndexRef = doc(db, 'usersIndex', user.uid);
        const usersIndexSnap = await getDoc(usersIndexRef);
        
        if (usersIndexSnap.exists()) {
          const indexData = usersIndexSnap.data();
          console.log('[useProfileSimple] Found user in usersIndex:', indexData);
          
          const baseProfile: UserProfile = {
            uid: user.uid,
            email: user.email,
            displayName: indexData.displayName || user.displayName || undefined,
            role: indexData.role || 'parent', // Default to parent
            schoolId: indexData.schoolId || 'default',
            schoolName: indexData.schoolName || 'Unknown School',
            active: indexData.active !== false, // Default to true
            pending: indexData.pending === true, // Default to false
            photoUrl: indexData.photoUrl,
            phoneNumber: indexData.phoneNumber,
            supervisorMode: false,
          };

          // Set up real-time listener for the user's profile document in the school collection
          if (indexData.schoolId) {
            const userProfileRef = doc(db, 'schools', indexData.schoolId, 'users', user.uid);
            profileUnsubscribe = onSnapshot(userProfileRef, (profileSnap) => {
              const profileData = profileSnap.exists() ? profileSnap.data() : {};
              console.log('[useProfileSimple] Profile document updated:', profileData);
              
              const updatedProfile: UserProfile = {
                ...baseProfile,
                supervisorMode: profileData.supervisorMode || false,
                // Merge any other profile fields that might be updated
                ...profileData,
                // Ensure core fields from usersIndex are preserved
                uid: user.uid,
                email: user.email,
                role: indexData.role || 'parent',
                schoolId: indexData.schoolId || 'default',
                schoolName: indexData.schoolName || 'Unknown School',
              };

              setState({
                user,
                profile: updatedProfile,
                loading: false,
                error: null,
              });
            }, (error) => {
              console.error('[useProfileSimple] Error listening to profile document:', error);
              // Fall back to base profile without real-time updates
              setState({
                user,
                profile: baseProfile,
                loading: false,
                error: null,
              });
            });
          } else {
            // No schoolId, use base profile
            setState({
              user,
              profile: baseProfile,
              loading: false,
              error: null,
            });
          }
        } else {
          console.log('[useProfileSimple] User not found in usersIndex, creating basic profile');
          
          // Create a basic profile for users not in the system
          const basicProfile: UserProfile = {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || undefined,
            role: 'parent',
            schoolId: 'default',
            schoolName: 'Default School',
            active: true,
            pending: true, // Mark as pending since they're not in the system
            supervisorMode: false,
          };

          setState({
            user,
            profile: basicProfile,
            loading: false,
            error: null,
          });
        }
      } catch (error) {
        console.error('[useProfileSimple] Error loading profile:', error);
        setState(prev => ({
          ...prev,
          loading: false,
          error: error as Error,
        }));
      }
    });

    return () => {
      console.log('[useProfileSimple] Cleaning up auth listener');
      if (profileUnsubscribe) {
        profileUnsubscribe();
      }
      unsubscribe();
    };
  }, []);

  return state;
}

// Simplified fetchProfile function for compatibility
export async function fetchProfile(user: FirebaseUser): Promise<UserProfile | null> {
  if (!user) {
    console.error('[fetchProfile] Invalid user object passed');
    return null;
  }

  try {
    console.log('[fetchProfile] Fetching profile for user:', user.uid);
    
    // Simple profile resolution - just check usersIndex
    const usersIndexRef = doc(db, 'usersIndex', user.uid);
    const usersIndexSnap = await getDoc(usersIndexRef);
    
    if (usersIndexSnap.exists()) {
      const indexData = usersIndexSnap.data();
      console.log('[fetchProfile] Found user in usersIndex:', indexData);
      
      return {
        uid: user.uid,
        email: user.email,
        displayName: indexData.displayName || user.displayName || undefined,
        role: indexData.role || 'parent',
        schoolId: indexData.schoolId || 'default',
        schoolName: indexData.schoolName || 'Unknown School',
        active: indexData.active !== false,
        pending: indexData.pending === true,
        photoUrl: indexData.photoUrl,
        phoneNumber: indexData.phoneNumber,
        supervisorMode: false,
      };
    } else {
      console.log('[fetchProfile] User not found in usersIndex, creating basic profile');
      
      return {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || undefined,
        role: 'parent',
        schoolId: 'default',
        schoolName: 'Default School',
        active: true,
        pending: true,
        supervisorMode: false,
      };
    }
  } catch (error) {
    console.error('[fetchProfile] Error loading profile:', error);
    return null;
  }
}