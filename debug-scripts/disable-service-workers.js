// Script to temporarily disable service workers and PWA functionality
// Run this in browser console to test if service workers are blocking authentication

console.log('🔧 Disabling service workers and PWA functionality...');

// 1. Unregister all service workers
async function unregisterAllServiceWorkers() {
  if ('serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      console.log(`Found ${registrations.length} service worker registrations`);
      
      for (const registration of registrations) {
        console.log('Unregistering service worker:', registration.scope);
        await registration.unregister();
      }
      
      console.log('✅ All service workers unregistered');
    } catch (error) {
      console.error('❌ Failed to unregister service workers:', error);
    }
  } else {
    console.log('ℹ️ Service workers not supported');
  }
}

// 2. Clear service worker caches
async function clearServiceWorkerCaches() {
  if ('caches' in window) {
    try {
      const cacheNames = await caches.keys();
      console.log(`Found ${cacheNames.length} caches:`, cacheNames);
      
      for (const cacheName of cacheNames) {
        console.log('Deleting cache:', cacheName);
        await caches.delete(cacheName);
      }
      
      console.log('✅ All caches cleared');
    } catch (error) {
      console.error('❌ Failed to clear caches:', error);
    }
  } else {
    console.log('ℹ️ Cache API not supported');
  }
}

// 3. Disable PWA install prompts
function disablePWAPrompts() {
  // Override beforeinstallprompt event
  window.addEventListener('beforeinstallprompt', (e) => {
    console.log('🚫 Blocking PWA install prompt');
    e.preventDefault();
    return false;
  });
  
  console.log('✅ PWA install prompts disabled');
}

// 4. Clear PWA-related storage
function clearPWAStorage() {
  try {
    // Clear localStorage items related to PWA
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.includes('pwa') || key.includes('sw') || key.includes('workbox'))) {
        keysToRemove.push(key);
      }
    }
    
    keysToRemove.forEach(key => {
      console.log('Removing localStorage key:', key);
      localStorage.removeItem(key);
    });
    
    // Clear sessionStorage items related to PWA
    const sessionKeysToRemove = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && (key.includes('pwa') || key.includes('sw') || key.includes('workbox'))) {
        sessionKeysToRemove.push(key);
      }
    }
    
    sessionKeysToRemove.forEach(key => {
      console.log('Removing sessionStorage key:', key);
      sessionStorage.removeItem(key);
    });
    
    console.log('✅ PWA storage cleared');
  } catch (error) {
    console.error('❌ Failed to clear PWA storage:', error);
  }
}

// 5. Disable background sync
function disableBackgroundSync() {
  if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
    // Override sync registration
    const originalRegister = ServiceWorkerRegistration.prototype.sync.register;
    ServiceWorkerRegistration.prototype.sync.register = function() {
      console.log('🚫 Blocking background sync registration');
      return Promise.resolve();
    };
    
    console.log('✅ Background sync disabled');
  } else {
    console.log('ℹ️ Background sync not supported');
  }
}

// 6. Main execution
async function disableAllPWAFeatures() {
  console.log('🔧 Starting PWA/Service Worker cleanup...');
  
  // Disable features first
  disablePWAPrompts();
  disableBackgroundSync();
  
  // Clear storage
  clearPWAStorage();
  
  // Clear caches
  await clearServiceWorkerCaches();
  
  // Unregister service workers last
  await unregisterAllServiceWorkers();
  
  console.log('✅ PWA/Service Worker cleanup completed');
  console.log('🔄 Please refresh the page to test authentication without service workers');
  
  // Optional: Auto-refresh after a delay
  setTimeout(() => {
    console.log('🔄 Auto-refreshing page...');
    window.location.reload();
  }, 3000);
}

// Execute the cleanup
disableAllPWAFeatures().catch(console.error);

// 7. Monitor for any remaining service worker activity
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    console.warn('⚠️ Service worker message received (should be disabled):', event.data);
  });
  
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    console.warn('⚠️ Service worker controller changed (should be disabled)');
  });
}

console.log('🔧 Service worker disable script loaded. Cleanup will start automatically.');