import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { startOfToday } from '@/lib/firestoreQueries';
import { isTransientFirestoreError, describeFirestoreError } from '@/lib/firestoreUtils';

interface TripDoc {
  id: string;
  status?: string;
  startedAt?: any;
  endedAt?: any;
}

export function useTodayTrip(schoolId?: string, driverId?: string) {
  const [trip, setTrip] = useState<TripDoc | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);
  const lastRef = useRef<{ id?: string; status?: string } | null>(null);

  useEffect(() => {
    if (!schoolId || !driverId) {
      setTrip(null);
      setLoading(false);
      return;
    }

    const start = startOfToday();
    if (!start) {
      setTrip(null);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'schools', schoolId, 'trips'),
      where('driverId', '==', driverId),
      where('startedAt', '>=', start),
      orderBy('startedAt', 'desc'),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        try {
          const trips = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
          const found =
            trips.find((t) => String(t.status || '').toLowerCase() === 'active') ||
            trips.find((t) => !t.endedAt) ||
            null;

          // Only update trip state if content has changed to avoid render loops
          if (found) {
            const same = lastRef.current && lastRef.current.id === found.id && (lastRef.current.status ?? '') === (found.status ?? '');
            if (!same) {
              setTrip(found);
              lastRef.current = { id: found.id, status: found.status };
            }
          } else {
            setTrip((prev) => (prev ? null : prev));
            lastRef.current = null;
          }

          setLoading(false);
          setError(null);
        } catch (e: any) {
          setError(e);
          setLoading(false);
        }
      },
      (err) => {
        if (isTransientFirestoreError(err)) {
          console.debug('[useTodayTrip] Transient Firestore error (ignored):', describeFirestoreError(err));
          setLoading(false);
          return; // keep subscription; do not surface transient error to UI
        }
        console.error('[useTodayTrip] Firestore error:', describeFirestoreError(err));
        setError(err as any);
        setLoading(false);
      },
    );

    return () => unsub();
  }, [schoolId, driverId]);

  return { trip, loading, error };
}
