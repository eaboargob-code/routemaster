import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
const db = getFirestore();
/**
 * Callable: endTrip
 * Marks a trip as ended and emits a trip_ended event.
 *
 * Request data:
 * - schoolId: string
 * - tripId: string
 */
const EndTripSchema = z.object({
    schoolId: z.string().min(1),
    tripId: z.string().min(1),
    endedByUserId: z.string().min(1).optional().nullable(),
});
export const endTrip = onCall({ region: "us-central1", timeoutSeconds: 120 }, async (request) => {
    try {
        const parsed = EndTripSchema.safeParse(request.data);
        if (!parsed.success) {
            return { ok: false, error: "invalid_request", issues: parsed.error.issues.map((issue) => issue.message) };
        }
        const { schoolId, tripId, endedByUserId } = parsed.data;
        const uid = request.auth?.uid;
        if (!uid) {
            return { ok: false, error: "unauthenticated" };
        }
        // Ensure caller belongs to this school unless superadmin
        const authToken = (request.auth?.token ?? {});
        const isSuperadmin = !!authToken.superadmin;
        if (!isSuperadmin) {
            const callerRef = db.doc(`schools/${schoolId}/users/${uid}`);
            const callerSnap = await callerRef.get();
            if (!callerSnap.exists) {
                return { ok: false, error: "caller_not_in_school" };
            }
        }
        const tripRef = db.doc(`schools/${schoolId}/trips/${tripId}`);
        const tripSnap = await tripRef.get();
        if (!tripSnap.exists) {
            return { ok: false, error: "not_found" };
        }
        const trip = tripSnap.data() || {};
        // Prevent double end
        if (trip.status === "ended") {
            return { ok: false, error: "already_ended" };
        }
        // Authorization: allow driver who owns the trip or privileged roles
        const role = authToken.role || (authToken.superadmin ? "superadmin" : undefined);
        const isPrivileged = role === "admin" || role === "superadmin" || role === "supervisor";
        if (uid !== trip.driverId && uid !== trip.supervisorId && !isPrivileged) {
            return { ok: false, error: "unauthorized" };
        }
        await tripRef.update({
            status: "ended",
            endedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        });
        await tripRef.collection("events").add({ type: "trip_ended", createdAt: FieldValue.serverTimestamp() });
        logger.info("endTrip updated", { schoolId, tripId });
        return { ok: true };
    }
    catch (err) {
        logger.error("endTrip failed", err);
        return { ok: false, error: err?.message || "internal" };
    }
});
