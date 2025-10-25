"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

interface OnlineIndicatorProps {
  isSyncing?: boolean;
}

export default function OnlineIndicator({ isSyncing = false }: OnlineIndicatorProps) {
  const [online, setOnline] = useState<boolean>(true);

  useEffect(() => {
    // Initialize from navigator
    if (typeof navigator !== 'undefined') {
      setOnline(navigator.onLine);
    }
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const status = online ? (isSyncing ? "Syncing" : "Online") : "Offline";
  const color = online ? (isSyncing ? "bg-amber-500" : "bg-green-500") : "bg-red-500";

  return (
    <div className="fixed bottom-4 right-4 z-50" aria-live="polite" aria-atomic="true">
      <div className="flex items-center gap-2 rounded-full border bg-background/95 px-3 py-2 shadow-sm">
        <span className={`w-2.5 h-2.5 rounded-full ${color}`} aria-hidden="true" />
        <span className="text-xs text-muted-foreground">{status}</span>
      </div>
    </div>
  );
}
