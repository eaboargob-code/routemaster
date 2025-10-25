// Script to check user status by UID
// Usage: node scripts/check-user-by-uid.js TCntUk7XYJRLnTJcrQGEx9PUUGr1

const admin = require("firebase-admin");
require('dotenv').config({ path: '.env.local' });

async function main() {
  const uid = process.argv[2];
  
  if (!uid) {
    console.error("Error: Please provide UID as argument");
    console.error("Usage: node scripts/check-user-by-uid.js <UID>");
    process.exit(1);
  }

  console.log(`\n--- User Status Check by UID ---`);
  console.log(`UID: ${uid}`);
  console.log(`--------------------------------\n`);

  // Initialize Firebase Admin SDK
  try {
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        }),
      });
    }
    console.log("✅ Firebase Admin SDK initialized");
  } catch (error) {
    console.error("❌ Failed to initialize Firebase Admin SDK:", error.message);
    process.exit(1);
  }

  const db = admin.firestore();

  try {
    // Get user by UID
    const userRecord = await admin.auth().getUser(uid);
    
    console.log(`✅ Found user in Firebase Auth:`);
    console.log(`   UID: ${userRecord.uid}`);
    console.log(`   Email: ${userRecord.email}`);
    console.log(`   Display Name: ${userRecord.displayName || 'Not set'}`);
    console.log(`   Email Verified: ${userRecord.emailVerified}`);
    console.log(`   Disabled: ${userRecord.disabled}`);

    // Check custom claims
    console.log(`\n🔑 Custom Claims:`);
    if (userRecord.customClaims && Object.keys(userRecord.customClaims).length > 0) {
      console.log(JSON.stringify(userRecord.customClaims, null, 2));
    } else {
      console.log(`   No custom claims set`);
    }

    // Check usersIndex
    const userIndexRef = db.doc(`usersIndex/${uid}`);
    const userIndexDoc = await userIndexRef.get();
    
    if (userIndexDoc.exists) {
      const indexData = userIndexDoc.data();
      console.log(`\n✅ Found usersIndex document:`);
      console.log(`   School ID: ${indexData.schoolId}`);
      console.log(`   Display Name: ${indexData.displayName || 'Not set'}`);
      console.log(`   Active: ${indexData.active}`);
      console.log(`   Data:`, JSON.stringify(indexData, null, 2));

      const schoolId = indexData.schoolId;
      if (schoolId) {
        // Check school document
        const schoolRef = db.doc(`schools/${schoolId}`);
        const schoolDoc = await schoolRef.get();
        
        if (schoolDoc.exists) {
          const schoolData = schoolDoc.data();
          console.log(`\n✅ Found school document (${schoolId}):`);
          console.log(`   Name: ${schoolData.name}`);
          console.log(`   City: ${schoolData.city}`);
        } else {
          console.log(`\n❌ School document not found: schools/${schoolId}`);
        }

        // Check user document in school collection
        const schoolUserRef = db.doc(`schools/${schoolId}/users/${uid}`);
        const schoolUserDoc = await schoolUserRef.get();
        
        if (schoolUserDoc.exists) {
          const userData = schoolUserDoc.data();
          console.log(`\n✅ Found user document in school collection:`);
          console.log(`   Path: schools/${schoolId}/users/${uid}`);
          console.log(`   Role: ${userData.role}`);
          console.log(`   Active: ${userData.active}`);
          console.log(`   Pending: ${userData.pending}`);
          console.log(`   Data:`, JSON.stringify(userData, null, 2));
        } else {
          console.log(`\n❌ User document NOT found in school collection:`);
          console.log(`   Path: schools/${schoolId}/users/${uid}`);
          
          // Check root users collection as fallback
          const rootUserRef = db.doc(`users/${uid}`);
          const rootUserDoc = await rootUserRef.get();
          
          if (rootUserDoc.exists) {
            const rootUserData = rootUserDoc.data();
            console.log(`\n⚠️  Found user document in ROOT collection instead:`);
            console.log(`   Path: users/${uid}`);
            console.log(`   Role: ${rootUserData.role}`);
            console.log(`   Data:`, JSON.stringify(rootUserData, null, 2));
            console.log(`\n🔧 SOLUTION: User document needs to be moved/copied to school collection`);
          } else {
            console.log(`\n❌ User document NOT found in root collection either`);
            console.log(`\n🔧 SOLUTION: User document needs to be created`);
          }
        }
      } else {
        console.log(`\n❌ No schoolId found in usersIndex`);
      }
    } else {
      console.log(`\n❌ usersIndex document not found: usersIndex/${uid}`);
    }

  } catch (error) {
    console.error("❌ Error checking user status:", error.message);
    console.error(error);
  }
}

main().catch(console.error);