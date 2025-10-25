import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();

type SchoolSummary = {
  id: string;
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  phone?: string;
  email?: string;
  principalName?: string;
  status?: string;
  studentCount: number;
  busCount: number;
  routeCount: number;
  createdAt?: number;
  lastActivity?: number;
};

async function assertSuperadmin(request: any): Promise<void> {
  const uid = request.auth?.uid as string | undefined;
  const claims = request.auth?.token || {};
  const isClaimSuper = claims.role === "superadmin" || claims.superadmin === true;
  if (uid && isClaimSuper) return;
  if (!uid) throw new Error("unauthenticated");
  const idxSnap = await db.doc(`usersIndex/${uid}`).get();
  const role = idxSnap.exists ? (idxSnap.data()?.role as string | undefined) : undefined;
  if (role !== "superadmin") throw new Error("unauthorized");
}

export const getSchoolsSummary = onCall({ region: "us-central1" }, async (request) => {
  try {
    await assertSuperadmin(request);

    const schoolsSnap = await db.collection("schools").get();
    const summaries: SchoolSummary[] = [];

    for (const schoolDoc of schoolsSnap.docs) {
      const schoolId = schoolDoc.id;
      const base = schoolDoc.data() || {};

      // Fetch counts for subcollections using collectionGroup queries scoped by path prefix
      const studentsSnap = await db.collection(`schools/${schoolId}/students`).get();
      const busesSnap = await db.collection(`schools/${schoolId}/buses`).get();
      const routesSnap = await db.collection(`schools/${schoolId}/routes`).get();
      const usersSnap = await db.collection(`schools/${schoolId}/users`).get();
      const principalUser = usersSnap.docs.find((d) => d.get("role") === "admin");

      const toMillis = (v: any): number | undefined => {
        try {
          if (!v) return undefined;
          if (v instanceof Date) return v.getTime();
          if (v instanceof Timestamp) return v.toMillis();
          if (typeof v?.toMillis === "function") return v.toMillis();
        } catch {}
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
  } catch (err: any) {
    logger.error("getSchoolsSummary failed", err);
    return { ok: false, error: err?.message || "unknown_error" };
  }
});