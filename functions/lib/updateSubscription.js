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
export const updateSubscription = onCall({ region: "us-central1" }, async (request) => {
    try {
        assertSuperadmin(request);
        const { schoolId, patch } = request.data;
        if (!schoolId || !patch || typeof patch !== "object")
            return { ok: false, error: "missing_params" };
        const subRef = db.doc(`schools/${schoolId}/subscription/status`);
        await subRef.set({ ...patch, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        logger.info("Subscription updated", { schoolId, keys: Object.keys(patch) });
        return { ok: true };
    }
    catch (err) {
        logger.error("updateSubscription failed", err);
        return { ok: false, error: err?.message || "unknown_error" };
    }
});
