import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
if (getApps().length === 0) {
    initializeApp();
}
const db = getFirestore();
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
export const getSchoolsSummary = onCall({ region: "us-central1" }, async (request) => {
    try {
        await assertSuperadmin(request);
        const schoolsSnap = await db.collection("schools").get();
        const summaries = [];
        for (const schoolDoc of schoolsSnap.docs) {
            const schoolId = schoolDoc.id;
            const base = schoolDoc.data() || {};
            // Fetch counts for subcollections using collectionGroup queries scoped by path prefix
            const studentsSnap = await db.collection(`schools/${schoolId}/students`).get();
            const busesSnap = await db.collection(`schools/${schoolId}/buses`).get();
            const routesSnap = await db.collection(`schools/${schoolId}/routes`).get();
            const usersSnap = await db.collection(`schools/${schoolId}/users`).get();
            const principalUser = usersSnap.docs.find((d) => d.get("role") === "admin");
            const toMillis = (v) => {
                try {
                    if (!v)
                        return undefined;
                    if (v instanceof Date)
                        return v.getTime();
                    if (v instanceof Timestamp)
                        return v.toMillis();
                    if (typeof v?.toMillis === "function")
                        return v.toMillis();
                }
                catch { }
                return undefined;
            };
            summaries.push({
                id: schoolId,
                name: base.name || schoolId,
                address: base.address || "",
                city: base.city || "",
                state: base.state || "",
                zipCode: base.zipCode || "",
                phone: base.phone || "",
                email: base.email || "",
                principalName: principalUser?.get("name") || "Not assigned",
                status: base.status || "active",
                studentCount: studentsSnap.size,
                busCount: busesSnap.size,
                routeCount: routesSnap.size,
                createdAt: toMillis(base.createdAt),
                lastActivity: toMillis(base.lastActivity),
            });
        }
        return { ok: true, schools: summaries };
    }
    catch (err) {
        logger.error("getSchoolsSummary failed", err);
        return { ok: false, error: err?.message || "unknown_error" };
    }
});
