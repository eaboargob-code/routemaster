// Comprehensive authentication debug script
// Run this in the browser console

async function comprehensiveAuthDebug() {
  console.log('=== Comprehensive Authentication Debug ===');
  
  // Check if Firebase is loaded
  if (typeof firebase === 'undefined') {
    console.error('❌ Firebase is not loaded');
    return;
  }
  
  console.log('✅ Firebase is loaded');
  
  // Check authentication state
  const user = firebase.auth().currentUser;
  if (!user) {
    console.log('❌ No user is currently authenticated');
    console.log('🔧 SOLUTION: Go to /login and sign in with admin@example.com');
    return;
  }
  
  console.log('✅ User is authenticated:', {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified
  });
  
  // Check custom claims (current token)
  try {
    console.log('\n--- Checking Current Token Claims ---');
    const currentToken = await user.getIdTokenResult(false); // Don't force refresh
    console.log('Current custom claims:', currentToken.claims);
    
    // Check if we have admin role
    const hasAdminRole = currentToken.claims.role === 'admin';
    const hasSchoolId = !!currentToken.claims.schoolId;
    
    console.log(`Current admin role: ${hasAdminRole ? '✅ YES' : '❌ NO'}`);
    console.log(`Current school ID: ${hasSchoolId ? '✅ ' + currentToken.claims.schoolId : '❌ NO'}`);
    
    if (!hasAdminRole || !hasSchoolId) {
      console.log('\n--- Forcing Token Refresh ---');
      const refreshedToken = await user.getIdTokenResult(true); // Force refresh
      console.log('Refreshed custom claims:', refreshedToken.claims);
      
      const refreshedAdminRole = refreshedToken.claims.role === 'admin';
      const refreshedSchoolId = !!refreshedToken.claims.schoolId;
      
      console.log(`Refreshed admin role: ${refreshedAdminRole ? '✅ YES' : '❌ NO'}`);
      console.log(`Refreshed school ID: ${refreshedSchoolId ? '✅ ' + refreshedToken.claims.schoolId : '❌ NO'}`);
      
      if (refreshedAdminRole && refreshedSchoolId) {
        console.log('🎉 Custom claims are now correct! Reload the page to apply changes.');
      } else {
        console.log('⚠️ Custom claims still not updated. You may need to log out and log back in.');
      }
    }
    
  } catch (error) {
    console.error('❌ Error checking token:', error);
  }
  
  // Check Firestore connectivity
  try {
    console.log('\n--- Checking Firestore Connectivity ---');
    const db = firebase.firestore();
    
    // Try to read a simple document
    const testRef = db.doc('usersIndex/' + user.uid);
    const testDoc = await testRef.get();
    
    if (testDoc.exists) {
      console.log('✅ Firestore connectivity working');
      console.log('UsersIndex data:', testDoc.data());
    } else {
      console.log('⚠️ Firestore connected but usersIndex document not found');
    }
    
  } catch (error) {
    console.error('❌ Firestore connectivity error:', error);
    console.log('This might be due to security rules or network issues');
  }
  
  // Check if useProfile hook is working
  try {
    console.log('\n--- Checking useProfile Hook State ---');
    
    // Try to access React DevTools or check if there's a way to see the hook state
    if (window.React && window.React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED) {
      console.log('React is available - check React DevTools for useProfile state');
    }
    
    // Check if there are any error messages in the DOM
    const errorElements = document.querySelectorAll('[data-testid*="error"], .error, .alert-error');
    if (errorElements.length > 0) {
      console.log('Found error elements on page:', errorElements);
    } else {
      console.log('No error elements found on page');
    }
    
    // Check for loading indicators
    const loadingElements = document.querySelectorAll('[data-testid*="loading"], .loading, .spinner');
    if (loadingElements.length > 0) {
      console.log('Found loading elements on page:', loadingElements);
    } else {
      console.log('No loading elements found on page');
    }
    
  } catch (error) {
    console.error('Error checking page state:', error);
  }
  
  console.log('\n=== Debug Complete ===');
  console.log('If authentication is still not working:');
  console.log('1. Try logging out and logging back in');
  console.log('2. Clear browser cache and cookies');
  console.log('3. Check the browser Network tab for failed requests');
}

// Run the debug function
comprehensiveAuthDebug();