
// Client-side (Next.js, Firebase Web v9+)
import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { arrayUnion, arrayRemove, doc, updateDoc, setDoc, addDoc, collection, serverTimestamp, getDoc } from "firebase/firestore";
import { db, app } from "@/lib/firebase";
import { registerServiceWorker, isServiceWorkerReady, clearAllServiceWorkers } from "@/lib/serviceWorker";

const VAPID = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

// Request notification permission and setup Android notification channel
export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) {
    console.warn("[FCM] Notifications not supported");
    return false;
  }

  // Check current permission status
  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission === 'denied') {
    console.warn("[FCM] Notification permission denied");
    return false;
  }

  // Request permission
  try {
    const permission = await Notification.requestPermission();
    
    if (permission === 'granted') {
      // Setup Android notification channel if supported
      await setupAndroidNotificationChannel();
      return true;
    } else {
      console.warn("[FCM] Notification permission not granted:", permission);
      return false;
    }
  } catch (error) {
    console.error("[FCM] Error requesting notification permission:", error);
    return false;
  }
}

// Setup Android notification channel for high importance notifications
async function setupAndroidNotificationChannel(): Promise<void> {
  try {
    // Check if we're in a service worker context or have access to registration
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      
      // Create Android notification channel if supported
      if ('showNotification' in registration && 'getNotifications' in registration) {
        // Test notification to ensure channel is created with high importance
        await registration.showNotification('RouteMASTER Setup', {
          body: 'Notifications are now enabled',
          icon: '/icon-192.png',
          badge: '/badge.png',
          tag: 'setup',
          silent: true,
          // Android-specific options
          requireInteraction: false,
          // High importance for Android
          vibrate: [200, 100, 200],
        });
        
        // Immediately close the setup notification
        const notifications = await registration.getNotifications({ tag: 'setup' });
        notifications.forEach(notification => notification.close());
      }
    }
  } catch (error) {
    console.warn("[FCM] Could not setup Android notification channel:", error);
  }
}

// Enhanced FCM token registration with permission check
export async function registerFcmToken(uid: string, schoolId: string, requestPermission: boolean = false): Promise<string | null> {
  if (!VAPID) {
    console.warn("[FCM] Missing VAPID key env");
    return null;
  }
  
  // Extra environment checks to avoid noisy errors
  if (typeof window === 'undefined') {
    return null;
  }
  const isSecure = (window as any).isSecureContext || window.location.hostname === 'localhost';
  if (!isSecure) {
    console.info('[FCM] Insecure context; skipping token registration');
    return null;
  }
  if (!('serviceWorker' in navigator)) {
    console.info('[FCM] Service Worker not supported; skipping token registration');
    return null;
  }
  if (!('PushManager' in window)) {
    console.info('[FCM] Push service not available; skipping token registration');
    return null;
  }

  if (!(await isSupported())) {
    console.warn("[FCM] Not supported in this browser/context");
    return null;
  }

  // Ensure service worker is registered first
  const swReady = await isServiceWorkerReady();
  if (!swReady) {
    console.log("[FCM] Registering service worker...");
    const registration = await registerServiceWorker();
    if (!registration) {
      console.error("[FCM] Failed to register service worker");
      return null;
    }
  }

  // Request permission if needed (especially for parents on first login)
  if (requestPermission) {
    const hasPermission = await requestNotificationPermission();
    if (!hasPermission) {
      console.warn("[FCM] Permission not granted, skipping token registration");
      return null;
    }
  }

  // If permission is not granted, skip token registration to avoid PushManager errors
  if ('Notification' in window && Notification.permission !== 'granted') {
    console.info("[FCM] Notification permission not granted; skipping token registration");
    return null;
  }

  // Helper: wait for an active service worker
  async function waitForActiveServiceWorker(maxMs = 5000): Promise<ServiceWorkerRegistration | null> {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.active && navigator.serviceWorker.controller) {
          return reg;
        }
      } catch {}
      await new Promise((res) => setTimeout(res, 300));
    }
    return null;
  }

  // Helper: specifically obtain the firebase-messaging service worker registration
  async function getMessagingSwRegistration(maxMs = 5000): Promise<ServiceWorkerRegistration | null> {
    const deadline = Date.now() + maxMs;
    while (Date.now() < deadline) {
      try {
        // Inspect all registrations and prefer the one with firebase-messaging-sw.js
        const regs = await navigator.serviceWorker.getRegistrations();
        const activeMsg = regs.find(r => r.active && (r.active as any).scriptURL?.includes('firebase-messaging-sw.js'));
        if (activeMsg) return activeMsg;
        const installingMsg = regs.find(r => r.installing && (r.installing as any).scriptURL?.includes('firebase-messaging-sw.js'));
        if (installingMsg && installingMsg.active) return installingMsg;

        // If none found, try to register it
        await registerServiceWorker();

        // After registration, check again
        const regs2 = await navigator.serviceWorker.getRegistrations();
        const found = regs2.find(r => r.active && (r.active as any).scriptURL?.includes('firebase-messaging-sw.js'));
        if (found) return found;

        // Also check navigator.serviceWorker.ready and ensure controller exists
        try {
          const readyReg = await navigator.serviceWorker.ready;
          if (readyReg && readyReg.active && navigator.serviceWorker.controller) {
            const url = (readyReg.active as any).scriptURL || '';
            if (url.includes('firebase-messaging-sw.js')) return readyReg;
          }
        } catch {}
      } catch {}
      await new Promise((res) => setTimeout(res, 300));
    }
    return null;
  }

  try {
    const messaging = getMessaging(app);

    // Ensure we have the messaging SW registered and active
    let swRegistration = await getMessagingSwRegistration(5000);
    if (!swRegistration) {
      console.warn('[FCM] Messaging SW not active; attempting to register and wait');
      await registerServiceWorker();
      swRegistration = await getMessagingSwRegistration(6000);
    }

    if (!swRegistration) {
      // As a last resort, clear all and re-register the messaging SW
      console.warn('[FCM] Still no messaging SW; clearing registrations and retrying');
      await clearAllServiceWorkers();
      await registerServiceWorker();
      swRegistration = await getMessagingSwRegistration(6000);
    }

    if (!swRegistration) {
      console.error('[FCM] Could not obtain firebase-messaging service worker registration');
      return null;
    }

    // Try getToken, with enhanced retry logic for push service errors
    let token: string | null = null;
    let retryCount = 0;
    const maxRetries = 3;
    
    // Detect Edge browser for specific handling
    const isEdge = typeof navigator !== 'undefined' && navigator.userAgent.includes('Edg/');
    
    while (retryCount < maxRetries && !token) {
      try {
        // For Edge browser, add extra delay before token request
        if (isEdge && retryCount > 0) {
          await new Promise((res) => setTimeout(res, 2000));
        }
        
        // Check push service availability before attempting token generation for Edge
        if (isEdge) {
          try {
            const pushManager = swRegistration.pushManager;
            if (pushManager) {
              const subscription = await pushManager.getSubscription();
              console.log('[FCM] Edge: Push service check - subscription exists:', !!subscription);
            }
          } catch (pushError) {
            console.warn('[FCM] Edge: Push service check failed:', pushError);
            // Continue anyway, as this might still work
          }
        }
        
        token = await getToken(messaging, { vapidKey: VAPID, serviceWorkerRegistration: swRegistration });
        break; // Success, exit retry loop
      } catch (err: any) {
        const m = (err?.message || err?.code || '').toString();
        retryCount++;
        
        if (m.includes('no active Service Worker')) {
          console.warn(`[FCM] getToken failed: no active SW; retrying (${retryCount}/${maxRetries}) after short wait`);
          await new Promise((res) => setTimeout(res, 800));
          swRegistration = await getMessagingSwRegistration(4000);
          if (!swRegistration && retryCount >= maxRetries) return null;
        } else if (m.includes('Registration failed - push service error') || m.includes('push service error')) {
          // For Edge browser, don't log as error on first few attempts
          if (isEdge && retryCount <= 2) {
            console.info(`[FCM] Edge browser push service error (${retryCount}/${maxRetries}). This is common in Edge - retrying...`);
          } else {
            console.warn(`[FCM] Push service error during token registration (${retryCount}/${maxRetries}). Attempting to clear and re-register service worker.`);
          }
          
          if (retryCount < maxRetries) {
            // For Edge, use longer delays and don't clear service workers as aggressively
            if (isEdge) {
              await new Promise((res) => setTimeout(res, 3000));
              // Try to get a fresh registration without clearing
              swRegistration = await getMessagingSwRegistration(8000);
            } else {
              // Clear all service workers and re-register for other browsers
              await clearAllServiceWorkers();
              await new Promise((res) => setTimeout(res, 1000)); // Wait for cleanup
              await registerServiceWorker();
              swRegistration = await getMessagingSwRegistration(6000);
            }
            
            if (!swRegistration) {
              console.error('[FCM] Failed to re-register service worker after push service error');
              if (retryCount >= maxRetries) return null;
            }
          } else {
            if (isEdge) {
              console.info('[FCM] Edge browser FCM registration failed after retries. This is expected behavior in some Edge configurations.');
            } else {
              console.error('[FCM] Push service error persists after all retries. This may indicate a VAPID key or Firebase config issue.');
            }
            return null;
          }
        } else if (m.includes('push service not available')) {
           console.warn(`[FCM] Push service not available (${retryCount}/${maxRetries}). This is expected in some environments.`);
           return null; // Don't throw, just return null
         } else {
           // For other errors, don't retry
           console.error('[FCM] getToken failed with non-retryable error:', err);
           throw err;
         }
      }
    }

    if (!token) return null;

    // Build proper school-based path
    const ref = doc(db, "schools", schoolId, "users", uid);
    console.log("[FCM] Writing to path:", `schools/${schoolId}/users/${uid}`);
    
    // Check if token already exists to avoid duplicates
    const userDoc = await getDoc(ref);
    const existingTokens = userDoc.data()?.fcmTokens || [];
    
    if (!existingTokens.includes(token)) {
      // Only initialize empty array if document doesn't exist
      if (!userDoc.exists()) {
        await setDoc(ref, { fcmTokens: [] }, { merge: true });
      }
      
      // Clean up old tokens if we have too many (keep only last 3)
      if (existingTokens.length >= 3) {
        const tokensToRemove = existingTokens.slice(0, existingTokens.length - 2);
        for (const oldToken of tokensToRemove) {
          await updateDoc(ref, { fcmTokens: arrayRemove(oldToken) });
        }
        console.log("[FCM] Cleaned up", tokensToRemove.length, "old tokens");
      }
      
      // Add new token
      await updateDoc(ref, { fcmTokens: arrayUnion(token) });
      console.log("[FCM] New token added:", token.slice(0, 12) + "…");
    } else {
      console.log("[FCM] Token already exists:", token.slice(0, 12) + "…");
    }

    console.log("[FCM] token saved:", token.slice(0, 12) + "…");
    return token;
  } catch (e: any) {
    const msg = (e?.message || e?.code || '').toString();
    if (msg.includes('push service not available')) {
      console.warn('[FCM] Push service not available in this browser; skipping');
    } else if (e.code === 'messaging/permission-blocked') {
      console.warn("[FCM] Permission blocked by user");
    } else {
      console.error("[FCM] registerFcmToken failed:", e);
    }
    return null;
  }
}

// Register FCM token specifically for parents (with permission request)
export async function registerParentFcmToken(uid: string, schoolId: string): Promise<string | null> {
  return registerFcmToken(uid, schoolId, true);
}

// Register FCM token for drivers/supervisors (optional permission)
export async function registerDriverFcmToken(uid: string, schoolId: string): Promise<string | null> {
  return registerFcmToken(uid, schoolId, false);
}


export async function unregisterFcmToken(uid: string, schoolId: string, token: string) {
  const ref = doc(db, "schools", schoolId, "users", uid);
  await updateDoc(ref, { fcmTokens: arrayRemove(token) });
}


// Foreground message handler
export function onForegroundNotification(
  handler: (payload: { title?: string; body?: string; data?: any }) => void
) {
  isSupported().then((ok) => {
    if (!ok) return;
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      const n = payload.notification || {};
      handler({ title: n.title, body: n.body, data: payload.data });
    });
  });
}

// Optional: write to a bell feed (works even without push)
export async function logBell(schoolId: string, uid: string, n: { title: string; body: string; data?: any }) {
  await addDoc(collection(db, "schools", schoolId, "users", uid, "inbox"), {
    ...n,
    createdAt: serverTimestamp(),
    read: false,
  });
}
