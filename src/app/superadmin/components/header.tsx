'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useProfile } from '@/lib/useProfileSimple';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { 
  Menu, 
  Shield, 
  Users, 
  Building2, 
  Settings, 
  BarChart3, 
  LogOut,
  Crown,
  Database,
  UserCog,
  Globe,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useNotifications } from '@/hooks/useNotifications';
import { useToast } from '@/hooks/use-toast';
import { onForegroundNotification, logBell, registerDriverFcmToken } from '@/lib/notifications';

const navigation = [
  {
    name: 'Dashboard',
    href: '/superadmin',
    icon: BarChart3,
  },
  {
    name: 'System Management',
    href: '/superadmin/system',
    icon: Settings,
  },
  {
    name: 'User Management',
    href: '/superadmin/users',
    icon: UserCog,
  },
  {
    name: 'School Management',
    href: '/superadmin/schools',
    icon: Building2,
  },
  {
    name: 'Global Settings',
    href: '/superadmin/settings',
    icon: Globe,
  },
  {
    name: 'Database Tools',
    href: '/superadmin/database',
    icon: Database,
  },
];

export function SuperAdminHeader() {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { profile } = useProfile();
  const { items: notifications, unreadCount, markAllRead } = useNotifications();
  const { toast } = useToast();

  // Register FCM for superadmin if schoolId is available
  useEffect(() => {
    const uid = (auth.currentUser && auth.currentUser.uid) || null;
    if (uid && profile?.schoolId) {
      registerDriverFcmToken(uid, profile.schoolId).catch(() => {});
    }
  }, [profile?.schoolId]);

  // Foreground notifications
  useEffect(() => {
    const uid = (auth.currentUser && auth.currentUser.uid) || null;
    if (!uid) return;
    const unsubscribe = onForegroundNotification((notification) => {
      toast({ title: notification.title, description: notification.body });
      if (profile?.schoolId) {
        logBell(profile.schoolId, uid, {
          title: notification.title || 'New Notification',
          body: notification.body || '',
          data: notification.data,
        });
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [toast]);

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      router.push('/');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center">
        <div className="mr-4 hidden md:flex">
          <Link href="/superadmin" className="mr-6 flex items-center space-x-2">
            <Crown className="h-6 w-6 text-yellow-500" />
            <span className="hidden font-bold sm:inline-block">
              RouteMASTER SuperAdmin
            </span>
          </Link>
          <nav className="flex items-center space-x-6 text-sm font-medium">
            {navigation.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'transition-colors',
                  pathname === item.href || (item.href !== '/superadmin' && pathname.startsWith(item.href))
                    ? 'text-foreground font-semibold'
                    : 'text-foreground/60 hover:text-foreground/80',
                )}
                aria-current={pathname === item.href ? 'page' : undefined}
              >
                {item.name}
              </Link>
            ))}
          </nav>
        </div>
        
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              className="mr-2 px-0 text-base hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 md:hidden"
            >
              <Menu className="h-5 w-5" />
              <span className="sr-only">Toggle Menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="pr-0">
            <Link
              href="/superadmin"
              className="flex items-center space-x-2"
              onClick={() => setIsOpen(false)}
            >
              <Crown className="h-6 w-6 text-yellow-500" />
              <span className="font-bold">SuperAdmin</span>
            </Link>
            <div className="my-4 h-[calc(100vh-8rem)] pb-10 pl-6">
              <div className="flex flex-col space-y-3">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className={cn(
                      'flex items-center space-x-2 text-sm font-medium transition-colors',
                      pathname === item.href || (item.href !== '/superadmin' && pathname.startsWith(item.href))
                        ? 'text-foreground font-semibold'
                        : 'text-foreground/80 hover:text-foreground',
                    )}
                    aria-current={pathname === item.href ? 'page' : undefined}
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{item.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          </SheetContent>
        </Sheet>
        
        <div className="flex flex-1 items-center justify-between space-x-2 md:justify-end">
          <div className="w-full flex-1 md:w-auto md:flex-none">
            {/* Search or other controls can go here */}
          </div>
          <nav className="flex items-center space-x-2">
            <div className="flex items-center space-x-2">
              <Badge variant="destructive" className="hidden sm:flex">
                <Shield className="mr-1 h-3 w-3" />
                SuperAdmin
              </Badge>
              {profile && (
                <span className="hidden text-sm text-muted-foreground sm:inline-block">
                  {profile.name || profile.email}
                </span>
              )}
            </div>
            <DropdownMenu onOpenChange={(open) => { if (open) markAllRead(); }}>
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
                    {notifications.map((n) => (
                      <DropdownMenuItem key={n.id} className="flex-col items-start gap-1 whitespace-normal">
                        <div className={`font-semibold ${!n.read ? '' : 'text-muted-foreground'}`}>{n.title}</div>
                        <div className={`text-sm ${!n.read ? 'text-muted-foreground' : 'text-muted-foreground/80'}`}>{n.body}</div>
                      </DropdownMenuItem>
                    ))}
                  </>
                ) : (
                  <DropdownMenuItem disabled>No new notifications</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Sign out</span>
            </Button>
          </nav>
        </div>
      </div>
    </header>
  );
}
