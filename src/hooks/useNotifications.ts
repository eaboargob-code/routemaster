import { useEffect, useState, useCallback } from 'react';
import { collection, onSnapshot, query, orderBy, limit, Timestamp, writeBatch, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useProfile } from '@/lib/useProfileSimple';
import { scol, sdoc } from '@/lib/schoolPath';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  createdAt: Timestamp;
  read: boolean;
  data?: {
    kind?: 'passengerStatus' | 'driverAction' | 'tripStarted' | 'tripEnded' | 'absenceApproved' | 'studentAbsent';
    studentName?: string;
    studentId?: string;
    status?: string;
    [key: string]: any;
  };
}

/**
 * useNotifications
 * Subscribes to the user's inbox feed exclusively under `schools/{schoolId}/users/{uid}/inbox`.
 * Exposes notifications, unread count, and a mark-all-read function.
 */
export function useNotifications() {
  const { user, profile } = useProfile();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.uid || !profile?.schoolId) {
      setItems([]);
      setUnreadCount(0);
      return;
    }

    const baseSchool = scol(profile.schoolId, `users/${user.uid}/inbox`);
    const qSchool = query(baseSchool, orderBy('createdAt', 'desc'), limit(25));

    const unsub = onSnapshot(
      qSchool,
      (snap) => {
        const rows: NotificationItem[] = [];
        snap.forEach((d) => rows.push({ id: d.id, ...(d.data() as any) }));
        setItems(rows);
        setUnreadCount(rows.filter((r) => !r.read).length);
      },
      () => {
        setItems([]);
        setUnreadCount(0);
      },
    );

    return () => unsub();
  }, [user?.uid, profile?.schoolId]);

  const markAllRead = useCallback(async () => {
    if (!user?.uid || !profile?.schoolId) return;

    const schoolPath = sdoc(profile.schoolId, `users/${user.uid}/inbox`, '_dummy').parent!;
    const unread = items.filter((i) => !i.read).slice(0, 25);

    if (unread.length > 0) {
      try {
        const batch = writeBatch(db);
        unread.forEach((n) => batch.update(doc(schoolPath, n.id), { read: true, readAt: serverTimestamp() }));
        await batch.commit();
      } catch {}
    }
  }, [user?.uid, profile?.schoolId, items]);

  return { items, unreadCount, markAllRead };
}
