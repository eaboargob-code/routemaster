// Fallback Firebase Messaging Service Worker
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
