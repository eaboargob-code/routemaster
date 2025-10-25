const admin = require('firebase-admin');
require('dotenv').config({ path: '.env.local' });

// Initialize Firebase Admin
const serviceAccount = {
  type: "service_account",
  project_id: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  private_key_id: process.env.FIREBASE_ADMIN_PRIVATE_KEY_ID,
  private_key: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  client_email: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
  client_id: process.env.FIREBASE_ADMIN_CLIENT_ID,
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: `https://www.googleapis.com/robot/v1/metadata/x509/${process.env.FIREBASE_ADMIN_CLIENT_EMAIL}`
};

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: `https://${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}-default-rtdb.firebaseio.com/`
});

async function testSuperAdminAuth() {
  try {
    const email = 'superadmin@routemaster.com';
    console.log(`Testing SuperAdmin authentication for: ${email}`);
    
    // Get user by email
    const userRecord = await admin.auth().getUserByEmail(email);
    console.log(`User found:`, {
      uid: userRecord.uid,
      email: userRecord.email,
      customClaims: userRecord.customClaims
    });
    
    // Check if user has superadmin role
    const isSuperAdmin = userRecord.customClaims?.role === 'superadmin' || userRecord.customClaims?.superadmin === true;
    console.log(`Is SuperAdmin: ${isSuperAdmin}`);
    
    // Check Firestore data
    const db = admin.firestore();
    
    // Check usersIndex
    const usersIndexRef = db.collection('usersIndex').doc(userRecord.uid);
    const usersIndexSnap = await usersIndexRef.get();
    
    if (usersIndexSnap.exists()) {
      console.log(`UsersIndex data:`, usersIndexSnap.data());
    } else {
      console.log(`No usersIndex document found for ${userRecord.uid}`);
    }
    
    // Check if there's a user document in any school
    const schoolsSnapshot = await db.collection('schools').get();
    let foundInSchool = false;
    
    for (const schoolDoc of schoolsSnapshot.docs) {
      const userInSchoolRef = db.collection('schools').doc(schoolDoc.id).collection('users').doc(userRecord.uid);
      const userInSchoolSnap = await userInSchoolRef.get();
      
      if (userInSchoolSnap.exists()) {
        console.log(`Found user in school ${schoolDoc.id}:`, userInSchoolSnap.data());
        foundInSchool = true;
        break;
      }
    }
    
    if (!foundInSchool) {
      console.log(`User not found in any school collection`);
    }
    
    // Check root users collection
    const rootUserRef = db.collection('users').doc(userRecord.uid);
    const rootUserSnap = await rootUserRef.get();
    
    if (rootUserSnap.exists()) {
      console.log(`Root users collection data:`, rootUserSnap.data());
    } else {
      console.log(`No document in root users collection`);
    }
    
    console.log(`\nSummary:`);
    console.log(`- User exists: ✓`);
    console.log(`- Has superadmin claims: ${isSuperAdmin ? '✓' : '✗'}`);
    console.log(`- Has usersIndex document: ${usersIndexSnap.exists() ? '✓' : '✗'}`);
    console.log(`- Found in school: ${foundInSchool ? '✓' : '✗'}`);
    console.log(`- Has root user document: ${rootUserSnap.exists() ? '✓' : '✗'}`);
    
  } catch (error) {
    console.error('Error testing SuperAdmin auth:', error);
  } finally {
    process.exit(0);
  }
}

testSuperAdminAuth();