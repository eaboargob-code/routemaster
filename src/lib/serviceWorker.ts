// Clear all existing service worker registrations
export async function clearAllServiceWorkers(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    console.log('[SW] Clearing all service worker registrations:', registrations.length);
    
    // Unregister all service workers
    const unregisterPromises = registrations.map(async (registration) => {
      try {
        console.log('[SW] Unregistering:', registration.scope);
        const success = await registration.unregister();
        console.log('[SW] Unregistration result for', registration.scope, ':', success);
        return success;
      } catch (error) {
        console.error('[SW] Failed to unregister', registration.scope, ':', error);
        return false;
      }
    });
    
    await Promise.all(unregisterPromises);
    
    // Wait a bit for cleanup to complete
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Verify all registrations are cleared
    const remainingRegistrations = await navigator.serviceWorker.getRegistrations();
    if (remainingRegistrations.length > 0) {
      console.warn('[SW] Some registrations still remain after clearing:', remainingRegistrations.length);
    } else {
      console.log('[SW] All service workers cleared successfully');
    }
  } catch (error) {
    console.error('[SW] Error clearing service workers:', error);
  }
}

// Internal helper: wait for a controller to be active
async function waitForController(maxMs = 5000): Promise<boolean> {
  const deadline = Date.now() + maxMs;
  if (navigator.serviceWorker.controller) return true;
  return await new Promise<boolean>((resolve) => {
    const onChange = () => {
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve(true);
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
    const interval = setInterval(() => {
      if (Date.now() > deadline) {
        clearInterval(interval);
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve(!!navigator.serviceWorker.controller);
      }
      if (navigator.serviceWorker.controller) {
        clearInterval(interval);
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve(true);
      }
    }, 250);
  });
}

// Service Worker registration for FCM
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    console.warn('[SW] Service Worker not supported');
    return null;
  }

  try {
    console.log('[SW] Registering firebase-messaging-sw.js...');
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/',
      updateViaCache: 'none' // Prevent caching issues
    });

    // Prompt the worker to take control immediately
    try {
      registration.active?.postMessage?.({ type: 'SKIP_WAITING' });
    } catch {}

    // Wait until a controller is active (requires clients.claim() in SW)
    try {
      const readyReg = await navigator.serviceWorker.ready;
      const hasController = await waitForController(4000);
      console.log('[SW] Service Worker ready with scope:', readyReg.scope, 'controller:', hasController);
      return readyReg;
    } catch (readyErr) {
      console.warn('[SW] navigator.serviceWorker.ready did not resolve promptly:', readyErr);
      return registration;
    }
  } catch (error) {
    console.error('[SW] Service Worker registration failed:', error);
    return null;
  }
}

// Check if service worker is registered and ready
export async function isServiceWorkerReady(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    console.log('[SW] Service Worker not supported in this environment');
    return false;
  }

  try {
    const readyReg = await navigator.serviceWorker.ready;
    const isReady = !!readyReg && !!readyReg.active;
    console.log('[SW] Service worker ready:', isReady);
    return isReady;
  } catch (error) {
    console.error('[SW] Error checking service worker status:', error);
    return false;
  }
}
