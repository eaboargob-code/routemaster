// Script to set a user's role to superadmin in usersIndex
// Usage: node scripts/set-superadmin-role.js --email=your-email@example.com

const admin = require("firebase-admin");
const minimist = require("minimist");
require('dotenv').config({ path: '.env.local' });

async function main() {
  const args = minimist(process.argv.slice(2));
  const email = args.email;
  
  if (!email) {
    console.error("Error: Please provide --email=your-email@example.com");
    process.exit(1);
  }

  console.log(`\n--- Set SuperAdmin Role Script ---`);
  console.log(`Email: ${email}`);
  console.log(`----------------------------------\n`);

  // Initialize Firebase Admin SDK
  if (!admin.apps.length) {
    try {
      const serviceAccount = {
        type: "service_account",
        project_id: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
        private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        client_email: process.env.FIREBASE_CLIENT_EMAIL,
        client_id: process.env.FIREBASE_CLIENT_ID,
        auth_uri: "https://accounts.google.com/o/oauth2/auth",
        token_uri: "https://oauth2.googleapis.com/token",
        auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
        client_x509_cert_url: `https://www.googleapis.com/robot/v1/metadata/x509/${process.env.FIREBASE_CLIENT_EMAIL}`
      };

      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        databaseURL: `https://${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}-default-rtdb.firebaseio.com`
      });
      console.log("Firebase Admin SDK initialized successfully");
    } catch (error) {
      console.error("Failed to initialize Firebase Admin SDK:", error.message);
      console.log("\nMake sure your .env.local file contains all required Firebase Admin credentials:");
      console.log("- NEXT_PUBLIC_FIREBASE_PROJECT_ID");
      console.log("- FIREBASE_CLIENT_EMAIL");
      console.log("- FIREBASE_PRIVATE_KEY");
      console.log("- FIREBASE_PRIVATE_KEY_ID");
      console.log("- FIREBASE_CLIENT_ID");
      process.exit(1);
    }
  }

  const db = admin.firestore();

  try {
    // Get user by email
    const userRecord = await admin.auth().getUserByEmail(email);
    const uid = userRecord.uid;
    
    console.log(`Found user: ${email} (UID: ${uid})`);

    // Set superadmin role in usersIndex
    const userIndexRef = db.doc(`usersIndex/${uid}`);
    await userIndexRef.set({
      role: "superadmin",
      email: email,
      displayName: userRecord.displayName || email.split('@')[0],
      active: true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    console.log(`✅ Updated usersIndex with superadmin role`);

    // Also set Firebase Auth custom claims for additional security
    await admin.auth().setCustomUserClaims(uid, {
      role: "superadmin",
      superadmin: true
    });
    console.log(`✅ Set Firebase Auth custom claims`);

    console.log(`\n🎉 Success! User ${email} now has superadmin role`);
    console.log(`You can now log in and access SuperAdmin features at /superadmin`);
    console.log(`\nNote: The user may need to sign out and sign back in for custom claims to take effect.`);

  } catch (error) {
    console.error("Error setting superadmin role:", error.message);
    
    if (error.code === 'auth/user-not-found') {
      console.log(`\n❌ User with email ${email} not found in Firebase Auth.`);
      console.log("Please make sure you've created an account by signing up first.");
    }
  }
}

main().catch(console.error);