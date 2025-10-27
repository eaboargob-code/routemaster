import { 
  signInWithEmailAndPassword, 
  signOut as firebaseSignOut,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  User as FirebaseUser,
  AuthError,
} from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { UserRole } from '@/lib/useProfileSimple';

// Authentication result types
export interface AuthResult {
  success: boolean;
  user?: FirebaseUser;
  error?: string;
  errorCode?: string;
}

export interface RegistrationData {
  email: string;
  password: string;
  displayName: string;
  role: UserRole;
  schoolId: string;
  phoneNumber?: string;
  additionalData?: Record<string, any>;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

// Error handling utility
function handleAuthError(error: AuthError): { error: string; errorCode: string } {
  console.error('Authentication error:', error);
  
  const errorMessages: Record<string, string> = {
    'auth/user-not-found': 'No account found with this email address.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/user-disabled': 'This account has been disabled. Please contact support.',
    'auth/too-many-requests': 'Too many failed attempts. Please try again later.',
    'auth/email-already-in-use': 'An account with this email already exists.',
    'auth/weak-password': 'Password should be at least 6 characters long.',
    'auth/operation-not-allowed': 'This operation is not allowed. Please contact support.',
    'auth/invalid-credential': 'Invalid login credentials. Please check your email and password.',
    'auth/network-request-failed': 'Network error. Please check your connection and try again.',
  };

  return {
    error: errorMessages[error.code] || 'An unexpected error occurred. Please try again.',
    errorCode: error.code,
  };
}

// Login flow
export async function loginUser(credentials: LoginCredentials): Promise<AuthResult> {
  try {
    const { email, password } = credentials;
    
    // Validate input
    if (!email || !password) {
      return {
        success: false,
        error: 'Email and password are required.',
        errorCode: 'auth/missing-credentials',
      };
    }

    // Sign in with Firebase
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    // Log successful login
    console.log('User logged in successfully:', {
      uid: user.uid,
      email: user.email,
      timestamp: new Date().toISOString(),
    });

    // Update last login timestamp
    try {
      const userIndexRef = doc(db, 'usersIndex', user.uid);
      await updateDoc(userIndexRef, {
        lastLogin: serverTimestamp(),
      });
    } catch (updateError) {
      console.warn('Failed to update last login timestamp:', updateError);
      // Don't fail the login for this
    }

    return {
      success: true,
      user,
    };
  } catch (error) {
    const { error: errorMessage, errorCode } = handleAuthError(error as AuthError);
    return {
      success: false,
      error: errorMessage,
      errorCode,
    };
  }
}

// Registration flow
export async function registerUser(registrationData: RegistrationData): Promise<AuthResult> {
  try {
    const { email, password, displayName, role, schoolId, phoneNumber, additionalData } = registrationData;
    
    // Validate input
    if (!email || !password || !displayName || !role || !schoolId) {
      return {
        success: false,
        error: 'All required fields must be provided.',
        errorCode: 'auth/missing-required-fields',
      };
    }

    // Create user account
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    try {
      // Update user profile
      await updateProfile(user, {
        displayName,
      });

      // Create user documents in Firestore
      const userData = {
        uid: user.uid,
        email: user.email,
        displayName,
        role,
        schoolId,
        phoneNumber: phoneNumber || null,
        active: true,
        pending: true, // New users start as pending approval
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
        ...additionalData,
      };

      // Create user index document
      const userIndexRef = doc(db, 'usersIndex', user.uid);
      await setDoc(userIndexRef, {
        schoolId,
        role,
        email: user.email,
        displayName,
        active: true,
        pending: true,
        createdAt: serverTimestamp(),
      });

      // Create school-specific user document
      const schoolUserRef = doc(db, 'schools', schoolId, 'users', user.uid);
      await setDoc(schoolUserRef, userData);

      console.log('User registered successfully:', {
        uid: user.uid,
        email: user.email,
        role,
        schoolId,
        timestamp: new Date().toISOString(),
      });

      return {
        success: true,
        user,
      };
    } catch (firestoreError) {
      console.error('Failed to create user documents:', firestoreError);
      
      // Clean up the Firebase Auth user if Firestore operations failed
      try {
        await user.delete();
      } catch (deleteError) {
        console.error('Failed to clean up user after Firestore error:', deleteError);
      }

      return {
        success: false,
        error: 'Failed to complete registration. Please try again.',
        errorCode: 'auth/registration-incomplete',
      };
    }
  } catch (error) {
    const { error: errorMessage, errorCode } = handleAuthError(error as AuthError);
    return {
      success: false,
      error: errorMessage,
      errorCode,
    };
  }
}

// Logout flow
export async function logoutUser(): Promise<AuthResult> {
  try {
    await firebaseSignOut(auth);
    
    console.log('User logged out successfully:', {
      timestamp: new Date().toISOString(),
    });

    return {
      success: true,
    };
  } catch (error) {
    const { error: errorMessage, errorCode } = handleAuthError(error as AuthError);
    return {
      success: false,
      error: errorMessage,
      errorCode,
    };
  }
}

// Password reset flow
export async function resetPassword(email: string): Promise<AuthResult> {
  try {
    if (!email) {
      return {
        success: false,
        error: 'Email address is required.',
        errorCode: 'auth/missing-email',
      };
    }

    await sendPasswordResetEmail(auth, email);
    
    console.log('Password reset email sent:', {
      email,
      timestamp: new Date().toISOString(),
    });

    return {
      success: true,
    };
  } catch (error) {
    const { error: errorMessage, errorCode } = handleAuthError(error as AuthError);
    return {
      success: false,
      error: errorMessage,
      errorCode,
    };
  }
}

// Check if user exists
export async function checkUserExists(email: string): Promise<boolean> {
  try {
    // This is a simple check - in production, you might want to use a cloud function
    // to avoid exposing user existence information
    await sendPasswordResetEmail(auth, email);
    return true;
  } catch (error) {
    const authError = error as AuthError;
    if (authError.code === 'auth/user-not-found') {
      return false;
    }
    // For other errors, assume user exists to avoid information leakage
    return true;
  }
}

// Validate user profile completeness
export async function validateUserProfile(uid: string): Promise<{
  isComplete: boolean;
  missingFields: string[];
  profile?: any;
}> {
  try {
    const userIndexRef = doc(db, 'usersIndex', uid);
    const userIndexSnap = await getDoc(userIndexRef);
    
    if (!userIndexSnap.exists()) {
      return {
        isComplete: false,
        missingFields: ['User profile not found'],
      };
    }

    const profile = userIndexSnap.data();
    const requiredFields = ['schoolId', 'role', 'email', 'displayName'];
    const missingFields = requiredFields.filter(field => !profile[field]);

    return {
      isComplete: missingFields.length === 0,
      missingFields,
      profile,
    };
  } catch (error) {
    console.error('Error validating user profile:', error);
    return {
      isComplete: false,
      missingFields: ['Profile validation failed'],
    };
  }
}

// Role-specific login helpers
export async function loginAdmin(credentials: LoginCredentials): Promise<AuthResult> {
  const result = await loginUser(credentials);
  
  if (result.success && result.user) {
    // Additional admin-specific validation could go here
    console.log('Admin login successful');
  }
  
  return result;
}

export async function loginDriver(credentials: LoginCredentials): Promise<AuthResult> {
  const result = await loginUser(credentials);
  
  if (result.success && result.user) {
    // Additional driver-specific validation could go here
    console.log('Driver login successful');
  }
  
  return result;
}

export async function loginSupervisor(credentials: LoginCredentials): Promise<AuthResult> {
  const result = await loginUser(credentials);
  
  if (result.success && result.user) {
    // Additional supervisor-specific validation could go here
    console.log('Supervisor login successful');
  }
  
  return result;
}

export async function loginParent(credentials: LoginCredentials): Promise<AuthResult> {
  const result = await loginUser(credentials);
  
  if (result.success && result.user) {
    // Additional parent-specific validation could go here
    console.log('Parent login successful');
  }
  
  return result;
}

// Session management utilities
export function getSessionInfo() {
  const user = auth.currentUser;
  if (!user) {
    return null;
  }

  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerified,
    lastSignInTime: user.metadata.lastSignInTime,
    creationTime: user.metadata.creationTime,
  };
}

export async function refreshUserToken(): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) {
      return null;
    }

    const token = await user.getIdToken(true); // Force refresh
    return token;
  } catch (error) {
    console.error('Error refreshing user token:', error);
    return null;
  }
}
