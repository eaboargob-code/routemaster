import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
// Initialize Admin SDK once
if (getApps().length === 0) {
    initializeApp();
}
const db = getFirestore();
function slugify(name) {
    const base = (name || "school")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return base || `school-${Math.random().toString(36).slice(2, 7)}`;
}
async function assertSuperadmin(request) {
    const uid = request.auth?.uid;
    const claims = request.auth?.token || {};
    const isClaimSuper = claims.role === "superadmin" || claims.superadmin === true;
    if (uid && isClaimSuper)
        return;
    if (!uid)
        throw new Error("unauthenticated");
    const idxSnap = await db.doc(`usersIndex/${uid}`).get();
    const role = idxSnap.exists ? idxSnap.data()?.role : undefined;
    if (role !== "superadmin")
        throw new Error("unauthorized");
}
export const createSchool = onCall({ region: "us-central1" }, async (request) => {
    try {
        await assertSuperadmin(request);
        const data = (request.data || {});
        const idBase = slugify(String(data.name || "school"));
        // Avoid collisions by appending a suffix if needed
        let schoolId = idBase;
        const existing = await db.doc(`schools/${schoolId}`).get();
        if (existing.exists) {
            schoolId = `${idBase}-${Math.random().toString(36).slice(2, 5)}`;
        }
        const baseDoc = {
            name: data.name || schoolId,
            address: data.address || "",
            city: data.city || "",
            state: data.state || "",
            zipCode: data.zipCode || "",
            status: "setup",
            createdAt: FieldValue.serverTimestamp(),
            lastActivity: FieldValue.serverTimestamp(),
        };
        const profileDoc = {
            name: baseDoc.name,
            address: baseDoc.address,
            city: baseDoc.city,
            state: baseDoc.state,
            zip: baseDoc.zipCode,
            phone: data.phone,
            email: data.email,
            principalName: data.principalName,
            principalEmail: data.principalEmail,
            description: data.description,
            website: data.website,
        };
        const locationDoc = {
            formattedAddress: baseDoc.address,
        };
        await db.runTransaction(async (tx) => {
            const schoolRef = db.doc(`schools/${schoolId}`);
            const profileRef = db.doc(`schools/${schoolId}/config/profile`);
            const locationRef = db.doc(`schools/${schoolId}/config/location`);
            const subscriptionRef = db.doc(`schools/${schoolId}/subscription`);
            const usageRef = db.doc(`schools/${schoolId}/usage`);
            tx.set(schoolRef, baseDoc, { merge: true });
            tx.set(profileRef, profileDoc, { merge: true });
            tx.set(locationRef, locationDoc, { merge: true });
            tx.set(subscriptionRef, { plan: "free", status: "active" }, { merge: true });
            tx.set(usageRef, { monthlyActiveUsers: 0, tripsThisMonth: 0, messagesSent: 0 }, { merge: true });
        });
        logger.info("createSchool_ok", { schoolId });
        return {
            ok: true,
            school: {
                id: schoolId,
                name: baseDoc.name,
                address: baseDoc.address,
                city: baseDoc.city,
                state: baseDoc.state,
                zipCode: baseDoc.zipCode,
                status: baseDoc.status,
                studentCount: 0,
                busCount: 0,
                routeCount: 0,
                // createdAt/lastActivity are server timestamps; omit here
            },
        };
    }
    catch (error) {
        logger.error("createSchool_error", { message: error?.message || String(error) });
        return { ok: false, error: error?.message || "unknown_error" };
    }
});
