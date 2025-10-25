import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
const db = getFirestore();
/**
 * Callable: validateScanAndApply
 * Validates a scan action against trip and passenger state, applies status update,
 * updates trip counts, and writes an audit event.
 *
 * Request data:
 * - schoolId: string
 * - tripId: string
 * - passengerId: string
 * - studentId?: string
 * - action: "board" | "drop" | "absent"
 */
export const validateScanAndApply = onCall({
    region: "us-central1",
    timeoutSeconds: 60,
    cors: true
}, async (request) => {
    try {
        const { schoolId, tripId, passengerId, studentId, action } = request.data;
        if (!schoolId || !tripId || !passengerId || !action) {
            return { ok: false, error: "missing_params" };
        }
        const uid = request.auth?.uid;
        if (!uid) {
            return { ok: false, error: "unauthenticated" };
        }
        const token = (request.auth?.token ?? {});
        const role = token.role || (token.superadmin ? "superadmin" : undefined);
        const isPrivileged = role === "admin" || role === "superadmin" || role === "supervisor";
        // Load trip doc to check permissions and status
        const tripRef = db.doc(`schools/${schoolId}/trips/${tripId}`);
        const tripSnap = await tripRef.get();
        if (!tripSnap.exists) {
            return { ok: false, error: "trip_not_found" };
        }
        const trip = tripSnap.data();
        if (trip.status !== "active") {
            return { ok: false, error: "trip_not_active" };
        }
        // Determine if caller can supervise updates
        const canDriverSupervise = !!trip.allowDriverAsSupervisor && !trip.driverSupervisionLocked;
        const callerIsDriver = uid === trip.driverId;
        const callerIsSupervisor = uid && trip.supervisorId && uid === trip.supervisorId;
        const canUpdate = isPrivileged || callerIsSupervisor || (callerIsDriver && canDriverSupervise);
        if (!canUpdate) {
            return { ok: false, error: "unauthorized" };
        }
        // Load passenger doc and validate student match
        const passengerRef = tripRef.collection("passengers").doc(passengerId);
        const passengerSnap = await passengerRef.get();
        if (!passengerSnap.exists) {
            return { ok: false, error: "passenger_not_found" };
        }
        const pdata = passengerSnap.data();
        const currentStatus = pdata.status || "pending";
        const pStudentId = pdata.studentId || passengerId;
        if (studentId && String(studentId) !== String(pStudentId)) {
            return { ok: false, error: "student_mismatch" };
        }
        // Validate action against current status
        let nextStatus;
        let updateFields = { updatedAt: FieldValue.serverTimestamp() };
        if (action === "board") {
            if (currentStatus !== "pending") {
                return { ok: false, error: "invalid_action" };
            }
            nextStatus = "boarded";
            updateFields.boardedAt = FieldValue.serverTimestamp();
        }
        else if (action === "drop") {
            if (currentStatus !== "boarded") {
                return { ok: false, error: "invalid_action" };
            }
            nextStatus = "dropped";
            updateFields.droppedAt = FieldValue.serverTimestamp();
        }
        else {
            // absent
            if (currentStatus !== "pending") {
                return { ok: false, error: "invalid_action" };
            }
            nextStatus = "absent";
        }
        // Apply passenger status update
        await passengerRef.update({ status: nextStatus, ...updateFields });
        // Update trip counts atomically based on transition
        const countsUpdates = {};
        if (action === "board") {
            countsUpdates["counts.pending"] = FieldValue.increment(-1);
            countsUpdates["counts.boarded"] = FieldValue.increment(1);
        }
        else if (action === "drop") {
            countsUpdates["counts.boarded"] = FieldValue.increment(-1);
            countsUpdates["counts.dropped"] = FieldValue.increment(1);
        }
        else if (action === "absent") {
            countsUpdates["counts.pending"] = FieldValue.increment(-1);
            countsUpdates["counts.absent"] = FieldValue.increment(1);
        }
        countsUpdates["updatedAt"] = FieldValue.serverTimestamp();
        await tripRef.update(countsUpdates);
        // Create notification event
        const eventsCol = tripRef.collection("events");
        let eventType = "scan_applied";
        if (action === "board") {
            eventType = "boarded";
        }
        else if (action === "drop") {
            eventType = "dropped";
        }
        await eventsCol.add({
            type: eventType,
            action,
            passengerId,
            studentId: pStudentId,
            fromStatus: currentStatus,
            toStatus: nextStatus,
            byUserId: uid,
            byRole: role || "driver",
            createdAt: FieldValue.serverTimestamp(),
        });
        logger.info("validateScanAndApply applied", { schoolId, tripId, passengerId, action, byUserId: uid });
        return { ok: true, status: nextStatus };
    }
    catch (err) {
        logger.error("validateScanAndApply failed", err);
        return { ok: false, error: err?.message || "internal" };
    }
});
