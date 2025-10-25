// src/lib/useProfile.ts
"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { onAuthStateChanged, getIdTokenResult, User as FirebaseUser } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import {
  doc,
  getDoc,
  onSnapshot,
  DocumentData,
} from "firebase/firestore";
import { getSchoolProfile } from "./firestoreQueries";
import { FirebaseListenerManager } from "./memoryManagement";

// Debug function to verify user membership and role
async function debugUserMembership(schoolId: string, uid: string) {
  console.log(`[Debug] Checking user membership for uid: ${uid} in school: ${schoolId}`);
  
  try {
    // Check usersIndex
    const usersIndexRef = doc(db, "usersIndex", uid);
    const usersIndexSnap = await getDoc(usersIndexRef);
    console.log(`[Debug] usersIndex/${uid}:`, {
      exists: usersIndexSnap.exists(),
      data: usersIndexSnap.exists() ? usersIndexSnap.data() : null
    });

    // Check school user document
    const schoolUserRef = doc(db, "schools", schoolId, "users", uid);
    const schoolUserSnap = await getDoc(schoolUserRef);
    console.log(`[Debug] schools/${schoolId}/users/${uid}:`, {
      exists: schoolUserSnap.exists(),
      data: schoolUserSnap.exists() ? schoolUserSnap.data() : null
    });

    // Check legacy users collection
    const legacyUserRef = doc(db, "users", uid);
    const legacyUserSnap = await getDoc(legacyUserRef);
    console.log(`[Debug] users/${uid}:`, {
      exists: legacyUserSnap.exists(),
      data: legacyUserSnap.exists() ? legacyUserSnap.data() : null
    });

    // Check school profile access
    try {
      const schoolProfile = await getSchoolProfile(schoolId);
      console.log(`[Debug] School profile access successful:`, {
        schoolId,
        profile: schoolProfile
      });
    } catch (error) {
      console.error(`[Debug] School profile access failed:`, {
        schoolId,
        error,
        code: (error as any)?.code,
        message: (error as any)?.message
      });
    }

  } catch (error) {
    console.error(`[Debug] Error during user membership check:`, {
      schoolId,
      uid,
      error,
      code: (error as any)?.code,
      message: (error as any)?.message
    });
  }
}

export type UserRole = "admin" | "driver" | "supervisor" | "parent" | "superadmin";

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName?: string;
  role: UserRole;
  schoolId: string;
  schoolName?: string;
  schoolLocation?: string;
  active?: boolean;
  pending?: boolean;
  photoUrl?: string;
  phoneNumber?: string;
  supervisorMode?: boolean;
  // add other fields you store in users docs (fcmTokens, etc.)
}

type UseProfileState = {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: Error | null;
};

async function resolveSchoolId(u: FirebaseUser): Promise<string | null> {
  // Validate user object
  if (!u || !u.uid) {
    console.error(`[Profile] Invalid user object passed to resolveSchoolId:`, u);
    return null;
  }

  // Check if user has getIdToken method (Firebase user object validation)
  if (typeof u.getIdToken !== 'function') {
    console.error(`[Profile] User object missing getIdToken method:`, {
      uid: u.uid,
      email: u.email,
      methods: Object.getOwnPropertyNames(u)
    });
    return null;
  }

  console.log(`[Profile] Resolving schoolId for user ${u.uid}`);
  
  // 1) Check custom claims for superadmin role first
  try {
    console.log(`[Profile] Checking custom claims for user ${u.uid}`);
    const tokenResult = await u.getIdToken(true).then(() => u.getIdTokenResult());
    const customClaims = tokenResult.claims;
    
    console.log(`[Profile] Custom claims for user ${u.uid}:`, customClaims);
    
    // If user is superadmin, they can access any school - return a default or let them choose
    if (customClaims.role === 'superadmin' || customClaims.superadmin === true) {
      console.log(`[Profile] User ${u.uid} is superadmin, checking for schoolId in claims`);
      
      // Check if superadmin has a specific schoolId in claims
      if (customClaims.schoolId) {
        console.log(`[Profile] Using schoolId from superadmin claims: ${customClaims.schoolId}`);
        return customClaims.schoolId as string;
      }
      
      // For superadmin without specific schoolId, we'll need to handle this case
      // For now, continue to usersIndex to find their primary school
      console.log(`[Profile] Superadmin without schoolId in claims, checking usersIndex`);
    }
    
    // Check if regular user has schoolId in custom claims
    if (customClaims.schoolId) {
      console.log(`[Profile] Using schoolId from custom claims: ${customClaims.schoolId}`);
      return customClaims.schoolId as string;
    }
  } catch (err) {
    console.warn(`[Profile] Error checking custom claims for user ${u.uid}:`, err);
    // Continue to fallback methods
  }

  // 2) fallback to usersIndex/{uid}
  try {
    if (!u || !u.uid) {
      console.error(`[Profile] Cannot read usersIndex: user or uid is undefined`);
      return null;
    }
    
    const idxSnap = await getDoc(doc(db, "usersIndex", u.uid));
    if (idxSnap.exists()) {
      const data = idxSnap.data();
      const si = data?.schoolId as string | undefined;
      console.log(`[Profile] UsersIndex data:`, { uid: u.uid, data, schoolId: si });
      if (si) {
        console.log(`[Profile] Using schoolId from usersIndex: ${si}`);
        return si;
      }
    } else {
      console.log(`[Profile] No usersIndex document found for ${u.uid}`);
    }
  } catch (err) {
    console.error(`[Profile] Error reading usersIndex:`, err);
  }
  
  // 3) Fallback: read from /users/{uid} (for older data structures)
  try {
    if (!u || !u.uid) {
      console.error(`[Profile] Cannot read legacy users: user or uid is undefined`);
      return null;
    }
    
    const userSnap = await getDoc(doc(db, "users", u.uid));
    if (userSnap.exists()) {
        const data = userSnap.data();
        const schoolIdFromUserDoc = data?.schoolId as string | undefined;
        console.log(`[Profile] Legacy users data:`, { uid: u.uid, data, schoolId: schoolIdFromUserDoc });
        if(schoolIdFromUserDoc) {
          console.log(`[Profile] Using schoolId from legacy users: ${schoolIdFromUserDoc}`);
          return schoolIdFromUserDoc;
        }
    } else {
      console.log(`[Profile] No legacy users document found for ${u.uid}`);
    }
  } catch (err) {
      console.error(`[Profile] Error reading legacy users:`, err);
  }

  console.log(`[Profile] No schoolId found for user ${u.uid}`);
  return null;
}


export async function fetchProfile(u: FirebaseUser): Promise<UserProfile | null> {
  // Validate user object first
  if (!u || !u.uid) {
    console.error(`[Profile] Invalid user object passed to fetchProfile:`, u);
    return null;
  }

  const schoolId = await resolveSchoolId(u);
  console.log(`[Profile] fetchProfile for user ${u.uid}, resolved schoolId: ${schoolId}`);
  
  if (!schoolId) {
    // This is not an error, but it means we can't find a profile in a school context.
    // For a multi-school setup, this is expected if the user isn't linked yet.
    // However, for this app, we assume one school, so this implies a problem.
    console.warn(`[Profile] Could not resolve schoolId for user ${u.uid}. This may be expected in development mode.`);
    return null; // Return null instead of throwing error to prevent app crashes
  }

  // Debug user membership and access
  await debugUserMembership(schoolId, u.uid);

  // Fetch school information
  let schoolName: string | undefined;
  let schoolLocation: string | undefined;
  try {
    console.log(`[Profile] Attempting to fetch school profile for schoolId: ${schoolId}`);
    const schoolProfile = await getSchoolProfile(schoolId);
    if (schoolProfile) {
      schoolName = schoolProfile.name;
      schoolLocation = schoolProfile.city;
      console.log(`[Profile] Successfully fetched school profile:`, { schoolId, name: schoolName, city: schoolLocation });
    } else {
      console.log(`[Profile] School profile returned null for schoolId: ${schoolId}`);
    }
  } catch (error) {
    // School profile not found or error fetching, continue without school info
    console.warn(`[Profile] Could not fetch school profile for schoolId ${schoolId}:`, {
      error,
      code: (error as any)?.code,
      message: (error as any)?.message,
      userId: u.uid
    });
  }

  // Look for the user's profile within the school's subcollection first.
  const schoolUserRef = doc(db, "schools", schoolId, "users", u.uid);
  console.log(`[Profile] Attempting to fetch user profile from school path: schools/${schoolId}/users/${u.uid}`);
  
  try {
    const schoolUserSnap = await getDoc(schoolUserRef);
    if (schoolUserSnap.exists()) {
        const data = schoolUserSnap.data() as DocumentData;
        console.log(`[Profile] Successfully fetched user profile from school:`, { 
          uid: u.uid, 
          schoolId, 
          role: data.role, 
          active: data.active,
          pending: data.pending 
        });
        return {
          uid: u.uid,
          email: u.email,
          displayName: data.displayName ?? u.displayName ?? undefined,
          role: data.role as UserRole,
          schoolId: schoolId,
          schoolName,
          schoolLocation,
          active: data.active,
          pending: data.pending,
          photoUrl: data.photoUrl,
          phoneNumber: data.phoneNumber,
          supervisorMode: data.supervisorMode,
        };
    } else {
      console.log(`[Profile] No user profile found in school path: schools/${schoolId}/users/${u.uid}`);
    }
  } catch (error) {
    console.error(`[Profile] Error fetching user profile from school path:`, {
      error,
      code: (error as any)?.code,
      message: (error as any)?.message,
      path: `schools/${schoolId}/users/${u.uid}`,
      userId: u.uid,
      schoolId
    });
  }
  
  // Fallback to the root users collection
  const rootUserRef = doc(db, "users", u.uid);
  const rootUserSnap = await getDoc(rootUserRef);
  if (rootUserSnap.exists()) {
      const data = rootUserSnap.data() as DocumentData;
       return {
        uid: u.uid,
        email: u.email,
        displayName: data.displayName ?? u.displayName ?? undefined,
        role: data.role as UserRole,
        schoolId: schoolId,
        schoolName,
        schoolLocation,
        active: data.active,
        pending: data.pending,
        photoUrl: data.photoUrl,
        phoneNumber: data.phoneNumber,
        supervisorMode: data.supervisorMode,
      };
  }

  throw new Error(`User document not found for uid ${u.uid} in school ${schoolId} or at the root.`);
}

const profileCache = new Map<string, UserProfile>();

export function useProfile() {
  const [state, setState] = useState<UseProfileState>({
    user: null,
    profile: null,
    loading: true,
    error: null,
  });

  // Firebase listener manager for memory management
  const listenerManager = useMemo(() => new FirebaseListenerManager(), []);

  useEffect(() => {
    let profileUnsubscribe: (() => void) | null = null;

    const authUnsubscribe = onAuthStateChanged(auth, async (u) => {
      // Clean up previous profile subscription
      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }

      if (!u) {
        setState({ user: null, profile: null, loading: false, error: null });
        return;
      }

      setState(prev => ({ ...prev, user: u, loading: true, error: null }));

      try {
        // Resolve schoolId using custom claims and fallback methods
        const schoolId = await resolveSchoolId(u);
        if (!schoolId) {
          console.warn(`[Profile] Could not resolve schoolId for user ${u.uid}. Setting profile to null.`);
          setState(prev => ({ ...prev, profile: null, loading: false, error: null }));
          return;
        }

        // Fetch school information once
        let schoolName: string | undefined;
        let schoolLocation: string | undefined;
        try {
          const schoolProfile = await getSchoolProfile(schoolId);
          if (schoolProfile) {
            schoolName = schoolProfile.name;
            schoolLocation = schoolProfile.city;
          }
        } catch (error) {
          console.warn(`Could not fetch school profile for schoolId ${schoolId}:`, error);
        }

        // Subscribe to the school-scoped user document with memory management
        const schoolUserRef = doc(db, "schools", schoolId, "users", u.uid);
        profileUnsubscribe = listenerManager.addListener(
          `profile-${u.uid}`,
          schoolUserRef,
          (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data() as DocumentData;
              const profile: UserProfile = {
                uid: u.uid,
                email: u.email,
                displayName: data.displayName ?? u.displayName ?? undefined,
                role: data.role as UserRole,
                schoolId: schoolId,
                schoolName,
                schoolLocation,
                active: data.active,
                pending: data.pending,
                photoUrl: data.photoUrl,
                phoneNumber: data.phoneNumber,
                supervisorMode: data.supervisorMode,
              };
              profileCache.set(u.uid, profile);
              setState(prev => ({ ...prev, profile, loading: false, error: null }));
            } else {
              // Document doesn't exist, try fallback to root users collection
              const rootUserRef = doc(db, "users", u.uid);
              getDoc(rootUserRef).then((rootUserSnap) => {
                if (rootUserSnap.exists()) {
                  const data = rootUserSnap.data() as DocumentData;
                  const profile: UserProfile = {
                    uid: u.uid,
                    email: u.email,
                    displayName: data.displayName ?? u.displayName ?? undefined,
                    role: data.role as UserRole,
                    schoolId: schoolId,
                    schoolName,
                    schoolLocation,
                    active: data.active,
                    pending: data.pending,
                    photoUrl: data.photoUrl,
                    phoneNumber: data.phoneNumber,
                    supervisorMode: data.supervisorMode,
                  };
                  profileCache.set(u.uid, profile);
                  setState(prev => ({ ...prev, profile, loading: false, error: null }));
                } else {
                  const error = new Error(`User document not found for uid ${u.uid} in school ${schoolId} or at the root.`);
                  setState(prev => ({ ...prev, profile: null, loading: false, error }));
                }
              }).catch((err) => {
                setState(prev => ({ ...prev, profile: null, loading: false, error: err }));
              });
            }
          },
          (error) => {
            setState(prev => ({ ...prev, profile: null, loading: false, error }));
          }
        );
      } catch (err: any) {
        setState(prev => ({ ...prev, profile: null, loading: false, error: err }));
      }
    });

    return () => {
      authUnsubscribe();
      if (profileUnsubscribe) {
        profileUnsubscribe();
      }
      // Clean up all Firebase listeners
      listenerManager.cleanup();
    };
  }, [listenerManager]);

  const refresh = useCallback(async () => {
    profileCache.delete(auth.currentUser?.uid || '');
    await auth.currentUser?.getIdToken(true); // Force refresh token to get new claims
    // The onSnapshot subscription will automatically pick up any changes
  }, []);
  
  const setProfile = useCallback((profile: UserProfile) => {
    if (state.user) {
        profileCache.set(state.user.uid, profile);
        setState(prev => ({...prev, profile}));
    }
  }, [state.user]);

  const setError = useCallback((error: Error | null) => {
    setState(prev => ({...prev, error}));
  }, []);

  return useMemo(() => ({
    user: state.user,
    profile: state.profile,
    loading: state.loading,
    error: state.error,
    refresh,
    setProfile, // used by SharedAccessGuard
    setError, // used by SharedAccessGuard
  }), [state, refresh, setProfile, setError]);
}