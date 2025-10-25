// Comprehensive browser console debugging script
// Run this in browser console to diagnose authentication issues

console.log('🔍 Starting comprehensive authentication debug...');

// 1. Check for JavaScript errors
console.log('\n=== 1. CHECKING FOR JAVASCRIPT ERRORS ===');
let errorCount = 0;
const originalConsoleError = console.error;
console.error = function(...args) {
  errorCount++;
  console.log(`❌ Error #${errorCount}:`, ...args);
  originalConsoleError.apply(console, arguments);
};

// 2. Check Firebase initialization
console.log('\n=== 2. CHECKING FIREBASE INITIALIZATION ===');
try {
  if (typeof firebase === 'undefined') {
    console.error('❌ Firebase is not loaded');
  } else {
    console.log('✅ Firebase is loaded');
    
    // Check Firebase app
    try {
      const app = firebase.app();
      console.log('✅ Firebase app initialized:', app.name);
    } catch (e) {
      console.error('❌ Firebase app not initialized:', e);
    }
    
    // Check Firebase Auth
    try {
      const auth = firebase.auth();
      console.log('✅ Firebase Auth available');
      
      const user = auth.currentUser;
      if (user) {
        console.log('✅ User is authenticated:', {
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified
        });
      } else {
        console.log('❌ No user is authenticated');
      }
    } catch (e) {
      console.error('❌ Firebase Auth error:', e);
    }
    
    // Check Firestore
    try {
      const firestore = firebase.firestore();
      console.log('✅ Firestore available');
    } catch (e) {
      console.error('❌ Firestore error:', e);
    }
  }
} catch (e) {
  console.error('❌ Firebase check failed:', e);
}

// 3. Check Network Requests
console.log('\n=== 3. CHECKING NETWORK REQUESTS ===');
const originalFetch = window.fetch;
let requestCount = 0;
window.fetch = function(url, options) {
  requestCount++;
  console.log(`🌐 Request #${requestCount}:`, url);
  
  return originalFetch.apply(this, arguments)
    .then(response => {
      if (!response.ok) {
        console.error(`❌ Request failed (${response.status}):`, url);
      } else {
        console.log(`✅ Request success (${response.status}):`, url);
      }
      return response;
    })
    .catch(error => {
      console.error(`❌ Request error:`, url, error);
      throw error;
    });
};

// 4. Check for blocking scripts
console.log('\n=== 4. CHECKING FOR BLOCKING SCRIPTS ===');
const scripts = document.querySelectorAll('script');
console.log(`Found ${scripts.length} scripts:`);
scripts.forEach((script, index) => {
  if (script.src) {
    console.log(`Script ${index + 1}: ${script.src}`);
    if (script.src.includes('analytics') || script.src.includes('gtag')) {
      console.warn(`⚠️ Analytics script detected: ${script.src}`);
    }
  }
});

// 5. Check Performance API
console.log('\n=== 5. CHECKING PERFORMANCE API ===');
try {
  if ('performance' in window) {
    console.log('✅ Performance API available');
    
    // Check for long tasks
    if ('PerformanceObserver' in window) {
      console.log('✅ PerformanceObserver available');
      
      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        entries.forEach(entry => {
          if (entry.duration > 50) {
            console.warn(`⚠️ Long task detected: ${entry.name} (${entry.duration}ms)`);
          }
        });
      });
      
      try {
        observer.observe({ entryTypes: ['longtask'] });
        console.log('✅ Long task monitoring started');
      } catch (e) {
        console.log('ℹ️ Long task monitoring not supported');
      }
    }
  } else {
    console.warn('⚠️ Performance API not available');
  }
} catch (e) {
  console.error('❌ Performance API check failed:', e);
}

// 6. Check Local Storage and Session Storage
console.log('\n=== 6. CHECKING STORAGE ===');
try {
  console.log('LocalStorage items:');
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && (key.includes('firebase') || key.includes('auth'))) {
      console.log(`  ${key}: ${localStorage.getItem(key)?.substring(0, 100)}...`);
    }
  }
  
  console.log('SessionStorage items:');
  for (let i = 0; i < sessionStorage.length; i++) {
    const key = sessionStorage.key(i);
    if (key && (key.includes('firebase') || key.includes('auth'))) {
      console.log(`  ${key}: ${sessionStorage.getItem(key)?.substring(0, 100)}...`);
    }
  }
} catch (e) {
  console.error('❌ Storage check failed:', e);
}

// 7. Check for React errors
console.log('\n=== 7. CHECKING FOR REACT ERRORS ===');
const errorBoundaryElements = document.querySelectorAll('[data-error-boundary]');
if (errorBoundaryElements.length > 0) {
  console.warn(`⚠️ Found ${errorBoundaryElements.length} error boundary elements`);
  errorBoundaryElements.forEach((el, index) => {
    console.log(`Error boundary ${index + 1}:`, el);
  });
} else {
  console.log('✅ No error boundary elements found');
}

// 8. Check for authentication-related DOM elements
console.log('\n=== 8. CHECKING DOM FOR AUTH ELEMENTS ===');
const authElements = document.querySelectorAll('[data-testid*="auth"], [class*="auth"], [id*="auth"]');
console.log(`Found ${authElements.length} auth-related elements:`);
authElements.forEach((el, index) => {
  console.log(`Auth element ${index + 1}:`, el.tagName, el.className, el.textContent?.substring(0, 50));
});

// 9. Check for loading states
const loadingElements = document.querySelectorAll('[data-testid*="loading"], [class*="loading"], [class*="spinner"]');
console.log(`Found ${loadingElements.length} loading elements:`);
loadingElements.forEach((el, index) => {
  console.log(`Loading element ${index + 1}:`, el.tagName, el.className, el.textContent?.substring(0, 50));
});

// 10. Final summary
setTimeout(() => {
  console.log('\n=== 🎯 DEBUGGING SUMMARY ===');
  console.log(`Total JavaScript errors: ${errorCount}`);
  console.log(`Total network requests: ${requestCount}`);
  console.log(`Current URL: ${window.location.href}`);
  console.log(`User agent: ${navigator.userAgent}`);
  
  if (errorCount > 0) {
    console.error('❌ JavaScript errors detected - this could be blocking authentication');
  }
  
  if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
    console.log('✅ User is authenticated - the issue might be elsewhere');
  } else {
    console.error('❌ User is not authenticated - this is the main issue');
  }
  
  console.log('\n💡 NEXT STEPS:');
  console.log('1. If errors are found, fix them first');
  console.log('2. Try the disable-performance-monitoring.js script');
  console.log('3. Try logging out and logging back in');
  console.log('4. Try incognito mode');
  console.log('5. Check Firestore security rules');
}, 2000);

console.log('🔍 Debug script loaded. Monitoring for 2 seconds...');