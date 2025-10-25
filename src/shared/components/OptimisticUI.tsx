// Optimistic UI Components for Real-time Updates
'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useRealtimeCollection, useRealtimeDocument, type OptimisticUpdate } from '../realtime/RealtimeManager';
import { errorHandler } from '../error/ErrorHandler';

// Optimistic Action Button
interface OptimisticActionButtonProps {
  children: React.ReactNode;
  onClick: () => Promise<void>;
  optimisticUpdate?: Omit<OptimisticUpdate, 'timestamp' | 'id'>;
  loadingText?: string;
  successText?: string;
  errorText?: string;
  className?: string;
  disabled?: boolean;
  rollbackOnError?: boolean;
}

export function OptimisticActionButton({
  children,
  onClick,
  optimisticUpdate,
  loadingText = 'Processing...',
  successText,
  errorText,
  className = '',
  disabled = false,
  rollbackOnError = true
}: OptimisticActionButtonProps) {
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [optimisticId, setOptimisticId] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const handleClick = useCallback(async () => {
    if (disabled || state === 'loading') return;

    setState('loading');
    let updateId: string | null = null;

    try {
      // Add optimistic update if provided
      if (optimisticUpdate) {
        updateId = `optimistic_${Date.now()}_${Math.random()}`;
        setOptimisticId(updateId);
        // This would be handled by the component using this button
      }

      // Execute the actual action
      await onClick();

      setState('success');
      
      // Auto-reset after success
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        setState('idle');
        setOptimisticId(null);
      }, 2000);

    } catch (error) {
      console.error('Optimistic action failed:', error);
      setState('error');

      // Rollback optimistic update on error
      if (rollbackOnError && updateId) {
        // This would be handled by the parent component
      }

      // Auto-reset after error
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        setState('idle');
        setOptimisticId(null);
      }, 3000);
    }
  }, [onClick, optimisticUpdate, disabled, state, rollbackOnError]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const getButtonText = () => {
    switch (state) {
      case 'loading':
        return loadingText;
      case 'success':
        return successText || children;
      case 'error':
        return errorText || children;
      default:
        return children;
    }
  };

  const getButtonClass = () => {
    const baseClass = `px-4 py-2 rounded-md font-medium transition-all duration-200 ${className}`;
    
    switch (state) {
      case 'loading':
        return `${baseClass} bg-blue-500 text-white cursor-not-allowed opacity-75`;
      case 'success':
        return `${baseClass} bg-green-500 text-white`;
      case 'error':
        return `${baseClass} bg-red-500 text-white`;
      default:
        return `${baseClass} bg-blue-600 hover:bg-blue-700 text-white ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`;
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled || state === 'loading'}
      className={getButtonClass()}
    >
      {state === 'loading' && (
        <svg className="animate-spin -ml-1 mr-3 h-4 w-4 text-white inline" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      )}
      {getButtonText()}
    </button>
  );
}

// Optimistic List Component
interface OptimisticListProps<T> {
  collectionName: string;
  filters?: Array<{ field: string; operator: any; value: any }>;
  orderBy?: { field: string; direction: 'asc' | 'desc' };
  limit?: number;
  renderItem: (item: T, isOptimistic: boolean) => React.ReactNode;
  renderEmpty?: () => React.ReactNode;
  renderLoading?: () => React.ReactNode;
  renderError?: (error: Error) => React.ReactNode;
  className?: string;
}

export function OptimisticList<T extends { id: string }>({
  collectionName,
  filters,
  orderBy,
  limit,
  renderItem,
  renderEmpty,
  renderLoading,
  renderError,
  className = ''
}: OptimisticListProps<T>) {
  const {
    data,
    isLoading,
    error,
    optimisticUpdates,
    addOptimisticUpdate,
    removeOptimisticUpdate,
    rollbackOptimisticUpdate
  } = useRealtimeCollection<T>(collectionName, {
    filters,
    orderBy,
    limit,
    enableOptimistic: true
  });

  if (isLoading && renderLoading) {
    return <>{renderLoading()}</>;
  }

  if (error && renderError) {
    return <>{renderError(error)}</>;
  }

  // Ensure data is an array to prevent .map() errors
  const safeData = Array.isArray(data) ? data : [];

  if (safeData.length === 0 && renderEmpty) {
    return <>{renderEmpty()}</>;
  }

  return (
    <div className={`optimistic-list ${className}`}>
      {safeData.map(item => {
        const isOptimistic = Array.from(optimisticUpdates.keys()).some(id => 
          optimisticUpdates.get(id)?.data?.id === item.id
        );
        
        return (
          <div
            key={item.id}
            className={`optimistic-list-item ${isOptimistic ? 'optimistic-pending' : ''}`}
            style={{
              opacity: isOptimistic ? 0.7 : 1,
              transition: 'opacity 0.2s ease-in-out'
            }}
          >
            {renderItem(item, isOptimistic)}
          </div>
        );
      })}
    </div>
  );
}

// Optimistic Form Component
interface OptimisticFormProps {
  onSubmit: (data: any) => Promise<void>;
  optimisticData?: any;
  collectionName?: string;
  children: (props: {
    isSubmitting: boolean;
    submitError: Error | null;
    handleSubmit: (e: React.FormEvent) => void;
  }) => React.ReactNode;
  onOptimisticUpdate?: (data: any) => void;
  resetOnSuccess?: boolean;
}

export function OptimisticForm({
  onSubmit,
  optimisticData,
  collectionName,
  children,
  onOptimisticUpdate,
  resetOnSuccess = true
}: OptimisticFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<Error | null>(null);
  const [optimisticId, setOptimisticId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const formData = new FormData(e.target as HTMLFormElement);
    const data = Object.fromEntries(formData.entries());

    let updateId: string | null = null;

    try {
      // Add optimistic update if data provided
      if (optimisticData && collectionName) {
        updateId = `form_${Date.now()}_${Math.random()}`;
        setOptimisticId(updateId);
        
        if (onOptimisticUpdate) {
          onOptimisticUpdate({ ...optimisticData, ...data });
        }
      }

      // Submit the form
      await onSubmit(data);

      // Reset form on success
      if (resetOnSuccess && formRef.current) {
        formRef.current.reset();
      }

      setOptimisticId(null);
    } catch (error) {
      console.error('Form submission failed:', error);
      setSubmitError(error as Error);
      
      // Rollback optimistic update on error
      if (updateId) {
        setOptimisticId(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [onSubmit, optimisticData, collectionName, onOptimisticUpdate, resetOnSuccess, isSubmitting]);

  return (
    <form ref={formRef} onSubmit={handleSubmit}>
      {children({ isSubmitting, submitError, handleSubmit })}
    </form>
  );
}

// Optimistic Status Indicator
interface OptimisticStatusProps {
  optimisticUpdates: Map<string, OptimisticUpdate>;
  className?: string;
}

export function OptimisticStatus({ optimisticUpdates, className = '' }: OptimisticStatusProps) {
  const pendingCount = optimisticUpdates.size;

  if (pendingCount === 0) {
    return null;
  }

  return (
    <div className={`optimistic-status ${className}`}>
      <div className="flex items-center space-x-2 px-3 py-2 bg-blue-50 border border-blue-200 rounded-md">
        <div className="animate-pulse w-2 h-2 bg-blue-500 rounded-full"></div>
        <span className="text-sm text-blue-700">
          {pendingCount} update{pendingCount > 1 ? 's' : ''} pending...
        </span>
      </div>
    </div>
  );
}

// Optimistic Data Display Component
interface OptimisticDataDisplayProps<T> {
  collectionName: string;
  documentId: string;
  renderData: (data: T | null, isOptimistic: boolean) => React.ReactNode;
  renderLoading?: () => React.ReactNode;
  renderError?: (error: Error) => React.ReactNode;
  enableOptimistic?: boolean;
}

export function OptimisticDataDisplay<T>({
  collectionName,
  documentId,
  renderData,
  renderLoading,
  renderError,
  enableOptimistic = true
}: OptimisticDataDisplayProps<T>) {
  const {
    data,
    isLoading,
    error,
    addOptimisticUpdate
  } = useRealtimeDocument<T>(collectionName, documentId, enableOptimistic);

  // Check if this document has pending optimistic updates
  const [hasOptimisticUpdates, setHasOptimisticUpdates] = useState(false);

  useEffect(() => {
    // This would be connected to the realtime manager to check for optimistic updates
    // For now, we'll use a simple state
    setHasOptimisticUpdates(false);
  }, [data]);

  if (isLoading && renderLoading) {
    return <>{renderLoading()}</>;
  }

  if (error && renderError) {
    return <>{renderError(error)}</>;
  }

  return (
    <div className="optimistic-data-display">
      {renderData(data, hasOptimisticUpdates)}
    </div>
  );
}

// Optimistic Batch Actions Component
interface OptimisticBatchActionsProps {
  selectedItems: string[];
  onBatchAction: (action: string, items: string[]) => Promise<void>;
  actions: Array<{
    id: string;
    label: string;
    icon?: React.ReactNode;
    variant?: 'primary' | 'secondary' | 'danger';
  }>;
  className?: string;
}

export function OptimisticBatchActions({
  selectedItems,
  onBatchAction,
  actions,
  className = ''
}: OptimisticBatchActionsProps) {
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  const handleBatchAction = useCallback(async (actionId: string) => {
    if (selectedItems.length === 0 || loadingAction) return;

    setLoadingAction(actionId);

    try {
      await onBatchAction(actionId, selectedItems);
    } catch (error) {
      console.error('Batch action failed:', error);
      getErrorHandler().handleError(error as Error, {
        context: 'batch_action',
        actionId,
        itemCount: selectedItems.length
      });
    } finally {
      setLoadingAction(null);
    }
  }, [selectedItems, onBatchAction, loadingAction]);

  if (selectedItems.length === 0) {
    return null;
  }

  return (
    <div className={`optimistic-batch-actions ${className}`}>
      <div className="flex items-center space-x-2 p-3 bg-gray-50 border rounded-md">
        <span className="text-sm text-gray-600">
          {selectedItems.length} item{selectedItems.length > 1 ? 's' : ''} selected
        </span>
        
        <div className="flex space-x-2 ml-auto">
          {actions.map(action => (
            <button
              key={action.id}
              onClick={() => handleBatchAction(action.id)}
              disabled={loadingAction !== null}
              className={`
                px-3 py-1 rounded text-sm font-medium transition-colors
                ${action.variant === 'danger' 
                  ? 'bg-red-600 hover:bg-red-700 text-white' 
                  : action.variant === 'secondary'
                  ? 'bg-gray-600 hover:bg-gray-700 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                }
                ${loadingAction ? 'opacity-50 cursor-not-allowed' : ''}
              `}
            >
              {loadingAction === action.id && (
                <svg className="animate-spin -ml-1 mr-2 h-3 w-3 text-white inline" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              )}
              {action.icon && <span className="mr-1">{action.icon}</span>}
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Optimistic Toast Notifications
interface OptimisticToastProps {
  message: string;
  type: 'success' | 'error' | 'pending';
  onDismiss?: () => void;
  autoHide?: boolean;
  duration?: number;
}

export function OptimisticToast({
  message,
  type,
  onDismiss,
  autoHide = true,
  duration = 3000
}: OptimisticToastProps) {
  useEffect(() => {
    if (autoHide && type !== 'pending') {
      const timer = setTimeout(() => {
        onDismiss?.();
      }, duration);

      return () => clearTimeout(timer);
    }
  }, [autoHide, type, duration, onDismiss]);

  const getToastClass = () => {
    const baseClass = 'fixed bottom-4 right-4 px-4 py-3 rounded-md shadow-lg z-50 transition-all duration-300';
    
    switch (type) {
      case 'success':
        return `${baseClass} bg-green-500 text-white`;
      case 'error':
        return `${baseClass} bg-red-500 text-white`;
      case 'pending':
        return `${baseClass} bg-blue-500 text-white`;
      default:
        return `${baseClass} bg-gray-500 text-white`;
    }
  };

  return (
    <div className={getToastClass()}>
      <div className="flex items-center space-x-2">
        {type === 'pending' && (
          <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
        )}
        <span>{message}</span>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="ml-2 text-white hover:text-gray-200"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
