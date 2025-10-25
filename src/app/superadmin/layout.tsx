"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import ClientShell from "../ClientShell";
import { SuperAdminHeader } from "./components/header";
import { SuperAdminGuard } from "./SuperAdminGuard";

export default function SuperAdminLayout({ children }: { children: ReactNode }): JSX.Element {
  const pathname = usePathname();

  // Allow access to login page without authentication
  if (pathname?.startsWith('/superadmin/login')) {
    return <>{children}</>;
  }

  // All other superadmin routes require authentication and authorization
  return (
    <ClientShell section="superadmin">
      <div className="flex min-h-screen w-full flex-col">
        <SuperAdminHeader />
        <SuperAdminGuard>
          <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-8">
            {children}
          </main>
        </SuperAdminGuard>
      </div>
    </ClientShell>
  );
}
