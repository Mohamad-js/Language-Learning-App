// Shared by the PWA worker and the notification fallback worker.
self.openNotificationDestination = async function (targetUrl, appClientId) {
  const url = new URL(targetUrl || '/home', self.location.origin);
  const destination = url.origin === self.location.origin ? url.href : new URL('/home', self.location.origin).href;
  if (appClientId) {
    try {
      const app = await self.clients.get(appClientId);
      if (app) {
        const focused = await app.focus();
        const navigated = await focused.navigate(destination);
        if (navigated) return navigated;
      }
    } catch (error) {
      console.warn('Could not navigate the originating app window:', error);
    }
  }

  // Open the destination directly if the original window has closed or cannot be navigated.
  return self.clients.openWindow(destination);
};

self.addEventListener('message', (event) => {
  if (event.data?.type === 'GET_NOTIFICATION_CLIENT_ID') {
    event.ports[0]?.postMessage({ clientId: event.source?.id || null });
    return;
  }
  if (event.data?.type !== 'SHOW_APP_NOTIFICATION' || !event.ports[0]) return;
  const { title, body, url, standalone } = event.data;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      await self.registration.showNotification(title, {
        body,
        icon: '/logo-192.png',
        data: { url, appClientId: standalone ? event.source?.id : null },
      });
      port.postMessage({ success: true });
    } catch (error) {
      port.postMessage({ success: false, error: error.message });
    }
  })());
});
