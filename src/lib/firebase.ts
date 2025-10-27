import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import config from '../config/environment';

// Check if Firebase configuration is available via centralized config
const hasFirebaseConfig = !!(
  config.firebase.apiKey &&
  config.firebase.authDomain &&
  config.firebase.projectId
);

// Ensure Firebase configuration is properly set
if (!hasFirebaseConfig) {
  throw new Error(
    '[Firebase] Configuration missing. Please set the following environment variables:\n' +
    '- NEXT_PUBLIC_FIREBASE_API_KEY\n' +
    '- NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN\n' +
    '- NEXT_PUBLIC_FIREBASE_PROJECT_ID\n' +
    '- NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET\n' +
    '- NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID\n' +
    '- NEXT_PUBLIC_FIREBASE_APP_ID',
  );
}

const firebaseConfig = config.firebase;

let app, auth, db, storage;

try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);

  // Connect to emulator only when using demo config
  const isDemoProject = firebaseConfig.projectId === 'demo-project';
  if (isDemoProject && typeof window !== 'undefined') {
    try {
      connectFirestoreEmulator(db, 'localhost', 8080);
      console.log('[Firebase] Connected to Firestore emulator');
    } catch (error) {
      console.warn('[Firebase] Could not connect to Firestore emulator:', error);
    }
  }
} catch (error) {
  console.error('[Firebase] Initialization failed:', error);
  throw new Error('Firebase initialization failed. Please check your configuration.');
}

export { app, auth, db, storage, hasFirebaseConfig };
