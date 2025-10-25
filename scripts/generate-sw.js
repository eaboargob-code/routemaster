// Script to generate firebase-messaging-sw.js with environment variables
const fs = require('fs');
const path = require('path');

// Define output path
const outputPath = path.join(__dirname, '..', 'public', 'firebase-messaging-sw.js');

// Read environment variables
const firebaseConfig = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
};

// Validate required environment variables
const requiredVars = Object.keys(firebaseConfig);
const missingVars = requiredVars.filter(key => !firebaseConfig[key]);

if (missingVars.length > 0) {
  console.warn('Missing required environment variables:', missingVars);
  console.warn('Generating fallback service worker without Firebase messaging...');
  
  // Generate fallback service worker
  const fallbackContent = `// Fallback Firebase Messaging Service Worker
// This is a placeholder service worker generated when Firebase environment variables are not configured.
// To enable Firebase Cloud Messaging, please configure the required environment variables.

console.warn('Firebase messaging is not configured. Please set up environment variables.');

// Basic service worker functionality
self.addEventListener('install', (event) => {
  console.log('Service worker installing...');
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('Service worker activating...');
  event.waitUntil(self.clients.claim());
});

// Placeholder for Firebase messaging
self.addEventListener('message', (event) => {
  console.log('Service worker received message:', event.data);
});
`;

  fs.writeFileSync(outputPath, fallbackContent);
  console.log('✓ Fallback service worker generated at:', outputPath);
  process.exit(0);
}

// Generate service worker content
const swContent = `/* global self, importScripts, firebase */
importScripts("https://www.gstatic.com/firebasejs/10.12.4/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.4/firebase-messaging-compat.js");

firebase.initializeApp(${JSON.stringify(firebaseConfig, null, 2)});

// Ensure immediate activation and control
self.addEventListener('install', (event) => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(({ notification, data }) => {
  const title = (notification && notification.title) || "RouteMaster";
  const body  = (notification && notification.body) || "";
  
  // Enhanced notification options for Android channel "routemaster" with HIGH importance
  const notificationOptions = {
    body,
    data,
    icon: "/icon-192.png",
    badge: "/badge.png",
    // Android-specific options for high importance
    requireInteraction: true,
    vibrate: [200, 100, 200],
    // iOS default sound
    sound: 'default',
    // High priority for Android
    priority: 'high',
    // Channel for Android (will be created automatically)
    tag: data?.type || 'routemaster',
    // Action buttons for trip-related notifications
    actions: data?.type === 'approaching' || data?.type === 'arrived' ? [
      {
        action: 'track',
        title: 'Track Bus',
        icon: '/icon-192.png'
      }
    ] : undefined
  };

  self.registration.showNotification(title, notificationOptions);
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  const data = event.notification.data || {};
  
  if (event.action === 'track' && data.tripId) {
    // Open tracking page for the specific trip
    event.waitUntil(
      self.clients.openWindow(\`/track/\${data.tripId}\`)
    );
  } else if (data.url) {
    // Open specific URL if provided
    event.waitUntil(
      self.clients.openWindow(data.url)
    );
  } else {
    // Default: open the app
    event.waitUntil(
      self.clients.openWindow('/')
    );
  }
});
`;

// Write the service worker file
fs.writeFileSync(outputPath, swContent);

console.log('✅ Generated firebase-messaging-sw.js with environment variables');