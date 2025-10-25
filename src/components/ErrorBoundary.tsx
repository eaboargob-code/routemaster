// src/components/ErrorBoundary.tsx
'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { errorHandler, ErrorCategory, ErrorSeverity } from '@/lib/errorHandler';
import { monitoring } from '@/lib/monitoring';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  level?: 'page' | 'component' | 'critical';
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorId: string | null;
  retryCount: number;
}

export class ErrorBoundary extends Component<Props, State> {
  private maxRetries = 3;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorId: null,
      retryCount: 0
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const { level = 'component', onError } = this.props;
    
    // Generate error ID and handle the error
    const errorId = errorHandler.handleError(
      error,
      ErrorCategory.UNKNOWN,
      this.getSeverityFromLevel(level),
      {
        component: 'ErrorBoundary',
        level,
        componentStack: errorInfo.componentStack,
        errorBoundary: true
      }
    );

    // Track error in monitoring
    monitoring.trackError(errorId, 'react_error_boundary', level, {
      component_stack: errorInfo.componentStack,
      retry_count: this.state.retryCount
    });

    this.setState({ errorId });

    // Call custom error handler if provided
    if (onError) {
      onError(error, errorInfo);
    }

    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  private getSeverityFromLevel(level: string): ErrorSeverity {
    switch (level) {
      case 'critical':
        return ErrorSeverity.CRITICAL;
      case 'page':
        return ErrorSeverity.HIGH;
      case 'component':
        return ErrorSeverity.MEDIUM;
      default:
        return ErrorSeverity.MEDIUM;
    }
  }

  private handleRetry = () => {
    const { retryCount } = this.state;
    
    if (retryCount < this.maxRetries) {
      monitoring.trackUserAction('error_boundary_retry', 'error_recovery', 'retry', retryCount + 1);
      
      this.setState({
        hasError: false,
        error: null,
        errorId: null,
        retryCount: retryCount + 1
      });
    }
  };

  private handleGoHome = () => {
    monitoring.trackUserAction('error_boundary_home', 'error_recovery', 'go_home');
    window.location.href = '/';
  };

  private handleReload = () => {
    monitoring.trackUserAction('error_boundary_reload', 'error_recovery', 'reload');
    window.location.reload();
  };

  render() {
    const { hasError, error, errorId, retryCount } = this.state;
    const { children, fallback, level = 'component' } = this.props;

    if (hasError) {
      // Use custom fallback if provided
      if (fallback) {
        return fallback;
      }

      // Render different UI based on error level
      return this.renderErrorUI(level, error, errorId, retryCount);
    }

    return children;
  }

  private renderErrorUI(level: string, error: Error | null, errorId: string | null, retryCount: number) {
    const canRetry = retryCount < this.maxRetries;

    if (level === 'critical') {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
          <Card className="w-full max-w-md">
            <CardHeader className="text-center">
              <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-6 h-6 text-red-600" />
              </div>
              <CardTitle className="text-red-900">Critical Error</CardTitle>
              <CardDescription>
                The application encountered a critical error and needs to be restarted.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {errorId && (
                <div className="text-xs text-gray-500 bg-gray-100 p-2 rounded font-mono">
                  Error ID: {errorId}
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Button onClick={this.handleReload} className="w-full">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Restart Application
                </Button>
                <Button variant="outline" onClick={this.handleGoHome} className="w-full">
                  <Home className="w-4 h-4 mr-2" />
                  Go to Home
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    if (level === 'page') {
      return (
        <div className="min-h-[400px] flex items-center justify-center px-4">
          <Card className="w-full max-w-lg">
            <CardHeader className="text-center">
              <div className="mx-auto w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center mb-3">
                <AlertTriangle className="w-5 h-5 text-orange-600" />
              </div>
              <CardTitle className="text-orange-900">Page Error</CardTitle>
              <CardDescription>
                This page encountered an error and couldn't load properly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {process.env.NODE_ENV === 'development' && error && (
                <div className="text-xs text-gray-600 bg-gray-100 p-3 rounded">
                  <div className="font-semibold mb-1">Error Details:</div>
                  <div className="font-mono">{error.message}</div>
                </div>
              )}
              {errorId && (
                <div className="text-xs text-gray-500 bg-gray-100 p-2 rounded font-mono">
                  Error ID: {errorId}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                {canRetry && (
                  <Button onClick={this.handleRetry} className="flex-1">
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Try Again ({this.maxRetries - retryCount} left)
                  </Button>
                )}
                <Button variant="outline" onClick={this.handleGoHome} className="flex-1">
                  <Home className="w-4 h-4 mr-2" />
                  Go Home
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    // Component level error
    return (
      <div className="border border-orange-200 bg-orange-50 rounded-lg p-4 my-4">
        <div className="flex items-start">
          <AlertTriangle className="w-5 h-5 text-orange-500 mt-0.5 mr-3 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-sm font-medium text-orange-800 mb-1">
              Component Error
            </h3>
            <p className="text-sm text-orange-700 mb-3">
              This component encountered an error and couldn't render properly.
            </p>
            {process.env.NODE_ENV === 'development' && error && (
              <div className="text-xs text-orange-600 bg-orange-100 p-2 rounded mb-3 font-mono">
                {error.message}
              </div>
            )}
            {errorId && (
              <div className="text-xs text-orange-600 mb-3 font-mono">
                Error ID: {errorId}
              </div>
            )}
            {canRetry && (
              <Button 
                size="sm" 
                variant="outline" 
                onClick={this.handleRetry}
                className="text-orange-700 border-orange-300 hover:bg-orange-100"
              >
                <RefreshCw className="w-3 h-3 mr-1" />
                Retry ({this.maxRetries - retryCount} left)
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

// Higher-order component for easy wrapping
export function withErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  errorBoundaryProps?: Omit<Props, 'children'>
) {
  const WrappedComponent = (props: P) => (
    <ErrorBoundary {...errorBoundaryProps}>
      <Component {...props} />
    </ErrorBoundary>
  );

  WrappedComponent.displayName = `withErrorBoundary(${Component.displayName || Component.name})`;
  
  return WrappedComponent;
}

// Specific error boundaries for different parts of the app
export const PageErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => (
  <ErrorBoundary level="page">
    {children}
  </ErrorBoundary>
);

export const ComponentErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => (
  <ErrorBoundary level="component">
    {children}
  </ErrorBoundary>
);

export const CriticalErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => (
  <ErrorBoundary level="critical">
    {children}
  </ErrorBoundary>
);
