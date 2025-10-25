// Test script to debug authentication issues
// Run this in browser console on the admin page

console.log('=== Firebase Auth Debug ===');

// Check if Firebase is loaded
if (typeof window !== 'undefined' && window.firebase) {
  console.log('✓ Firebase SDK loaded');
} else {
  console.log('✗ Firebase SDK not found');
}

// Check auth state
if (typeof auth !== 'undefined') {
  console.log('✓ Auth object available');
  console.log('Current user:', auth.currentUser);
  
  if (auth.currentUser) {
    console.log('User details:', {
      uid: auth.currentUser.uid,
      email: auth.currentUser.email,
      emailVerified: auth.currentUser.emailVerified
    });
    
    // Check custom claims
    auth.currentUser.getIdTokenResult(true).then(tokenResult => {
      console.log('Custom claims:', tokenResult.claims);
      console.log('Role from claims:', tokenResult.claims.role);
      console.log('SchoolId from claims:', tokenResult.claims.schoolId);
    }).catch(err => {
      console.error('Error getting token:', err);
    });
  } else {
    console.log('✗ No current user');
  }
} else {
  console.log('✗ Auth object not available');
}

// Check Firestore connectivity
if (typeof db !== 'undefined') {
  console.log('✓ Firestore available');
  
  // Test basic connectivity
  import('firebase/firestore').then(({ doc, getDoc }) => {
    const testDoc = doc(db, 'test', 'connectivity');
    getDoc(testDoc).then(() => {
      console.log('✓ Firestore connectivity OK');
    }).catch(err => {
      console.error('✗ Firestore connectivity error:', err);
    });
  });
} else {
  console.log('✗ Firestore not available');
}

// Check network connectivity
fetch('https://www.google.com/favicon.ico', { mode: 'no-cors' })
  .then(() => console.log('✓ Network connectivity OK'))
  .catch(err => console.error('✗ Network connectivity error:', err));

console.log('=== End Debug ===');