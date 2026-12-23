self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || '/home', self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => client.url === destination);
    if (existing) return existing.focus();

    const current = windows.find((client) => client.focused)
      || windows.find((client) => client.visibilityState === 'visible');
    if (current) {
      try {
        const navigated = await current.navigate(destination);
        if (navigated) return navigated.focus();
      } catch (error) {
        console.warn('Could not navigate the app window:', error);
      }
    }
    return self.clients.openWindow(destination);
  })());
});
