// functions/src/index.ts
import { onDocumentWritten, Change } from "firebase-functions/v2/firestore";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";
import { onObjectFinalized } from "firebase-functions/v2/storage";
import * as logger from "firebase-functions/logger";

import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { getStorage } from "firebase-admin/storage";
import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import sharp from "sharp";
// Re-export callable with ESM-friendly extension for Node runtime
// @ts-ignore: Compiled output will target .js
export { getSystemStats } from "./getSystemStats.js";
// @ts-ignore: Compiled output will target .js
export { getSchoolsSummary } from "./getSchoolsSummary.js";
// @ts-ignore: Compiled output will target .js
export { getAdminUsersSummary } from "./getAdminUsersSummary.js";
// @ts-ignore: Compiled output will target .js
export { getSystemSettings } from "./getSystemSettings.js";
// @ts-ignore: Compiled output will target .js
export { setSystemSettings } from "./setSystemSettings.js";
// @ts-ignore: Compiled output will target .js
export { startTrip } from "./startTrip.js";
// @ts-ignore: Compiled output will target .js
export { endTrip } from "./endTrip.js";

/* ------------------------------------------------------------------ */
/* Global config + Admin init                                         */
/* ------------------------------------------------------------------ */

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();
const storage = getStorage();
const messaging = getMessaging();

const THUMB_WIDTH = 128;
const THUMB_HEIGHT = 128;

/* ------------------------------------------------------------------ */
/*                         Passenger Updates                          */
/* ------------------------------------------------------------------ */


/**
 * Recompute counts for a trip by scanning its passengers subcollection.
 */
async function recomputeTripCounts(schoolId: string, tripId: string): Promise<void> {
  const tripRef = db.doc(`schools/${schoolId}/trips/${tripId}`);
  const paxCol = tripRef.collection("passengers");

  const snap = await paxCol.get();

  let boarded = 0;
  let dropped = 0;
  let absent = 0;
  let pending = 0;

  snap.forEach((d) => {
    const s = (d.get("status") as string) || "pending";
    switch (s) {
      case "boarded":
        boarded++;
        break;
      case "dropped":
        dropped++;
        break;
      case "absent":
        absent++;
        break;
      default:
        pending++;
        break;
    }
  });

  await tripRef.update({
    counts: { boarded, dropped, absent, pending },
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Sends a push notification to all linked parents of a student and creates inbox entries.
 */
async function sendNotificationsToParents(schoolId: string, studentId: string, studentName: string, status: string) {
    if (!studentId || !schoolId) return;

    logger.info(`Sending notifications for ${studentName} (${studentId}) with status ${status}`);

    try {
        // 1. Find all parents linked to this student
        const parentLinksQuery = db.collection(`schools/${schoolId}/parentStudents`).where('studentIds', 'array-contains', studentId);
        const parentLinksSnap = await parentLinksQuery.get();

        if (parentLinksSnap.empty) {
            logger.log(`No parents linked to student ${studentId}.`);
            return;
        }

        const parentIds = parentLinksSnap.docs.map(doc => doc.id);
        
        // 2. Get FCM tokens for each parent
        const parentDocs = await db.getAll(...parentIds.map(id => db.doc(`schools/${schoolId}/users/${id}`)));
        
        const allTokens: string[] = [];
        parentDocs.forEach(doc => {
            const tokens = doc.data()?.fcmTokens;
            if (Array.isArray(tokens)) {
                allTokens.push(...tokens);
            }
        });
        
        if (allTokens.length === 0) {
            logger.log(`No FCM tokens found for parents of student ${studentId}.`);
            // Continue to create inbox entries even if push cannot be delivered
        }
        
        // 3. Construct message (only send if tokens exist)
        if (allTokens.length > 0) {
            const message = {
                notification: {
                    title: `Bus Status Update for ${studentName}`,
                    body: `${studentName} has been marked as '${status}'.`,
                },
                data: {
                    studentId: studentId,
                    studentName: studentName,
                    status: status,
                    kind: 'passengerStatus',
                },
                tokens: allTokens,
            };

            const response = await messaging.sendEachForMulticast(message);
            logger.info(`Successfully sent ${response.successCount} messages for student ${studentId}.`);
            if (response.failureCount > 0) {
                // Basic error logging, can be expanded to handle token cleanup
                logger.warn(`Failed to send ${response.failureCount} messages for student ${studentId}.`);
            }
        }

        // 4. Create inbox entries for each parent
        const batch = db.batch();
        const timestamp = FieldValue.serverTimestamp();
        
        for (const parentId of parentIds) {
            const inboxRef = db.collection(`schools/${schoolId}/users/${parentId}/inbox`).doc();
            batch.set(inboxRef, {
                kind: 'studentAbsent',
                title: `Bus Status Update for ${studentName}`,
                body: `${studentName} has been marked as '${status}'.`,
                 studentId: studentId,
                 studentName: studentName,
                 status: status,
                 createdAt: timestamp,
                 read: false,
             });
        }
        
        await batch.commit();
        logger.info(`Created inbox entries for ${parentIds.length} parents regarding student ${studentId}.`);

    } catch (error) {
        logger.error(`Error sending notifications for student ${studentId}:`, error);
    }
}

/**
 * Sends push notifications to parents when a trip starts or ends.
 */
async function notifyParentsForTripStatus(schoolId: string, tripId: string, status: 'active' | 'ended') {
    try {
        logger.info(`Sending trip ${status} notifications for trip ${tripId} in school ${schoolId}`);

        // 1. Get trip details and passengers
        const tripRef = db.doc(`schools/${schoolId}/trips/${tripId}`);
        const tripDoc = await tripRef.get();
        
        if (!tripDoc.exists) {
            logger.warn(`Trip ${tripId} not found in school ${schoolId}`);
            return;
        }

        const tripData = tripDoc.data();
        const routeName = tripData?.routeName || 'Bus Route';
        
        // Get all passengers for this trip
        const passengersSnap = await tripRef.collection('passengers').get();
        
        if (passengersSnap.empty) {
            logger.log(`No passengers found for trip ${tripId}`);
            return;
        }

        // 2. Collect unique student IDs
        const studentIds = new Set<string>();
        passengersSnap.forEach(doc => {
            const studentId = doc.data().studentId;
            if (studentId) {
                studentIds.add(studentId);
            }
        });

        if (studentIds.size === 0) {
            logger.log(`No valid student IDs found for trip ${tripId}`);
            return;
        }

        // 3. Find all parents linked to these students
        const parentIds = new Set<string>();
        
        for (const studentId of studentIds) {
            const parentLinksQuery = db.collection(`schools/${schoolId}/parentStudents`).where('studentIds', 'array-contains', studentId);
            const parentLinksSnap = await parentLinksQuery.get();
            
            parentLinksSnap.forEach(doc => {
                parentIds.add(doc.id);
            });
        }

        if (parentIds.size === 0) {
            logger.log(`No parents found for students in trip ${tripId}`);
            return;
        }

        // 4. Get FCM tokens for all parents
        const parentDocs = await db.getAll(...Array.from(parentIds).map(id => db.doc(`schools/${schoolId}/users/${id}`)));
        
        const allTokens: string[] = [];
        parentDocs.forEach(doc => {
            const tokens = doc.data()?.fcmTokens;
            if (Array.isArray(tokens)) {
                allTokens.push(...tokens);
            }
        });

        if (allTokens.length === 0) {
            logger.log(`No FCM tokens found for parents of trip ${tripId}`);
            // Continue to create inbox entries even if push cannot be delivered
        }

        // 5. Derive trip direction
        const normalizeDirection = (d: any): 'toSchool' | 'fromSchool' | undefined => {
            if (!d) return undefined;
            const s = String(d).toLowerCase();
            if (s === 'toschool' || s === 'to_school' || s === 'morning' || s === 'pickup') return 'toSchool';
            if (s === 'fromschool' || s === 'from_school' || s === 'afternoon' || s === 'dropoff') return 'fromSchool';
            return undefined;
        };
        const direction = normalizeDirection(tripData?.direction) || normalizeDirection((tripData as any)?.routeMode) || normalizeDirection((tripData as any)?.routeDirection);
        const dirText = direction === 'toSchool' ? 'To School' : direction === 'fromSchool' ? 'From School' : undefined;

        // 6. Construct notification message
        const title = status === 'active' ? `${routeName} Trip Started${dirText ? ' · ' + dirText : ''}` : `${routeName} Trip Ended${dirText ? ' · ' + dirText : ''}`;
        const body = status === 'active' 
            ? `The ${routeName} trip has started${dirText ? ` (${dirText})` : ''}.`
            : `The ${routeName} trip has ended${dirText ? ` (${dirText})` : ''}.`;

        // 7. Send FCM messages if tokens exist
        if (allTokens.length > 0) {
            const message = {
                notification: { title, body },
                data: {
                    tripId: tripId,
                    routeName: routeName,
                    status: status,
                    direction: direction || '',
                    kind: status === 'active' ? 'tripStarted' : 'tripEnded',
                },
                tokens: allTokens,
            };

            const response = await messaging.sendEachForMulticast(message);
            logger.info(`Successfully sent ${response.successCount} trip ${status} messages for trip ${tripId}.`);
            if (response.failureCount > 0) {
                logger.warn(`Failed to send ${response.failureCount} trip ${status} messages for trip ${tripId}.`);
            }
        }

        // 8. Create inbox entries for each parent
        const batch = db.batch();
        const timestamp = FieldValue.serverTimestamp();
        
        for (const parentId of parentIds) {
            const inboxRef = db.collection(`schools/${schoolId}/users/${parentId}/inbox`).doc();
            batch.set(inboxRef, {
                kind: status === 'active' ? 'tripStarted' : 'tripEnded',
                title,
                body,
                tripId: tripId,
                routeName: routeName,
                status: status,
                direction: direction || '',
                createdAt: timestamp,
                read: false,
            });
        }
        
        await batch.commit();
        logger.info(`Created inbox entries for ${parentIds.size} parents regarding trip ${status} for ${tripId}.`);

    } catch (error) {
        logger.error(`Error sending trip ${status} notifications for trip ${tripId}:`, error);
    }
}


export const onPassengerWrite = onDocumentWritten(
  {
    document: "schools/{schoolId}/trips/{tripId}/passengers/{passengerId}",
    region: "us-central1",
    timeoutSeconds: 60,
    memory: "128MiB",
  },
  async (event) => {
    const { schoolId, tripId } = event.params as { schoolId: string; tripId: string };
    
    // --- Recompute Counts ---
    try {
      await recomputeTripCounts(schoolId, tripId);
    } catch (err) {
      logger.error("recomputeTripCounts failed", { schoolId, tripId, err });
      // We don't re-throw because we still want to attempt notifications
    }

    // --- Send Notifications ---
    // DISABLED: Notifications are now handled by the unified notification system in notify.js
    // This prevents duplicate notifications from the old system
    /*
    const beforeData = event.data?.before.data();
    const afterData = event.data?.after.data();

    // Check if the status has actually changed to avoid sending notifications on other updates.
    if (afterData && beforeData?.status !== afterData?.status) {
        const studentId = afterData.studentId;
        const studentName = afterData.studentName || 'Your child';
        const newStatus = afterData.status;

        // Don't send for 'pending' or on initial document creation
        if (newStatus && newStatus !== 'pending') {
            await sendNotificationsToParents(schoolId, studentId, studentName, newStatus);
        }
    }
    */
  }
);


/* ------------------------------------------------------------------ */
/*                       Profile Photo Thumbnailing                     */
/* ------------------------------------------------------------------ */

// Temporarily commented out due to storage bucket region issue
/*
export const onProfilePhotoUpload = onObjectFinalized(
  {
    region: "us-central1",
    bucket: process.env.GCLOUD_PROJECT ? `${process.env.GCLOUD_PROJECT}.appspot.com` : undefined,
    cpu: 1,
    memory: "512MiB",
    timeoutSeconds: 120,
  },
  async (event) => {
    const filePath = event.data.name;
    const bucket = storage.bucket(event.data.bucket);
    
    // 1. Path and context validation
    const pathParts = filePath.split("/");
    if (pathParts.length < 4 || pathParts[0] !== "schools" || pathParts[2] !== "students") {
      logger.log(`Skipping file that is not a student profile photo: ${filePath}`);
      return;
    }
    
    const fileName = path.basename(filePath);
    if (!fileName.startsWith('profile.')) {
        logger.log(`Skipping non-profile file: ${fileName}`);
        return;
    }
    if (fileName.includes(`_${THUMB_WIDTH}.`)) {
        logger.log(`Skipping already-a-thumbnail file: ${fileName}`);
        return;
    }

    const schoolId = pathParts[1];
    const studentId = pathParts[3];
    logger.info(`Processing profile photo for student ${studentId} in school ${schoolId}`);

    // 2. Download original file to a temporary location
    const tempFilePath = path.join(os.tmpdir(), fileName);
    try {
        await bucket.file(filePath).download({ destination: tempFilePath });
    } catch (err: any) {
        if (err.code === 404) {
            logger.warn(`Original file not found, possibly already deleted: ${filePath}`);
            return;
        }
        throw err; // re-throw other errors
    }
    logger.info(`Downloaded original file to ${tempFilePath}`);
    
    // 3. Generate thumbnail using sharp
    const thumbFileName = `${path.parse(fileName).name}_${THUMB_WIDTH}${path.parse(fileName).ext}`;
    const thumbFilePath = path.join(os.tmpdir(), thumbFileName);
    
    await sharp(tempFilePath)
        .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover' })
        .toFile(thumbFilePath);
    
    // 4. Upload thumbnail
    const thumbUploadPath = path.join(path.dirname(filePath), thumbFileName);
    const [uploadedFile] = await bucket.upload(thumbFilePath, {
      destination: thumbUploadPath,
      metadata: { contentType: event.data.contentType },
    });
    
    fs.unlinkSync(tempFilePath);
    fs.unlinkSync(thumbFilePath);
    logger.info(`Uploaded thumbnail to ${thumbUploadPath}`);

    // 5. Get public URL and update Firestore
    const thumbUrl = uploadedFile.publicUrl();
    const studentRef = db.doc(`schools/${schoolId}/students/${studentId}`);

    try {
      await studentRef.update({
        photoUrlThumb: thumbUrl,
        updatedAt: FieldValue.serverTimestamp(),
      });
      logger.info(`Successfully updated Firestore for student ${studentId} with thumbnail URL.`);
    } catch(err) {
      logger.error(`Failed to update Firestore for student ${studentId}:`, err);
      // Depending on policy, you might want to delete the thumbnail if the DB update fails.
    }
  }
);
*/

/* ------------------------------------------------------------------ */
/*                         Trip Event Notifications                   */
/* ------------------------------------------------------------------ */

/**
 * Trigger for trip status changes to send notifications when trips start or end.
 * DISABLED: Trip notifications are now handled by the unified notification system
 */
/*
export const onTripWrite = onDocumentWritten(
  {
    document: "schools/{schoolId}/trips/{tripId}",
    region: "us-central1",
    timeoutSeconds: 60,
    memory: "256MiB",
  },
  async (event) => {
    const { schoolId, tripId } = event.params as { schoolId: string; tripId: string };
    
    const beforeData = event.data?.before.data();
    const afterData = event.data?.after.data();

    // Check if the status has changed to 'active', 'ended', or 'completed'
    if (afterData && beforeData?.status !== afterData?.status) {
        const newStatus = afterData.status;
        
        if (newStatus === 'active' || newStatus === 'ended' || newStatus === 'completed') {
            await notifyParentsForTripStatus(schoolId, tripId, newStatus === 'active' ? 'active' : 'ended');
        }
    }
  }
);
*/

export { onTripEvent } from "./notify.js";
export { createSchoolUser } from "./createSchoolUser.js";
export { setUserRole } from "./setUserRole.js";
export { setUserActive } from "./setUserActive.js";
export { updateSubscription } from "./updateSubscription.js";
export { sendBroadcast } from "./sendBroadcast.js";
export { validateScanAndApply } from "./validateScanAndApply.js";
