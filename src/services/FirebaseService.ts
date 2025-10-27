/**
 * Centralized Firebase Service
 * 
 * This service provides a unified interface for all Firebase operations,
 * including authentication, Firestore, and storage. It centralizes
 * configuration and provides type-safe methods for common operations.
 */

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { 
  getAuth, 
  type Auth, 
  type User,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type Unsubscribe,
} from 'firebase/auth';
import { 
  getFirestore, 
  type Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type DocumentReference,
  type CollectionReference,
  type Query,
  type QuerySnapshot,
  type DocumentSnapshot,
  Timestamp,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { config } from '@/config/environment';

/**
 * Firebase Service Class
 * Provides centralized access to Firebase services with type safety
 */
class FirebaseService {
  private app: FirebaseApp;
  private auth: Auth;
  private db: Firestore;
  private storage: FirebaseStorage;
  private authStateListeners: Set<(user: User | null) => void> = new Set();

  constructor() {
    this.app = this.initializeApp();
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
    this.storage = getStorage(this.app);
    
    // Set up auth state listener
    onAuthStateChanged(this.auth, (user) => {
      this.authStateListeners.forEach(listener => listener(user));
    });
  }

  /**
   * Initialize Firebase app with configuration
   */
  private initializeApp(): FirebaseApp {
    if (!getApps().length) {
      return initializeApp(config.firebase);
    }
    return getApp();
  }

  // =================== GETTERS ===================

  /**
   * Get Firebase app instance
   */
  getApp(): FirebaseApp {
    return this.app;
  }

  /**
   * Get Auth instance
   */
  getAuth(): Auth {
    return this.auth;
  }

  /**
   * Get Firestore instance
   */
  getFirestore(): Firestore {
    return this.db;
  }

  /**
   * Get Storage instance
   */
  getStorage(): FirebaseStorage {
    return this.storage;
  }

  /**
   * Get current user
   */
  getCurrentUser(): User | null {
    return this.auth.currentUser;
  }

  // =================== AUTHENTICATION ===================

  /**
   * Sign in with email and password
   */
  async signIn(email: string, password: string): Promise<User> {
    const result = await signInWithEmailAndPassword(this.auth, email, password);
    return result.user;
  }

  /**
   * Sign out current user
   */
  async signOut(): Promise<void> {
    await signOut(this.auth);
  }

  /**
   * Subscribe to auth state changes
   */
  onAuthStateChanged(callback: (user: User | null) => void): Unsubscribe {
    this.authStateListeners.add(callback);
    
    // Return unsubscribe function
    return () => {
      this.authStateListeners.delete(callback);
    };
  }

  // =================== FIRESTORE OPERATIONS ===================

  /**
   * Get a document reference
   */
  doc(path: string): DocumentReference<DocumentData> {
    return doc(this.db, path);
  }

  /**
   * Get a collection reference
   */
  collection(path: string): CollectionReference<DocumentData> {
    return collection(this.db, path);
  }

  /**
   * Get a single document
   */
  async getDocument(path: string): Promise<DocumentSnapshot<DocumentData>> {
    return await getDoc(this.doc(path));
  }

  /**
   * Get multiple documents from a collection
   */
  async getCollection(path: string, ...constraints: QueryConstraint[]): Promise<QuerySnapshot<DocumentData>> {
    const collectionRef = this.collection(path);
    const q = constraints.length > 0 ? query(collectionRef, ...constraints) : collectionRef;
    return await getDocs(q);
  }

  /**
   * Set a document (create or overwrite)
   */
  async setDocument(path: string, data: DocumentData): Promise<void> {
    await setDoc(this.doc(path), data);
  }

  /**
   * Update a document
   */
  async updateDocument(path: string, data: Partial<DocumentData>): Promise<void> {
    await updateDoc(this.doc(path), data);
  }

  /**
   * Delete a document
   */
  async deleteDocument(path: string): Promise<void> {
    await deleteDoc(this.doc(path));
  }

  /**
   * Add a document to a collection (auto-generated ID)
   */
  async addDocument(collectionPath: string, data: DocumentData): Promise<DocumentReference<DocumentData>> {
    return await addDoc(this.collection(collectionPath), data);
  }

  /**
   * Subscribe to document changes
   */
  onDocumentSnapshot(path: string, callback: (snapshot: DocumentSnapshot<DocumentData>) => void): Unsubscribe {
    return onSnapshot(this.doc(path), callback);
  }

  /**
   * Subscribe to collection changes
   */
  onCollectionSnapshot(
    path: string, 
    callback: (snapshot: QuerySnapshot<DocumentData>) => void,
    ...constraints: QueryConstraint[]
  ): Unsubscribe {
    const collectionRef = this.collection(path);
    const q = constraints.length > 0 ? query(collectionRef, ...constraints) : collectionRef;
    return onSnapshot(q, callback);
  }

  /**
   * Create a batch for atomic operations
   */
  createBatch() {
    return writeBatch(this.db);
  }

  // =================== SCHOOL-SCOPED OPERATIONS ===================

  /**
   * Get school collection reference (helper for school-scoped operations)
   */
  schoolCollection(schoolId: string, collectionName: string): CollectionReference<DocumentData> {
    return this.collection(`schools/${schoolId}/${collectionName}`);
  }

  /**
   * Get school document reference (helper for school-scoped operations)
   */
  schoolDocument(schoolId: string, collectionName: string, docId: string): DocumentReference<DocumentData> {
    return this.doc(`schools/${schoolId}/${collectionName}/${docId}`);
  }

  /**
   * Get user's school ID from usersIndex
   */
  async getUserSchoolId(uid: string): Promise<string | null> {
    const userIndexDoc = await this.getDocument(`usersIndex/${uid}`);
    return userIndexDoc.exists() ? userIndexDoc.data()?.schoolId || null : null;
  }

  /**
   * Get user profile from school
   */
  async getUserProfile(schoolId: string, uid: string): Promise<DocumentSnapshot<DocumentData>> {
    return await this.getDocument(`schools/${schoolId}/users/${uid}`);
  }

  // =================== QUERY HELPERS ===================

  /**
   * Create where constraint
   */
  where(field: string, operator: any, value: any): QueryConstraint {
    return where(field, operator, value);
  }

  /**
   * Create orderBy constraint
   */
  orderBy(field: string, direction?: 'asc' | 'desc'): QueryConstraint {
    return orderBy(field, direction);
  }

  /**
   * Create limit constraint
   */
  limit(limitCount: number): QueryConstraint {
    return limit(limitCount);
  }

  /**
   * Create Firestore timestamp
   */
  timestamp(): Timestamp {
    return Timestamp.now();
  }

  /**
   * Convert Date to Firestore timestamp
   */
  timestampFromDate(date: Date): Timestamp {
    return Timestamp.fromDate(date);
  }
}

// Create and export singleton instance
export const firebaseService = new FirebaseService();

// Export the class for testing or custom instances
export { FirebaseService };

// Export commonly used Firebase types
export type {
  User,
  DocumentData,
  DocumentSnapshot,
  QuerySnapshot,
  DocumentReference,
  CollectionReference,
  Query,
  QueryConstraint,
  Unsubscribe,
  Timestamp,
};
