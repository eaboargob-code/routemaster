'use client';

import Link from 'next/link';
import { Home, Users, Bell, User } from 'lucide-react';

interface BottomTabsProps {
  onNotifications?: () => void;
}

export function BottomTabs({ onNotifications }: BottomTabsProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-t">
      <div className="grid grid-cols-4">
        <Link href="/driver" className="flex items-center justify-center p-3 text-xs">
          <div className="flex flex-col items-center gap-1">
            <Home className="h-5 w-5" />
            <span>Home</span>
          </div>
        </Link>
        <Link href="/driver#roster" className="flex items-center justify-center p-3 text-xs">
          <div className="flex flex-col items-center gap-1">
            <Users className="h-5 w-5" />
            <span>Roster</span>
          </div>
        </Link>
        <button className="flex items-center justify-center p-3 text-xs" onClick={onNotifications}>
          <div className="flex flex-col items-center gap-1">
            <Bell className="h-5 w-5" />
            <span>Notifications</span>
          </div>
        </button>
        <Link href="/driver/profile" className="flex items-center justify-center p-3 text-xs">
          <div className="flex flex-col items-center gap-1">
            <User className="h-5 w-5" />
            <span>Profile</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
