import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
const db = getFirestore();
function assertSuperadmin(ctx) {
    const uid = ctx.auth?.uid;
    const claims = ctx.auth?.token || {};
    const isSuper = claims.role === "superadmin" || claims.superadmin === true;
    if (!uid || !isSuper) {
        throw new Error("unauthorized");
    }
}
export const setUserActive = onCall({ region: "us-central1" }, async (request) => {
    try {
        assertSuperadmin(request);
        const { uid, active, schoolId } = request.data;
        if (!uid || typeof active !== "boolean")
            return { ok: false, error: "missing_params" };
        let targetSchoolId = schoolId;
        if (!targetSchoolId) {
            const idxSnap = await db.doc(`usersIndex/${uid}`).get();
            targetSchoolId = (idxSnap.exists ? idxSnap.data()?.schoolId : undefined);
        }
        const usersIndexRef = db.doc(`usersIndex/${uid}`);
        const schoolUserRef = targetSchoolId ? db.doc(`schools/${targetSchoolId}/users/${uid}`) : null;
        await db.runTransaction(async (tx) => {
            tx.set(usersIndexRef, { active, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            if (schoolUserRef) {
                tx.set(schoolUserRef, { status: active ? "active" : "inactive", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            }
        });
        logger.info("setUserActive updated", { uid, active, schoolId: targetSchoolId });
        return { ok: true };
    }
    catch (err) {
        logger.error("setUserActive failed", err);
        return { ok: false, error: err?.message || "unknown_error" };
    }
});
