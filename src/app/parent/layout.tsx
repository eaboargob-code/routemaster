import type { ReactNode } from 'react';

export default function ParentLayout({ children }: { children: ReactNode }): JSX.Element {
  return <>{children}</>;
}
