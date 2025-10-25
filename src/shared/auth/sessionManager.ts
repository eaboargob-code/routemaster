"use client";

import { User as FirebaseUser, onIdTokenChanged, getIdTokenResult } from 'firebase/auth';
import { auth } from '@/lib/firebase';

export interface SessionInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  token: string;
  tokenExpiry: number;
  refreshTime: number;
  lastActivity: number;
  sessionId: string;
  customClaims?: Record<string, any>;
}

export interface SessionConfig {
  tokenRefreshThreshold: number; // Minutes before expiry to refresh
  maxInactivityTime: number; // Minutes of inactivity before logout
  persistSession: boolean; // Whether to persist session across browser restarts
  autoRefresh: boolean; // Whether to automatically refresh tokens
}

const DEFAULT_CONFIG: SessionConfig = {
  tokenRefreshThreshold: 5, // Refresh 5 minutes before expiry
  maxInactivityTime: 60, // 1 hour of inactivity
  persistSession: true,
  autoRefresh: true,
};

export class SessionManager {
  private config: SessionConfig;
  private currentSession: SessionInfo | null = null;
  private refreshTimer: NodeJS.Timeout | null = null;
  private inactivityTimer: NodeJS.Timeout | null = null;
  private listeners: Set<(session: SessionInfo | null) => void> = new Set();
  private unsubscribeAuth: (() => void) | null = null;

  constructor(config: Partial<SessionConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.initialize();
  }

  private initialize() {
    // Listen to authentication state changes
    this.unsubscribeAuth = onIdTokenChanged(auth, this.handleAuthStateChange.bind(this));

    // Set up activity tracking
    if (typeof window !== 'undefined') {
      this.setupActivityTracking();
      
      // Restore session from storage if enabled
      if (this.config.persistSession) {
        this.restoreSession();
      }
    }
  }

  private async handleAuthStateChange(user: FirebaseUser | null) {
    if (user) {
      await this.createSession(user);
    } else {
      this.clearSession();
    }
  }

  private async createSession(user: FirebaseUser): Promise<void> {
    try {
      const token = await user.getIdToken();
      const tokenResult = await getIdTokenResult(user);
      const expirationTime = new Date(tokenResult.expirationTime).getTime();
      const now = Date.now();

      const sessionInfo: SessionInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        token,
        tokenExpiry: expirationTime,
        refreshTime: now,
        lastActivity: now,
        sessionId: this.generateSessionId(),
        customClaims: tokenResult.claims,
      };

      this.currentSession = sessionInfo;
      this.notifyListeners();

      // Persist session if enabled
      if (this.config.persistSession) {
        this.persistSession(sessionInfo);
      }

      // Set up automatic token refresh
      if (this.config.autoRefresh) {
        this.scheduleTokenRefresh();
      }

      // Set up inactivity monitoring
      this.scheduleInactivityCheck();

      console.log('Session created:', {
        uid: user.uid,
        email: user.email,
        expiresAt: new Date(expirationTime).toISOString(),
      });
    } catch (error) {
      console.error('Failed to create session:', error);
      this.clearSession();
    }
  }

  private clearSession(): void {
    this.currentSession = null;
    this.clearTimers();
    this.notifyListeners();

    if (this.config.persistSession && typeof window !== 'undefined') {
      localStorage.removeItem('routemaster_session');
    }

    console.log('Session cleared');
  }

  private scheduleTokenRefresh(): void {
    this.clearRefreshTimer();

    if (!this.currentSession) return;

    const now = Date.now();
    const timeUntilExpiry = this.currentSession.tokenExpiry - now;
    const refreshThreshold = this.config.tokenRefreshThreshold * 60 * 1000; // Convert to milliseconds
    const timeUntilRefresh = Math.max(0, timeUntilExpiry - refreshThreshold);

    this.refreshTimer = setTimeout(async () => {
      await this.refreshToken();
    }, timeUntilRefresh);

    console.log('Token refresh scheduled in', Math.round(timeUntilRefresh / 1000), 'seconds');
  }

  private scheduleInactivityCheck(): void {
    this.clearInactivityTimer();

    const inactivityThreshold = this.config.maxInactivityTime * 60 * 1000; // Convert to milliseconds

    this.inactivityTimer = setTimeout(() => {
      if (this.currentSession) {
        const timeSinceLastActivity = Date.now() - this.currentSession.lastActivity;
        
        if (timeSinceLastActivity >= inactivityThreshold) {
          console.log('Session expired due to inactivity');
          this.logout();
        } else {
          // Reschedule check
          this.scheduleInactivityCheck();
        }
      }
    }, inactivityThreshold);
  }

  private async refreshToken(): Promise<boolean> {
    if (!auth.currentUser || !this.currentSession) {
      return false;
    }

    try {
      const token = await auth.currentUser.getIdToken(true); // Force refresh
      const tokenResult = await getIdTokenResult(auth.currentUser);
      const expirationTime = new Date(tokenResult.expirationTime).getTime();

      this.currentSession = {
        ...this.currentSession,
        token,
        tokenExpiry: expirationTime,
        refreshTime: Date.now(),
        customClaims: tokenResult.claims,
      };

      this.notifyListeners();

      if (this.config.persistSession) {
        this.persistSession(this.currentSession);
      }

      // Schedule next refresh
      if (this.config.autoRefresh) {
        this.scheduleTokenRefresh();
      }

      console.log('Token refreshed successfully');
      return true;
    } catch (error) {
      console.error('Failed to refresh token:', error);
      this.logout();
      return false;
    }
  }

  private setupActivityTracking(): void {
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    
    const updateActivity = () => {
      if (this.currentSession) {
        this.currentSession.lastActivity = Date.now();
        
        if (this.config.persistSession) {
          this.persistSession(this.currentSession);
        }
      }
    };

    events.forEach(event => {
      document.addEventListener(event, updateActivity, { passive: true });
    });
  }

  private persistSession(session: SessionInfo): void {
    try {
      const sessionData = {
        ...session,
        // Don't persist the actual token for security
        token: '',
      };
      localStorage.setItem('routemaster_session', JSON.stringify(sessionData));
    } catch (error) {
      console.error('Failed to persist session:', error);
    }
  }

  private restoreSession(): void {
    try {
      const sessionData = localStorage.getItem('routemaster_session');
      if (sessionData) {
        const session = JSON.parse(sessionData) as SessionInfo;
        
        // Check if session is still valid (not expired and not too old)
        const now = Date.now();
        const maxAge = 24 * 60 * 60 * 1000; // 24 hours
        
        if (session.refreshTime && (now - session.refreshTime) < maxAge) {
          // Session data is recent enough, but we'll need to get a fresh token
          console.log('Restoring session for user:', session.uid);
        } else {
          // Session is too old, remove it
          localStorage.removeItem('routemaster_session');
        }
      }
    } catch (error) {
      console.error('Failed to restore session:', error);
      localStorage.removeItem('routemaster_session');
    }
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private clearTimers(): void {
    this.clearRefreshTimer();
    this.clearInactivityTimer();
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private clearInactivityTimer(): void {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener(this.currentSession);
      } catch (error) {
        console.error('Error in session listener:', error);
      }
    });
  }

  // Public API
  public getSession(): SessionInfo | null {
    return this.currentSession;
  }

  public isSessionValid(): boolean {
    if (!this.currentSession) return false;
    
    const now = Date.now();
    const isNotExpired = this.currentSession.tokenExpiry > now;
    const isNotInactive = (now - this.currentSession.lastActivity) < (this.config.maxInactivityTime * 60 * 1000);
    
    return isNotExpired && isNotInactive;
  }

  public async getValidToken(): Promise<string | null> {
    if (!this.currentSession || !this.isSessionValid()) {
      return null;
    }

    // Check if token needs refresh
    const now = Date.now();
    const timeUntilExpiry = this.currentSession.tokenExpiry - now;
    const refreshThreshold = this.config.tokenRefreshThreshold * 60 * 1000;

    if (timeUntilExpiry <= refreshThreshold) {
      const refreshed = await this.refreshToken();
      if (!refreshed) {
        return null;
      }
    }

    return this.currentSession.token;
  }

  public addSessionListener(listener: (session: SessionInfo | null) => void): () => void {
    this.listeners.add(listener);
    
    // Immediately call with current session
    listener(this.currentSession);
    
    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async logout(): Promise<void> {
    try {
      await auth.signOut();
      this.clearSession();
    } catch (error) {
      console.error('Error during logout:', error);
      // Clear session anyway
      this.clearSession();
    }
  }

  public updateConfig(newConfig: Partial<SessionConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Restart timers with new config
    if (this.currentSession) {
      if (this.config.autoRefresh) {
        this.scheduleTokenRefresh();
      }
      this.scheduleInactivityCheck();
    }
  }

  public getSessionStats(): {
    isActive: boolean;
    timeUntilExpiry: number;
    timeSinceLastActivity: number;
    timeUntilRefresh: number;
  } | null {
    if (!this.currentSession) return null;

    const now = Date.now();
    return {
      isActive: this.isSessionValid(),
      timeUntilExpiry: Math.max(0, this.currentSession.tokenExpiry - now),
      timeSinceLastActivity: now - this.currentSession.lastActivity,
      timeUntilRefresh: Math.max(0, this.currentSession.tokenExpiry - now - (this.config.tokenRefreshThreshold * 60 * 1000)),
    };
  }

  public destroy(): void {
    this.clearTimers();
    
    if (this.unsubscribeAuth) {
      this.unsubscribeAuth();
    }
    
    this.listeners.clear();
    this.currentSession = null;
  }
}

// Global session manager instance
let globalSessionManager: SessionManager | null = null;

export function getSessionManager(config?: Partial<SessionConfig>): SessionManager {
  if (!globalSessionManager) {
    globalSessionManager = new SessionManager(config);
  }
  return globalSessionManager;
}

export function destroySessionManager(): void {
  if (globalSessionManager) {
    globalSessionManager.destroy();
    globalSessionManager = null;
  }
}
