import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';
import { app } from '@/lib/firebase';

let cachedFunctions: ReturnType<typeof getFunctions> | null = null;
let emulatorConnected = false;

function getClientFunctions() {
  if (!cachedFunctions) {
    // Explicitly use the same region as our deployed functions
    cachedFunctions = getFunctions(app, 'us-central1');

    // Optional: connect to local emulator when developing
    const envUse = (process.env.NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR || '').toLowerCase() === 'true';
    const isLocalHost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const useEmulator = envUse || isLocalHost;
    const emulatorPort = Number(process.env.NEXT_PUBLIC_FUNCTIONS_EMULATOR_PORT ?? 5001);
    if (useEmulator && !emulatorConnected) {
      // Use IPv4 loopback to avoid Windows IPv6/hosts resolution issues
      connectFunctionsEmulator(cachedFunctions, '127.0.0.1', emulatorPort);
      emulatorConnected = true;
    }
  }
  return cachedFunctions;
}

export async function callFunction<TPayload, TResult>(name: string, payload: TPayload): Promise<TResult> {
  try {
    const functions = getClientFunctions();
    const fn = httpsCallable<TPayload, TResult>(functions, name);
    const res = await fn(payload);
    return res.data as TResult;
  } catch (error: any) {
    // Handle Firebase Functions errors gracefully
    console.error(`Firebase Function ${name} error:`, error);
    
    // Check for various error conditions that indicate the Functions emulator is not running
    const isConnectionError = 
      error?.code === 'functions/internal' ||
      error?.code === 'functions/unavailable' ||
      error?.message?.includes('internal') ||
      error?.message?.includes('Connection refused') ||
      error?.message?.includes('ERR_CONNECTION_REFUSED') ||
      error?.message?.includes('Failed to fetch') ||
      error?.message?.includes('Network Error') ||
      error?.name === 'TypeError' ||
      (error?.cause && error.cause.toString().includes('Connection refused'));
    
    // Return a structured error response that matches the expected format
    return {
      ok: false,
      error: isConnectionError ? 'internal' : (error?.message || 'Function call failed'),
    } as TResult;
  }
}

// Example wrappers (extend as needed)
export async function createSchoolAdmin(payload: { schoolId: string; email: string; tempPassword?: string }): Promise<{ uid: string }>
{
  return await callFunction<typeof payload, { uid: string }>('createSchoolAdmin', payload);
}

export async function setUserRole(payload: { uid: string; role: string }): Promise<{ success: boolean }>
{
  return await callFunction<typeof payload, { success: boolean }>('setUserRole', payload);
}

// New wrappers
export async function createSchoolUser(payload: { email: string; role: string; schoolId: string; displayName?: string }): Promise<{ ok: boolean; uid?: string; error?: string }>
{
  return await callFunction<typeof payload, { ok: boolean; uid?: string; error?: string }>('createSchoolUser', payload);
}

export async function setUserActive(payload: { uid: string; active: boolean; schoolId?: string }): Promise<{ ok: boolean; error?: string }>
{
  return await callFunction<typeof payload, { ok: boolean; error?: string }>('setUserActive', payload);
}

export async function updateSubscription(payload: { schoolId: string; patch: Record<string, any> }): Promise<{ ok: boolean; error?: string }>
{
  return await callFunction<typeof payload, { ok: boolean; error?: string }>('updateSubscription', payload);
}

export async function sendBroadcast(payload: { schoolId: string; title: string; body: string }): Promise<{ ok: boolean; delivered?: number; error?: string }>
{
  return await callFunction<typeof payload, { ok: boolean; delivered?: number; error?: string }>('sendBroadcast', payload);
}

export async function getSystemStats(): Promise<{ ok: boolean; stats?: { totalSchools: number; totalUsers: number; totalBuses: number; totalRoutes: number; activeTrips: number; totalStudents: number }; error?: string }>
{
  return await callFunction<undefined, { ok: boolean; stats?: { totalSchools: number; totalUsers: number; totalBuses: number; totalRoutes: number; activeTrips: number; totalStudents: number }; error?: string }>('getSystemStats', undefined as any);
}

export async function getSchoolsSummary(): Promise<{ ok: boolean; schools?: Array<{ id: string; name?: string; address?: string; city?: string; state?: string; zipCode?: string; phone?: string; email?: string; principalName?: string; status?: string; studentCount: number; busCount: number; routeCount: number; createdAt?: any; lastActivity?: any }>; error?: string }>
{
  return await callFunction<undefined, { ok: boolean; schools?: Array<{ id: string; name?: string; address?: string; city?: string; state?: string; zipCode?: string; phone?: string; email?: string; principalName?: string; status?: string; studentCount: number; busCount: number; routeCount: number; createdAt?: any; lastActivity?: any }>; error?: string }>('getSchoolsSummary', undefined as any);
}

export async function getAdminUsersSummary(payload: { schoolId?: string }): Promise<{ ok: boolean; users?: Array<{ id: string; email: string; name?: string; role: string; schoolId?: string; schoolName?: string; createdAt?: any; lastLogin?: any; status: string }>; error?: string }>
{
  return await callFunction<typeof payload, { ok: boolean; users?: Array<{ id: string; email: string; name?: string; role: string; schoolId?: string; schoolName?: string; createdAt?: any; lastLogin?: any; status: string }>; error?: string }>('getAdminUsersSummary', payload);
}

export async function validateScanAndApply(payload: { schoolId: string; tripId: string; passengerId: string; studentId?: string; action: 'board' | 'drop' | 'absent' }): Promise<{ ok: boolean; status?: 'boarded' | 'dropped' | 'absent'; error?: string }>
{
  return await callFunction<typeof payload, { ok: boolean; status?: 'boarded' | 'dropped' | 'absent'; error?: string }>('validateScanAndApply', payload);
}

// System settings types and wrappers
export type SystemSettings = {
  general: {
    appName: string;
    appDescription: string;
    supportEmail: string;
    timezone: string;
    defaultLanguage: string;
    maintenanceMode: boolean;
  };
  notifications: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    pushEnabled: boolean;
    defaultNotificationTime: string;
    emergencyNotifications: boolean;
    parentNotifications: boolean;
    driverNotifications: boolean;
  };
  security: {
    sessionTimeout: number;
    passwordMinLength: number;
    requireMFA: boolean;
    maxLoginAttempts: number;
    lockoutDuration: number;
    auditLogging: boolean;
  };
  appearance: {
    defaultTheme: string;
    allowDarkMode: boolean;
    primaryColor: string;
    logoUrl: string;
    faviconUrl: string;
  };
  integration: {
    googleMapsApiKey: string;
    twilioAccountSid: string;
    sendgridApiKey: string;
    firebaseProjectId: string;
  };
};

export async function getSystemSettings(): Promise<{ ok: boolean; settings?: SystemSettings; error?: string }>
{
  return await callFunction<undefined, { ok: boolean; settings?: SystemSettings; error?: string }>('getSystemSettings', undefined as any);
}

export async function setSystemSettings(payload: SystemSettings): Promise<{ ok: boolean; error?: string }>
{
  return await callFunction<SystemSettings, { ok: boolean; error?: string }>('setSystemSettings', payload);
}
