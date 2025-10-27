import { render, screen } from '@testing-library/react';
import type { EnhancedUserProfile } from '@/types/shared/user';

// Mock environment variables for testing
const originalEnv = process.env;

beforeEach(() => {
  jest.resetModules();
  process.env = { ...originalEnv };
  // Clear module cache to ensure fresh imports
  delete require.cache[require.resolve('@/config/featureFlags')];
  delete require.cache[require.resolve('@/lib/roles')];
});

afterAll(() => {
  process.env = originalEnv;
});

describe('Feature Flags System', () => {
  describe('featureFlags configuration', () => {
    it('should have all required feature flags defined', () => {
      const { featureFlags } = require('@/config/featureFlags');
      expect(featureFlags).toHaveProperty('superAdmin');
      expect(featureFlags).toHaveProperty('superAdminWrites');
      expect(featureFlags).toHaveProperty('offlineMode');
      expect(featureFlags).toHaveProperty('bulkOperations');
      expect(featureFlags).toHaveProperty('optimisticUpdates');
      expect(featureFlags).toHaveProperty('debugMode');
      expect(featureFlags).toHaveProperty('performanceMonitoring');
    });

    it('should read from environment variables correctly', () => {
      // Test superAdmin flag
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'true';
      jest.resetModules();
      const { featureFlags: flags } = require('@/config/featureFlags');
      expect(flags.superAdmin).toBe(true);
    });

    it('should default to false for boolean flags when env var is not "true"', () => {
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'false';
      jest.resetModules();
      const { featureFlags: flags } = require('@/config/featureFlags');
      expect(flags.superAdmin).toBe(false);
    });

    it('should handle inverted logic for some flags', () => {
      // bulkOperations defaults to true unless explicitly set to 'false'
      process.env.NEXT_PUBLIC_FEATURE_BULK_OPERATIONS = 'false';
      jest.resetModules();
      const { featureFlags: flags } = require('@/config/featureFlags');
      expect(flags.bulkOperations).toBe(false);
    });
  });

  describe('SuperAdmin Role Checking', () => {
    const mockSuperAdminProfile: EnhancedUserProfile = {
      uid: 'test-uid',
      email: 'superadmin@test.com',
      displayName: 'Super Admin',
      role: 'superadmin',
      schoolId: 'test-school',
      active: true,
      pending: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockRegularProfile: EnhancedUserProfile = {
      uid: 'test-uid-2',
      email: 'admin@test.com',
      displayName: 'Regular Admin',
      role: 'admin',
      schoolId: 'test-school',
      active: true,
      pending: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      // Enable superAdmin feature for these tests
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'true';
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN_WRITES = 'true';
      jest.resetModules();
    });

    it('should correctly identify super admin users', () => {
      const { isSuperAdmin } = require('@/lib/roles');
      expect(isSuperAdmin(mockSuperAdminProfile)).toBe(true);
      expect(isSuperAdmin(mockRegularProfile)).toBe(false);
      expect(isSuperAdmin(null)).toBe(false);
    });

    it('should check super admin access with feature flag', () => {
      const { canAccessSuperAdmin } = require('@/lib/roles');
      expect(canAccessSuperAdmin(mockSuperAdminProfile)).toBe(true);
      expect(canAccessSuperAdmin(mockRegularProfile)).toBe(false);
      
      // Test with feature flag disabled
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'false';
      jest.resetModules();
      const { canAccessSuperAdmin: canAccessDisabled } = require('@/lib/roles');
      expect(canAccessDisabled(mockSuperAdminProfile)).toBe(false);
    });

    it('should check super admin write permissions', () => {
      const { canPerformSuperAdminWrites } = require('@/lib/roles');
      expect(canPerformSuperAdminWrites(mockSuperAdminProfile)).toBe(true);
      expect(canPerformSuperAdminWrites(mockRegularProfile)).toBe(false);
      
      // Test with writes disabled
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN_WRITES = 'false';
      jest.resetModules();
      const { canPerformSuperAdminWrites: canWriteDisabled } = require('@/lib/roles');
      expect(canWriteDisabled(mockSuperAdminProfile)).toBe(false);
    });
  });

  describe('Feature Flag Integration', () => {
    it('should handle custom claims for Firebase Auth users', () => {
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'true';
      jest.resetModules();
      const { isSuperAdmin } = require('@/lib/roles');
      
      const mockAuthUser = {
        uid: 'test-uid',
        email: 'superadmin@test.com',
        customClaims: {
          role: 'superadmin',
          superadmin: true,
        },
      };

      expect(isSuperAdmin(mockAuthUser)).toBe(true);
    });

    it('should handle missing custom claims gracefully', () => {
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'true';
      jest.resetModules();
      const { isSuperAdmin } = require('@/lib/roles');
      
      const mockAuthUser = {
        uid: 'test-uid',
        email: 'user@test.com',
        customClaims: null,
      };

      expect(isSuperAdmin(mockAuthUser)).toBe(false);
    });

    it('should respect feature flag state for all checks', () => {
      const mockSuperAdminProfile: EnhancedUserProfile = {
        uid: 'test-uid',
        email: 'superadmin@test.com',
        displayName: 'Super Admin',
        role: 'superadmin',
        schoolId: 'test-school',
        active: true,
        pending: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // With feature disabled
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'false';
      jest.resetModules();
      const { canAccessSuperAdmin: canAccessDisabled } = require('@/lib/roles');
      expect(canAccessDisabled(mockSuperAdminProfile)).toBe(false);

      // With feature enabled
      process.env.NEXT_PUBLIC_FEATURE_SUPER_ADMIN = 'true';
      jest.resetModules();
      const { canAccessSuperAdmin: canAccessEnabled } = require('@/lib/roles');
      expect(canAccessEnabled(mockSuperAdminProfile)).toBe(true);
    });
  });

  describe('Environment Variable Parsing', () => {
    it('should handle debug mode correctly', () => {
      process.env.NODE_ENV = 'development';
      process.env.NEXT_PUBLIC_DEBUG_MODE = 'true';
      jest.resetModules();
      const { featureFlags: flags } = require('@/config/featureFlags');
      expect(flags.debugMode).toBe(true);

      process.env.NODE_ENV = 'production';
      process.env.NEXT_PUBLIC_DEBUG_MODE = 'true';
      jest.resetModules();
      const { featureFlags: prodFlags } = require('@/config/featureFlags');
      expect(prodFlags.debugMode).toBe(false);
    });

    it('should handle performance monitoring flag', () => {
      // Default should be true (when not set to 'false')
      delete process.env.NEXT_PUBLIC_FEATURE_PERFORMANCE_MONITORING;
      jest.resetModules();
      const { featureFlags: defaultFlags } = require('@/config/featureFlags');
      expect(defaultFlags.performanceMonitoring).toBe(true);

      // Explicitly disabled
      process.env.NEXT_PUBLIC_FEATURE_PERFORMANCE_MONITORING = 'false';
      jest.resetModules();
      const { featureFlags: disabledFlags } = require('@/config/featureFlags');
      expect(disabledFlags.performanceMonitoring).toBe(false);
    });
  });
});