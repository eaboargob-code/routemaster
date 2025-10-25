/**
 * Feature Flags Configuration
 * 
 * Centralized feature flag management for safe rollouts and A/B testing.
 * All flags are controlled via environment variables for easy deployment control.
 */

export interface FeatureFlags {
  // Super Admin Features
  superAdmin: boolean;
  superAdminWrites: boolean;
  
  // Core Features
  offlineMode: boolean;
  bulkOperations: boolean;
  
  // Performance Features
  optimisticUpdates: boolean;
  
  // Development Features
  debugMode: boolean;
  performanceMonitoring: boolean;
}

// Default feature flag values
const defaultFlags: FeatureFlags = {
  superAdmin: false,
  superAdminWrites: false,
  offlineMode: false,
  bulkOperations: true,
  optimisticUpdates: true,
  debugMode: false,
  performanceMonitoring: true,
};

// Parse environment variables with fallbacks
export const featureFlags: FeatureFlags = {
  superAdmin: process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN === 'true',
  superAdminWrites: process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN_WRITES === 'true',
  offlineMode: process.env.NEXT_PUBLIC_FEATURE_OFFLINE_MODE === 'true',
  bulkOperations: process.env.NEXT_PUBLIC_FEATURE_BULK_OPERATIONS !== 'false',
  optimisticUpdates: process.env.NEXT_PUBLIC_FEATURE_OPTIMISTIC_UPDATES !== 'false',
  debugMode: process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_DEBUG_MODE === 'true',
  performanceMonitoring: process.env.NEXT_PUBLIC_FEATURE_PERFORMANCE_MONITORING !== 'false',
};

/**
 * Helper function to check if a feature is enabled
 */
export const isFeatureEnabled = (feature: keyof FeatureFlags): boolean => {
  return featureFlags[feature];
};

/**
 * Helper function to get all enabled features
 */
export const getEnabledFeatures = (): string[] => {
  return Object.entries(featureFlags)
    .filter(([_, enabled]) => enabled)
    .map(([feature, _]) => feature);
};

/**
 * Development helper to log feature flags status
 */
export const logFeatureFlags = (): void => {
  if (featureFlags.debugMode) {
    console.group('🚩 Feature Flags Status');
    Object.entries(featureFlags).forEach(([feature, enabled]) => {
      console.log(`${enabled ? '✅' : '❌'} ${feature}: ${enabled}`);
    });
    console.groupEnd();
  }
};

// Auto-log in development
if (typeof window !== 'undefined' && featureFlags.debugMode) {
  logFeatureFlags();
}
