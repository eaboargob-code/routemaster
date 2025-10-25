import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();

type SystemSettings = Record<string, any>;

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

export const setSystemSettings = onCall({ region: "us-central1" }, async (request) => {
  try {
    await assertSuperadmin(request);
    const payload = request.data as SystemSettings;
    if (!payload || typeof payload !== "object") {
      throw new Error("invalid_payload");
    }
    const ref = db.doc("system/settings");
    await ref.set(payload, { merge: true });
    logger.info("setSystemSettings_ok");
    return { ok: true };
  } catch (error: any) {
    logger.error("setSystemSettings_error", { message: error.message });
    return { ok: false, error: error.message || "unknown_error" };
  }
});