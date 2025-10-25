// Debug script to check user document existence and permissions
// Run this in the browser console on the admin page

async function debugUserDocument() {
  console.log('=== User Document Debug ===');
  
  // Get current user
  const user = firebase.auth().currentUser;
  if (!user) {
    console.error('No authenticated user found');
    return;
  }
  
  console.log('Current user:', {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName
  });
  
  // Check custom claims
  try {
    const token = await user.getIdTokenResult(true);
    console.log('Custom claims:', token.claims);
  } catch (error) {
    console.error('Error getting custom claims:', error);
  }
  
  // Check usersIndex document
  try {
    const usersIndexRef = firebase.firestore().doc(`usersIndex/${user.uid}`);
    const usersIndexSnap = await usersIndexRef.get();
    
    if (usersIndexSnap.exists()) {
      const data = usersIndexSnap.data();
      console.log('UsersIndex document:', data);
      
      const schoolId = data.schoolId;
      if (schoolId) {
        console.log(`Found schoolId: ${schoolId}`);
        
        // Check school document
        try {
          const schoolRef = firebase.firestore().doc(`schools/${schoolId}`);
          const schoolSnap = await schoolRef.get();
          
          if (schoolSnap.exists()) {
            console.log('School document exists:', schoolSnap.data());
          } else {
            console.error(`School document does not exist: schools/${schoolId}`);
          }
        } catch (error) {
          console.error(`Error accessing school document:`, error);
        }
        
        // Check user document in school collection
        try {
          const schoolUserRef = firebase.firestore().doc(`schools/${schoolId}/users/${user.uid}`);
          const schoolUserSnap = await schoolUserRef.get();
          
          if (schoolUserSnap.exists()) {
            console.log('School user document exists:', schoolUserSnap.data());
          } else {
            console.error(`School user document does not exist: schools/${schoolId}/users/${user.uid}`);
            
            // Check if user exists in root users collection
            try {
              const rootUserRef = firebase.firestore().doc(`users/${user.uid}`);
              const rootUserSnap = await rootUserRef.get();
              
              if (rootUserSnap.exists()) {
                console.log('Root user document exists:', rootUserSnap.data());
                console.log('ISSUE: User exists in root collection but not in school collection');
              } else {
                console.error('User document does not exist in either location');
              }
            } catch (error) {
              console.error('Error checking root user document:', error);
            }
          }
        } catch (error) {
          console.error(`Error accessing school user document:`, error);
          console.log('This might be a permissions issue with Firestore rules');
        }
      } else {
        console.error('No schoolId found in usersIndex document');
      }
    } else {
      console.error('UsersIndex document does not exist');
    }
  } catch (error) {
    console.error('Error accessing usersIndex:', error);
  }
  
  console.log('=== Debug Complete ===');
}

// Run the debug function
debugUserDocument();