'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useProfile } from '@/lib/useProfileSimple';
import { canAccessSuperAdmin } from '@/lib/roles';
import { Button } from '@/components/ui/button';
import { LogOut, Crown, ShieldAlert } from 'lucide-react';
import { featureFlags } from '@/config/featureFlags';
import { PageErrorBoundary } from '@/components/ErrorBoundary';

interface SuperAdminGuardProps {
  children: ReactNode;
}

export function SuperAdminGuard({ children }: SuperAdminGuardProps) {
  const router = useRouter();
  const { profile, loading, error } = useProfile();

  useEffect(() => {
    console.log('[SuperAdminGuard] State:', {
      loading,
      error,
      profile,
      featureFlags: featureFlags.superAdmin,
      canAccess: canAccessSuperAdmin(profile),
    });

    // If feature is disabled, redirect to admin
    if (!featureFlags.superAdmin) {
      console.log('[SuperAdminGuard] Feature disabled, redirecting to admin');
      router.push('/admin');
      return;
    }

    // If user doesn't have superadmin access, redirect to admin
    if (!loading && !canAccessSuperAdmin(profile)) {
      console.log('[SuperAdminGuard] Access denied, redirecting to admin');
      router.push('/admin');
    }
  }, [profile, loading, router]);

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      router.push('/');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  // Show loading state
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <Crown className="mx-auto h-12 w-12 animate-pulse text-yellow-500" />
          <p className="mt-2 text-sm text-muted-foreground">
            Verifying SuperAdmin access...
          </p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-destructive" />
          <h1 className="mt-4 text-2xl font-bold">Authentication Error</h1>
          <p className="mt-2 text-muted-foreground">
            Unable to verify your identity. Please try signing in again.
          </p>
          <Button onClick={handleSignOut} className="mt-4">
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  // Show access denied if feature is disabled
  if (!featureFlags.superAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-bold">Feature Disabled</h1>
          <p className="mt-2 text-muted-foreground">
            SuperAdmin features are currently disabled.
          </p>
          <Button onClick={() => router.push('/admin')} className="mt-4">
            Go to Admin Dashboard
          </Button>
        </div>
      </div>
    );
  }

  // Show access denied if user doesn't have superadmin access
  if (!canAccessSuperAdmin(profile)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-destructive" />
          <h1 className="mt-4 text-2xl font-bold">Access Denied</h1>
          <p className="mt-2 text-muted-foreground">
            You don't have permission to access SuperAdmin features.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Please sign in with a SuperAdmin account.
          </p>
          <div className="mt-4 space-x-2">
            <Button onClick={() => router.push('/admin')} variant="outline">
              Go to Admin Dashboard
            </Button>
            <Button onClick={handleSignOut}>
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Render children wrapped with page-level error boundary if all checks pass
  return (
    <PageErrorBoundary>
      {children}
    </PageErrorBoundary>
  );
}
