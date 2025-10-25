import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
if (getApps().length === 0) {
    initializeApp();
}
const db = getFirestore();
const DEFAULT_SETTINGS = {
    general: {
        appName: "RouteManager",
        appDescription: "School bus route management system",
        supportEmail: "support@routemanager.com",
        timezone: "America/New_York",
        defaultLanguage: "en",
        maintenanceMode: false,
    },
    notifications: {
        emailEnabled: true,
        smsEnabled: true,
        pushEnabled: true,
        defaultNotificationTime: "07:00",
        emergencyNotifications: true,
        parentNotifications: true,
        driverNotifications: true,
    },
    security: {
        sessionTimeout: 24,
        passwordMinLength: 8,
        requireMFA: false,
        maxLoginAttempts: 5,
        lockoutDuration: 30,
        auditLogging: true,
    },
    appearance: {
        defaultTheme: "light",
        allowDarkMode: true,
        primaryColor: "#3b82f6",
        logoUrl: "",
        faviconUrl: "",
    },
    integration: {
        googleMapsApiKey: "",
        twilioAccountSid: "",
        sendgridApiKey: "",
        firebaseProjectId: "",
        enableAnalytics: true,
    },
};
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
export const getSystemSettings = onCall({ region: "us-central1" }, async (request) => {
    try {
        await assertSuperadmin(request);
        const ref = db.doc("system/settings");
        const snap = await ref.get();
        const data = snap.exists ? snap.data() : DEFAULT_SETTINGS;
        logger.info("getSystemSettings", { exists: snap.exists });
        return { ok: true, settings: data };
    }
    catch (error) {
        logger.error("getSystemSettings_error", { message: error.message });
        return { ok: false, error: error.message || "unknown_error" };
    }
});
