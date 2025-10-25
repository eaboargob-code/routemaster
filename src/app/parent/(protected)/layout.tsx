

"use client";

import * as React from "react";
import { useEffect, useState, type ReactNode, useCallback } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { useProfile } from "@/lib/useProfileSimple";
import { Button } from "@/components/ui/button";
import { LogOut, ShieldAlert, HeartHandshake, Bell } from "lucide-react";
import { DebugBanner } from "@/app/admin/components/DebugBanner";
import { onForegroundNotification, logBell, registerParentFcmToken } from "@/lib/notifications";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { collection, onSnapshot, query, orderBy, limit, Timestamp, writeBatch, doc, serverTimestamp } from "firebase/firestore";
import { formatRelative } from "@/lib/utils";
import { scol, sdoc } from "@/lib/schoolPath";

export interface Notification {
    id: string;
    title: string;
    body: string;
    createdAt: Timestamp;
    read: boolean;
    data?: {
      kind?: "passengerStatus",
      studentName?: string;
      studentId?: string;
      status?: string;
    }
}

// --- useInbox Hook ---
function useInbox() {
  const { user, profile } = useProfile();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.uid) return;

    console.log("[Inbox] Setting up school-scoped inbox listener", {
      userId: user.uid,
      profileSchoolId: profile?.schoolId,
      profileRole: profile?.role,
    });

    // Only read from school-scoped path. If no schoolId, show empty.
    if (!profile?.schoolId) {
      console.warn("[Inbox] No schoolId on profile; skipping inbox attach.");
      setItems([]);
      setUnreadCount(0);
      return;
    }

    const baseSchool = scol(profile.schoolId, `users/${user.uid}/inbox`);
    const qSchool = query(baseSchool, orderBy("createdAt", "desc"), limit(25));
    console.log(`[Inbox] Attaching school-scoped listener: schools/${profile.schoolId}/users/${user.uid}/inbox`);

    const unsub = onSnapshot(
      qSchool,
      (snap) => {
        const rows: Notification[] = [];
        snap.forEach((d) => rows.push({ id: d.id, ...(d.data() as any) }));
        setItems(rows);
        setUnreadCount(rows.filter((r) => !r.read).length);
      },
      (err) => {
        console.error(`[Inbox] School listener error:`, err);
      }
    );

    return () => {
      unsub?.();
    };
  }, [user?.uid, profile?.schoolId]);

  const handleMarkAsRead = useCallback(async () => {
    if (!user?.uid) return;
    
    // This can fail if profile.schoolId is not available, so we check.
    const schoolPath = profile?.schoolId ? sdoc(profile.schoolId, `users/${user.uid}/inbox`, "_dummy").parent : null;
    const rootPath = collection(db, "users", user.uid, "inbox");

    const bases = [schoolPath, rootPath].filter(Boolean);

    const toMark = items.filter((i) => !i.read).slice(0, 25);
    if (toMark.length === 0) return;

    // try both branches; whichever exists will succeed
    for (const base of bases) {
      if (!base) continue;
      try {
        const batch = writeBatch(db);
        toMark.forEach((n) => batch.update(doc(base, n.id), { read: true, readAt: serverTimestamp() }));
        await batch.commit();
        break; // Success, no need to try the other path
      } catch (_) {
        // This might fail if the collection path is wrong (e.g., trying school path when user doc is at root).
        // The loop will then try the next path.
      }
    }
  }, [items, user?.uid, profile?.schoolId]);

  return { items, unreadCount, handleMarkAsRead };
}


function Header({ notifications, unreadCount, onMarkAsRead }: { notifications: Notification[], unreadCount: number, onMarkAsRead: () => void }) {
    const router = useRouter();
    const handleLogout = async () => {
        await signOut(auth);
        router.push("/parent/login");
    };

    return (
         <header className="sticky top-0 flex h-16 items-center gap-4 border-b bg-background px-4 md:px-6 z-50">
            <nav className="hidden flex-col gap-6 text-lg font-medium md:flex md:flex-row md:items-center md:gap-5 md:text-sm lg:gap-6">
                <a href="/parent" className="flex items-center gap-2 text-lg font-semibold md:text-base">
                    <HeartHandshake className="h-6 w-6 text-primary" />
                    <span className="font-bold">RouteMaster Parent</span>
                </a>
            </nav>
             <div className="flex w-full items-center gap-4 md:ml-auto md:gap-2 lg:gap-4">
                <div className="ml-auto flex-1 sm:flex-initial" />
                 <DropdownMenu onOpenChange={(open) => { if (open) onMarkAsRead() }}>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="relative">
                            <Bell className="h-5 w-5" />
                            {unreadCount > 0 && (
                                <Badge className="absolute -top-1 -right-1 h-5 min-w-5 justify-center rounded-full p-1 text-xs">
                                    {unreadCount}
                                </Badge>
                            )}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-80">
                        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {notifications.length > 0 ? (
                            <>
                                {notifications.map(n => {
                                     return (
                                     <DropdownMenuItem key={n.id} className="flex-col items-start gap-1 whitespace-normal">
                                        <div className={`font-semibold ${!n.read ? '' : 'text-muted-foreground'}`}>{n.title}</div>
                                        <div className={`text-sm ${!n.read ? 'text-muted-foreground' : 'text-muted-foreground/80'}`}>
                                            {n.body}
                                        </div>
                                        <div className="text-xs text-muted-foreground/80 mt-1">{formatRelative(n.createdAt)}</div>
                                    </DropdownMenuItem>
                                     )
                                })}
                            </>
                        ) : (
                            <DropdownMenuItem disabled>No new notifications</DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
                <Button onClick={handleLogout} variant="outline" size="sm">
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                </Button>
            </div>
        </header>
    )
}

function LoadingScreen() {
    return (
        <div className="flex h-screen w-full items-center justify-center bg-background">
            <div className="flex flex-col items-center gap-4">
                <svg className="animate-spin h-8 w-8 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <p className="text-muted-foreground">Verifying access...</p>
            </div>
        </div>
    );
}

function AccessDeniedScreen({ message, details }: { message: string, details?: string }) {
     const router = useRouter();
     return (
         <div className="flex h-screen w-full items-center justify-center bg-background">
            <div className="flex flex-col items-center gap-4 text-center p-4 max-w-md mx-auto">
                <ShieldAlert className="h-12 w-12 text-destructive" />
                <h1 className="text-2xl font-bold text-destructive">{message}</h1>
                <p className="text-muted-foreground">
                    {details || "Please contact your administrator if you believe this is an error."}
                </p>
                <div className="flex gap-4 mt-4">
                    <Button onClick={() => signOut(auth).then(() => router.push('/parent/login'))}>Parent Login</Button>
                    <Button variant="outline" onClick={() => signOut(auth).then(() => router.push('/login'))}>Admin Login</Button>
                </div>
            </div>
        </div>
     )
}

export function ParentGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, profile, loading: profileLoading, error } = useProfile();
  const { toast } = useToast();
  const { items: notifications, unreadCount, handleMarkAsRead } = useInbox();
  
  useEffect(() => {
    if (user?.uid && profile?.schoolId) {
      (async () => {
        try {
          await registerParentFcmToken(user.uid, profile.schoolId);
          console.log("[ParentGuard] FCM token registered successfully");
        } catch (error) {
          console.error("[ParentGuard] FCM token registration failed:", error);
          
          // If registration fails due to push service error, try again after a delay
          const errorMessage = error?.toString() || '';
          if (errorMessage.includes('push service error') || errorMessage.includes('Registration failed')) {
            console.log("[ParentGuard] Scheduling FCM token re-registration in 5 seconds...");
            setTimeout(async () => {
              try {
                await registerParentFcmToken(user.uid, profile.schoolId);
                console.log("[ParentGuard] FCM token re-registration successful");
              } catch (retryError) {
                console.error("[ParentGuard] FCM token re-registration failed:", retryError);
              }
            }, 5000);
          }
        }
      })();
    }
  }, [user?.uid, profile?.schoolId]);
  
  useEffect(() => {
    if (!profileLoading && !user) {
        router.replace("/parent/login");
    }
  }, [user, profileLoading, router]);

  useEffect(() => {
    if (!user?.uid || !profile?.schoolId) return;

    console.log("[ParentGuard] Setting up FCM foreground notification handler", {
      userId: user.uid,
      schoolId: profile.schoolId
    });

    let lastNotificationTime = Date.now();
    let healthCheckInterval: NodeJS.Timeout;

    const unsubscribe = onForegroundNotification(async (notification) => {
        console.log("[ParentGuard] Received FCM notification:", notification);
        lastNotificationTime = Date.now();
        
        // Determine notification type and styling based on unified data structure
        const notificationKind = notification.data?.kind || notification.data?.type || 'general';
        
        // Enhanced notification handling for all types
        let toastConfig = {
            title: notification.title || "Notification",
            description: notification.body || "",
            duration: 5000,
        };
        
        let browserNotificationConfig = {
            body: notification.body || "",
            icon: '/icon-192.png',
            badge: '/badge.png',
            requireInteraction: false,
            vibrate: [200, 100, 200]
        };
        
        // Customize based on notification type
        switch (notificationKind) {
          case 'tripEnded':
            toastConfig.duration = 8000;
            toastConfig.className = "border-green-500 bg-green-50 text-green-900";
            browserNotificationConfig.tag = 'trip-ended';
            browserNotificationConfig.requireInteraction = true;
            break;
            
          case 'tripStarted':
            toastConfig.duration = 6000;
            toastConfig.className = "border-blue-500 bg-blue-50 text-blue-900";
            browserNotificationConfig.tag = 'trip-started';
            break;
            
          case 'studentBoarded':
            toastConfig.duration = 6000;
            toastConfig.className = "border-green-500 bg-green-50 text-green-900";
            browserNotificationConfig.tag = 'student-boarded';
            break;
            
          case 'studentDropped':
            toastConfig.duration = 6000;
            toastConfig.className = "border-orange-500 bg-orange-50 text-orange-900";
            browserNotificationConfig.tag = 'student-dropped';
            break;
            
          case 'approaching':
            toastConfig.duration = 7000;
            toastConfig.className = "border-yellow-500 bg-yellow-50 text-yellow-900";
            browserNotificationConfig.tag = 'bus-approaching';
            browserNotificationConfig.requireInteraction = true;
            break;
            
          case 'arrived':
            toastConfig.duration = 7000;
            toastConfig.className = "border-purple-500 bg-purple-50 text-purple-900";
            browserNotificationConfig.tag = 'bus-arrived';
            browserNotificationConfig.requireInteraction = true;
            break;
            
          default:
            toastConfig.className = "border-gray-500 bg-gray-50 text-gray-900";
            browserNotificationConfig.tag = 'general';
        }
        
        // Show enhanced toast notification
        toast(toastConfig);
        
        // Show browser notification if permission is granted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(notification.title || "Notification", browserNotificationConfig);
          } catch (e) {
            console.warn("[ParentGuard] Failed to show browser notification:", e);
          }
        }
        
        // Log to bell/inbox
        try {
          await logBell(profile.schoolId, user.uid, {
              title: notification.title || "New Notification",
              body: notification.body || "",
              data: notification.data,
          });
          console.log("[ParentGuard] Successfully logged notification to bell");
        } catch (error) {
          console.error("[ParentGuard] Failed to log notification to bell:", error);
        }
    });

    // Set up periodic health check for FCM connection
    healthCheckInterval = setInterval(async () => {
      const timeSinceLastNotification = Date.now() - lastNotificationTime;
      
      // If no notifications received for more than 2 minutes, check FCM health
      if (timeSinceLastNotification > 120000) {
        console.log("[ParentGuard] FCM health check: No notifications received recently, checking connection...");
        
        try {
          // Try to re-register FCM token to ensure connection is healthy
          await registerParentFcmToken(user.uid, profile.schoolId);
          console.log("[ParentGuard] FCM health check: Token re-registration successful");
          lastNotificationTime = Date.now(); // Reset timer after successful registration
        } catch (error) {
          console.warn("[ParentGuard] FCM health check: Token re-registration failed:", error);
        }
      }
    }, 60000); // Check every minute

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
      if (healthCheckInterval) {
        clearInterval(healthCheckInterval);
      }
    }
  }, [user?.uid, profile?.schoolId, toast]);

  if (profileLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return null;
  }
  
  if (error) {
    return <AccessDeniedScreen message="Profile Error" details={error.message} />;
  }
  
  if (!profile) {
    return <AccessDeniedScreen message="Profile Not Found" details="Your user profile could not be found." />;
  }
  
  if (profile.role !== 'parent') {
    return <AccessDeniedScreen message="Access Denied" details={`Your role is '${profile.role}'. You must have the 'parent' role to access this page.`} />;
  }

  // Clone the child and pass notifications down as a prop
  const childrenWithProps = React.Children.map(children, child => {
    if (React.isValidElement(child)) {
      return React.cloneElement(child, { notifications } as any);
    }
    return child;
  });
  
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header 
        notifications={notifications} 
        unreadCount={unreadCount} 
        onMarkAsRead={handleMarkAsRead}
      />
      
      <main className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
        {childrenWithProps}
      </main>
      {user && <DebugBanner user={user} profile={profile} loading={profileLoading} />}
    </div>
  );
}

export default function ProtectedParentLayout({ children }: { children: ReactNode }) {
    return <ParentGuard>{children}</ParentGuard>
}
