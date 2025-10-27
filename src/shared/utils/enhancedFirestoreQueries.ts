/**
 * Enhanced Firestore Queries with Caching and Performance Monitoring
 * Wraps existing Firestore queries with intelligent caching and performance tracking
 */

import { 
  cacheGet, 
  generateCacheKey, 
  cacheTags, 
  cacheInvalidateByTags,
  QueryCacheOptions, 
} from '../cache/QueryCache';
import { trackOperation } from '../monitoring/PerformanceMonitor';

// Import existing queries
import {
  getLinkedParentsByStudent,
  setPrimaryParent,
  listBusesForSchool,
  listRoutesForSchool,
  listStudentsForSchool,
  getRouteById,
  getAssignedBusForDriver,
  getActiveOrTodayTripsForDriver,
  getSupervisorTrips,
  listTodaysTripsForSchool,
  getTripDetails,
  getSchoolUsersByIds,
  listAllTripsForSchool,
} from '../../lib/firestoreQueries';

export interface CachedQueryOptions extends QueryCacheOptions {
  enableCache?: boolean;
  enableMetrics?: boolean;
}

/**
 * Enhanced wrapper for getLinkedParentsByStudent with caching
 */
export async function getLinkedParentsByStudentCached(
  studentId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getLinkedParentsByStudent', 'database', () => getLinkedParentsByStudent(studentId))
      : getLinkedParentsByStudent(studentId);
  }

  const cacheKey = generateCacheKey.user(studentId) + ':parents';
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getLinkedParentsByStudent', 'database', () => getLinkedParentsByStudent(studentId)),
    {
      ttl: 10 * 60 * 1000, // 10 minutes
      tags: cacheTags.user(studentId),
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for listStudentsForSchool with caching
 */
export async function listStudentsForSchoolCached(
  schoolId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('listStudentsForSchool', 'database', () => listStudentsForSchool(schoolId))
      : listStudentsForSchool(schoolId);
  }

  const cacheKey = generateCacheKey.students(schoolId);
  
  return cacheGet(
    cacheKey,
    () => trackOperation('listStudentsForSchool', 'database', () => listStudentsForSchool(schoolId)),
    {
      ttl: 5 * 60 * 1000, // 5 minutes
      tags: cacheTags.students(schoolId),
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for listBusesForSchool with caching
 */
export async function listBusesForSchoolCached(
  schoolId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('listBusesForSchool', 'database', () => listBusesForSchool(schoolId))
      : listBusesForSchool(schoolId);
  }

  const cacheKey = generateCacheKey.buses(schoolId);
  
  return cacheGet(
    cacheKey,
    () => trackOperation('listBusesForSchool', 'database', () => listBusesForSchool(schoolId)),
    {
      ttl: 15 * 60 * 1000, // 15 minutes (buses change less frequently)
      tags: cacheTags.buses(schoolId),
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for listRoutesForSchool with caching
 */
export async function listRoutesForSchoolCached(
  schoolId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('listRoutesForSchool', 'database', () => listRoutesForSchool(schoolId))
      : listRoutesForSchool(schoolId);
  }

  const cacheKey = generateCacheKey.route(schoolId) + ':all';
  
  return cacheGet(
    cacheKey,
    () => trackOperation('listRoutesForSchool', 'database', () => listRoutesForSchool(schoolId)),
    {
      ttl: 15 * 60 * 1000, // 15 minutes
      tags: [`routes:${schoolId}`, `school:${schoolId}`, 'routes'],
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for getRouteById with caching
 */
export async function getRouteByIdCached(
  schoolId: string,
  routeId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getRouteById', 'database', () => getRouteById(schoolId, routeId))
      : getRouteById(schoolId, routeId);
  }

  const cacheKey = generateCacheKey.route(routeId);
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getRouteById', 'database', () => getRouteById(schoolId, routeId)),
    {
      ttl: 15 * 60 * 1000, // 15 minutes
      tags: cacheTags.route(routeId, schoolId),
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for getAssignedBusForDriver with caching
 */
export async function getAssignedBusForDriverCached(
  schoolId: string,
  driverId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getAssignedBusForDriver', 'database', () => getAssignedBusForDriver(schoolId, driverId))
      : getAssignedBusForDriver(schoolId, driverId);
  }

  const cacheKey = `driver:${driverId}:bus`;
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getAssignedBusForDriver', 'database', () => getAssignedBusForDriver(schoolId, driverId)),
    {
      ttl: 30 * 60 * 1000, // 30 minutes (driver assignments change infrequently)
      tags: [`driver:${driverId}`, `school:${schoolId}`, 'buses'],
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for getActiveOrTodayTripsForDriver with caching
 */
export async function getActiveOrTodayTripsForDriverCached(
  schoolId: string,
  driverId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getActiveOrTodayTripsForDriver', 'database', () => getActiveOrTodayTripsForDriver(schoolId, driverId))
      : getActiveOrTodayTripsForDriver(schoolId, driverId);
  }

  const today = new Date().toISOString().split('T')[0];
  const cacheKey = `driver:${driverId}:trips:${today}`;
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getActiveOrTodayTripsForDriver', 'database', () => getActiveOrTodayTripsForDriver(schoolId, driverId)),
    {
      ttl: 2 * 60 * 1000, // 2 minutes (trips are dynamic)
      tags: [`driver:${driverId}`, `school:${schoolId}`, 'trips'],
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for getSupervisorTrips with caching
 */
export async function getSupervisorTripsCached(
  schoolId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getSupervisorTrips', 'database', () => getSupervisorTrips(schoolId))
      : getSupervisorTrips(schoolId);
  }

  const today = new Date().toISOString().split('T')[0];
  const cacheKey = `supervisor:${schoolId}:trips:${today}`;
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getSupervisorTrips', 'database', () => getSupervisorTrips(schoolId)),
    {
      ttl: 2 * 60 * 1000, // 2 minutes
      tags: [`school:${schoolId}`, 'trips'],
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for listTodaysTripsForSchool with caching
 */
export async function listTodaysTripsForSchoolCached(
  schoolId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('listTodaysTripsForSchool', 'database', () => listTodaysTripsForSchool(schoolId))
      : listTodaysTripsForSchool(schoolId);
  }

  const today = new Date().toISOString().split('T')[0];
  const cacheKey = `school:${schoolId}:trips:${today}`;
  
  return cacheGet(
    cacheKey,
    () => trackOperation('listTodaysTripsForSchool', 'database', () => listTodaysTripsForSchool(schoolId)),
    {
      ttl: 2 * 60 * 1000, // 2 minutes
      tags: [`school:${schoolId}`, 'trips'],
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for getTripDetails with caching
 */
export async function getTripDetailsCached(
  schoolId: string,
  tripId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getTripDetails', 'database', () => getTripDetails(schoolId, tripId))
      : getTripDetails(schoolId, tripId);
  }

  const cacheKey = generateCacheKey.trip(tripId);
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getTripDetails', 'database', () => getTripDetails(schoolId, tripId)),
    {
      ttl: 1 * 60 * 1000, // 1 minute (trip details are very dynamic)
      tags: cacheTags.trip(tripId, schoolId),
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for getSchoolUsersByIds with caching
 */
export async function getSchoolUsersByIdsCached(
  schoolId: string,
  userIds: string[],
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('getSchoolUsersByIds', 'database', () => getSchoolUsersByIds(schoolId, userIds))
      : getSchoolUsersByIds(schoolId, userIds);
  }

  const cacheKey = generateCacheKey.usersByIds(userIds);
  
  return cacheGet(
    cacheKey,
    () => trackOperation('getSchoolUsersByIds', 'database', () => getSchoolUsersByIds(schoolId, userIds)),
    {
      ttl: 10 * 60 * 1000, // 10 minutes
      tags: [
        ...userIds.map(id => `user:${id}`),
        `school:${schoolId}`,
        'users',
      ],
      ...cacheOptions,
    },
  );
}

/**
 * Enhanced wrapper for listAllTripsForSchool with caching
 */
export async function listAllTripsForSchoolCached(
  schoolId: string,
  options: CachedQueryOptions = {},
) {
  const { enableCache = true, enableMetrics = true, ...cacheOptions } = options;
  
  if (!enableCache) {
    return enableMetrics 
      ? trackOperation('listAllTripsForSchool', 'database', () => listAllTripsForSchool(schoolId))
      : listAllTripsForSchool(schoolId);
  }

  const cacheKey = `school:${schoolId}:trips:all`;
  
  return cacheGet(
    cacheKey,
    () => trackOperation('listAllTripsForSchool', 'database', () => listAllTripsForSchool(schoolId)),
    {
      ttl: 5 * 60 * 1000, // 5 minutes
      tags: [`school:${schoolId}`, 'trips'],
      ...cacheOptions,
    },
  );
}

/**
 * Cache invalidation helpers for data mutations
 */
export const invalidateCache = {
  /**
   * Invalidate user-related caches
   */
  user: (userId: string) => {
    cacheInvalidateByTags([`user:${userId}`, 'users']);
  },

  /**
   * Invalidate school-related caches
   */
  school: (schoolId: string) => {
    cacheInvalidateByTags([`school:${schoolId}`, 'schools']);
  },

  /**
   * Invalidate trip-related caches
   */
  trip: (tripId: string, schoolId?: string) => {
    const tags = [`trip:${tripId}`, 'trips'];
    if (schoolId) tags.push(`school:${schoolId}`);
    cacheInvalidateByTags(tags);
  },

  /**
   * Invalidate route-related caches
   */
  route: (routeId: string, schoolId?: string) => {
    const tags = [`route:${routeId}`, 'routes'];
    if (schoolId) tags.push(`school:${schoolId}`);
    cacheInvalidateByTags(tags);
  },

  /**
   * Invalidate student-related caches
   */
  students: (schoolId: string) => {
    cacheInvalidateByTags([`students:${schoolId}`, `school:${schoolId}`, 'students']);
  },

  /**
   * Invalidate bus-related caches
   */
  buses: (schoolId: string) => {
    cacheInvalidateByTags([`buses:${schoolId}`, `school:${schoolId}`, 'buses']);
  },

  /**
   * Invalidate driver-related caches
   */
  driver: (driverId: string, schoolId?: string) => {
    const tags = [`driver:${driverId}`, 'drivers'];
    if (schoolId) tags.push(`school:${schoolId}`);
    cacheInvalidateByTags(tags);
  },

  /**
   * Invalidate all caches for a school
   */
  allForSchool: (schoolId: string) => {
    cacheInvalidateByTags([`school:${schoolId}`]);
  },

  /**
   * Invalidate today's trip caches
   */
  todaysTrips: () => {
    const today = new Date().toISOString().split('T')[0];
    cacheInvalidateByTags(['trips']);
  },
};

/**
 * Batch operations with cache invalidation
 */
export const batchOperations = {
  /**
   * Update multiple students and invalidate related caches
   */
  updateStudents: async (schoolId: string, updates: any[], callback: () => Promise<void>) => {
    await callback();
    invalidateCache.students(schoolId);
  },

  /**
   * Update trip and invalidate related caches
   */
  updateTrip: async (tripId: string, schoolId: string, callback: () => Promise<void>) => {
    await callback();
    invalidateCache.trip(tripId, schoolId);
    invalidateCache.todaysTrips();
  },

  /**
   * Update route and invalidate related caches
   */
  updateRoute: async (routeId: string, schoolId: string, callback: () => Promise<void>) => {
    await callback();
    invalidateCache.route(routeId, schoolId);
  },
};
