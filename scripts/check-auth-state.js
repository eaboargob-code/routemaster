const admin = require('firebase-admin');
const { getAuth } = require('firebase-admin/auth');

// Load environment variables
require('dotenv').config({ path: '.env.local' });

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  });
}

async function checkAuthState() {
  const email = process.argv[2] || 'superadmin@routemaster.com';
  
  try {
    console.log(`🔍 Checking authentication state for: ${email}`);
    
    // Get user by email
    const userRecord = await getAuth().getUserByEmail(email);
    console.log(`\n✅ User found in Firebase Auth:`);
    console.log(`   UID: ${userRecord.uid}`);
    console.log(`   Email: ${userRecord.email}`);
    console.log(`   Email Verified: ${userRecord.emailVerified}`);
    console.log(`   Disabled: ${userRecord.disabled}`);
    console.log(`   Creation Time: ${userRecord.metadata.creationTime}`);
    console.log(`   Last Sign In: ${userRecord.metadata.lastSignInTime || 'Never'}`);
    
    // Check custom claims
    console.log(`\n🔑 Custom Claims:`);
    if (userRecord.customClaims && Object.keys(userRecord.customClaims).length > 0) {
      console.log(JSON.stringify(userRecord.customClaims, null, 2));
    } else {
      console.log(`   No custom claims set`);
    }
    
    // Check if superadmin role is set
    const isSuperAdmin = userRecord.customClaims?.role === 'superadmin' || userRecord.customClaims?.superadmin === true;
    console.log(`\n🛡️  SuperAdmin Status: ${isSuperAdmin ? '✅ YES' : '❌ NO'}`);
    
    if (!isSuperAdmin) {
      console.log(`\n⚠️  User does not have superadmin role. Run the set-superadmin-role script to fix this.`);
    }
    
  } catch (error) {
    console.error(`❌ Error checking auth state:`, error.message);
    
    if (error.code === 'auth/user-not-found') {
      console.log(`\n💡 User with email ${email} not found in Firebase Auth.`);
      console.log(`   Please create an account by signing up first.`);
    }
  }
}

checkAuthState().catch(console.error);