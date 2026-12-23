importScripts('/notification-navigation.js');

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.openNotificationDestination(event.notification.data?.url, event.notification.data?.appClientId));
});
