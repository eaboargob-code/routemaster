'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Menu, Bell } from 'lucide-react';

interface DriverAppBarProps {
  onOpenDrawer: () => void;
  onBellClick?: () => void;
  unreadCount?: number;
  name?: string;
  avatarUrl?: string;
  isOnline?: boolean;
}

export function DriverAppBar({ onOpenDrawer, onBellClick, unreadCount = 0, name = 'Driver', avatarUrl, isOnline = true }: DriverAppBarProps) {
  const initials = (name || 'Driver')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="fixed top-0 left-0 right-0 z-40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b">
      <div className="h-12 px-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="hover:bg-muted" aria-label="Open navigation" onClick={onOpenDrawer}>
            <Menu className="h-5 w-5" />
          </Button>
          <div className="text-sm">
            <div className="font-medium leading-none">Driver Dashboard</div>
            <div className="text-xs text-muted-foreground">Welcome back</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isOnline ? (
            <Badge variant="outline" className="hidden sm:inline-flex">Online</Badge>
          ) : (
            <Badge variant="destructive" className="hidden sm:inline-flex">Offline</Badge>
          )}
          <Button variant="ghost" size="icon" className="relative hover:bg-muted" aria-label="Open notifications" onClick={onBellClick}>
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <Badge className="absolute -top-1 -right-1 h-5 min-w-5 justify-center rounded-full p-1 text-xs">
                {unreadCount}
              </Badge>
            )}
          </Button>
          <Link href="/driver/profile" aria-label="Open profile" className="flex items-center">
            <Avatar className="h-7 w-7">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} /> : null}
              <AvatarFallback>{initials || 'DR'}</AvatarFallback>
            </Avatar>
          </Link>
        </div>
      </div>
    </div>
  );
}
