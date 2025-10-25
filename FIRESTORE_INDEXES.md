# Firestore Composite Indexes Required

This document outlines the composite indexes required for the RouteMASTER event system to function efficiently.

## Event System Indexes

### 1. Trip Events Collection
**Collection**: `schools/{schoolId}/trips/{tripId}/events`

**Index 1: Event Type and Timestamp**
- Fields:
  - `type` (Ascending)
  - `timestamp` (Descending)
- Purpose: Query events by type in chronological order
- Used by: Analytics, event history queries

**Index 2: Student-specific Events**
- Fields:
  - `studentId` (Ascending)
  - `timestamp` (Descending)
- Purpose: Query all events for a specific student
- Used by: Parent notifications, student tracking

**Index 3: Event Deduplication**
- Fields:
  - `type` (Ascending)
  - `studentId` (Ascending)
  - `timestamp` (Descending)
- Purpose: Support deduplication logic and student-specific event queries
- Used by: EventDeduplicator class

## Parent-Student Relationship Indexes

### 2. Parent-Student Links Collection
**Collection**: `schools/{schoolId}/parentStudents`

**Index 4: Student Array Contains**
- Fields:
  - `studentIds` (Array-contains)
- Purpose: Find parents linked to specific students
- Used by: FCM notification targeting

## User FCM Token Indexes

### 3. Users Collection
**Collection**: `schools/{schoolId}/users`

**Index 5: User Role and FCM Tokens**
- Fields:
  - `role` (Ascending)
  - `fcmTokens` (Array-contains-any)
- Purpose: Target notifications by user role
- Used by: Broadcast notifications to drivers/supervisors

## Trip Passenger Indexes

### 4. Trip Passengers Collection
**Collection**: `schools/{schoolId}/trips/{tripId}/passengers`

**Index 6: Passenger Status**
- Fields:
  - `status` (Ascending)
  - `updatedAt` (Descending)
- Purpose: Query passengers by status for proximity detection
- Used by: Driver route page proximity logic

## How to Create These Indexes

### Option 1: Firebase Console
1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project
3. Navigate to Firestore Database > Indexes
4. Click "Create Index" and add the fields as specified above

### Option 2: Firebase CLI
Create a `firestore.indexes.json` file in your project root:

```json
{
  "indexes": [
    {
      "collectionGroup": "events",
      "queryScope": "COLLECTION",
      "fields": [
        {"fieldPath": "type", "order": "ASCENDING"},
        {"fieldPath": "timestamp", "order": "DESCENDING"}
      ]
    },
    {
      "collectionGroup": "events", 
      "queryScope": "COLLECTION",
      "fields": [
        {"fieldPath": "studentId", "order": "ASCENDING"},
        {"fieldPath": "timestamp", "order": "DESCENDING"}
      ]
    },
    {
      "collectionGroup": "events",
      "queryScope": "COLLECTION", 
      "fields": [
        {"fieldPath": "type", "order": "ASCENDING"},
        {"fieldPath": "studentId", "order": "ASCENDING"},
        {"fieldPath": "timestamp", "order": "DESCENDING"}
      ]
    },
    {
      "collectionGroup": "parentStudents",
      "queryScope": "COLLECTION",
      "fields": [
        {"fieldPath": "studentIds", "arrayConfig": "CONTAINS"}
      ]
    },
    {
      "collectionGroup": "users",
      "queryScope": "COLLECTION",
      "fields": [
        {"fieldPath": "role", "order": "ASCENDING"},
        {"fieldPath": "fcmTokens", "arrayConfig": "CONTAINS_ANY"}
      ]
    },
    {
      "collectionGroup": "passengers",
      "queryScope": "COLLECTION",
      "fields": [
        {"fieldPath": "status", "order": "ASCENDING"},
        {"fieldPath": "updatedAt", "order": "DESCENDING"}
      ]
    }
  ]
}
```

Then deploy with:
```bash
firebase deploy --only firestore:indexes
```

## Performance Considerations

- **Event Deduplication**: The composite index on `type`, `studentId`, and `timestamp` enables efficient deduplication queries
- **Real-time Queries**: Indexes support real-time listeners without performance degradation
- **Notification Targeting**: Parent-student relationship indexes enable fast FCM token lookups
- **Proximity Detection**: Passenger status indexes optimize the proximity detection logic

## Monitoring

Monitor index usage in the Firebase Console under Firestore > Usage to ensure all indexes are being utilized effectively and no missing indexes are causing performance issues.