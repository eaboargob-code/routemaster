// src/lib/errorHandler.ts
import { toast } from "@/hooks/use-toast";

export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

export enum ErrorCategory {
  NETWORK = 'network',
  AUTHENTICATION = 'authentication',
  PERMISSION = 'permission',
  VALIDATION = 'validation',
  FIRESTORE = 'firestore',
  GEOLOCATION = 'geolocation',
  QR_SCANNER = 'qr_scanner',
  UNKNOWN = 'unknown'
}

export interface ErrorContext {
  userId?: string;
  schoolId?: string;
  tripId?: string;
  component?: string;
  action?: string;
  metadata?: Record<string, any>;
}

export interface AppError {
  id: string;
  message: string;
  originalError: Error;
  category: ErrorCategory;
  severity: ErrorSeverity;
  context: ErrorContext;
  timestamp: Date;
  userAgent: string;
  url: string;
}

export interface ErrorHandlerConfig {
  showUserNotifications?: boolean;
  enableReporting?: boolean;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
  environment?: string;
}

class ErrorHandler {
  private static instance: ErrorHandler;
  private errorQueue: AppError[] = [];
  private maxQueueSize = 100;
  private config: ErrorHandlerConfig = {
    showUserNotifications: true,
    enableReporting: true,
    logLevel: 'error',
    environment: 'development'
  };

  private constructor() {
    this.setupGlobalErrorHandlers();
  }

  static getInstance(): ErrorHandler {
    if (!ErrorHandler.instance) {
      ErrorHandler.instance = new ErrorHandler();
    }
    return ErrorHandler.instance;
  }

  private setupGlobalErrorHandlers(): void {
    // Only setup global error handlers in browser environment
    if (typeof window === 'undefined') {
      return;
    }

    // Handle unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.handleError(
        new Error(event.reason?.message || 'Unhandled promise rejection'),
        ErrorCategory.UNKNOWN,
        ErrorSeverity.HIGH,
        { action: 'unhandled_promise_rejection' }
      );
    });

    // Handle global JavaScript errors
    window.addEventListener('error', (event) => {
      this.handleError(
        new Error(event.message),
        ErrorCategory.UNKNOWN,
        ErrorSeverity.HIGH,
        { 
          action: 'global_error',
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno
        }
      );
    });
  }

  handleError(
    error: Error,
    category: ErrorCategory = ErrorCategory.UNKNOWN,
    severity: ErrorSeverity = ErrorSeverity.MEDIUM,
    context: ErrorContext = {}
  ): string {
    const errorId = this.generateErrorId();
    
    const appError: AppError = {
      id: errorId,
      message: error.message,
      originalError: error,
      category,
      severity,
      context,
      timestamp: new Date(),
      userAgent: navigator.userAgent,
      url: window.location.href
    };

    // Add to queue
    this.addToQueue(appError);

    // Log to console
    this.logError(appError);

    // Show user notification
    this.showUserNotification(appError);

    // Report to monitoring (if available)
    this.reportToMonitoring(appError);

    return errorId;
  }

  private generateErrorId(): string {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private addToQueue(error: AppError): void {
    this.errorQueue.push(error);
    
    // Keep queue size manageable
    if (this.errorQueue.length > this.maxQueueSize) {
      this.errorQueue.shift();
    }
  }

  private logError(error: AppError): void {
    const logLevel = this.getLogLevel(error.severity);
    const logMessage = `[${error.category.toUpperCase()}] ${error.message}`;
    
    console[logLevel](`🚨 Error ${error.id}:`, {
      message: logMessage,
      category: error.category,
      severity: error.severity,
      context: error.context,
      timestamp: error.timestamp,
      stack: error.originalError.stack
    });
  }

  private getLogLevel(severity: ErrorSeverity): 'error' | 'warn' | 'info' {
    switch (severity) {
      case ErrorSeverity.CRITICAL:
      case ErrorSeverity.HIGH:
        return 'error';
      case ErrorSeverity.MEDIUM:
        return 'warn';
      case ErrorSeverity.LOW:
        return 'info';
      default:
        return 'error';
    }
  }

  private showUserNotification(error: AppError): void {
    if (!this.config.showUserNotifications) {
      return;
    }

    const userMessage = this.getUserFriendlyMessage(error);
    
    if (error.severity === ErrorSeverity.LOW) {
      // Don't show notifications for low severity errors
      return;
    }

    toast({
      variant: "destructive",
      title: "Something went wrong",
      description: userMessage,
      duration: error.severity === ErrorSeverity.CRITICAL ? 10000 : 5000
    });
  }

  private getUserFriendlyMessage(error: AppError): string {
    switch (error.category) {
      case ErrorCategory.NETWORK:
        return "Network connection issue. Please check your internet connection and try again.";
      case ErrorCategory.AUTHENTICATION:
        return "Authentication failed. Please sign in again.";
      case ErrorCategory.PERMISSION:
        return "You don't have permission to perform this action.";
      case ErrorCategory.VALIDATION:
        return "Please check your input and try again.";
      case ErrorCategory.FIRESTORE:
        return "Database error. Please try again in a moment.";
      case ErrorCategory.GEOLOCATION:
        return "Location access is required for this feature.";
      case ErrorCategory.QR_SCANNER:
        return "QR code scanning failed. Please try again.";
      default:
        return "An unexpected error occurred. Please try again.";
    }
  }

  private reportToMonitoring(error: AppError): void {
    // This will be implemented when we add monitoring
    // For now, we'll just prepare the structure
    if (typeof window !== 'undefined' && (window as any).analytics) {
      try {
        (window as any).analytics.track('error_occurred', {
          errorId: error.id,
          category: error.category,
          severity: error.severity,
          message: error.message,
          context: error.context
        });
      } catch (e) {
        console.warn('Failed to report error to analytics:', e);
      }
    }
  }

  // Utility methods for common error scenarios
  handleFirestoreError(error: Error, context: ErrorContext = {}): string {
    let category = ErrorCategory.FIRESTORE;
    let severity = ErrorSeverity.MEDIUM;

    // Classify Firestore errors
    if (error.message.includes('permission-denied')) {
      category = ErrorCategory.PERMISSION;
      severity = ErrorSeverity.HIGH;
    } else if (error.message.includes('unavailable')) {
      category = ErrorCategory.NETWORK;
      severity = ErrorSeverity.HIGH;
    }

    return this.handleError(error, category, severity, context);
  }

  handleAuthError(error: Error, context: ErrorContext = {}): string {
    return this.handleError(error, ErrorCategory.AUTHENTICATION, ErrorSeverity.HIGH, context);
  }

  handleValidationError(error: Error, context: ErrorContext = {}): string {
    return this.handleError(error, ErrorCategory.VALIDATION, ErrorSeverity.LOW, context);
  }

  handleNetworkError(error: Error, context: ErrorContext = {}): string {
    return this.handleError(error, ErrorCategory.NETWORK, ErrorSeverity.MEDIUM, context);
  }

  // Get error statistics
  getErrorStats(): {
    total: number;
    byCategory: Record<ErrorCategory, number>;
    bySeverity: Record<ErrorSeverity, number>;
    recent: AppError[];
  } {
    const byCategory = {} as Record<ErrorCategory, number>;
    const bySeverity = {} as Record<ErrorSeverity, number>;

    // Initialize counters
    Object.values(ErrorCategory).forEach(cat => byCategory[cat] = 0);
    Object.values(ErrorSeverity).forEach(sev => bySeverity[sev] = 0);

    // Count errors
    this.errorQueue.forEach(error => {
      byCategory[error.category]++;
      bySeverity[error.severity]++;
    });

    return {
      total: this.errorQueue.length,
      byCategory,
      bySeverity,
      recent: this.errorQueue.slice(-10) // Last 10 errors
    };
  }

  // Configure error handler
  configure(config: ErrorHandlerConfig): void {
    this.config = { ...this.config, ...config };
  }

  // Check if error handler is healthy
  isHealthy(): boolean {
    return this.errorQueue.length < this.maxQueueSize * 0.8; // Consider unhealthy if queue is 80% full
  }

  // Clear error queue (useful for testing)
  clearErrors(): void {
    this.errorQueue = [];
  }
}

// Export singleton instance
export const errorHandler = ErrorHandler.getInstance();

// Utility function for easy error handling
export function handleError(
  error: Error,
  category?: ErrorCategory,
  severity?: ErrorSeverity,
  context?: ErrorContext
): string {
  return errorHandler.handleError(error, category, severity, context);
}
