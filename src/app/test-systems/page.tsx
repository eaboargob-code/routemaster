// src/app/test-systems/page.tsx
'use client';

import React from 'react';
import { SystemIntegration } from '@/shared';
import { PageErrorBoundary } from '@/components/ErrorBoundary';

export default function TestSystemsPage(): JSX.Element {
  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <SystemIntegration />
      </div>
    </PageErrorBoundary>
  );
}
