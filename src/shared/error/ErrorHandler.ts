/**
 * Centralized Error Handling and Retry Mechanisms
 * Provides comprehensive error handling, classification, and retry logic
 */

import { trackOperation } from '../monitoring/PerformanceMonitor';

export enum ErrorType {
  NETWORK = 'NETWORK',
  AUTHENTICATION = 'AUTHENTICATION',
  AUTHORIZATION = 'AUTHORIZATION',
  VALIDATION = 'VALIDATION',
  DATABASE = 'DATABASE',
  EXTERNAL_API = 'EXTERNAL_API',
  UNKNOWN = 'UNKNOWN',
  USER_INPUT = 'USER_INPUT',
  SYSTEM = 'SYSTEM',
}

export enum ErrorSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export interface AppError {
  id: string;
  type: ErrorType;
  severity: ErrorSeverity;
  message: string;
  userMessage: string;
  code?: string;
  details?: any;
  timestamp: number;
  context?: {
    userId?: string;
    schoolId?: string;
    action?: string;
    component?: string;
    url?: string;
  };
  stack?: string;
  retryable: boolean;
  retryCount?: number;
  maxRetries?: number;
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  maxDelay?: number;
  backoffFactor?: number;
  retryCondition?: (error: AppError) => boolean;
  onRetry?: (error: AppError, retryCount: number) => void;
}

export interface ErrorHandlerOptions {
  enableLogging?: boolean;
  enableReporting?: boolean;
  enableUserNotification?: boolean;
  defaultRetryOptions?: RetryOptions;
}

/**
 * Error Classification Service
 */
export class ErrorClassifier {
  /**
   * Classify error based on error object or message
   */
  static classify(error: any): { type: ErrorType; severity: ErrorSeverity; retryable: boolean } {
    // Network errors
    if (this.isNetworkError(error)) {
      return {
        type: ErrorType.NETWORK,
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
      };
    }

    // Authentication errors
    if (this.isAuthenticationError(error)) {
      return {
        type: ErrorType.AUTHENTICATION,
        severity: ErrorSeverity.HIGH,
        retryable: false,
      };
    }

    // Authorization errors
    if (this.isAuthorizationError(error)) {
      return {
        type: ErrorType.AUTHORIZATION,
        severity: ErrorSeverity.HIGH,
        retryable: false,
      };
    }

    // Validation errors
    if (this.isValidationError(error)) {
      return {
        type: ErrorType.VALIDATION,
        severity: ErrorSeverity.LOW,
        retryable: false,
      };
    }

    // Database errors
    if (this.isDatabaseError(error)) {
      return {
        type: ErrorType.DATABASE,
        severity: ErrorSeverity.HIGH,
        retryable: true,
      };
    }

    // External API errors
    if (this.isExternalApiError(error)) {
      return {
        type: ErrorType.EXTERNAL_API,
        severity: ErrorSeverity.MEDIUM,
        retryable: true,
      };
    }

    // Default classification
    return {
      type: ErrorType.UNKNOWN,
      severity: ErrorSeverity.MEDIUM,
      retryable: false,
    };
  }

  private static isNetworkError(error: any): boolean {
    return (
      error?.code === 'NETWORK_ERROR' ||
      error?.message?.includes('network') ||
      error?.message?.includes('fetch') ||
      error?.name === 'NetworkError' ||
      (error?.status >= 500 && error?.status < 600)
    );
  }

  private static isAuthenticationError(error: any): boolean {
    return (
      error?.code === 'auth/invalid-credential' ||
      error?.code === 'auth/user-not-found' ||
      error?.code === 'auth/wrong-password' ||
      error?.status === 401
    );
  }

  private static isAuthorizationError(error: any): boolean {
    return (
      error?.code === 'permission-denied' ||
      error?.status === 403
    );
  }

  private static isValidationError(error: any): boolean {
    return (
      error?.code === 'invalid-argument' ||
      error?.code === 'VALIDATION_ERROR' ||
      error?.status === 400
    );
  }

  private static isDatabaseError(error: any): boolean {
    return (
      error?.code === 'unavailable' ||
      error?.code === 'deadline-exceeded' ||
      error?.code === 'resource-exhausted' ||
      error?.message?.includes('firestore') ||
      error?.message?.includes('database')
    );
  }

  private static isExternalApiError(error: any): boolean {
    return (
      error?.message?.includes('google') ||
      error?.message?.includes('maps') ||
      error?.message?.includes('api')
    );
  }
}

/**
 * Retry Service
 */
export class RetryService {
  /**
   * Execute function with retry logic
   */
  static async withRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    const {
      maxRetries = 3,
      baseDelay = 1000,
      maxDelay = 10000,
      backoffFactor = 2,
      retryCondition = (error) => error.retryable,
      onRetry,
    } = options;

    let lastError: AppError;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await trackOperation('retry:attempt', 'system', fn);
      } catch (error) {
        const appError = ErrorHandler.createAppError(error);
        lastError = appError;

        // Don't retry on last attempt or if not retryable
        if (attempt === maxRetries || !retryCondition(appError)) {
          throw appError;
        }

        // Calculate delay with exponential backoff
        const delay = Math.min(
          baseDelay * Math.pow(backoffFactor, attempt),
          maxDelay
        );

        // Add jitter to prevent thundering herd
        const jitteredDelay = delay + Math.random() * 1000;

        onRetry?.(appError, attempt + 1);

        await this.sleep(jitteredDelay);
      }
    }

    throw lastError!;
  }

  private static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Main Error Handler Service
 */
export class ErrorHandler {
  private static instance: ErrorHandler;
  private options: ErrorHandlerOptions;
  private errorListeners: Array<(error: AppError) => void> = [];

  constructor(options: ErrorHandlerOptions = {}) {
    this.options = {
      enableLogging: true,
      enableReporting: true,
      enableUserNotification: true,
      defaultRetryOptions: {
        maxRetries: 3,
        baseDelay: 1000,
        maxDelay: 10000,
        backoffFactor: 2,
      },
      ...options,
    };
  }

  static getInstance(options?: ErrorHandlerOptions): ErrorHandler {
    if (!ErrorHandler.instance) {
      ErrorHandler.instance = new ErrorHandler(options);
    }
    return ErrorHandler.instance;
  }

  /**
   * Create standardized AppError from any error
   */
  static createAppError(
    error: any,
    context?: AppError['context']
  ): AppError {
    const classification = ErrorClassifier.classify(error);
    
    return {
      id: this.generateErrorId(),
      type: classification.type,
      severity: classification.severity,
      message: error?.message || 'An unknown error occurred',
      userMessage: this.generateUserMessage(classification.type, error),
      code: error?.code,
      details: error?.details || error,
      timestamp: Date.now(),
      context,
      stack: error?.stack,
      retryable: classification.retryable,
      retryCount: 0,
      maxRetries: 3,
    };
  }

  /**
   * Handle error with full processing pipeline
   */
  async handleError(
    error: any,
    context?: AppError['context']
  ): Promise<AppError> {
    const appError = ErrorHandler.createAppError(error, context);

    return trackOperation('errorHandler:handle', 'system', async () => {
      // Log error
      if (this.options.enableLogging) {
        this.logError(appError);
      }

      // Report error
      if (this.options.enableReporting) {
        await this.reportError(appError);
      }

      // Notify listeners
      this.notifyListeners(appError);

      // Show user notification
      if (this.options.enableUserNotification) {
        this.showUserNotification(appError);
      }

      return appError;
    });
  }

  /**
   * Execute function with error handling and retry
   */
  async executeWithHandling<T>(
    fn: () => Promise<T>,
    context?: AppError['context'],
    retryOptions?: RetryOptions
  ): Promise<T> {
    const options = { ...this.options.defaultRetryOptions, ...retryOptions };
    
    try {
      return await RetryService.withRetry(fn, {
        ...options,
        onRetry: (error, retryCount) => {
          this.logError({
            ...error,
            retryCount,
            message: `Retrying operation (attempt ${retryCount}): ${error.message}`,
          });
          options.onRetry?.(error, retryCount);
        },
      });
    } catch (error) {
      const appError = await this.handleError(error, context);
      throw appError;
    }
  }

  /**
   * Add error listener
   */
  addErrorListener(listener: (error: AppError) => void): void {
    this.errorListeners.push(listener);
  }

  /**
   * Remove error listener
   */
  removeErrorListener(listener: (error: AppError) => void): void {
    const index = this.errorListeners.indexOf(listener);
    if (index > -1) {
      this.errorListeners.splice(index, 1);
    }
  }

  private static generateErrorId(): string {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private static generateUserMessage(type: ErrorType, error: any): string {
    switch (type) {
      case ErrorType.NETWORK:
        return 'Network connection issue. Please check your internet connection and try again.';
      case ErrorType.AUTHENTICATION:
        return 'Authentication failed. Please log in again.';
      case ErrorType.AUTHORIZATION:
        return 'You do not have permission to perform this action.';
      case ErrorType.VALIDATION:
        return 'Please check your input and try again.';
      case ErrorType.DATABASE:
        return 'Database temporarily unavailable. Please try again in a moment.';
      case ErrorType.EXTERNAL_API:
        return 'External service temporarily unavailable. Please try again later.';
      default:
        return 'An unexpected error occurred. Please try again or contact support.';
    }
  }

  private logError(error: AppError): void {
    const logLevel = this.getLogLevel(error.severity);
    const logMessage = `[${error.type}] ${error.message}`;
    
    console[logLevel](logMessage, {
      id: error.id,
      code: error.code,
      context: error.context,
      details: error.details,
      stack: error.stack,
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

  private async reportError(error: AppError): Promise<void> {
    // This is a placeholder for error reporting service
    // You might want to integrate with services like Sentry, LogRocket, etc.
    try {
      // Example: Send to error reporting service
      // await errorReportingService.report(error);
      console.info('Error reported:', error.id);
    } catch (reportingError) {
      console.error('Failed to report error:', reportingError);
    }
  }

  private notifyListeners(error: AppError): void {
    this.errorListeners.forEach(listener => {
      try {
        listener(error);
      } catch (listenerError) {
        console.error('Error listener failed:', listenerError);
      }
    });
  }

  private showUserNotification(error: AppError): void {
    // This is a placeholder for user notification
    // You might want to integrate with a toast/notification system
    if (error.severity === ErrorSeverity.CRITICAL || error.severity === ErrorSeverity.HIGH) {
      console.warn('User notification:', error.userMessage);
    }
  }
}

/**
 * Global error handler instance
 */
export const globalErrorHandler = ErrorHandler.getInstance();

/**
 * Convenience functions
 */
export const errorHandler = {
  handle: (error: any, context?: AppError['context']) =>
    globalErrorHandler.handleError(error, context),
  
  execute: <T>(
    fn: () => Promise<T>,
    context?: AppError['context'],
    retryOptions?: RetryOptions
  ) => globalErrorHandler.executeWithHandling(fn, context, retryOptions),
  
  retry: <T>(fn: () => Promise<T>, options?: RetryOptions) =>
    RetryService.withRetry(fn, options),
  
  addListener: (listener: (error: AppError) => void) =>
    globalErrorHandler.addErrorListener(listener),
  
  removeListener: (listener: (error: AppError) => void) =>
    globalErrorHandler.removeErrorListener(listener),
};

/**
 * React hook for error handling
 */
export function useErrorHandler() {
  return {
    handleError: globalErrorHandler.handleError.bind(globalErrorHandler),
    executeWithHandling: globalErrorHandler.executeWithHandling.bind(globalErrorHandler),
    addErrorListener: globalErrorHandler.addErrorListener.bind(globalErrorHandler),
    removeErrorListener: globalErrorHandler.removeErrorListener.bind(globalErrorHandler),
  };
}
