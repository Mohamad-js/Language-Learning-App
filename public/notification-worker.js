self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    console.error('Could not parse push notification data:', error);
  }

  const title = data.title || 'Seleno Update';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Seleno has been updated.',
    icon: data.icon || '/logo-192.png',
    badge: '/logo-192.png',
    tag: data.tag,
    data: { url: data.url || '/home' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const destination = new URL(event.notification.data?.url || '/home', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const windowClient of windows) {
      if (windowClient.url.startsWith(self.location.origin)) {
        try {
          await windowClient.focus();
          return await windowClient.navigate(destination);
        } catch (error) {
          console.warn('Could not navigate an existing app window:', error);
        }
      }
    }
    return self.clients.openWindow(destination);
  })());
});
