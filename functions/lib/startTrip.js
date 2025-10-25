import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
const db = getFirestore();
/**
 * Callable: startTrip
 * Creates a new trip document and seeds passengers from students assigned to the provided route/bus.
 *
 * Request data:
 * - schoolId: string
 * - driverId: string
 * - busId: string
 * - routeId?: string | null
 * - direction: "toSchool" | "fromSchool"
 */
const StartTripSchema = z.object({
    schoolId: z.string().min(1),
    driverId: z.string().min(1),
    busId: z.string().min(1),
    routeId: z.string().min(1).optional().nullable(),
    direction: z.enum(["toSchool", "fromSchool"]),
});
export const startTrip = onCall({ region: "us-central1", timeoutSeconds: 120 }, async (request) => {
    try {
        const parsed = StartTripSchema.safeParse(request.data);
        if (!parsed.success) {
            return { ok: false, error: "invalid_request", issues: parsed.error.issues.map((issue) => issue.message) };
        }
        const { schoolId, driverId, busId, routeId, direction } = parsed.data;
        // Optional auth check: allow driver or admin/supervisor
        const uid = request.auth?.uid;
        if (!uid) {
            return { ok: false, error: "unauthenticated" };
        }
        // If caller is not the driver, must have elevated role
        const token = (request.auth?.token ?? {});
        const role = token.role || (token.superadmin ? "superadmin" : undefined);
        const isPrivileged = role === "admin" || role === "superadmin" || role === "supervisor";
        if (uid !== driverId && !isPrivileged) {
            return { ok: false, error: "unauthorized" };
        }
        // Ensure caller belongs to this school unless superadmin
        const isSuperadmin = role === "superadmin";
        if (!isSuperadmin) {
            const callerRef = db.doc(`schools/${schoolId}/users/${uid}`);
            const callerSnap = await callerRef.get();
            if (!callerSnap.exists) {
                return { ok: false, error: "caller_not_in_school" };
            }
        }
        // Validate direction value
        if (direction !== "toSchool" && direction !== "fromSchool") {
            return { ok: false, error: "invalid_direction" };
        }
        // Validate driver membership in this school
        const driverRef = db.doc(`schools/${schoolId}/users/${driverId}`);
        const driverSnap = await driverRef.get();
        if (!driverSnap.exists) {
            return { ok: false, error: "driver_not_found" };
        }
        const driver = driverSnap.data() || {};
        // Require role driver unless caller is privileged
        if (!isPrivileged && driver.role !== "driver") {
            return { ok: false, error: "invalid_driver_role" };
        }
        // Resolve supervisorId and maybe missing routeId from bus doc
        const busRef = db.doc(`schools/${schoolId}/buses/${busId}`);
        const busSnap = await busRef.get();
        if (!busSnap.exists) {
            return { ok: false, error: "bus_not_found" };
        }
        const busData = busSnap.exists ? (busSnap.data() || {}) : {};
        const supervisorId = busData.supervisorId || null;
        // Prefer routeId from request, fallback to bus.routeId if any
        const resolvedRouteId = routeId || busData.routeId || null;
        // If we have a routeId, ensure it exists in this school
        if (resolvedRouteId) {
            const routeRef = db.doc(`schools/${schoolId}/routes/${resolvedRouteId}`);
            const routeSnap = await routeRef.get();
            if (!routeSnap.exists) {
                return { ok: false, error: "route_not_found" };
            }
        }
        // Query candidate students by route and bus (union, unique)
        const studentsCol = db.collection(`schools/${schoolId}/students`);
        const candidates = new Map();
        if (resolvedRouteId) {
            const sRouteSnap = await studentsCol.where("assignedRouteId", "==", resolvedRouteId).get();
            sRouteSnap.forEach((d) => candidates.set(d.id, d.data()));
        }
        if (busId) {
            const sBusSnap = await studentsCol.where("assignedBusId", "==", busId).get();
            sBusSnap.forEach((d) => {
                if (!candidates.has(d.id))
                    candidates.set(d.id, d.data());
            });
        }
        // Filter out students with absences for today
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const absencesCol = db.collection(`schools/${schoolId}/absences`);
        const absencesSnap = await absencesCol
            .where("date", ">=", Timestamp.fromDate(startOfDay))
            .where("date", "<", Timestamp.fromDate(endOfDay))
            .get();
        const absentIds = new Set();
        absencesSnap.forEach((doc) => {
            const data = doc.data();
            if (data.studentId)
                absentIds.add(String(data.studentId));
        });
        absentIds.forEach((sid) => candidates.delete(sid));
        const initialPassengerIds = Array.from(candidates.keys());
        const pendingCount = initialPassengerIds.length;
        // Create trip doc
        const tripsCol = db.collection(`schools/${schoolId}/trips`);
        const tripDocRef = tripsCol.doc();
        const tripData = {
            driverId,
            busId,
            routeId: resolvedRouteId || "",
            schoolId,
            startedAt: FieldValue.serverTimestamp(),
            status: "active",
            supervisorId,
            allowDriverAsSupervisor: true, // allow by default; admin can lock later
            driverSupervisionLocked: false,
            direction,
            counts: {
                pending: pendingCount,
                boarded: 0,
                dropped: 0,
                absent: 0,
            },
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        };
        await tripDocRef.set(tripData);
        // Seed passengers subcollection in batches
        if (pendingCount > 0) {
            const passengersCol = tripDocRef.collection("passengers");
            const batch = db.batch();
            for (const [sid, sData] of candidates.entries()) {
                const name = sData.name ||
                    sData.fullName ||
                    sData.displayName ||
                    (sData.firstName && sData.lastName ? `${sData.firstName} ${sData.lastName}` : "Student");
                // Direction-based pickup/drop location hints
                let pickupLocation = null;
                let dropLocation = null;
                if (direction === "toSchool") {
                    if (sData.pickupLat && sData.pickupLng) {
                        pickupLocation = { lat: Number(sData.pickupLat), lng: Number(sData.pickupLng) };
                    }
                    else if (sData.homeLat && sData.homeLng) {
                        pickupLocation = { lat: Number(sData.homeLat), lng: Number(sData.homeLng) };
                    }
                }
                else {
                    if (sData.pickupLat && sData.pickupLng) {
                        dropLocation = { lat: Number(sData.pickupLat), lng: Number(sData.pickupLng) };
                    }
                    else if (sData.homeLat && sData.homeLng) {
                        dropLocation = { lat: Number(sData.homeLat), lng: Number(sData.homeLng) };
                    }
                }
                const passengerRef = passengersCol.doc(sid);
                batch.set(passengerRef, {
                    schoolId,
                    studentId: sid,
                    studentName: name,
                    status: "pending",
                    direction,
                    pickupLocation,
                    dropLocation,
                    boardedAt: null,
                    droppedAt: null,
                    createdAt: FieldValue.serverTimestamp(),
                    updatedAt: FieldValue.serverTimestamp(),
                });
            }
            await batch.commit();
        }
        // Emit trip_started event for notifications
        const eventsCol = tripDocRef.collection("events");
        await eventsCol.add({
            type: "trip_started",
            createdAt: FieldValue.serverTimestamp(),
        });
        // Read back the created doc to get concrete timestamps
        const freshSnap = await tripDocRef.get();
        const fresh = freshSnap.data() || {};
        let startedAtMillis;
        try {
            const raw = fresh.startedAt;
            if (raw instanceof Timestamp) {
                startedAtMillis = raw.toMillis();
            }
            else if (typeof raw?.toMillis === "function") {
                startedAtMillis = raw.toMillis();
            }
            else if (typeof raw?.seconds === "number") {
                const nanos = typeof raw?.nanoseconds === "number" ? raw.nanoseconds : 0;
                startedAtMillis = raw.seconds * 1000 + Math.floor(nanos / 1_000_000);
            }
            else {
                startedAtMillis = Date.now();
            }
        }
        catch {
            startedAtMillis = Date.now();
        }
        const counts = fresh.counts || tripData.counts;
        const trip = {
            id: tripDocRef.id,
            driverId,
            busId,
            routeId: resolvedRouteId || "",
            schoolId,
            status: "active",
            supervisorId,
            allowDriverAsSupervisor: true,
            driverSupervisionLocked: false,
            direction,
            counts,
            startedAtMillis,
        };
        logger.info("startTrip created", { schoolId, tripId: tripDocRef.id, pendingCount });
        return { ok: true, trip };
    }
    catch (err) {
        logger.error("startTrip failed", err);
        return { ok: false, error: err?.message || "internal" };
    }
});
