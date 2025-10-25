export type FirestoreErrorLike = {
  code?: string;
  name?: string;
  message?: string;
};

// Transient Firestore errors that commonly self-recover via snapshot reconnection
const TRANSIENT_CODES = new Set([
  "aborted",
  "cancelled",
  "unavailable",
  "deadline-exceeded",
]);

export function isTransientFirestoreError(err: any): boolean {
  const e: FirestoreErrorLike = err || {};
  if (e && typeof e.code === "string" && TRANSIENT_CODES.has(e.code)) return true;
  const msg = (e?.message || "").toLowerCase();
  // Browser-level aborts sometimes surface as generic errors
  return msg.includes("net::err_aborted") || msg.includes("fetch") || msg.includes("network");
}

export function describeFirestoreError(err: any): string {
  const e: FirestoreErrorLike = err || {};
  if (typeof e.code === "string") return `${e.code}: ${e.message || ""}`.trim();
  return e?.message || "Unknown Firestore error";
}
