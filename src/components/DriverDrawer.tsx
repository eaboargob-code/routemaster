'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Navigation, Users, Bell, Settings, LogOut, Home, Moon } from 'lucide-react';

interface DriverDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unreadCount?: number;
  onSelectNotifications?: () => void;
}

export function DriverDrawer({ open, onOpenChange, unreadCount = 0, onSelectNotifications }: DriverDrawerProps) {
  const [isDark, setIsDark] = useState<boolean>(false);
  const router = useRouter();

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

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } finally {
      onOpenChange(false);
      router.push('/driver/login');
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-72 sm:w-80">
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <div className="space-y-4">
          <nav className="grid gap-2 text-sm">
            <Link href="/driver" className="flex items-center justify-between rounded-md border p-3 hover:bg-muted" onClick={() => onOpenChange(false)} aria-label="Go to Driver Home">
              <span className="flex items-center gap-2"><Home className="h-4 w-4" /> Home</span>
            </Link>
            <Link href="/driver/route" className="flex items-center justify-between rounded-md border p-3 hover:bg-muted" onClick={() => onOpenChange(false)} aria-label="Open Route and Roster">
              <span className="flex items-center gap-2"><Navigation className="h-4 w-4" /> Roster</span>
            </Link>
            <button className="flex items-center justify-between rounded-md border p-3 hover:bg-muted" onClick={() => { onOpenChange(false); onSelectNotifications?.(); }} aria-label="Open Notifications">
              <span className="flex items-center gap-2"><Bell className="h-4 w-4" /> Notifications</span>
              {unreadCount > 0 && (
                <Badge className="h-5 min-w-5 justify-center rounded-full p-1 text-xs" aria-label={`Unread notifications: ${unreadCount}`}>{unreadCount}</Badge>
              )}
            </button>
            <Link href="/driver/profile" className="flex items-center justify-between rounded-md border p-3 hover:bg-muted" onClick={() => onOpenChange(false)} aria-label="Open Profile">
              <span className="flex items-center gap-2"><Settings className="h-4 w-4" /> Profile</span>
            </Link>
            <button className="flex items-center justify-between rounded-md border p-3 hover:bg-muted" onClick={handleSignOut} aria-label="Sign Out">
              <span className="flex items-center gap-2"><LogOut className="h-4 w-4" /> Sign Out</span>
            </button>
          </nav>

          {/* Appearance Toggle */}
          <div className="rounded-md border p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4" />
                <Label htmlFor="drawer-theme-switch">Dark mode</Label>
              </div>
              <Switch id="drawer-theme-switch" checked={isDark} onCheckedChange={setIsDark} aria-label="Toggle dark mode" />
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Theme is saved to this device.</div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
