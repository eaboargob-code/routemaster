// Debug script to check page loading status
console.log('=== PAGE LOADING DEBUG ===');
console.log('URL:', window.location.href);
console.log('Document ready state:', document.readyState);
console.log('Page title:', document.title);

// Check if React is loaded
console.log('React loaded:', typeof React !== 'undefined');

// Check for any visible content
const bodyContent = document.body.innerText.trim();
console.log('Body content length:', bodyContent.length);
console.log('Body content preview:', bodyContent.substring(0, 200));

// Check for loading indicators
const loadingElements = document.querySelectorAll('[data-loading], .loading, .spinner');
console.log('Loading elements found:', loadingElements.length);

// Check for error messages
const errorElements = document.querySelectorAll('.error, [data-error]');
console.log('Error elements found:', errorElements.length);

// Check console errors
console.log('Console errors in last 5 seconds...');
const originalError = console.error;
console.error = function(...args) {
  console.log('ERROR CAPTURED:', ...args);
  originalError.apply(console, args);
};

// Check if authentication context is available
setTimeout(() => {
  console.log('=== AUTH STATE CHECK ===');
  try {
    // Try to access window object for any auth state
    if (window.__NEXT_DATA__) {
      console.log('Next.js data available');
    }
    
    // Check for Firebase auth
    if (window.firebase) {
      console.log('Firebase available');
    }
    
    console.log('=== END DEBUG ===');
  } catch (e) {
    console.log('Error checking auth state:', e);
  }
}, 2000);