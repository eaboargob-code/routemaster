/**
 * Firebase utility functions
 */

import { 
  collection, 
  doc, 
  DocumentReference, 
  CollectionReference,
  Timestamp,
  serverTimestamp,
  FieldValue,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

/**
 * Creates a school-scoped collection reference
 * @param schoolId - School ID
 * @param collectionName - Collection name
 * @returns Collection reference
 */
export function schoolCollection(schoolId: string, collectionName: string): CollectionReference {
  return collection(db, 'schools', schoolId, collectionName);
}

/**
 * Creates a school-scoped document reference
 * @param schoolId - School ID
 * @param collectionName - Collection name
 * @param docId - Document ID
 * @returns Document reference
 */
export function schoolDocument(
  schoolId: string, 
  collectionName: string, 
  docId: string,
): DocumentReference {
  return doc(db, 'schools', schoolId, collectionName, docId);
}

/**
 * Creates a global collection reference
 * @param collectionName - Collection name
 * @returns Collection reference
 */
export function globalCollection(collectionName: string): CollectionReference {
  return collection(db, collectionName);
}

/**
 * Creates a global document reference
 * @param collectionName - Collection name
 * @param docId - Document ID
 * @returns Document reference
 */
export function globalDocument(collectionName: string, docId: string): DocumentReference {
  return doc(db, collectionName, docId);
}

/**
 * Converts various timestamp formats to a Date object
 * @param timestamp - Timestamp in various formats
 * @returns Date object or null if invalid
 */
export function timestampToDate(
  timestamp: Timestamp | Date | number | string | null | undefined,
): Date | null {
  if (!timestamp) return null;

  try {
    if (timestamp instanceof Timestamp) {
      return timestamp.toDate();
    }
    
    if (timestamp instanceof Date) {
      return timestamp;
    }
    
    if (typeof timestamp === 'number') {
      // Handle both seconds and milliseconds
      const date = timestamp > 1e10 ? new Date(timestamp) : new Date(timestamp * 1000);
      return isNaN(date.getTime()) ? null : date;
    }
    
    if (typeof timestamp === 'string') {
      const date = new Date(timestamp);
      return isNaN(date.getTime()) ? null : date;
    }
    
    return null;
  } catch (error) {
    console.warn('Failed to convert timestamp to date:', error);
    return null;
  }
}

/**
 * Converts a Date object to a Firestore Timestamp
 * @param date - Date object
 * @returns Firestore Timestamp or null if invalid
 */
export function dateToTimestamp(date: Date | null | undefined): Timestamp | null {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
    return null;
  }
  
  return Timestamp.fromDate(date);
}

/**
 * Gets the current server timestamp
 * @returns Server timestamp field value
 */
export function getServerTimestamp(): FieldValue {
  return serverTimestamp();
}

/**
 * Creates a batch of document references for batch operations
 * @param refs - Array of document references or paths
 * @returns Array of document references
 */
export function createBatchRefs(
  refs: (DocumentReference | { collection: string; id: string })[],
): DocumentReference[] {
  return refs.map(ref => {
    if ('collection' in ref) {
      return globalDocument(ref.collection, ref.id);
    }
    return ref;
  });
}

/**
 * Generates a new document ID
 * @param collectionRef - Collection reference
 * @returns New document ID
 */
export function generateDocId(collectionRef: CollectionReference): string {
  return doc(collectionRef).id;
}

/**
 * Validates if a string is a valid Firestore document ID
 * @param id - Document ID to validate
 * @returns True if valid
 */
export function isValidFirestoreId(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  
  // Firestore document IDs must be 1-1500 characters
  if (id.length === 0 || id.length > 1500) return false;
  
  // Cannot contain certain characters
  const invalidChars = /[\/\x00-\x1f\x7f]/;
  return !invalidChars.test(id);
}

/**
 * Sanitizes a string to be used as a Firestore document ID
 * @param str - String to sanitize
 * @returns Sanitized document ID
 */
export function sanitizeDocId(str: string): string {
  if (!str) return '';
  
  return str
    .replace(/[\/\x00-\x1f\x7f]/g, '') // Remove invalid characters
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .slice(0, 1500); // Limit length
}

/**
 * Creates a compound document ID from multiple parts
 * @param parts - Array of string parts
 * @param separator - Separator character (default: '_')
 * @returns Compound document ID
 */
export function createCompoundId(parts: string[], separator: string = '_'): string {
  return parts
    .filter(part => part && typeof part === 'string')
    .map(part => sanitizeDocId(part))
    .join(separator);
}

/**
 * Extracts the document ID from a document reference or path
 * @param ref - Document reference or path string
 * @returns Document ID
 */
export function extractDocId(ref: DocumentReference | string): string {
  if (typeof ref === 'string') {
    const parts = ref.split('/');
    return parts[parts.length - 1];
  }
  
  return ref.id;
}

/**
 * Extracts the collection path from a document reference
 * @param ref - Document reference
 * @returns Collection path
 */
export function extractCollectionPath(ref: DocumentReference): string {
  return ref.parent.path;
}

/**
 * Checks if two document references point to the same document
 * @param ref1 - First document reference
 * @param ref2 - Second document reference
 * @returns True if they reference the same document
 */
export function isSameDocument(ref1: DocumentReference, ref2: DocumentReference): boolean {
  return ref1.path === ref2.path;
}

/**
 * Creates a subcollection reference from a document
 * @param docRef - Parent document reference
 * @param subcollectionName - Subcollection name
 * @returns Subcollection reference
 */
export function subcollection(
  docRef: DocumentReference, 
  subcollectionName: string,
): CollectionReference {
  return collection(docRef, subcollectionName);
}

/**
 * Creates a document reference in a subcollection
 * @param docRef - Parent document reference
 * @param subcollectionName - Subcollection name
 * @param subdocId - Subdocument ID
 * @returns Subdocument reference
 */
export function subdocument(
  docRef: DocumentReference,
  subcollectionName: string,
  subdocId: string,
): DocumentReference {
  return doc(docRef, subcollectionName, subdocId);
}
