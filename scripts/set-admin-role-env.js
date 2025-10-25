// Script to set a user's role to admin using environment variables
// Usage: node scripts/set-admin-role-env.js --email=your-email@example.com --schoolId=TRP001

const admin = require("firebase-admin");
const minimist = require("minimist");
require('dotenv').config({ path: '.env.local' });

async function main() {
  const args = minimist(process.argv.slice(2));
  const email = args.email;
  const schoolId = args.schoolId || "TRP001"; // Default school ID
  
  if (!email) {
    console.error("Error: Please provide --email=your-email@example.com");
    process.exit(1);
  }

  console.log(`\n--- Set Admin Role Script (ENV) ---`);
  console.log(`Email: ${email}`);
  console.log(`School ID: ${schoolId}`);
  console.log(`----------------------------------\n`);

  // Initialize Firebase Admin SDK with environment variables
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
    console.log("✅ Firebase Admin SDK initialized successfully");
  } catch (error) {
    console.error("❌ Failed to initialize Firebase Admin SDK:", error.message);
    console.error("Make sure your .env.local file has the correct Firebase credentials");
    process.exit(1);
  }

  const db = admin.firestore();

  try {
    // Get user by email
    const userRecord = await admin.auth().getUserByEmail(email);
    const uid = userRecord.uid;
    
    console.log(`✅ Found user: ${email} (UID: ${uid})`);

    // Set custom claims for the user
    await admin.auth().setCustomUserClaims(uid, {
      role: "admin",
      schoolId: schoolId
    });
    console.log(`✅ Set custom claims: role=admin, schoolId=${schoolId}`);

    // Check if user document exists in the school
    const userDocRef = db.doc(`schools/${schoolId}/users/${uid}`);
    const userDoc = await userDocRef.get();

    if (userDoc.exists) {
      // Update existing user document
      await userDocRef.update({
        role: "admin",
        active: true,
        pending: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log(`✅ Updated existing user role to admin in Firestore`);
    } else {
      // Create new user document
      await userDocRef.set({
        email: email,
        displayName: userRecord.displayName || email.split('@')[0],
        role: "admin",
        schoolId: schoolId,
        active: true,
        pending: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log(`✅ Created new user document with admin role in Firestore`);
    }

    // Also create/update the usersIndex document for login
    const userIndexRef = db.doc(`usersIndex/${uid}`);
    await userIndexRef.set({
      schoolId: schoolId,
      role: "admin",
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    console.log(`✅ Updated usersIndex for login`);

    console.log(`\n🎉 Success! User ${email} now has admin role for school ${schoolId}`);
    console.log(`Custom claims and Firestore documents have been updated.`);
    console.log(`You may need to refresh your browser or log out/in again for changes to take effect.`);

  } catch (error) {
    console.error("❌ Error setting admin role:", error.message);
    
    if (error.code === 'auth/user-not-found') {
      console.log(`\n❌ User with email ${email} not found in Firebase Auth.`);
      console.log("Please make sure you've created an account by signing up first.");
    }
  }
}

main().catch(console.error);