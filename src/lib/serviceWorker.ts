// Enhanced document ready check with multiple fallbacks
function waitForDocumentReady(): Promise<void> {
  return new Promise((resolve) => {
    // Check if document is already ready
    if (document.readyState === 'complete') {
      resolve();
      return;
    }
    
    // If document is interactive, wait a bit more for full readiness
    if (document.readyState === 'interactive') {
      setTimeout(() => resolve(), 50);
      return;
    }
    
    // Document is still loading, wait for events
    let resolved = false;
    
    const resolveOnce = () => {
      if (!resolved) {
        resolved = true;
        resolve();
      }
    };
    
    // Listen for multiple events to ensure we catch the ready state
    document.addEventListener('DOMContentLoaded', resolveOnce, { once: true });
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive' || document.readyState === 'complete') {
        resolveOnce();
      }
    }, { once: true });
    
    // Fallback timeout to prevent hanging
    setTimeout(resolveOnce, 2000);
  });
}

// Detect if we're in an embedded environment (iframe, webview, etc.)
function isEmbeddedEnvironment(): boolean {
  try {
    // Check if we're in an iframe
    if (window !== window.top) {
      return true;
    }
    
    // Check for common embedded environment indicators
    const userAgent = navigator.userAgent.toLowerCase();
    const embeddedIndicators = [
      'webview',
      'embedded',
      'electron',
      'trae', // Trae browser indicator
      'ide'
    ];
    
    if (embeddedIndicators.some(indicator => userAgent.includes(indicator))) {
      return true;
    }
    
    // Check for restricted window features that indicate embedded context
    try {
      // These operations might fail in embedded environments
      if (!window.opener && window.parent !== window) {
        return true;
      }
    } catch (e) {
      return true;
    }
    
    return false;
  } catch (error) {
    console.warn('[SW] Error detecting embedded environment:', error);
    return true; // Assume embedded if we can't determine
  }
}

// Check if service workers are actually functional in this environment
async function canUseServiceWorkers(): Promise<boolean> {
  try {
    if (!('serviceWorker' in navigator)) {
      return false;
    }
    
    // Test if we can actually access service worker APIs
    const registrations = await navigator.serviceWorker.getRegistrations();
    return true;
  } catch (error) {
    console.warn('[SW] Service Worker APIs not functional:', error);
    return false;
  }
}

// Check if the document is in a valid state for service worker operations
function isDocumentStateValid(): boolean {
  try {
    // Check if we're in a valid browsing context
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      console.warn('[SW] Invalid browsing context: window or document undefined');
      return false;
    }
    
    // Check if we're in an embedded environment that might not support service workers
    if (isEmbeddedEnvironment()) {
      console.warn('[SW] Embedded environment detected, service workers may not be fully supported');
      return false;
    }
    
    // Check if the document is not being unloaded
    if (document.readyState === 'unloading') {
      console.warn('[SW] Document is being unloaded');
      return false;
    }
    
    // Check if we have access to navigator.serviceWorker
    if (!('serviceWorker' in navigator)) {
      console.warn('[SW] Service Worker not supported in this browser');
      return false;
    }
    
    // Check if we're in a secure context (required for service workers)
    if (!window.isSecureContext) {
      console.warn('[SW] Service Workers require a secure context (HTTPS)');
      return false;
    }
    
    // Check if the page is visible (avoid operations on hidden pages)
    if (document.visibilityState === 'hidden') {
      console.warn('[SW] Page is hidden, deferring service worker operations');
      return false;
    }
    
    return true;
  } catch (error) {
    console.warn('[SW] Error checking document state:', error);
    return false;
  }
}

// Enhanced error handling for service worker operations
function handleServiceWorkerError(error: any, operation: string): boolean {
  if (!error) return false;
  
  const errorMessage = error.message || '';
  const errorName = error.name || '';
  
  // Log detailed error information
  console.error(`[SW] ${operation} error:`, {
    name: errorName,
    message: errorMessage,
    stack: error.stack,
    documentState: document.readyState,
    visibilityState: document.visibilityState,
    isSecureContext: window.isSecureContext
  });
  
  // Check for specific error types that indicate retryable conditions
  const retryableErrors = [
    'InvalidStateError',
    'SecurityError',
    'NetworkError',
    'AbortError'
  ];
  
  const retryableMessages = [
    'invalid state',
    'document is in an invalid state',
    'failed to register',
    'failed to get serviceWorkerRegistration'
  ];
  
  const isRetryable = retryableErrors.includes(errorName) || 
                     retryableMessages.some(msg => errorMessage.toLowerCase().includes(msg.toLowerCase()));
  
  if (isRetryable) {
    console.warn(`[SW] ${operation} failed with retryable error: ${errorName} - ${errorMessage}`);
  } else {
    console.error(`[SW] ${operation} failed with non-retryable error: ${errorName} - ${errorMessage}`);
  }
  
  return isRetryable;
}

// Service worker operation queue to prevent race conditions
interface ServiceWorkerOperation {
  type: 'clear' | 'register';
  resolve: (value: any) => void;
  reject: (error: any) => void;
  retryCount?: number;
}

let operationQueue: ServiceWorkerOperation[] = [];
let isProcessingQueue = false;

// Process the operation queue sequentially
async function processOperationQueue(): Promise<void> {
  if (isProcessingQueue || operationQueue.length === 0) {
    return;
  }

  isProcessingQueue = true;
  console.log(`[SW] Processing operation queue (${operationQueue.length} operations)`);

  try {
    while (operationQueue.length > 0) {
      // Check document state before processing each operation
      if (!isDocumentStateValid()) {
        console.warn('[SW] Document state invalid, pausing queue processing');
        
        // Wait for document to become ready again
        try {
          await waitForDocumentReady();
          if (!isDocumentStateValid()) {
            console.error('[SW] Document state remains invalid, aborting queue processing');
            // Reject all remaining operations
            while (operationQueue.length > 0) {
              const operation = operationQueue.shift();
              if (operation && operation.type === 'register') {
                operation.reject(new Error('Document state invalid, operation aborted'));
              }
            }
            break;
          }
        } catch (error) {
          console.error('[SW] Failed to wait for document ready, aborting queue:', error);
          break;
        }
      }
      
      const operation = operationQueue.shift()!;
      console.log(`[SW] Executing ${operation.type} operation`);
      
      try {
        if (operation.type === 'clear') {
          await clearAllServiceWorkersInternal();
          operation.resolve(undefined);
        } else if (operation.type === 'register') {
          const result = await registerServiceWorkerInternal(operation.retryCount || 0);
          operation.resolve(result);
        }
      } catch (error) {
        const isRetryable = handleServiceWorkerError(error, `Queue Operation (${operation.type})`);
        console.error(`[SW] Operation ${operation.type} failed:`, error);
        operation.reject(error);
        
        // If it's a retryable error and document state issue, pause briefly
        if (isRetryable && error.message.includes('invalid state')) {
          console.log('[SW] Pausing queue processing due to document state error');
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      
      // Small delay between operations to prevent overwhelming the browser
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  } finally {
    isProcessingQueue = false;
    console.log('[SW] Operation queue processing completed');
  }
}

// Queue a service worker operation
function queueOperation<T>(type: 'clear' | 'register', retryCount?: number): Promise<T> {
  return new Promise((resolve, reject) => {
    operationQueue.push({ type, resolve, reject, retryCount });
    processOperationQueue();
  });
}

// Internal implementation of clearAllServiceWorkers
async function clearAllServiceWorkersInternal(): Promise<void> {
  console.log('[SW] Starting to clear all service workers...');
  
  // Early validation
  if (!isDocumentStateValid()) {
    const error = new Error('Document is not in a valid state for service worker operations');
    handleServiceWorkerError(error, 'Clear Service Workers (Initial Check)');
    throw error;
  }

  // Wait for document to be ready with enhanced checks
  await waitForDocumentReady();
  
  // Double-check document state after waiting
  if (!isDocumentStateValid()) {
    const error = new Error('Document state became invalid during wait');
    handleServiceWorkerError(error, 'Clear Service Workers (Post-Wait Check)');
    throw error;
  }
  
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    console.log(`[SW] Found ${registrations.length} service worker registrations to clear`);
    
    // Unregister all service workers
    const unregisterPromises = registrations.map(async (registration) => {
      try {
        console.log('[SW] Unregistering:', registration.scope);
        const success = await registration.unregister();
        console.log('[SW] Unregistration result for', registration.scope, ':', success);
        return success;
      } catch (error) {
        const isRetryable = handleServiceWorkerError(error, `Unregister Service Worker (${registration.scope})`);
        if (!isRetryable) {
          console.error(`[SW] Non-retryable error unregistering service worker: ${registration.scope}`, error);
        }
        return false;
      }
    });
    
    const results = await Promise.all(unregisterPromises);
    const successCount = results.filter(Boolean).length;
    console.log(`[SW] Successfully unregistered ${successCount}/${registrations.length} service workers`);
    
    // Wait a bit for cleanup to complete
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Verify all registrations are cleared
    const remainingRegistrations = await navigator.serviceWorker.getRegistrations();
    if (remainingRegistrations.length > 0) {
      console.warn(`[SW] Warning: ${remainingRegistrations.length} service workers still registered after clearing`);
    } else {
      console.log('[SW] All service workers successfully cleared');
    }
  } catch (error) {
    const isRetryable = handleServiceWorkerError(error, 'Clear Service Workers');
    if (isRetryable) {
      console.warn('[SW] Retryable error during service worker clearing, operation may be retried');
    }
    throw error;
  }
}

// Public wrapper for clearing all service worker registrations
export async function clearAllServiceWorkers(): Promise<void> {
  // Check if service workers are supported in this environment
  if (isEmbeddedEnvironment()) {
    console.log('[SW] Skipping service worker clearing in embedded environment');
    return;
  }
  
  // Test if service worker APIs are functional
  const canUse = await canUseServiceWorkers();
  if (!canUse) {
    console.log('[SW] Service Worker APIs not functional, skipping clearing');
    return;
  }
  
  try {
    await queueOperation<void>('clear');
  } catch (error) {
    console.error('[SW] Error clearing service workers:', error);
    // Don't throw the error, just log it to prevent app crashes
  }
}

// Internal helper: wait for a controller to be active
async function waitForController(maxMs = 5000): Promise<boolean> {
  const deadline = Date.now() + maxMs;
  if (navigator.serviceWorker.controller) return true;
  return await new Promise<boolean>((resolve) => {
    const onChange = () => {
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve(true);
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
    const interval = setInterval(() => {
      if (Date.now() > deadline) {
        clearInterval(interval);
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve(!!navigator.serviceWorker.controller);
      }
      if (navigator.serviceWorker.controller) {
        clearInterval(interval);
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve(true);
      }
    }, 250);
  });
}

// Internal implementation of registerServiceWorker
async function registerServiceWorkerInternal(retryCount = 0): Promise<ServiceWorkerRegistration | null> {
  // Early validation
  if (!isDocumentStateValid()) {
    const error = new Error('Document is not in a valid state for service worker operations');
    handleServiceWorkerError(error, 'Register Service Worker (Initial Check)');
    return null;
  }

  const maxRetries = 3;
  const retryDelay = 1000 * (retryCount + 1); // Exponential backoff

  // Wait for document to be ready with enhanced checks
  await waitForDocumentReady();
  
  // Double-check document state after waiting
  if (!isDocumentStateValid()) {
    const error = new Error('Document state became invalid during wait');
    handleServiceWorkerError(error, 'Register Service Worker (Post-Wait Check)');
    return null;
  }
  
  try {
    console.log('[SW] Registering firebase-messaging-sw.js...');
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/',
      updateViaCache: 'none', // Prevent caching issues
    });

    // Prompt the worker to take control immediately
    try {
      registration.active?.postMessage?.({ type: 'SKIP_WAITING' });
    } catch (postMessageError) {
      console.warn('[SW] Failed to send SKIP_WAITING message:', postMessageError);
    }

    // Wait until a controller is active (requires clients.claim() in SW)
    try {
      const readyReg = await navigator.serviceWorker.ready;
      const hasController = await waitForController(4000);
      console.log('[SW] Service Worker ready with scope:', readyReg.scope, 'controller:', hasController);
      return readyReg;
    } catch (readyErr) {
      console.warn('[SW] navigator.serviceWorker.ready did not resolve promptly:', readyErr);
      return registration;
    }
  } catch (error) {
    const isRetryable = handleServiceWorkerError(error, `Register Service Worker (Attempt ${retryCount + 1})`);
    
    // Check if this is a retryable error and we should retry
    if (isRetryable && retryCount < maxRetries) {
      console.log(`[SW] Retrying registration in ${retryDelay}ms...`);
      await new Promise(resolve => setTimeout(resolve, retryDelay));
      
      // Re-check document state before retry
      if (!isDocumentStateValid()) {
        const stateError = new Error('Document state became invalid during retry delay');
        handleServiceWorkerError(stateError, 'Register Service Worker (Retry State Check)');
        return null;
      }
      
      return registerServiceWorkerInternal(retryCount + 1);
    }
    
    return null;
  }
}

// Public wrapper for service worker registration
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  // Check if service workers are supported in this environment
  if (isEmbeddedEnvironment()) {
    console.log('[SW] Skipping service worker registration in embedded environment');
    return null;
  }
  
  // Test if service worker APIs are functional
  const canUse = await canUseServiceWorkers();
  if (!canUse) {
    console.log('[SW] Service Worker APIs not functional, skipping registration');
    return null;
  }
  
  try {
    return await queueOperation<ServiceWorkerRegistration | null>('register');
  } catch (error) {
    console.error('[SW] Error in service worker registration:', error);
    return null;
  }
}

// Check if service worker is registered and ready
export async function isServiceWorkerReady(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    console.log('[SW] Service Worker not supported in this environment');
    return false;
  }

  try {
    const readyReg = await navigator.serviceWorker.ready;
    const isReady = !!readyReg && !!readyReg.active;
    console.log('[SW] Service worker ready:', isReady);
    return isReady;
  } catch (error) {
    console.error('[SW] Error checking service worker status:', error);
    return false;
  }
}
