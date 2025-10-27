import React, { Suspense, ComponentType } from 'react';
import { Loader2 } from 'lucide-react';

// Generic loading component
export const LoadingSpinner: React.FC<{ message?: string }> = ({ message = 'Loading...' }) => (
  <div className="flex items-center justify-center p-8">
    <div className="flex flex-col items-center space-y-2">
      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      <p className="text-sm text-gray-600">{message}</p>
    </div>
  </div>
);

// Enhanced lazy loading wrapper with error boundary
export function createLazyComponent<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  fallback?: React.ComponentType,
  errorFallback?: React.ComponentType<{ error: Error; retry: () => void }>,
) {
  const LazyComponent = React.lazy(importFn);
  
  const WrappedComponent = React.forwardRef<any, React.ComponentProps<T>>((props, ref) => {
    const [error, setError] = React.useState<Error | null>(null);
    const [retryCount, setRetryCount] = React.useState(0);

    const retry = React.useCallback(() => {
      setError(null);
      setRetryCount(prev => prev + 1);
    }, []);

    if (error && errorFallback) {
      const ErrorComponent = errorFallback;
      return <ErrorComponent error={error} retry={retry} />;
    }

    return (
      <Suspense fallback={fallback ? React.createElement(fallback) : <LoadingSpinner />}>
        <LazyComponent {...props} ref={ref} key={retryCount} />
      </Suspense>
    );
  });

  WrappedComponent.displayName = `LazyWrapper(${LazyComponent.displayName || 'Component'})`;
  
  return WrappedComponent;
}

// Preload function for critical components
export function preloadComponent(importFn: () => Promise<any>) {
  return importFn();
}

// Route-based code splitting helpers
export const createRouteComponent = (
  importFn: () => Promise<{ default: ComponentType<any> }>,
  routeName: string,
) => {
  return createLazyComponent(
    importFn,
    () => <LoadingSpinner message={`Loading ${routeName}...`} />,
    ({ error, retry }) => (
      <div className="flex flex-col items-center justify-center p-8 space-y-4">
        <div className="text-red-600 text-center">
          <h3 className="font-semibold">Failed to load {routeName}</h3>
          <p className="text-sm text-gray-600 mt-1">{error.message}</p>
        </div>
        <button
          onClick={retry}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          Retry
        </button>
      </div>
    ),
  );
};

// Feature-based code splitting
export const createFeatureComponent = (
  importFn: () => Promise<{ default: ComponentType<any> }>,
  featureName: string,
) => {
  return createLazyComponent(
    importFn,
    () => <LoadingSpinner message={`Loading ${featureName}...`} />,
  );
};

// Heavy component lazy loading with intersection observer
export function createIntersectionLazyComponent<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  options: IntersectionObserverInit = {},
) {
  return React.forwardRef<any, React.ComponentProps<T> & { placeholder?: React.ReactNode }>((props, ref) => {
    const [shouldLoad, setShouldLoad] = React.useState(false);
    const [isIntersecting, setIsIntersecting] = React.useState(false);
    const elementRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
      const element = elementRef.current;
      if (!element) return;

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setIsIntersecting(true);
            setShouldLoad(true);
            observer.disconnect();
          }
        },
        { threshold: 0.1, ...options },
      );

      observer.observe(element);

      return () => observer.disconnect();
    }, []);

    const LazyComponent = React.useMemo(() => {
      if (!shouldLoad) return null;
      return React.lazy(importFn);
    }, [shouldLoad]);

    if (!shouldLoad) {
      return (
        <div ref={elementRef} className="min-h-[200px] flex items-center justify-center">
          {props.placeholder || <LoadingSpinner message="Scroll to load..." />}
        </div>
      );
    }

    if (!LazyComponent) return null;

    return (
      <div ref={elementRef}>
        <Suspense fallback={<LoadingSpinner />}>
          <LazyComponent {...props} ref={ref} />
        </Suspense>
      </div>
    );
  });
}

// Bundle analyzer helper (development only)
export const logBundleInfo = () => {
  if (process.env.NODE_ENV === 'development') {
    console.group('Bundle Analysis');
    console.log('Performance API available:', 'performance' in window);
    console.log('Navigation timing:', performance.getEntriesByType('navigation'));
    console.log('Resource timing:', performance.getEntriesByType('resource'));
    console.groupEnd();
  }
};

// Dynamic import with retry logic
export async function dynamicImportWithRetry<T>(
  importFn: () => Promise<T>,
  retries = 3,
  delay = 1000,
): Promise<T> {
  for (let i = 0; i < retries; i++) {
    try {
      return await importFn();
    } catch (error) {
      if (i === retries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)));
    }
  }
  throw new Error('Max retries exceeded');
}
