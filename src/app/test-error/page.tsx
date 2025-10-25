'use client';

/**
 * Test page for ErrorHandler component
 * Tests error classification, retry mechanisms, and error reporting
 */

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
  errorHandler,
  ErrorHandler,
  ErrorClassifier,
  RetryService,
  ErrorType,
  ErrorSeverity,
  useErrorHandler,
  type AppError 
} from '@/shared/error/ErrorHandler';

export default function TestErrorPage(): JSX.Element {
  const [errors, setErrors] = useState<AppError[]>([]);
  const [testResults, setTestResults] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { handleError, executeWithHandling } = useErrorHandler();

  const addResult = (message: string) => {
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const addError = (error: AppError) => {
    setErrors(prev => [error, ...prev.slice(0, 9)]); // Keep last 10 errors
  };

  // Mock functions that throw different types of errors
  const mockNetworkError = async (): Promise<string> => {
    throw new Error('Failed to fetch: Network request failed');
  };

  const mockAuthError = async (): Promise<string> => {
    const error = new Error('Authentication failed');
    (error as any).code = 'auth/invalid-credential';
    throw error;
  };

  const mockValidationError = async (): Promise<string> => {
    const error = new Error('Validation failed: Email is required');
    (error as any).name = 'ValidationError';
    throw error;
  };

  const mockDatabaseError = async (): Promise<string> => {
    const error = new Error('Firestore error: Permission denied');
    (error as any).code = 'permission-denied';
    throw error;
  };

  const mockRandomError = async (): Promise<string> => {
    const errors = [
      () => { throw new Error('Random system error'); },
      () => { throw new Error('Timeout error'); },
      () => { 
        const err = new Error('API rate limit exceeded');
        (err as any).status = 429;
        throw err;
      },
      () => {
        const err = new Error('Service unavailable');
        (err as any).status = 503;
        throw err;
      }
    ];
    
    const randomError = errors[Math.floor(Math.random() * errors.length)];
    randomError();
    return 'This should not be reached';
  };

  const testErrorClassification = async () => {
    addResult('🔍 Testing error classification...');
    
    const testCases = [
      { name: 'Network Error', fn: mockNetworkError },
      { name: 'Auth Error', fn: mockAuthError },
      { name: 'Validation Error', fn: mockValidationError },
      { name: 'Database Error', fn: mockDatabaseError },
    ];

    for (const testCase of testCases) {
      try {
        await testCase.fn();
      } catch (error) {
        const classification = ErrorClassifier.classify(error);
        addResult(`✅ ${testCase.name}: Type=${classification.type}, Severity=${classification.severity}, Retryable=${classification.retryable}`);
      }
    }
  };

  const testRetryMechanism = async () => {
    addResult('🔄 Testing retry mechanism...');
    
    let attemptCount = 0;
    const flakyFunction = async (): Promise<string> => {
      attemptCount++;
      if (attemptCount < 3) {
        throw new Error(`Attempt ${attemptCount} failed`);
      }
      return `Success on attempt ${attemptCount}`;
    };

    try {
      const result = await RetryService.withRetry(flakyFunction, {
        maxRetries: 5,
        baseDelay: 100,
        backoffFactor: 2,
        onRetry: (error, retryCount) => {
          addResult(`⏳ Retry ${retryCount}: ${error.message}`);
        }
      });
      addResult(`✅ Retry success: ${result}`);
    } catch (error) {
      addResult(`❌ Retry failed: ${error}`);
    }
  };

  const testErrorHandling = async () => {
    addResult('🛡️ Testing error handling...');
    
    try {
      await executeWithHandling(
        mockRandomError,
        {
          userId: 'test-user-123',
          schoolId: 'test-school-456',
          action: 'test-error-handling',
          component: 'TestErrorPage'
        },
        {
          maxRetries: 2,
          baseDelay: 200
        }
      );
    } catch (error) {
      if (error instanceof Error) {
        addResult(`✅ Error handled: ${error.message}`);
      }
    }
  };

  const testErrorListener = async () => {
    addResult('👂 Testing error listeners...');
    
    const errorListener = (error: AppError) => {
      addError(error);
      addResult(`🔔 Error listener triggered: ${error.type} - ${error.message}`);
    };

    errorHandler.addListener(errorListener);
    
    try {
      await handleError(new Error('Test listener error'), {
        action: 'test-listener',
        component: 'TestErrorPage'
      });
    } catch (error) {
      // Expected
    }
    
    // Clean up
    errorHandler.removeListener(errorListener);
    addResult('✅ Error listener test completed');
  };

  const testCriticalError = async () => {
    addResult('🚨 Testing critical error handling...');
    
    try {
      const criticalError = new Error('Critical system failure');
      (criticalError as any).severity = 'CRITICAL';
      
      await handleError(criticalError, {
        action: 'critical-test',
        component: 'TestErrorPage'
      });
    } catch (error) {
      addResult(`✅ Critical error handled: ${error}`);
    }
  };

  const runAllTests = async () => {
    setIsLoading(true);
    setTestResults([]);
    setErrors([]);
    
    try {
      await testErrorClassification();
      await testRetryMechanism();
      await testErrorHandling();
      await testErrorListener();
      await testCriticalError();
      addResult('🎉 All error handling tests completed!');
    } catch (error) {
      addResult(`❌ Test suite failed: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  const triggerSpecificError = async (errorType: string) => {
    setIsLoading(true);
    try {
      switch (errorType) {
        case 'network':
          await executeWithHandling(mockNetworkError, { action: 'manual-network-test' });
          break;
        case 'auth':
          await executeWithHandling(mockAuthError, { action: 'manual-auth-test' });
          break;
        case 'validation':
          await executeWithHandling(mockValidationError, { action: 'manual-validation-test' });
          break;
        case 'database':
          await executeWithHandling(mockDatabaseError, { action: 'manual-database-test' });
          break;
        default:
          await executeWithHandling(mockRandomError, { action: 'manual-random-test' });
      }
    } catch (error) {
      addResult(`Manual test triggered: ${errorType}`);
    } finally {
      setIsLoading(false);
    }
  };

  const getSeverityColor = (severity: ErrorSeverity) => {
    switch (severity) {
      case ErrorSeverity.LOW: return 'bg-blue-100 text-blue-800';
      case ErrorSeverity.MEDIUM: return 'bg-yellow-100 text-yellow-800';
      case ErrorSeverity.HIGH: return 'bg-orange-100 text-orange-800';
      case ErrorSeverity.CRITICAL: return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getTypeColor = (type: ErrorType) => {
    switch (type) {
      case ErrorType.NETWORK: return 'bg-purple-100 text-purple-800';
      case ErrorType.AUTHENTICATION: return 'bg-red-100 text-red-800';
      case ErrorType.AUTHORIZATION: return 'bg-orange-100 text-orange-800';
      case ErrorType.VALIDATION: return 'bg-yellow-100 text-yellow-800';
      case ErrorType.DATABASE: return 'bg-blue-100 text-blue-800';
      case ErrorType.EXTERNAL_API: return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold mb-2">ErrorHandler Test Suite</h1>
        <p className="text-muted-foreground">
          Testing error classification, retry mechanisms, and error reporting
        </p>
      </div>

      {/* Test Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Test Controls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={runAllTests} disabled={isLoading}>
              {isLoading ? 'Running Tests...' : 'Run All Tests'}
            </Button>
            <Button onClick={() => triggerSpecificError('network')} variant="outline" disabled={isLoading}>
              Network Error
            </Button>
            <Button onClick={() => triggerSpecificError('auth')} variant="outline" disabled={isLoading}>
              Auth Error
            </Button>
            <Button onClick={() => triggerSpecificError('validation')} variant="outline" disabled={isLoading}>
              Validation Error
            </Button>
            <Button onClick={() => triggerSpecificError('database')} variant="outline" disabled={isLoading}>
              Database Error
            </Button>
            <Button onClick={() => triggerSpecificError('random')} variant="outline" disabled={isLoading}>
              Random Error
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Recent Errors */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Errors</CardTitle>
          <CardDescription>Last 10 errors captured by the error handler</CardDescription>
        </CardHeader>
        <CardContent>
          {errors.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              No errors captured yet. Run tests to see error handling in action.
            </div>
          ) : (
            <div className="space-y-3">
              {errors.map((error, index) => (
                <Alert key={error.id} className="border-l-4 border-l-red-500">
                  <AlertDescription>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={getSeverityColor(error.severity)}>
                            {error.severity}
                          </Badge>
                          <Badge className={getTypeColor(error.type)}>
                            {error.type}
                          </Badge>
                          {error.retryable && (
                            <Badge variant="outline">Retryable</Badge>
                          )}
                        </div>
                        <div className="font-medium">{error.userMessage}</div>
                        <div className="text-sm text-muted-foreground mt-1">
                          {error.message}
                        </div>
                        {error.context && (
                          <div className="text-xs text-muted-foreground mt-1">
                            Context: {JSON.stringify(error.context)}
                          </div>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(error.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                  </AlertDescription>
                </Alert>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Test Results */}
      <Card>
        <CardHeader>
          <CardTitle>Test Results</CardTitle>
          <CardDescription>Live test output and error handling logs</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="bg-black text-green-400 p-4 rounded-lg font-mono text-sm max-h-96 overflow-y-auto">
            {testResults.length === 0 ? (
              <div className="text-gray-500">No tests run yet. Click "Run All Tests" to start.</div>
            ) : (
              testResults.map((result, index) => (
                <div key={index} className="mb-1">
                  {result}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
