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
export const getAdminUsersSummary = onCall({ region: "us-central1" }, async (request) => {
    try {
        await assertSuperadmin(request);
        const schoolId = request.data?.schoolId || undefined;
        const users = [];
        if (schoolId && schoolId !== "all") {
            const schoolDoc = await db.doc(`schools/${schoolId}`).get();
            const schoolName = schoolDoc.exists ? schoolDoc.data()?.name : schoolId;
            const snap = await db.collection(`schools/${schoolId}/users`).get();
            snap.docs.forEach((d) => {
                const u = d.data();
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
                users.push({
                    id: d.id,
                    email: u.email || "",
                    name: u.name || u.displayName || "Unknown",
                    role: u.role || "unknown",
                    schoolId,
                    schoolName,
                    createdAt: toMillis(u.createdAt),
                    lastLogin: toMillis(u.lastLogin),
                    status: u.status || "active",
                });
            });
        }
        else {
            // Aggregate across all schools
            const schoolsSnap = await db.collection("schools").get();
            for (const s of schoolsSnap.docs) {
                const sid = s.id;
                const sname = s.data()?.name || sid;
                const snap = await db.collection(`schools/${sid}/users`).get();
                snap.docs.forEach((d) => {
                    const u = d.data();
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
                    users.push({
                        id: d.id,
                        email: u.email || "",
                        name: u.name || u.displayName || "Unknown",
                        role: u.role || "unknown",
                        schoolId: sid,
                        schoolName: sname,
                        createdAt: toMillis(u.createdAt),
                        lastLogin: toMillis(u.lastLogin),
                        status: u.status || "active",
                    });
                });
            }
            // Include global superadmins
            try {
                const globals = await db.collection("users").get();
                globals.docs.forEach((d) => {
                    const u = d.data();
                    if (u.role === "superadmin") {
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
                        users.push({
                            id: d.id,
                            email: u.email || "",
                            name: u.name || u.displayName || "Unknown",
                            role: "superadmin",
                            createdAt: toMillis(u.createdAt),
                            lastLogin: toMillis(u.lastLogin),
                            status: u.status || "active",
                        });
                    }
                });
            }
            catch (e) {
                // ignore if no global users collection
            }
        }
        return { ok: true, users };
    }
    catch (err) {
        logger.error("getAdminUsersSummary failed", err);
        return { ok: false, error: err?.message || "unknown_error" };
    }
});
