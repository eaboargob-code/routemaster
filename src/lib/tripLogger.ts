// src/lib/tripLogger.ts
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const n = (v: any) =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

export async function logTripEvent(
  schoolId: string,
  tripId: string,
  type: string,
  extra?: Record<string, any>,
) {
  try {
    const payload: any = { type, ts: serverTimestamp() };
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined) payload[k] = v;
      }
    }
    await addDoc(collection(db, 'schools', schoolId, 'trips', tripId, 'events'), payload);
  } catch (e) {
    console.warn('[TripLog] event fail', type, e);
  }
}

export async function logPassengerEvent(
  schoolId: string,
  tripId: string,
  studentId: string,
  status: 'boarded' | 'dropped' | 'absent',
  extra?: { location?: { lat: number; lng: number } },
) {
  try {
    const payload: any = { studentId, status, ts: serverTimestamp() };
    if (
      extra?.location &&
      typeof extra.location.lat === 'number' &&
      typeof extra.location.lng === 'number'
    ) {
      payload.location = { lat: extra.location.lat, lng: extra.location.lng };
    }
    await addDoc(collection(db, 'schools', schoolId, 'trips', tripId, 'passengerEvents'), payload);
  } catch (e) {
    console.warn('[TripLog] pax fail', studentId, status, e);
  }
}

export async function logLocationUpdate(
  schoolId: string,
  tripId: string,
  data: { lat: number; lng: number; accuracy?: number | null; heading?: number | null; speed?: number | null; source?: 'watch'|'manual'|'resume'; },
) {
  try {
    const payload: any = {
      lat: data.lat,
      lng: data.lng,
      source: data.source || 'watch',
      ts: serverTimestamp(),
    };
    const accuracy = n(data.accuracy);
    const heading = n(data.heading);
    const speed = n(data.speed);
    if (accuracy !== undefined) payload.accuracy = accuracy;
    if (heading !== undefined) payload.heading = heading;
    if (speed !== undefined) payload.speed = speed;
    await addDoc(collection(db, 'schools', schoolId, 'trips', tripId, 'locationHistory'), payload);
  } catch (e) {
    console.warn('[TripLog] loc fail', e);
  }
}
