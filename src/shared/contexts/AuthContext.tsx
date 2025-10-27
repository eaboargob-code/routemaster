'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User as FirebaseUser, onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useProfile, UserProfile, UserRole } from '@/lib/useProfileSimple';

export interface AuthContextType {
  // Authentication state
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: Error | null;
  
  // Authentication methods
  signOut: () => Promise<void>;
  refreshProfile: () => void;
  
  // Role checking utilities
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  isAuthenticated: boolean;
  
  // Permission checking
  canAccess: (requiredRoles: UserRole[]) => boolean;
  isAdmin: boolean;
  isDriver: boolean;
  isSupervisor: boolean;
  isParent: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  
  // Use the existing useProfile hook for profile management
  const { profile, loading: profileLoading, error } = useProfile();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });

    return unsubscribe;
  }, []);

  const signOut = async (): Promise<void> => {
    try {
      await firebaseSignOut(auth);
      setUser(null);
    } catch (error) {
      console.error('Error signing out:', error);
      throw error;
    }
  };

  const refreshProfile = (): void => {
    // Force refresh by triggering auth state change
    if (user) {
      user.getIdToken(true);
    }
  };

  const hasRole = (role: UserRole): boolean => {
    return profile?.role === role;
  };

  const hasAnyRole = (roles: UserRole[]): boolean => {
    return profile ? roles.includes(profile.role) : false;
  };

  const canAccess = (requiredRoles: UserRole[]): boolean => {
    return hasAnyRole(requiredRoles);
  };

  const isAuthenticated = !!user && !!profile;
  const loading = authLoading || profileLoading;

  const contextValue: AuthContextType = {
    user,
    profile,
    loading,
    error,
    signOut,
    refreshProfile,
    hasRole,
    hasAnyRole,
    isAuthenticated,
    canAccess,
    isAdmin: hasRole('admin'),
    isDriver: hasRole('driver'),
    isSupervisor: hasRole('supervisor'),
    isParent: hasRole('parent'),
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Higher-order component for protecting routes
export interface WithAuthProps {
  requiredRoles?: UserRole[];
  fallbackPath?: string;
  loadingComponent?: ReactNode;
  unauthorizedComponent?: ReactNode;
}

export function withAuth<P extends object>(
  Component: React.ComponentType<P>,
  options: WithAuthProps = {},
) {
  const {
    requiredRoles = [],
    fallbackPath = '/login',
    loadingComponent = <div>Loading...</div>,
    unauthorizedComponent = <div>Unauthorized</div>,
  } = options;

  return function AuthenticatedComponent(props: P) {
    const { isAuthenticated, canAccess, loading } = useAuth();

    if (loading) {
      return <>{loadingComponent}</>;
    }

    if (!isAuthenticated) {
      if (typeof window !== 'undefined') {
        window.location.href = fallbackPath;
      }
      return null;
    }

    if (requiredRoles.length > 0 && !canAccess(requiredRoles)) {
      return <>{unauthorizedComponent}</>;
    }

    return <Component {...props} />;
  };
}