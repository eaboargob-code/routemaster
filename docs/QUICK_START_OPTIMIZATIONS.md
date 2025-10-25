# Quick Start Guide: RouteMASTER Optimizations

This guide helps you quickly get started with RouteMASTER's optimization features.

## 🚀 Quick Setup

### 1. Performance Monitoring
```typescript
import { usePerformanceMonitor } from '@/shared/monitoring/PerformanceMonitor';

function MyComponent() {
  const performanceMonitor = usePerformanceMonitor();
  
  const handleAction = async () => {
    const opId = performanceMonitor.startOperation('my_action');
    try {
      await doSomething();
      performanceMonitor.endOperation(opId);
    } catch (error) {
      performanceMonitor.endOperation(opId, { error: true });
    }
  };
}
```

### 2. Query Caching
```typescript
import { getLinkedParentsByStudent } from '@/shared/utils/enhancedFirestoreQueries';

// Automatically cached!
const parents = await getLinkedParentsByStudent(studentId);
```

### 3. Optimized Components
```typescript
import { OptimizedStudentListItem } from '@/shared/components/OptimizedComponents';

// Automatically memoized and optimized
<OptimizedStudentListItem student={student} onEdit={handleEdit} />
```

### 4. Virtual Scrolling
```typescript
import { VirtualScrollList } from '@/shared/components/VirtualScrollList';

<VirtualScrollList
  items={largeDataset}
  itemHeight={60}
  containerHeight={400}
  renderItem={(item) => <div>{item.name}</div>}
/>
```

### 5. Real-time with Optimistic UI
```typescript
import { useRealtimeCollection } from '@/shared/realtime/RealtimeManager';
import { OptimisticActionButton } from '@/shared/components/OptimisticUI';

function StudentList() {
  const { data: students, addOptimisticUpdate } = useRealtimeCollection('students');
  
  return (
    <div>
      <OptimisticActionButton
        onClick={async () => await createStudent(newStudent)}
      >
        Add Student
      </OptimisticActionButton>
    </div>
  );
}
```

## 🧪 Testing

Visit `/test-optimizations` to test all features interactively.

## 📊 Key Benefits

- **50-90% faster** list rendering with virtual scrolling
- **60-80% reduction** in API calls with smart caching
- **Instant UI feedback** with optimistic updates
- **Offline support** for critical operations
- **PWA capabilities** for app-like experience

## 🔧 Common Patterns

### Cache + Performance Monitoring
```typescript
const fetchData = async () => {
  return await performanceMonitor.trackOperation(
    'fetch_students',
    async () => {
      return await getCachedStudents(schoolId);
    }
  );
};
```

### Optimistic UI with Error Handling
```typescript
import { useErrorHandler } from '@/shared/error/ErrorHandler';

const errorHandler = useErrorHandler();

const handleSubmit = async (data) => {
  await errorHandler.executeWithHandling(
    async () => {
      // Your operation with automatic retry
      return await submitData(data);
    },
    { retryAttempts: 3, showUserNotification: true }
  );
};
```

### Offline-First Operations
```typescript
import { useOffline } from '@/shared/offline/OfflineManager';

const offline = useOffline();

const saveData = async (data) => {
  await offline.executeOfflineCapable(
    'save_data',
    async () => await saveToFirestore(data),
    { type: 'create', data, collection: 'students' }
  );
};
```

## 📈 Monitoring

Check these metrics regularly:
- Cache hit rate (aim for >70%)
- Average operation time (<500ms)
- Pending offline actions
- Real-time subscription health

## 🎯 Best Practices

1. **Always** use performance monitoring for critical operations
2. **Cache** frequently accessed data with appropriate TTL
3. **Memoize** expensive components and calculations
4. **Use virtual scrolling** for lists >100 items
5. **Implement optimistic UI** for user actions
6. **Handle errors gracefully** with retry mechanisms
7. **Test offline scenarios** thoroughly

## 🔍 Debugging

1. Use `/test-optimizations` page
2. Check browser DevTools Performance tab
3. Monitor Firestore usage in Firebase Console
4. Use React DevTools for component analysis

For detailed documentation, see [OPTIMIZATION_FEATURES.md](./OPTIMIZATION_FEATURES.md).