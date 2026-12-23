// Shared by the PWA worker and the notification fallback worker.
self.openNotificationDestination = async function (targetUrl, appClientId) {
  const url = new URL(targetUrl || '/home', self.location.origin);
  const destination = url.origin === self.location.origin ? url.href : new URL('/home', self.location.origin).href;
  if (appClientId) {
    const app = await self.clients.get(appClientId);
    if (app) {
      try {
        await app.focus();
        app.postMessage({ type: 'OPEN_NOTIFICATION_DESTINATION', url: destination });
        return;
      } catch (error) {
        console.warn('Could not focus the notification app window:', error);
      }
    }
  }
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

  async function isStandalone(client) {
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve(false);
      }, 500);
      channel.port1.onmessage = (event) => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(event.data?.standalone === true);
      };
      try {
        client.postMessage({ type: 'CHECK_NOTIFICATION_WINDOW' }, [channel.port2]);
      } catch {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(false);
      }
    });
  }

  const matches = await Promise.all(windows.map(isStandalone));
  const standalone = windows.find((client, index) => matches[index] && client.focused)
    || windows.find((client, index) => matches[index]);
  if (standalone) {
    try {
      await standalone.focus();
      standalone.postMessage({ type: 'OPEN_NOTIFICATION_DESTINATION', url: destination });
      return;
    } catch (error) {
      console.warn('Could not focus the installed app:', error);
    }
  }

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
