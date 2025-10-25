// Script to force Firebase Auth token refresh
// Run this in the browser console on any page where Firebase is loaded

async function forceTokenRefresh() {
  console.log('=== Force Token Refresh ===');
  
  // Get current user
  const user = firebase.auth().currentUser;
  if (!user) {
    console.error('No authenticated user found');
    return;
  }
  
  console.log('Current user:', {
    uid: user.uid,
    email: user.email
  });
  
  try {
    // Force refresh the ID token
    console.log('Forcing token refresh...');
    const token = await user.getIdTokenResult(true); // true forces refresh
    
    console.log('✅ Token refreshed successfully!');
    console.log('Updated custom claims:', token.claims);
    
    // Check if admin role is now present
    const hasAdminRole = token.claims.role === 'admin';
    const hasSchoolId = !!token.claims.schoolId;
    
    console.log(`Admin role: ${hasAdminRole ? '✅ YES' : '❌ NO'}`);
    console.log(`School ID: ${hasSchoolId ? '✅ ' + token.claims.schoolId : '❌ NO'}`);
    
    if (hasAdminRole && hasSchoolId) {
      console.log('🎉 Authentication should now work! Try refreshing the page.');
    } else {
      console.log('⚠️ Custom claims still not updated. You may need to log out and log back in.');
    }
    
  } catch (error) {
    console.error('❌ Error refreshing token:', error);
  }
}

// Run the function
forceTokenRefresh();