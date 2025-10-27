import { doc, getDoc, setDoc, updateDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { School, SchoolProfile, SchoolLocation, Subscription, Usage } from './types';

export async function getSchools(): Promise<School[]> {
  const snap = await getDocs(collection(db, 'schools'));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Partial<School>) }));
}

export async function getSchoolProfile(sid: string): Promise<SchoolProfile | null> {
  const ref = doc(db, 'schools', sid, 'config', 'profile');
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as SchoolProfile) : null;
}

export async function setSchoolProfile(sid: string, profile: SchoolProfile): Promise<void> {
  const ref = doc(db, 'schools', sid, 'config', 'profile');
  await setDoc(ref, profile, { merge: true });
}

export async function getSchoolLocation(sid: string): Promise<SchoolLocation | null> {
  const ref = doc(db, 'schools', sid, 'config', 'location');
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as SchoolLocation) : null;
}

export async function setSchoolLocation(sid: string, location: SchoolLocation): Promise<void> {
  const ref = doc(db, 'schools', sid, 'config', 'location');
  await setDoc(ref, location, { merge: true });
}

export async function getSchoolSubscription(sid: string): Promise<Subscription | null> {
  const ref = doc(db, 'schools', sid, 'subscription');
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as Subscription) : null;
}

export async function setSchoolSubscription(sid: string, sub: Subscription): Promise<void> {
  const ref = doc(db, 'schools', sid, 'subscription');
  await setDoc(ref, sub, { merge: true });
}

export async function getSchoolUsage(sid: string): Promise<Usage | null> {
  const ref = doc(db, 'schools', sid, 'usage');
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as Usage) : null;
}

export async function setSchoolUsage(sid: string, usage: Usage): Promise<void> {
  const ref = doc(db, 'schools', sid, 'usage');
  await setDoc(ref, usage, { merge: true });
}
