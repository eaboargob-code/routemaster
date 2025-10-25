import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();

type SystemStats = {
  totalSchools: number;
  totalUsers: number;
  totalBuses: number;
  totalRoutes: number;
  activeTrips: number;
  totalStudents: number;
};

async function assertSuperadmin(request: any): Promise<void> {
  const uid = request.auth?.uid as string | undefined;
  const claims = request.auth?.token || {};
  const isClaimSuper = claims.role === "superadmin" || claims.superadmin === true;
  if (uid && isClaimSuper) return;

  // Fallback: check usersIndex role in Firestore (Admin SDK bypasses rules)
  if (!uid) throw new Error("unauthenticated");
  const idxSnap = await db.doc(`usersIndex/${uid}`).get();
  const role = idxSnap.exists ? (idxSnap.data()?.role as string | undefined) : undefined;
  if (role !== "superadmin") {
    throw new Error("unauthorized");
  }
}

async function countQuery(q: FirebaseFirestore.Query | FirebaseFirestore.CollectionReference): Promise<number> {
  try {
    // Prefer server-side count aggregate if available
    // @ts-ignore - count() is available in recent Admin SDKs
    const aggSnap = await (q as any).count().get();
    const n = aggSnap.data().count as number;
    return typeof n === "number" && isFinite(n) ? n : 0;
  } catch (e) {
    // Fallback to fetching and using size
    try {
      const snap = await q.get();
      return snap.size || 0;
    } catch (err) {
      logger.warn("countQuery failed", { err });
      return 0;
    }
  }
}

export const getSystemStats = onCall({ region: "us-central1" }, async (request) => {
  try {
    await assertSuperadmin(request);

    const totalSchools = await countQuery(db.collection("schools"));
    const totalStudents = await countQuery(db.collectionGroup("students"));
    const totalBuses = await countQuery(db.collectionGroup("buses"));
    const totalRoutes = await countQuery(db.collectionGroup("routes"));

    // Active trips across all schools
    let activeTrips = 0;
    try {
      activeTrips = await countQuery(db.collectionGroup("trips").where("status", "==", "active"));
    } catch (e) {
      activeTrips = 0;
    }

    // Users across school subcollections plus any global users in root 'users'
    const scopedUsers = await countQuery(db.collectionGroup("users"));
    const globalUsers = await countQuery(db.collection("users"));
    const totalUsers = scopedUsers + globalUsers;

    const stats: SystemStats = {
      totalSchools,
      totalUsers,
      totalBuses,
      totalRoutes,
      activeTrips,
      totalStudents,
    };

    return { ok: true, stats };
  } catch (err: any) {
    logger.error("getSystemStats failed", err);
    return { ok: false, error: err?.message || "unknown_error" };
  }
});