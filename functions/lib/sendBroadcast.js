import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
const db = getFirestore();
const messaging = getMessaging();
function assertSuperadmin(ctx) {
    const uid = ctx.auth?.uid;
    const claims = ctx.auth?.token || {};
    const isSuper = claims.role === "superadmin" || claims.superadmin === true;
    if (!uid || !isSuper) {
        throw new Error("unauthorized");
    }
}
export const sendBroadcast = onCall({ region: "us-central1" }, async (request) => {
    try {
        assertSuperadmin(request);
        const { schoolId, title, body } = request.data;
        if (!schoolId || !title || !body)
            return { ok: false, error: "missing_params" };
        // Collect parent tokens in the school users collection where role == 'parent'
        const parentsSnap = await db.collection(`schools/${schoolId}/users`).where("role", "==", "parent").get();
        const tokens = [];
        parentsSnap.docs.forEach((d) => {
            const t = d.get("fcmTokens");
            if (Array.isArray(t))
                tokens.push(...t);
        });
        if (tokens.length > 0) {
            await messaging.sendEachForMulticast({
                notification: { title, body },
                data: { kind: "broadcast", schoolId },
                tokens,
            });
        }
        // Write to inbox for each parent
        const batch = db.batch();
        parentsSnap.docs.forEach((d) => {
            const inboxRef = db.doc(`users/${d.id}/inbox/${db.collection("_tmp").doc().id}`);
            batch.set(inboxRef, { title, body, createdAt: FieldValue.serverTimestamp(), schoolId });
        });
        await batch.commit();
        logger.info("Broadcast sent", { schoolId, count: parentsSnap.size });
        return { ok: true, delivered: tokens.length };
    }
    catch (err) {
        logger.error("sendBroadcast failed", err);
        return { ok: false, error: err?.message || "unknown_error" };
    }
});
