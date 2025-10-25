import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as logger from "firebase-functions/logger";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { initializeApp, getApps } from "firebase-admin/app";
// Initialize Firebase Admin if not already initialized
if (getApps().length === 0) {
    initializeApp();
}
const db = getFirestore();
const messaging = getMessaging();
async function getTripContext(sid, tripId) {
    const trip = (await db.doc(`schools/${sid}/trips/${tripId}`).get()).data() || {};
    const studentsSnap = await db.collection(`schools/${sid}/trips/${tripId}/passengers`).get();
    const studentIds = studentsSnap.docs.map(d => d.id);
    return { trip, studentIds };
}
async function parentTokensOfStudent(sid, studentId) {
    // parentStudents links parentUid -> studentIds[]
    const links = await db
        .collection(`schools/${sid}/parentStudents`)
        .where("studentIds", "array-contains", studentId).get();
    const parentUids = links.docs.map(d => d.id);
    if (!parentUids.length)
        return [];
    const userDocs = await db.getAll(...parentUids.map(uid => db.doc(`schools/${sid}/users/${uid}`)));
    return userDocs.flatMap(doc => (doc.data()?.fcmTokens || []));
}
async function tripStakeholderTokens(sid, trip) {
    const ids = [trip.driverId, trip.supervisorId].filter(Boolean);
    if (!ids.length)
        return [];
    const docs = await db.getAll(...ids.map(uid => db.doc(`schools/${sid}/users/${uid}`)));
    return docs.flatMap(d => (d.data()?.fcmTokens || []));
}
export const onTripEvent = onDocumentCreated("schools/{sid}/trips/{tripId}/events/{eid}", async (event) => {
    const { sid, tripId } = event.params;
    const e = event.data?.data();
    if (!e)
        return;
    const { trip } = await getTripContext(sid, tripId);
    let tokens = [];
    let title = "", body = "", data = { sid, tripId, type: e.type };
    if (e.type === "trip_started") {
        tokens = [
            ...await tripStakeholderTokens(sid, trip)
        ];
        // notify all parents linked to any passenger
        const passSnap = await db.collection(`schools/${sid}/trips/${tripId}/passengers`).get();
        const uniqueParents = new Set();
        for (const d of passSnap.docs) {
            const ts = await parentTokensOfStudent(sid, d.id);
            ts.forEach(t => uniqueParents.add(t));
        }
        tokens.push(...uniqueParents);
        title = "Trip started";
        body = `${trip.routeName || "Route"} is now in progress.`;
    }
    if (e.type === "approaching" && e.studentId) {
        tokens = await parentTokensOfStudent(sid, e.studentId);
        title = "Bus approaching";
        body = `ETA ~${e.etaMins ?? 5} min. Please be ready.`;
        data.studentId = e.studentId;
    }
    if (e.type === "arrived" && e.studentId) {
        tokens = await parentTokensOfStudent(sid, e.studentId);
        title = "Bus arrived";
        body = "The bus has arrived at your location.";
        data.studentId = e.studentId;
    }
    if ((e.type === "boarded" || e.type === "dropped") && e.studentId) {
        tokens = await parentTokensOfStudent(sid, e.studentId);
        title = e.type === "boarded" ? "Student boarded" : "Student dropped";
        body = e.type === "boarded" ? "Your child is on the bus." : "Your child has been dropped off.";
        data.studentId = e.studentId;
    }
    if (e.type === "trip_ended") {
        tokens = [
            ...await tripStakeholderTokens(sid, trip)
        ];
        // notify all parents linked to any passenger
        const passSnap = await db.collection(`schools/${sid}/trips/${tripId}/passengers`).get();
        const uniqueParents = new Set();
        for (const d of passSnap.docs) {
            const ts = await parentTokensOfStudent(sid, d.id);
            ts.forEach(t => uniqueParents.add(t));
        }
        tokens.push(...uniqueParents);
        title = "Trip ended";
        body = `${trip.routeName || "Route"} has finished.`;
    }
    tokens = Array.from(new Set(tokens)).filter(Boolean);
    if (!tokens.length)
        return;
    const message = {
        tokens,
        notification: { title, body },
        data,
        android: { priority: "high", notification: { channelId: "routemaster" } },
        apns: { payload: { aps: { sound: "default" } } },
    };
    const res = await messaging.sendEachForMulticast(message);
    logger.info("Sent", e.type, "success:", res.successCount, "fail:", res.failureCount);
});
