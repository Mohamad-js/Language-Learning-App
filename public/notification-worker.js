importScripts('/notification-navigation.js');

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const destination = new URL(event.notification.data?.url || '/home', self.location.origin).href;
    try {
      if (typeof self.openNotificationDestination === 'function') {
        return await self.openNotificationDestination(destination, event.notification.data?.appClientId);
      }
    } catch (error) {
      console.error('Notification navigation failed:', error);
    }
    return self.clients.openWindow(destination);
  })());
});
