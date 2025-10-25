import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { Toaster } from "@/components/ui/toaster";
import { ServiceWorkerProvider } from "@/components/ServiceWorkerProvider";
import { AppProvider } from "@/components/AppProvider";
import AppStatusIndicator from "@/components/AppStatusIndicator";
import PerformanceMonitor from "@/components/PerformanceMonitor";
import PerformanceInitializer from "@/components/PerformanceInitializer";

export const metadata: Metadata = {
  title: "RouteMaster Admin",
  description: "Admin dashboard for RouteMaster",
};

export default function RootLayout({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body antialiased bg-background">
        <ServiceWorkerProvider>
          <AppProvider>
            <PerformanceInitializer />
            {children}
            <AppStatusIndicator />
            <PerformanceMonitor />
            <Toaster />
          </AppProvider>
        </ServiceWorkerProvider>
      </body>
    </html>
  );
}
