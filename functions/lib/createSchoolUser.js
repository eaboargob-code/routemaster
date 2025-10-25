import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
const db = getFirestore();
const auth = getAuth();
function assertSuperadmin(ctx) {
    const uid = ctx.auth?.uid;
    const claims = ctx.auth?.token || {};
    const isSuper = claims.role === "superadmin" || claims.superadmin === true;
    if (!uid || !isSuper) {
        throw new Error("unauthorized");
    }
}
export const createSchoolUser = onCall({ region: "us-central1" }, async (request) => {
    try {
        assertSuperadmin(request);
        const { email, role, schoolId, displayName } = request.data;
        if (!email || !role || !schoolId) {
            return { ok: false, error: "missing_params" };
        }
        // Create auth user with temporary disabled state; client should complete onboarding
        const userRecord = await auth.createUser({ email, displayName, disabled: false });
        const uid = userRecord.uid;
        // Write Firestore documents atomically
        const usersIndexRef = db.doc(`usersIndex/${uid}`);
        const schoolUserRef = db.doc(`schools/${schoolId}/users/${uid}`);
        await db.runTransaction(async (tx) => {
            tx.set(usersIndexRef, {
                email,
                role,
                schoolId,
                displayName: displayName || email,
                active: true,
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            tx.set(schoolUserRef, {
                email,
                displayName: displayName || email,
                role,
                schoolId,
                status: "active",
                createdAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
        });
        logger.info("Created school user", { uid, email, role, schoolId });
        return { ok: true, uid };
    }
    catch (err) {
        logger.error("createSchoolUser failed", err);
        return { ok: false, error: err?.message || "unknown_error" };
    }
});
