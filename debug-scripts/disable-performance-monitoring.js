// Script to disable performance monitoring temporarily
// Run this in browser console to test if performance monitoring is blocking authentication

console.log('🔧 Disabling performance monitoring...');

// Disable performance observers
if (typeof window !== 'undefined' && 'PerformanceObserver' in window) {
  // Override PerformanceObserver to prevent new observers
  const originalPerformanceObserver = window.PerformanceObserver;
  window.PerformanceObserver = function() {
    console.log('PerformanceObserver creation blocked');
    return {
      observe: () => {},
      disconnect: () => {},
      takeRecords: () => []
    };
  };
  
  console.log('✅ PerformanceObserver disabled');
}

// Disable Firebase Analytics and Performance if they exist
try {
  if (typeof firebase !== 'undefined') {
    // Try to disable analytics
    if (firebase.analytics) {
      console.log('🚫 Disabling Firebase Analytics...');
      // Override analytics methods
      const analytics = firebase.analytics();
      if (analytics) {
        analytics.logEvent = () => {};
        analytics.setUserId = () => {};
        analytics.setUserProperties = () => {};
        console.log('✅ Firebase Analytics disabled');
      }
    }
    
    // Try to disable performance monitoring
    if (firebase.performance) {
      console.log('🚫 Disabling Firebase Performance...');
      const performance = firebase.performance();
      if (performance) {
        performance.trace = () => ({
          start: () => {},
          stop: () => {},
          putAttribute: () => {},
          putMetric: () => {},
          incrementMetric: () => {}
        });
        console.log('✅ Firebase Performance disabled');
      }
    }
  }
} catch (error) {
  console.log('Firebase not available or already disabled:', error.message);
}

// Disable custom monitoring
try {
  if (typeof window !== 'undefined') {
    // Override console methods that might be used by monitoring
    const originalConsoleLog = console.log;
    const originalConsoleWarn = console.warn;
    const originalConsoleError = console.error;
    
    // Filter out performance-related logs
    console.log = (...args) => {
      const message = args.join(' ');
      if (!message.includes('Performance') && !message.includes('📊') && !message.includes('⚡')) {
        originalConsoleLog.apply(console, args);
      }
    };
    
    console.warn = (...args) => {
      const message = args.join(' ');
      if (!message.includes('Performance') && !message.includes('📊') && !message.includes('⚡')) {
        originalConsoleWarn.apply(console, args);
      }
    };
    
    console.error = (...args) => {
      const message = args.join(' ');
      if (!message.includes('Performance') && !message.includes('📊') && !message.includes('⚡')) {
        originalConsoleError.apply(console, args);
      }
    };
    
    console.log('✅ Performance logging filtered');
  }
} catch (error) {
  console.error('Error disabling monitoring:', error);
}

// Override fetch to prevent analytics calls
try {
  const originalFetch = window.fetch;
  window.fetch = function(url, options) {
    // Block analytics and performance monitoring requests
    if (typeof url === 'string') {
      if (url.includes('analytics') || 
          url.includes('performance') || 
          url.includes('gtag') ||
          url.includes('google-analytics') ||
          url.includes('firebase') && (url.includes('analytics') || url.includes('performance'))) {
        console.log('🚫 Blocked monitoring request:', url);
        return Promise.resolve(new Response('{}', { status: 200 }));
      }
    }
    return originalFetch.apply(this, arguments);
  };
  
  console.log('✅ Monitoring network requests blocked');
} catch (error) {
  console.error('Error overriding fetch:', error);
}

console.log('🎉 Performance monitoring disabled! Now test authentication...');
console.log('💡 Try refreshing the page or navigating to /admin');

// Force token refresh after disabling monitoring
if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
  console.log('🔄 Forcing token refresh...');
  firebase.auth().currentUser.getIdTokenResult(true)
    .then(token => {
      console.log('✅ Token refreshed with claims:', token.claims);
      console.log('🔄 Reloading page...');
      location.reload();
    })
    .catch(error => {
      console.error('❌ Token refresh failed:', error);
    });
}